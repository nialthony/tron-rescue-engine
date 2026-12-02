/**
 * TRON Active Permission operations bitmap decoder.
 *
 * Source of truth: protocol/core/Tron.proto `Transaction.Contract.ContractType`
 * (tronprotocol/protocol) and the Account Permission Management docs.
 *
 * Encoding: 32 bytes (256 bits), little-endian byte order. Contract type id `n`
 * is bit `(n % 8)` of byte `Math.floor(n / 8)`. Bytes after the highest known
 * contract id must be treated as unknown, never guessed.
 */

export interface ContractTypeEntry {
  id: number;
  name: string;
  label: string;
  /** Human-readable explanation of what this permission can actually do. */
  capability: string;
  securityNote?: string;
}

const CONTRACT_TYPES: ContractTypeEntry[] = [
  { id: 0, name: 'AccountCreateContract', label: 'Create Account', capability: 'Create new accounts on TRON. Can burn TRX for activation.' },
  { id: 1, name: 'TransferContract', label: 'Transfer TRX', capability: 'Send TRX out of the account.' },
  { id: 2, name: 'TransferAssetContract', label: 'Transfer TRC10', capability: 'Send TRC10 tokens out of the account.' },
  { id: 3, name: 'VoteAssetContract', label: 'Vote for TRC10 (unused)', capability: 'Legacy TRC10 voting operation.' },
  { id: 4, name: 'VoteWitnessContract', label: 'Vote', capability: 'Vote for Super Representatives using TRON Power.' },
  { id: 5, name: 'WitnessCreateContract', label: 'Apply to Become an SR Candidate', capability: 'Apply to become a Super Representative candidate.' },
  { id: 6, name: 'AssetIssueContract', label: 'Issue TRC10', capability: 'Issue a new TRC10 token.' },
  { id: 8, name: 'WitnessUpdateContract', label: 'Update SR Info', capability: 'Update Super Representative metadata.' },
  { id: 9, name: 'ParticipateAssetIssueContract', label: 'Participate in TRC10 Issuance', capability: 'Participate in a TRC10 token issuance.' },
  { id: 10, name: 'AccountUpdateContract', label: 'Update Account Name', capability: 'Set or change the account name.' },
  { id: 11, name: 'FreezeBalanceContract', label: 'Stake TRX (1.0)', capability: 'Legacy Stake 1.0 freezing for Bandwidth/Energy.' },
  { id: 12, name: 'UnfreezeBalanceContract', label: 'Unstake TRX (1.0)', capability: 'Legacy Stake 1.0 unfreezing.' },
  { id: 13, name: 'WithdrawBalanceContract', label: 'Claim Voting Rewards', capability: 'Withdraw voting rewards / SR brokerage.' },
  { id: 14, name: 'UnfreezeAssetContract', label: 'Unstake TRC10', capability: 'Unfreeze TRC10 held under Stake 1.0.' },
  { id: 15, name: 'UpdateAssetContract', label: 'Update TRC10 Parameters', capability: 'Modify parameters of an issued TRC10 token.' },
  { id: 16, name: 'ProposalCreateContract', label: 'Create Proposal', capability: 'Create a network governance proposal (SR/committee).' },
  { id: 17, name: 'ProposalApproveContract', label: 'Approve Proposal', capability: 'Approve a network governance proposal.' },
  { id: 18, name: 'ProposalDeleteContract', label: 'Cancel Proposal', capability: 'Cancel a network governance proposal.' },
  { id: 19, name: 'SetAccountIdContract', label: 'Set Account ID', capability: 'Set a unique account id.' },
  { id: 20, name: 'CustomContract', label: 'Custom Contract', capability: 'Legacy custom contract slot; not a normal transfer permission.' },
  { id: 30, name: 'CreateSmartContract', label: 'Create Smart Contract', capability: 'Deploy a new smart contract. Can spend TRX/Energy.' },
  { id: 31, name: 'TriggerSmartContract', label: 'Trigger Smart Contract', capability: 'Call smart contracts, including TRC20 token transfers.', securityNote: 'Allows moving TRC20 tokens out of the account.' },
  { id: 32, name: 'GetContract', label: 'Get Contract', capability: 'Query contract metadata from the node.' },
  { id: 33, name: 'UpdateSettingContract', label: 'Update Contract Parameters', capability: 'Change consume_user_resource_percent of a deployed contract.' },
  { id: 41, name: 'ExchangeCreateContract', label: 'Create Bancor Exchange', capability: 'Create a Bancor exchange pair.' },
  { id: 42, name: 'ExchangeInjectContract', label: 'Inject Assets into Bancor Exchange', capability: 'Inject assets into a Bancor exchange.' },
  { id: 43, name: 'ExchangeWithdrawContract', label: 'Withdraw Assets from Bancor Exchange', capability: 'Withdraw assets from a Bancor exchange.' },
  { id: 44, name: 'ExchangeTransactionContract', label: 'Execute Bancor Transaction', capability: 'Trade against a Bancor exchange.' },
  { id: 45, name: 'UpdateEnergyLimitContract', label: 'Update Contract Energy Limit', capability: 'Update origin_energy_limit of a deployed contract.' },
  { id: 46, name: 'AccountPermissionUpdateContract', label: 'Update Account Permissions', capability: 'Replace the complete owner/witness/active permission structure.', securityNote: 'Equivalent to ownership: a signer or coalition meeting the threshold can change permissions.' },
  { id: 48, name: 'ClearABIContract', label: 'Clear Contract ABI', capability: 'Clear the ABI of a deployed contract.' },
  { id: 49, name: 'UpdateBrokerageContract', label: 'Update SR Commission Ratio', capability: 'Change SR brokerage ratio.' },
  { id: 51, name: 'ShieldedTransferContract', label: 'Shielded Transfer', capability: 'Shielded (privacy) transfer.' },
  { id: 52, name: 'MarketSellAssetContract', label: 'Market Sell Asset', capability: 'Place a TRC10 market order.' },
  { id: 53, name: 'MarketCancelOrderContract', label: 'Market Cancel Order', capability: 'Cancel a TRC10 market order.' },
  { id: 54, name: 'FreezeBalanceV2Contract', label: 'Stake TRX (2.0)', capability: 'Stake TRX for Bandwidth or Energy (Stake 2.0).' },
  { id: 55, name: 'UnfreezeBalanceV2Contract', label: 'Unstake TRX (2.0)', capability: 'Unstake TRX (Stake 2.0). Starts the unbonding period.' },
  { id: 56, name: 'WithdrawExpireUnfreezeContract', label: 'Withdraw Unstaked TRX', capability: 'Withdraw TRX after the Stake 2.0 unbonding period.' },
  { id: 57, name: 'DelegateResourceContract', label: 'Delegate Resources', capability: 'Delegate Bandwidth/Energy to another account.', securityNote: 'Can move resource rights and associated TRX value to other accounts.' },
  { id: 58, name: 'UnDelegateResourceContract', label: 'Reclaim Resources', capability: 'Reclaim delegated Bandwidth/Energy.' },
  { id: 59, name: 'CancelAllUnfreezeV2Contract', label: 'Cancel Unstake', capability: 'Cancel pending Stake 2.0 unstake operations.' },
];

