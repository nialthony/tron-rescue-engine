import { ScanResult } from '../types.js';

const DEMO_ADDRESS = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
const ATTACKER = 'TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV';
const EXCHANGE = 'TEdvoHEatmDKvTh3o9vBRB9Vdtbhn4QFhy';

/**
 * Demo data is static and explicitly labeled. It must never be confused with
 * live blockchain data. It is intentionally plausible but synthetic.
 */
export function getDemoScan(network = 'mainnet'): ScanResult {
  const scannedAt = new Date().toISOString();
  const transactions = [
    demoTx('a1'.repeat(32), 1, '2026-11-30T08:00:10.000Z', EXCHANGE, DEMO_ADDRESS, 'TRX', '1500', 'incoming', 'TransferContract'),
    demoTx('b2'.repeat(32), 2, '2026-11-30T08:00:41.000Z', DEMO_ADDRESS, ATTACKER, 'TRX', '1498.4', 'outgoing', 'TransferContract'),
    demoTx('c3'.repeat(32), 3, '2026-11-30T09:15:02.000Z', EXCHANGE, DEMO_ADDRESS, 'USDT', '2500', 'incoming', 'TriggerSmartContract (TRC20 transfer)'),
    demoTx('d4'.repeat(32), 4, '2026-11-30T09:15:33.000Z', DEMO_ADDRESS, ATTACKER, 'USDT', '2500', 'outgoing', 'TriggerSmartContract (TRC20 transfer)'),
    demoTx('e5'.repeat(32), 5, '2026-11-30T10:20:00.000Z', EXCHANGE, DEMO_ADDRESS, 'TRX', '800', 'incoming', 'TransferContract'),
    demoTx('f6'.repeat(32), 6, '2026-11-30T10:20:19.000Z', DEMO_ADDRESS, ATTACKER, 'TRX', '798.2', 'outgoing', 'TransferContract'),
  ];

  return {
    scanId: 'demo-00000000-0000-4000-8000-000000000000',
    address: DEMO_ADDRESS,
    network,
    scannedAt,
    overview: {
      address: DEMO_ADDRESS,
      network,
      networkLabel: network === 'mainnet' ? 'Mainnet (DEMO DATA)' : `${network} (DEMO DATA)`,
      accountActivated: true,
      activationNote: 'DEMO: synthetic account state. Not live blockchain data.',
      createTime: '2024-01-15T10:00:00.000Z',
      lastOperationTime: '2026-11-30T10:20:19.000Z',
      trxBalanceSun: '1200000',
      trxBalanceTrx: '1.2',
      usdtBalance: {
        contractAddress: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
        symbol: 'USDT',
        name: 'Tether USD',
        decimals: 6,
        rawBalance: '0',
        formattedBalance: '0',
        isOfficialUsdt: true,
        verified: true,
        verificationNotes: ['DEMO data only — no live contract call was made.'],
      },
      trc20Balances: [],
      totalIncomingTransactions: 3,
      totalOutgoingTransactions: 3,
      lastTransactionTimestamp: '2026-11-30T10:20:19.000Z',
      dataSources: [
        { name: 'Demo fixture', provenance: 'unavailable', queriedAt: scannedAt, note: 'Synthetic data. No blockchain request was made.' },
      ],
    },
    balances: {
      trxSun: '1200000',
      trxTrx: '1.2',
      usdt: {
        contractAddress: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
        symbol: 'USDT',
        name: 'Tether USD',
        decimals: 6,
        rawBalance: '0',
        formattedBalance: '0',
        isOfficialUsdt: true,
        verified: true,
        verificationNotes: ['DEMO data only.'],
      },
      trc20: [],
    },
    transactions,
    transactionMeta: {
      totalIncoming: 3,
      totalOutgoing: 3,
      lastTransactionTimestamp: '2026-11-30T10:20:19.000Z',
      note: 'DEMO data. Counts are synthetic.',
    },
    permissions: {
      address: DEMO_ADDRESS,
      owner: {
        id: 0,
        name: 'owner',
        type: 'Owner',
        threshold: 1,
        totalSignerWeight: 1,
        signers: [{ address: DEMO_ADDRESS, weight: 1, isSelf: true }],
      },
      actives: [
        {
          id: 2,
          name: 'active0',
          type: 'Active',
          threshold: 1,
          totalSignerWeight: 2,
          signers: [
            { address: DEMO_ADDRESS, weight: 1, isSelf: true },
            { address: ATTACKER, weight: 1, isSelf: false },
          ],
          operationsRaw: '0200008000000000000000000000000000000000000000000000000000000000',
          operationsByteLength: 32,
          operationsValidLength: true,
          operations: [
            { id: 1, known: true, name: 'TransferContract', label: 'Transfer TRX', capability: 'Send TRX out of the account.', byteIndex: 0, bitIndex: 1 },
            { id: 31, known: true, name: 'TriggerSmartContract', label: 'Trigger Smart Contract', capability: 'Call smart contracts, including TRC20 token transfers.', securityNote: 'Allows moving TRC20 tokens out of the account.', byteIndex: 3, bitIndex: 7 },
          ],
          unknownOperationIds: [],
          notes: ['DEMO data.'],
        },
      ],
      witness: null,
      unexpectedSigners: [
        {
          permissionId: 2,
          permissionName: 'active0',
          signer: ATTACKER,
          reason: 'DEMO: signer differs from the wallet address. Weight 1 of threshold 1.',
        },
      ],
      unexpectedPermissionIds: [],
      thresholdFindings: [],
      permissionChangeFindings: [],
      capabilitySummary: ['DEMO: active0 allows TRX transfers and smart-contract calls, and includes a signer other than the wallet address.'],
      notes: ['DEMO data only. Not live blockchain data.'],
      queriedAt: scannedAt,
    },
    resources: {
      energy: { available: 0, used: 0, limit: 0, totalNetworkLimit: 150000000000 },
      bandwidth: { available: 412, freeAvailable: 412, used: 188, limit: 600, freeLimit: 600 },
      stakedForEnergySun: '0',
      stakedForBandwidthSun: '0',
      delegatedEnergySun: null,
      unfreezeSchedule: [],
      estimates: [
        {
          operation: 'Typical TRX transfer',
          energyRequired: 0,
          bandwidthRequired: 268,
          feasible: true,
          explanation: 'DEMO estimate only.',
        },
        {
          operation: 'USDT TRC20 transfer',
          energyRequired: null,
          bandwidthRequired: null,
          feasible: null,
          explanation: 'DEMO: a live constant-call estimate is required.',
        },
      ],
      queriedAt: scannedAt,
      notes: ['DEMO data only.'],
    },
    sweeper: {
      findings: [
        {
          id: 'rapid-in-out',
          classification: 'High suspicion',
          reason: 'DEMO: 3 outgoing transfers occurred within 120s of a preceding incoming transfer, repeatedly draining the deposited asset to the same destination.',
          supportingTxHashes: transactions.map((t) => t.hash),
          relevantTimestamps: transactions.map((t) => t.timestamp!).filter(Boolean),
          confidence: 'high',
          limitations: ['DEMO finding. Timing correlation does not prove common control.', 'Second-level timestamps do not establish ordering inside the same second.'],
        },
        {
          id: 'repeated-destination',
          classification: 'High suspicion',
          reason: `DEMO: outgoing transfers repeatedly target ${ATTACKER}.`,
          supportingTxHashes: transactions.filter((t) => t.direction === 'outgoing').map((t) => t.hash),
          relevantTimestamps: transactions.filter((t) => t.direction === 'outgoing').map((t) => t.timestamp!).filter(Boolean),
          confidence: 'medium',
          limitations: ['DEMO finding. Destination ownership is not inferred.'],
        },
      ],
      insufficientData: false,
      notes: ['DEMO data only. No live blockchain request was made.'],
      analyzedTransactionCount: transactions.length,
      analyzedTrc20Count: 2,
    },
    risk: {
      score: 83,
      category: 'Critical',
      confidence: 'high',
      indicators: [
        { id: 'rapid-outgoing', title: 'Repeated rapid outgoing transfers after incoming funds (DEMO)', weight: 22, evidence: transactions.map((t) => t.hash), limitations: ['DEMO only.'] },
        { id: 'repeated-destination', title: 'Repeated outgoing destination addresses (DEMO)', weight: 18, evidence: [ATTACKER], limitations: ['DEMO only.'] },
        { id: 'unexpected-signers', title: 'Permission signer other than the scanned address (DEMO)', weight: 25, evidence: [ATTACKER], limitations: ['DEMO only.'] },
        { id: 'sweeper-evidence', title: 'Strong repeated deposit-to-sweep pattern (DEMO)', weight: 25, evidence: transactions.map((t) => t.hash), limitations: ['DEMO only.'] },
      ],
      summary: 'DEMO: multiple indicators are consistent with a compromised wallet. This is synthetic data, not a real assessment.',
      recommendedNextSteps: [
        'DEMO: do not send funds to this wallet.',
        'DEMO: review permissions and prepare a rescue to a new independently controlled wallet.',
      ],
      configuration: {
        rapidOutgoingWeight: 22,
        repeatedDestinationWeight: 18,
        unexpectedSignerWeight: 25,
        permissionChangeWeight: 16,
        unusualFrequencyWeight: 10,
        sweeperEvidenceWeight: 25,
        unusualContractWeight: 8,
        maxScore: 100,
        rapidOutgoingWindowSeconds: 120,
        rapidOutgoingMinCount: 2,
        repeatedDestinationMinCount: 3,
        unusualFrequencyPerHour: 12,
      },
      disclaimer: 'DEMO data. Heuristic score is not proof of compromise.',
    },
    errors: [],
    disclaimer: 'DEMO MODE — this is synthetic data, not live blockchain data. Blockchain state can change after a real scan.',
  };
}

function demoTx(
  hash: string,
  blockNumber: number,
  timestamp: string,
  from: string,
  to: string,
  asset: string,
  amount: string,
  direction: 'incoming' | 'outgoing',
  contractType: string
) {
  return {
    hash,
    blockNumber,
    timestamp,
    timestampMs: Date.parse(timestamp),
    from,
    to,
    asset,
    assetContract: asset === 'USDT' ? 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' : null,
    amount,
    rawAmount: String(Math.round(Number(amount) * 1_000_000)),
    direction,
    status: 'success' as const,
    contractType,
    feeSun: 0,
    resourceNote: 'DEMO data.',
    provenance: 'unavailable' as const,
  };
}

export function getDemoSummary() {
  const scan = getDemoScan('mainnet');
  return {
    address: scan.address,
    network: scan.network,
    riskScore: scan.risk?.score,
    riskCategory: scan.risk?.category,
    note: 'DEMO data only.',
  };
}