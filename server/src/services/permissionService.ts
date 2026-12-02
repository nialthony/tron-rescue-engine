import { getNetwork } from '../config/index.js';
import { tronClient, RawPermission, IndexedTransaction, TronAccountResponse } from '../tron/client.js';
import { decodeOperations } from '../tron/operations.js';
import { normalizeAddress } from '../utils/tronAddress.js';
import { isoFromMillis } from '../utils/format.js';
import { ActivePermissionView, PermissionAnalysis, PermissionView, SweeperFinding } from '../types.js';

function permissionTypeName(type: number | string | undefined): string {
  if (type === 0 || type === 'Owner') return 'Owner';
  if (type === 1 || type === 'Witness') return 'Witness';
  if (type === 2 || type === 'Active') return 'Active';
  return String(type ?? 'Unknown');
}

function toPermissionView(raw: RawPermission, selfAddress: string, inferredType?: 'Owner' | 'Witness' | 'Active'): PermissionView {
  const signers = (raw.keys ?? []).map((k) => {
    const address = normalizeAddress(k.address);
    return { address, weight: Number(k.weight ?? 0), isSelf: address === selfAddress };
  });
  return {
    id: Number(raw.id ?? (inferredType === 'Owner' ? 0 : inferredType === 'Witness' ? 1 : 0)),
    name: raw.permission_name ?? '(unnamed)',
    type: raw.type === undefined && inferredType ? inferredType : permissionTypeName(raw.type),
    threshold: Number(raw.threshold ?? 0),
    totalSignerWeight: signers.reduce((sum, s) => sum + s.weight, 0),
    signers,
  };
}

function toActiveView(raw: RawPermission, selfAddress: string): ActivePermissionView {
  const base = toPermissionView(raw, selfAddress);
  const decoded = decodeOperations(raw.operations);
  return {
    ...base,
    operationsRaw: decoded.rawHex,
    operationsByteLength: decoded.byteLength,
    operationsValidLength: decoded.validLength,
    operations: decoded.operations,
    unknownOperationIds: decoded.unknownOperationIds,
    notes: decoded.notes,
  };
}