export const CONTRACT_TYPE_BY_ID = new Map(CONTRACT_TYPES.map((c) => [c.id, c]));
export const KNOWN_CONTRACT_IDS = new Set(CONTRACT_TYPES.map((c) => c.id));
export const MAX_KNOWN_CONTRACT_ID = Math.max(...CONTRACT_TYPES.map((c) => c.id));

export interface DecodedOperation {
  id: number;
  known: boolean;
  name: string;
  label: string;
  capability: string;
  securityNote?: string;
  /** Bit position, always provided for unknown/raw bits too. */
  byteIndex: number;
  bitIndex: number;
}

export interface OperationsDecodeResult {
  rawHex: string;
  validLength: boolean;
  byteLength: number;
  operations: DecodedOperation[];
  unknownOperationIds: number[];
  /** True if any byte beyond the highest known contract id is non-zero. */
  hasUnknownBits: boolean;
  /** True if any non-zero bits exist past byte 31 (malformed/trailing data). */
  hasBitsBeyondProtocolRange: boolean;
  notes: string[];
}

/**
 * Decode a hex operations bitmap. Never guesses: unknown bits are surfaced raw.
 */
export function decodeOperations(operationsHex: string | undefined | null): OperationsDecodeResult {
  const notes: string[] = [];
  const raw = (operationsHex ?? '').toLowerCase().replace(/^0x/, '');

  if (!raw) {
    return {
      rawHex: '',
      validLength: false,
      byteLength: 0,
      operations: [],
      unknownOperationIds: [],
      hasUnknownBits: false,
      hasBitsBeyondProtocolRange: false,
      notes: ['No operations bitmap present. A default Active permission may be created by the network.'],
    };
  }

  if (!/^[0-9a-f]*$/.test(raw) || raw.length % 2 !== 0) {
    return {
      rawHex: raw,
      validLength: false,
      byteLength: Math.floor(raw.length / 2),
      operations: [],
      unknownOperationIds: [],
      hasUnknownBits: true,
      hasBitsBeyondProtocolRange: false,
      notes: ['Operations value is not valid even-length hexadecimal. Raw value preserved; bits were not interpreted.'],
    };
  }

  const bytes = Buffer.from(raw, 'hex');
  const operations: DecodedOperation[] = [];
  const unknownOperationIds: number[] = [];
  let hasBitsBeyondProtocolRange = false;

  for (let byteIndex = 0; byteIndex < bytes.length; byteIndex++) {
    const byte = bytes[byteIndex];
    for (let bitIndex = 0; bitIndex < 8; bitIndex++) {
      if ((byte & (1 << bitIndex)) === 0) continue;
      const id = byteIndex * 8 + bitIndex;
      if (byteIndex >= 32) {
        hasBitsBeyondProtocolRange = true;
        unknownOperationIds.push(id);
        operations.push({
          id,
          known: false,
          name: `UnknownContractType(${id})`,
          label: `Unknown operation id ${id}`,
          capability: 'This bit lies outside the 32-byte protocol-defined bitmap. It is displayed raw and is not interpreted.',
          byteIndex,
          bitIndex,
        });
        continue;
      }
      const entry = CONTRACT_TYPE_BY_ID.get(id);
      if (entry) {
        operations.push({ id, known: true, name: entry.name, label: entry.label, capability: entry.capability, securityNote: entry.securityNote, byteIndex, bitIndex });
      } else {
        unknownOperationIds.push(id);
        operations.push({
          id,
          known: false,
          name: `UnknownContractType(${id})`,
          label: `Unknown operation id ${id}`,
          capability: 'No contract type is assigned to this id in the published Tron.proto enum. It may be an unused gap or a future protocol type. Raw value is shown; meaning is not guessed.',
          byteIndex,
          bitIndex,
        });
      }
    }
  }

  const hasUnknownBits = unknownOperationIds.length > 0;
  if (bytes.length !== 32) {
    notes.push(`Operations bitmap is ${bytes.length} bytes; the protocol defines 32 bytes. Set bits were decoded; missing bytes are treated as zero only for display, not as a protocol guarantee.`);
  }
  if (hasUnknownBits) {
    notes.push('One or more set bits do not map to a known contract type id. They are reported as unknown rather than guessed.');
  }
  if (hasBitsBeyondProtocolRange) {
    notes.push('Bits beyond byte 31 are outside the protocol-defined 256-bit range and may indicate malformed data.');
  }

  return {
    rawHex: raw,
    validLength: bytes.length === 32,
    byteLength: bytes.length,
    operations,
    unknownOperationIds,
    hasUnknownBits,
    hasBitsBeyondProtocolRange,
    notes,
  };
}