export type NetworkId = 'mainnet' | 'nile' | 'shasta';

export interface TokenBalance {
  contractAddress: string;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  rawBalance: string;
  formattedBalance: string;
  isOfficialUsdt: boolean;
  verified: boolean;
  verificationNotes: string[];
}

export interface NormalizedTransaction {
  hash: string;
  blockNumber: number | null;
  timestamp: string | null;
  timestampMs: number | null;
  from: string;
  to: string;
  asset: string;
  assetContract: string | null;
  amount: string;
  rawAmount: string;
  direction: 'incoming' | 'outgoing' | 'self' | 'unknown';
  status: 'success' | 'failed' | 'unknown';
  contractType: string;
  feeSun: number | null;
  resourceNote: string;
  provenance: string;
}

export interface SweeperFinding {
  id: string;
  classification: 'Low suspicion' | 'Medium suspicion' | 'High suspicion' | 'Insufficient data';
  reason: string;
  supportingTxHashes: string[];
  relevantTimestamps: string[];
  confidence: 'low' | 'medium' | 'high';
  limitations: string[];
}

export interface PermissionView {
  id: number;
  name: string;
  type: string;
  threshold: number;
  totalSignerWeight: number;
  signers: Array<{ address: string; weight: number; isSelf: boolean }>;
}

export interface ActivePermissionView extends PermissionView {
  operationsRaw: string;
  operationsByteLength: number;
  operationsValidLength: boolean;
  operations: Array<{
    id: number;
    known: boolean;
    name: string;
    label: string;
    capability: string;
    securityNote?: string;
    byteIndex: number;
    bitIndex: number;
  }>;
  unknownOperationIds: number[];
  notes: string[];
}

export interface PermissionAnalysis {
  address: string;
  owner: PermissionView | null;
  actives: ActivePermissionView[];
  witness: PermissionView | null;
  unexpectedSigners: Array<{ permissionId: number; permissionName: string; signer: string; reason: string }>;
  unexpectedPermissionIds: Array<{ id: number; reason: string }>;
  thresholdFindings: string[];
  permissionChangeFindings: SweeperFinding[];
  capabilitySummary: string[];
  notes: string[];
  queriedAt: string;
}

export interface ResourceAnalysis {
  energy: { available: number | null; used: number | null; limit: number | null; totalNetworkLimit: number | null };
  bandwidth: { available: number | null; freeAvailable: number | null; used: number | null; limit: number | null; freeLimit: number | null };
  stakedForEnergySun: string;
  stakedForBandwidthSun: string;
  delegatedEnergySun: string | null;
  unfreezeSchedule: Array<{ type: string; amountSun: string; expireTime: string | null }>;
  estimates: Array<{ operation: string; energyRequired: number | null; bandwidthRequired: number | null; feasible: boolean | null; explanation: string }>;
  queriedAt: string;
  notes: string[];
}

export interface RiskAssessment {
  score: number;
  category: 'Low' | 'Guarded' | 'Elevated' | 'High' | 'Critical';
  confidence: 'low' | 'medium' | 'high';
  indicators: Array<{ id: string; title: string; weight: number; evidence: string[]; limitations: string[] }>;
  summary: string;
  recommendedNextSteps: string[];
  disclaimer: string;
}

export interface ScanResult {
  scanId: string;
  address: string;
  network: string;
  scannedAt: string;
  overview: {
    address: string;
    network: string;
    networkLabel: string;
    accountActivated: boolean;
    activationNote: string;
    createTime: string | null;
    lastOperationTime: string | null;
    trxBalanceSun: string;
    trxBalanceTrx: string;
    usdtBalance: TokenBalance | null;
    trc20Balances: TokenBalance[];
    totalIncomingTransactions: number | null;
    totalOutgoingTransactions: number | null;
    lastTransactionTimestamp: string | null;
    dataSources: Array<{ name: string; provenance: string; queriedAt: string; endpoint?: string; note?: string }>;
  } | null;
  balances: { trxSun: string; trxTrx: string; usdt: TokenBalance | null; trc20: TokenBalance[] } | null;
  transactions: NormalizedTransaction[];
  transactionMeta: { totalIncoming: number | null; totalOutgoing: number | null; lastTransactionTimestamp: string | null; note: string };
  permissions: PermissionAnalysis | null;
  resources: ResourceAnalysis | null;
  sweeper: { findings: SweeperFinding[]; insufficientData: boolean; notes: string[]; analyzedTransactionCount: number; analyzedTrc20Count: number } | null;
  risk: RiskAssessment | null;
  errors: Array<{ section: string; message: string; retryable: boolean; endpoint?: string }>;
  disclaimer: string;
}

export interface PreflightResult {
  ok: boolean;
  checks: Array<{ id: string; label: string; status: 'pass' | 'warn' | 'fail' | 'unverified'; detail: string }>;
  warnings: string[];
  blockingReasons: string[];
  currentBalance: string | null;
  recentOutgoingCount: number;
  permissionSummary: string[];
  simulated: boolean;
  simulationNote: string;
  estimatedEnergy: number | null;
  estimatedBandwidth: number | null;
  estimatedTrxBurnSun: string | null;
  queriedAt: string;
}

export interface PreparedProposal {
  proposalId: string;
  network: string;
  from: string;
  to: string;
  asset: string;
  amount: string;
  amountRaw: string;
  contractAddress: string | null;
  unsignedTransaction: unknown;
  estimatedEnergy: number | null;
  estimatedBandwidth: number | null;
  estimatedNetworkCostSun: string | null;
  expiration: string | null;
  warnings: string[];
  createdAt: string;
}

export interface MonitorResult {
  txid: string;
  status: 'pending' | 'confirmed' | 'failed' | 'not-found' | 'unknown';
  blockNumber: number | null;
  confirmationsNote: string;
  actualFeeSun: number | null;
  energyUsed: number | null;
  bandwidthUsed: number | null;
  destinationBalance: string | null;
  queriedAt: string;
  warnings: string[];
}