export async function inspectPermissions(
  address: string,
  networkId: string,
  permissionChangeTransactions: IndexedTransaction[] = [],
  accountSnapshot?: TronAccountResponse | null
): Promise<PermissionAnalysis> {
  const net = getNetwork(networkId);
  const queriedAt = new Date().toISOString();
  const data = accountSnapshot !== undefined ? accountSnapshot : (await tronClient.getAccount(address, net)).data;

  const rawOwner = data?.owner_permission ?? data?.ownerPermission;
  const owner = rawOwner ? toPermissionView(rawOwner, address, 'Owner') : null;
  const witness = data?.witness_permission ? toPermissionView(data.witness_permission, address, 'Witness') : null;
  const actives = (data?.active_permission ?? []).map((a) => toActiveView(a, address));

  const unexpectedSigners: PermissionAnalysis['unexpectedSigners'] = [];
  const allViews: PermissionView[] = [...(owner ? [owner] : []), ...actives, ...(witness ? [witness] : [])];
  for (const perm of allViews) {
    for (const signer of perm.signers) {
      if (!signer.isSelf) {
        unexpectedSigners.push({
          permissionId: perm.id,
          permissionName: perm.name,
          signer: signer.address,
          reason: `Signer is not the scanned wallet address. This can be legitimate multi-sig or delegation; verify that you control or trust this signer. Weight ${signer.weight} of threshold ${perm.threshold}.`,
        });
      }
    }
  }

  const unexpectedPermissionIds: PermissionAnalysis['unexpectedPermissionIds'] = [];
  for (const p of actives) {
    if (p.id < 2) {
      unexpectedPermissionIds.push({ id: p.id, reason: 'Active permission ids normally start at 2. This id is unusual and should be verified against the raw account response.' });
    }
  }
  if (actives.length > 1) {
    unexpectedPermissionIds.push({
      id: actives.length,
      reason: `${actives.length} Active permissions are configured. Multiple Active permissions can be legitimate but should be reviewed for unexpected delegation.`,
    });
  }

  const thresholdFindings: string[] = [];
  for (const p of allViews) {
    if (p.totalSignerWeight < p.threshold) {
      thresholdFindings.push(
        `Permission "${p.name}" (id ${p.id}) has total signer weight ${p.totalSignerWeight} below threshold ${p.threshold}. This permission may be unusable without additional authorized signers.`
      );
    }
    if (p.threshold === 0) {
      thresholdFindings.push(`Permission "${p.name}" (id ${p.id}) has threshold 0 in the returned account data; verify the raw node response.`);
    }
    if (p.signers.length > 1) {
      thresholdFindings.push(
        `Permission "${p.name}" (id ${p.id}) is multi-signer: threshold ${p.threshold}, total weight ${p.totalSignerWeight}.`
      );
    }
  }

  const capabilitySummary: string[] = [];
  for (const active of actives) {
    const canTransferTrx = active.operations.some((o) => o.id === 1 && o.known);
    const canTrigger = active.operations.some((o) => o.id === 31 && o.known);
    const canUpdatePermissions = active.operations.some((o) => o.id === 46 && o.known);
    capabilitySummary.push(
      `Active permission "${active.name}" (id ${active.id}): TRX transfers ${canTransferTrx ? 'allowed' : 'not allowed'}; smart-contract calls / TRC20 transfers ${canTrigger ? 'allowed' : 'not allowed'}; permission updates ${canUpdatePermissions ? 'ALLOWED — equivalent to ownership for this threshold' : 'not allowed'}.`
    );
    if (canUpdatePermissions) {
      capabilitySummary.push(
        `Active permission "${active.name}" can modify the whole permission structure because its operations include AccountPermissionUpdateContract (id 46). Treat it as owner-equivalent.`
      );
    }
  }
  if (actives.length === 0) {
    capabilitySummary.push('No Active permission was returned. A default Active permission is normally created on account activation; verify the raw account response.');
  }

  const permissionChangeFindings = detectPermissionChanges(permissionChangeTransactions);
  if (!data) {
    thresholdFindings.push('Account was not found or has no on-chain state. No permission structure is available.');
  }

  return {
    address,
    owner,
    actives,
    witness,
    unexpectedSigners,
    unexpectedPermissionIds,
    thresholdFindings,
    permissionChangeFindings,
    capabilitySummary,
    notes: [
      'Owner permission can execute any contract type and change permissions.',
      'Active permissions are limited by their operations bitmap and threshold.',
      'A signer that differs from the wallet address is not automatically malicious; multi-sig and delegated operations are legitimate TRON features.',
      'Operations bits are decoded from the published Tron.proto ContractType enum. Unknown bits are shown raw and are not interpreted.',
    ],
    queriedAt,
  };
}

/** Detect AccountPermissionUpdateContract transactions in indexed history. */
export function detectPermissionChanges(transactions: IndexedTransaction[]): SweeperFinding[] {
  const changes = transactions.filter((tx) =>
    (tx.raw_data?.contract ?? []).some(
      (c) => c.type === 'AccountPermissionUpdateContract' || c.parameter?.type_url?.includes('AccountPermissionUpdateContract')
    )
  );
  if (changes.length === 0) {
    return [
      {
        id: 'permission-change-none',
        classification: 'Low suspicion',
        reason: 'No AccountPermissionUpdateContract was found in the retrieved indexed transaction window.',
        supportingTxHashes: [],
        relevantTimestamps: [],
        confidence: 'low',
        limitations: [
          'Only the retrieved indexer page is analyzed; older permission changes may be outside the window.',
          'Permission changes can be legitimate security operations such as adding multi-sig.',
        ],
      },
    ];
  }
  return changes.map((tx, idx) => {
    const ts = isoFromMillis(tx.block_timestamp);
    return {
      id: `permission-change-${idx}`,
      classification: 'Medium suspicion',
      reason: 'An AccountPermissionUpdateContract was found. This replaces the complete permission structure. Review whether the change was authorized and inspect the current signer set.',
      supportingTxHashes: [tx.txID],
      relevantTimestamps: ts ? [ts] : [],
      confidence: 'medium',
      limitations: [
        'A permission update is not inherently malicious.',
        'Indexed data does not reveal who initiated the change beyond the recorded signers.',
        'The historical permission state before the change is not included in the current account response.',
      ],
    };
  });
}