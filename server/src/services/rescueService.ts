import { randomUUID } from 'node:crypto';
import { getNetwork, USDT_MAINNET_CONTRACT } from '../config/index.js';
import { tronClient, Trc20Metadata } from '../tron/client.js';
import { isValidTronAddress, isValidTronAddressStrict } from '../utils/tronAddress.js';
import { formatTokenAmount, parseTokenAmountToRaw, sunToTrx, isoFromMillis } from '../utils/format.js';
import { getBalances } from './walletService.js';
import { analyzeResources } from './resourceService.js';
import { inspectPermissions } from './permissionService.js';
import { fetchTransactions } from './transactionService.js';
import { getRepository } from '../db/index.js';
import { AuditRecord } from '../db/index.js';

export const RESCUE_WARNING =
  'WARNING: This wallet may be controlled by an unauthorized party. If another person has access to the same private key, they may submit competing transactions. Resource sponsorship and transaction preparation do not guarantee asset recovery. Review the destination, transaction, and security risks before proceeding.';

export const RESCUE_DISCLAIMER =
  'A compromised private key cannot be made safe by changing this application. A new independently controlled wallet is preferable as the destination. Do not send additional TRX to a wallet that is automatically swept without understanding the risk. The application cannot guarantee transaction ordering, priority, or successful rescue.';

export type RescueAsset = 'TRX' | 'USDT';

export interface EstimateRequest {
  network: string;
  from: string;
  to: string;
  asset: RescueAsset;
  amount: string;
  sponsorAddress?: string;
  energyToDelegate?: number;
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
  asset: RescueAsset;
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
  /** Explicitly not persisted after response unless audit metadata is stored. */
  persistence: 'not-persisted';
}

export interface AuditEntryInput {
  action: string;
  sourceAddress?: string | null;
  destinationAddress?: string | null;
  network?: string | null;
  asset?: string | null;
  proposalId?: string | null;
  status?: string | null;
  txHash?: string | null;
  details?: Record<string, unknown>;
}

/**
 * Audit log is deliberately restricted to non-sensitive metadata. The function
 * strips any field whose name suggests keys, seeds, or signing material.
 */
export function appendAudit(input: AuditEntryInput): AuditEntryInput {
  const safeDetails: Record<string, unknown> = {};
  const blocked = /(private|secret|seed|mnemonic|passphrase|password|signature|signed|key)/i;
  for (const [key, value] of Object.entries(input.details ?? {})) {
    if (blocked.test(key)) continue;
    safeDetails[key] = value;
  }
  const entry: AuditRecord = {
    id: randomUUID(),
    created_at: new Date().toISOString(),
    action: input.action,
    source_address: input.sourceAddress ?? null,
    destination_address: input.destinationAddress ?? null,
    network: input.network ?? null,
    asset: input.asset ?? null,
    proposal_id: input.proposalId ?? null,
    status: input.status ?? null,
    tx_hash: input.txHash ?? null,
    details_json: JSON.stringify(safeDetails),
  };
  try {
    getRepository().appendAudit(entry);
  } catch {
    // Auditing must never leak secrets or crash the response path.
  }
  return { ...input, details: safeDetails };
}

export function listAudit(limit = 200): AuditRecord[] {
  return getRepository().listAudit(Math.min(Math.max(limit, 1), 1000));
}

export function validateRescueParties(network: string, from: string, to: string): string[] {
  const errors: string[] = [];
  getNetwork(network);
  if (!isValidTronAddressStrict(from)) errors.push('Source address is not a valid TRON Base58Check address.');
  if (!isValidTronAddressStrict(to)) errors.push('Destination address is not a valid TRON Base58Check address.');
  if (isValidTronAddress(from) && isValidTronAddress(to) && from === to) {
    errors.push('Destination address must not be identical to the source address.');
  }
  return errors;
}

export async function estimateRescue(req: EstimateRequest): Promise<{
  asset: RescueAsset;
  contractAddress: string | null;
  tokenMetadata: Trc20Metadata | null;
  amountRaw: string;
  amountFormatted: string;
  estimatedEnergy: number | null;
  estimatedBandwidth: number | null;
  energyAvailable: number | null;
  bandwidthAvailable: number | null;
  energyDeficit: number | null;
  potentialTrxBurnSun: string | null;
  energyPriceSun: number | null;
  notes: string[];
}> {
  const net = getNetwork(req.network);
  const partyErrors = validateRescueParties(req.network, req.from, req.to);
  if (partyErrors.length) throw new Error(partyErrors.join(' '));

  const resources = await analyzeResources(req.from, req.network);
  const notes: string[] = [];

  if (req.asset === 'TRX') {
    const amountSun = parseTrxToSun(req.amount);
    const bandwidth = 268;
    const bandwidthAvailable = resources.bandwidth.available;
    const deficit = bandwidthAvailable === null ? null : Math.max(0, bandwidth - bandwidthAvailable);
    let burn: string | null = null;
    try {
      const params = await tronClient.getChainParameters(net);
      const price = params.getTransactionFee ?? null;
      if (price !== null && deficit !== null) burn = String(BigInt(deficit) * BigInt(price));
      if (price !== null) notes.push(`Bandwidth burn price: ${price} SUN/byte (chain parameter).`);
    } catch {
      notes.push('Chain parameters unavailable; TRX burn could not be priced.');
    }
    return {
      asset: 'TRX',
      contractAddress: null,
      tokenMetadata: null,
      amountRaw: amountSun.toString(),
      amountFormatted: req.amount,
      estimatedEnergy: 0,
      estimatedBandwidth: bandwidth,
      energyAvailable: resources.energy.available,
      bandwidthAvailable,
      energyDeficit: 0,
      potentialTrxBurnSun: burn,
      energyPriceSun: null,
      notes: [
        'TRX transfers do not consume Energy. Bandwidth is approximately the serialized transaction size and can vary.',
        ...notes,
      ],
    };
  }

  // USDT TRC20 — only the official Mainnet contract is supported.
  if (!net.usdtContract) {
    throw new Error(`USDT rescue is only configured for Mainnet. ${net.label} has no verified official USDT contract in this application.`);
  }
  const metadata = await tronClient.getTrc20Metadata(net.usdtContract, net);
  if (metadata.decimals === null) {
    throw new Error('USDT decimals could not be verified from the official contract. Rescue preparation is stopped rather than guessing.');
  }
  const amountRaw = parseTokenAmountToRaw(req.amount, metadata.decimals);
  const balance = await tronClient.getTrc20Balance(net.usdtContract, req.from, net);
  if (!balance) throw new Error('USDT balance could not be retrieved for the source wallet.');
  if (BigInt(balance.raw) < amountRaw) {
    throw new Error(`Requested USDT amount exceeds available balance (${formatTokenAmount(balance.raw, metadata.decimals)} USDT).`);
  }

  const estimate = await tronClient.triggerTransferEstimate(net, {
    ownerAddress: req.from,
    contractAddress: net.usdtContract,
    toAddress: req.to,
    amountRaw: amountRaw.toString(),
  });
  if (!estimate.result) {
    throw new Error(`USDT transfer simulation failed: ${estimate.message ?? 'constant call did not return success'}. Do not assume the transfer will succeed.`);
  }

  const energyUsed = estimate.energyUsed || null;
  const energyAvailable = resources.energy.available;
  const energyDeficit = energyUsed !== null && energyAvailable !== null ? Math.max(0, energyUsed - energyAvailable) : null;

  let energyPriceSun: number | null = null;
  try {
    const params = await tronClient.getChainParameters(net);
    energyPriceSun = params.getEnergyFee ?? null;
  } catch {
    notes.push('Chain parameters unavailable; Energy burn pricing could not be retrieved.');
  }

  const potentialBurn = energyDeficit !== null && energyPriceSun !== null ? String(BigInt(energyDeficit) * BigInt(energyPriceSun)) : null;

  return {
    asset: 'USDT',
    contractAddress: net.usdtContract,
    tokenMetadata: metadata,
    amountRaw: amountRaw.toString(),
    amountFormatted: formatTokenAmount(amountRaw.toString(), metadata.decimals),
    estimatedEnergy: energyUsed,
    estimatedBandwidth: null,
    energyAvailable,
    bandwidthAvailable: resources.bandwidth.available,
    energyDeficit,
    potentialTrxBurnSun: potentialBurn,
    energyPriceSun,
    notes: [
      'Energy estimate comes from a live triggerconstantcontract simulation for these exact parameters. It is not a guarantee: account state, contract execution, and network conditions can change before inclusion.',
      'Bandwidth for TRC20 calls is paid from staked/free Bandwidth or TRX burn; the exact serialized size is determined when the transaction is built.',
      ...notes,
    ],
  };
}

export async function preflightRescue(req: EstimateRequest): Promise<PreflightResult> {
  const net = getNetwork(req.network);
  const queriedAt = new Date().toISOString();
  const checks: PreflightResult['checks'] = [];
  const warnings: string[] = [RESCUE_WARNING, RESCUE_DISCLAIMER];
  const blockingReasons: string[] = [];

  const partyErrors = validateRescueParties(req.network, req.from, req.to);
  if (partyErrors.length) {
    for (const e of partyErrors) {
      checks.push({ id: 'addresses', label: 'Address validation', status: 'fail', detail: e });
      blockingReasons.push(e);
    }
    return {
      ok: false,
      checks,
      warnings,
      blockingReasons,
      currentBalance: null,
      recentOutgoingCount: 0,
      permissionSummary: [],
      simulated: false,
      simulationNote: 'Preflight stopped at address validation.',
      estimatedEnergy: null,
      estimatedBandwidth: null,
      estimatedTrxBurnSun: null,
      queriedAt,
    };
  }

  checks.push({ id: 'addresses', label: 'Address validation', status: 'pass', detail: 'Source and destination are valid TRON addresses and are not identical.' });
  checks.push({ id: 'network', label: 'Network compatibility', status: 'pass', detail: `${net.label} selected; both addresses use the TRON Base58Check format (network-independent encoding).` });

  let currentBalance: string | null = null;
  try {
    const balances = await getBalances(req.from, req.network);
    if (req.asset === 'TRX') {
      currentBalance = balances.trxTrx;
      const required = parseTrxToSun(req.amount);
      const available = BigInt(balances.trxSun);
      if (available < required) {
        checks.push({ id: 'balance', label: 'Current balance', status: 'fail', detail: `Balance ${balances.trxTrx} TRX is below requested ${req.amount} TRX.` });
        blockingReasons.push('Insufficient TRX balance.');
      } else {
        checks.push({ id: 'balance', label: 'Current balance', status: 'pass', detail: `Balance ${balances.trxTrx} TRX covers the requested amount. Fees/burn may require additional TRX.` });
      }
    } else {
      const token = balances.usdt;
      currentBalance = token?.formattedBalance ?? null;
      if (!token) {
        checks.push({ id: 'balance', label: 'Current USDT balance', status: 'fail', detail: 'USDT balance could not be retrieved.' });
        blockingReasons.push('USDT balance unverified.');
      } else if (token.decimals === null) {
        checks.push({ id: 'balance', label: 'Current USDT balance', status: 'fail', detail: 'USDT decimals unverified.' });
        blockingReasons.push('USDT decimals unverified.');
      } else {
        const required = parseTokenAmountToRaw(req.amount, token.decimals);
        if (BigInt(token.rawBalance) < required) {
          checks.push({ id: 'balance', label: 'Current USDT balance', status: 'fail', detail: `Balance ${token.formattedBalance} USDT is below requested ${req.amount} USDT.` });
          blockingReasons.push('Insufficient USDT balance.');
        } else {
          checks.push({ id: 'balance', label: 'Current USDT balance', status: 'pass', detail: `Balance ${token.formattedBalance} USDT covers the requested amount.` });
        }
      }
    }
  } catch (err) {
    checks.push({ id: 'balance', label: 'Current balance', status: 'unverified', detail: err instanceof Error ? err.message : 'Balance retrieval failed.' });
    blockingReasons.push('Balance could not be verified.');
  }

  let permissionSummary: string[] = [];
  try {
    const permissions = await inspectPermissions(req.from, req.network, []);
    permissionSummary = permissions.capabilitySummary;
    checks.push({
      id: 'permissions',
      label: 'Permission status',
      status: permissions.unexpectedSigners.length ? 'warn' : 'pass',
      detail:
        permissions.unexpectedSigners.length > 0
          ? `${permissions.unexpectedSigners.length} signer(s) differ from the source address. Review before proceeding.`
          : 'No unexpected signer was detected in the current permission structure.',
    });
  } catch (err) {
    checks.push({ id: 'permissions', label: 'Permission status', status: 'unverified', detail: err instanceof Error ? err.message : 'Permission retrieval failed.' });
    blockingReasons.push('Permissions could not be verified.');
  }

  let recentOutgoingCount = 0;
  try {
    const history = await fetchTransactions(req.from, req.network, 50);
    recentOutgoingCount = history.transactions.filter((t) => t.direction === 'outgoing').length;
    checks.push({
      id: 'recent-outgoing',
      label: 'Recent outgoing transactions',
      status: recentOutgoingCount > 0 ? 'warn' : 'pass',
      detail:
        recentOutgoingCount > 0
          ? `${recentOutgoingCount} outgoing transaction(s) in the retrieved window. If these were not authorized, the wallet may already be compromised.`
          : 'No outgoing transactions in the retrieved indexed window.',
    });
    if (recentOutgoingCount > 0) {
      warnings.push('Recent outgoing activity exists. Review it before sending a rescue transaction. The application will not automatically retry transfers.');
    }
  } catch (err) {
    checks.push({ id: 'recent-outgoing', label: 'Recent outgoing transactions', status: 'unverified', detail: err instanceof Error ? err.message : 'History retrieval failed.' });
  }

  let estimatedEnergy: number | null = null;
  let estimatedBandwidth: number | null = null;
  let estimatedTrxBurnSun: string | null = null;
  let simulated = false;
  let simulationNote = 'No simulation was performed.';
  try {
    const estimate = await estimateRescue(req);
    estimatedEnergy = estimate.estimatedEnergy;
    estimatedBandwidth = estimate.estimatedBandwidth;
    estimatedTrxBurnSun = estimate.potentialTrxBurnSun;
    simulated = req.asset === 'USDT';
    simulationNote =
      req.asset === 'USDT'
        ? 'A constant-call simulation returned success for the exact transfer parameters. This does not guarantee on-chain execution.'
        : 'TRX transfer parameters were validated locally and against current balance/resource state. No smart-contract simulation applies.';
    checks.push({
      id: 'simulation',
      label: 'Simulation / estimation',
      status: 'pass',
      detail: simulationNote,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Estimation failed.';
    checks.push({ id: 'simulation', label: 'Simulation / estimation', status: 'fail', detail: message });
    blockingReasons.push(message);
    simulationNote = message;
  }

  const ok = blockingReasons.length === 0;
  return {
    ok,
    checks,
    warnings,
    blockingReasons,
    currentBalance,
    recentOutgoingCount,
    permissionSummary,
    simulated,
    simulationNote,
    estimatedEnergy,
    estimatedBandwidth,
    estimatedTrxBurnSun,
    queriedAt,
  };
}

/**
 * Build an UNSIGNED transaction proposal. This function never accepts private
 * keys and never broadcasts. Signing must happen in an external wallet.
 */
export async function prepareRescueTransaction(req: EstimateRequest): Promise<PreparedProposal> {
  const net = getNetwork(req.network);
  const preflight = await preflightRescue(req);
  if (!preflight.ok) {
    throw new Error(`Preflight failed: ${preflight.blockingReasons.join(' ')}`);
  }

  const proposalId = randomUUID();
  const createdAt = new Date().toISOString();
  let unsignedTransaction: unknown;
  let amountRaw: string;
  let contractAddress: string | null = null;
  let expiration: string | null = null;

  if (req.asset === 'TRX') {
    amountRaw = parseTrxToSun(req.amount).toString();
    unsignedTransaction = await tronClient.createUnsignedTrxTransfer(net, {
      from: req.from,
      to: req.to,
      amountSun: Number(amountRaw),
    });
    const raw = unsignedTransaction as { raw_data?: { expiration?: number }; txID?: string };
    expiration = isoFromMillis(raw?.raw_data?.expiration);
  } else {
    if (!net.usdtContract) throw new Error('USDT is only configured for Mainnet.');
    const metadata = await tronClient.getTrc20Metadata(net.usdtContract, net);
    if (metadata.decimals === null) throw new Error('USDT decimals unverified; cannot prepare transaction.');
    amountRaw = parseTokenAmountToRaw(req.amount, metadata.decimals).toString();
    contractAddress = net.usdtContract;
    const feeLimitSun = 1_000_000_000; // 1,000 TRX ceiling; shown to user, not a charge.
    const built = await tronClient.createUnsignedTrc20Transfer(net, {
      from: req.from,
      contractAddress: net.usdtContract,
      to: req.to,
      amountRaw,
      feeLimitSun,
    });
    if (!built.result || !built.transaction) {
      throw new Error(`Node could not build the TRC20 transaction: ${built.message ?? 'unknown error'}`);
    }
    unsignedTransaction = built.transaction;
    const raw = built.transaction as { raw_data?: { expiration?: number } };
    expiration = isoFromMillis(raw?.raw_data?.expiration);
  }

  appendAudit({
    action: 'rescue.prepare',
    sourceAddress: req.from,
    destinationAddress: req.to,
    network: req.network,
    asset: req.asset,
    proposalId,
    status: 'unsigned-proposal-created',
    details: { amount: req.amount, estimatedEnergy: preflight.estimatedEnergy, estimatedBandwidth: preflight.estimatedBandwidth },
  });

  return {
    proposalId,
    network: req.network,
    from: req.from,
    to: req.to,
    asset: req.asset,
    amount: req.amount,
    amountRaw,
    contractAddress,
    unsignedTransaction,
    estimatedEnergy: preflight.estimatedEnergy,
    estimatedBandwidth: preflight.estimatedBandwidth,
    estimatedNetworkCostSun: preflight.estimatedTrxBurnSun,
    expiration,
    warnings: [
      RESCUE_WARNING,
      'This is an unsigned proposal. Review the complete transaction and sign only in an external wallet you control. Submission is a separate explicit action.',
    ],
    createdAt,
    persistence: 'not-persisted',
  };
}

export async function prepareEnergyDelegation(req: {
  network: string;
  sponsorAddress: string;
  receiverAddress: string;
  amountTrx: string;
  resource: 'ENERGY' | 'BANDWIDTH';
  lock: boolean;
}): Promise<{ proposalId: string; unsignedTransaction: unknown; warnings: string[]; createdAt: string }> {
  const net = getNetwork(req.network);
  const errors: string[] = [];
  if (!isValidTronAddress(req.sponsorAddress)) errors.push('Sponsor address is invalid.');
  if (!isValidTronAddress(req.receiverAddress)) errors.push('Receiver address is invalid.');
  if (req.sponsorAddress === req.receiverAddress) errors.push('Sponsor and receiver must differ.');
  const amountSun = parseTrxToSun(req.amountTrx);
  if (amountSun <= 0n) errors.push('Delegation amount must be greater than zero.');
  if (errors.length) throw new Error(errors.join(' '));

  const unsigned = await tronClient.createUnsignedDelegateResource(net, {
    from: req.sponsorAddress,
    receiver: req.receiverAddress,
    amountSun: Number(amountSun),
    resource: req.resource,
    lock: req.lock,
  });

  const proposalId = randomUUID();
  const createdAt = new Date().toISOString();
  appendAudit({
    action: 'rescue.energy-delegation.prepare',
    sourceAddress: req.sponsorAddress,
    destinationAddress: req.receiverAddress,
    network: req.network,
    asset: req.resource,
    proposalId,
    status: 'unsigned-proposal-created',
    details: { amountTrx: req.amountTrx, lock: req.lock },
  });

  return {
    proposalId,
    unsignedTransaction: unsigned,
    warnings: [
      'Energy delegation is not a guarantee that a rescue transaction will succeed.',
      'A compromised private key may allow an attacker to submit another transaction.',
      'If the sponsoring wallet is not independently controlled, do not proceed.',
      'This proposal is unsigned and must be reviewed and signed externally. Delegation is not automatic.',
    ],
    createdAt,
  };
}

export interface SubmissionRequest {
  network: string;
  signedTransaction: Record<string, unknown>;
  confirmed: boolean;
  disclosureAccepted: boolean;
  proposalId?: string;
  /** txID of the exact unsigned proposal the user reviewed. */
  expectedTxId: string;
}

/**
 * Explicit, user-controlled submission. Never called automatically. The caller
 * must pass both `confirmed` and `disclosureAccepted`.
 */
export async function submitSignedTransaction(req: SubmissionRequest): Promise<unknown> {
  const net = getNetwork(req.network);
  if (!req.confirmed || !req.disclosureAccepted) {
    throw new Error('Submission requires explicit confirmation and acceptance of the disclosure.');
  }
  if (!req.signedTransaction || typeof req.signedTransaction !== 'object') {
    throw new Error('A signed transaction object is required. Private keys are never accepted.');
  }
  const signature = (req.signedTransaction as { signature?: unknown }).signature;
  if (!Array.isArray(signature) || signature.length === 0) {
    throw new Error('The provided transaction has no signature. Sign it in an external wallet first.');
  }
  if (!('txID' in req.signedTransaction) && !('raw_data' in req.signedTransaction)) {
    throw new Error('The signed transaction is missing txID/raw_data and cannot be submitted safely.');
  }
  const signedTxId = typeof (req.signedTransaction as { txID?: string }).txID === 'string' ? (req.signedTransaction as { txID: string }).txID : null;
  if (!signedTxId) {
    throw new Error('The signed transaction is missing txID and cannot be matched to the reviewed proposal.');
  }
  if (!/^[0-9a-fA-F]{64}$/.test(req.expectedTxId)) {
    throw new Error('The reviewed proposal txID is missing or malformed. Rebuild the proposal and review it again.');
  }
  if (signedTxId.toLowerCase() !== req.expectedTxId.toLowerCase()) {
    throw new Error('The signed transaction txID does not match the reviewed proposal. Submission is blocked to prevent signing a different transaction.');
  }

  const result = (await tronClient.broadcastSignedTransaction(net, req.signedTransaction)) as Record<string, unknown>;
  const txid = typeof result.txid === 'string' ? result.txid : typeof (req.signedTransaction as { txID?: string }).txID === 'string' ? (req.signedTransaction as { txID: string }).txID : null;
  const success = result.result === true || result.code === 'SUCCESS';
  appendAudit({
    action: 'rescue.submit',
    network: req.network,
    proposalId: req.proposalId ?? null,
    status: success ? 'submitted' : 'submission-rejected',
    txHash: txid,
    details: { code: result.code ?? null, message: typeof result.message === 'string' ? safeMaybeHex(result.message) : null },
  });
  return result;
}

export async function monitorTransaction(network: string, txid: string, proposalId?: string): Promise<{
  txid: string;
  status: 'pending' | 'confirmed' | 'failed' | 'not-found' | 'unknown';
  blockNumber: number | null;
  confirmationsNote: string;
  actualFeeSun: number | null;
  energyUsed: number | null;
  bandwidthUsed: number | null;
  destinationBalance: string | null;
  raw: { transaction?: unknown; info?: unknown };
  queriedAt: string;
  warnings: string[];
}> {
  const net = getNetwork(network);
  const queriedAt = new Date().toISOString();
  if (!/^[0-9a-fA-F]{64}$/.test(txid)) throw new Error('Transaction hash must be 64 hexadecimal characters.');

  const [txRes, infoRes] = await Promise.allSettled([
    tronClient.getTransactionById(net, txid),
    tronClient.getTransactionInfoById(net, txid),
  ]);

  const tx = txRes.status === 'fulfilled' ? (txRes.value as Record<string, unknown>) : null;
  const info = infoRes.status === 'fulfilled' ? (infoRes.value as Record<string, unknown>) : null;
  const warnings: string[] = ['An API timeout or missing indexer record is not proof that a transaction failed.'];

  if (!tx || Object.keys(tx).length === 0) {
    return {
      txid,
      status: 'not-found',
      blockNumber: null,
      confirmationsNote: 'The node returned no transaction for this hash. It may not have been broadcast, may still be propagating, or the node may be unavailable.',
      actualFeeSun: null,
      energyUsed: null,
      bandwidthUsed: null,
      destinationBalance: null,
      raw: { transaction: tx ?? undefined, info: info ?? undefined },
      queriedAt,
      warnings,
    };
  }

  const ret = Array.isArray(tx.ret) ? (tx.ret as Array<Record<string, unknown>>) : [];
  const contractRet = typeof ret[0]?.contractRet === 'string' ? (ret[0].contractRet as string) : null;
  const blockNumber = typeof tx.blockNumber === 'number' ? tx.blockNumber : typeof info?.blockNumber === 'number' ? (info.blockNumber as number) : null;
  const confirmed = blockNumber !== null;
  let status: 'pending' | 'confirmed' | 'failed' | 'not-found' | 'unknown' = 'pending';
  if (confirmed) status = contractRet === 'SUCCESS' || contractRet === null ? 'confirmed' : 'failed';

  const receipt = (info?.receipt ?? {}) as Record<string, unknown>;
  const energyUsed = typeof receipt.energy_usage_total === 'number' ? receipt.energy_usage_total : typeof receipt.energy_usage === 'number' ? receipt.energy_usage : null;
  const bandwidthUsed = typeof receipt.net_usage === 'number' ? receipt.net_usage : null;
  const actualFeeSun = typeof info?.fee === 'number' ? info.fee : typeof ret[0]?.fee === 'number' ? (ret[0].fee as number) : null;

  appendAudit({
    action: 'rescue.monitor',
    network,
    proposalId: proposalId ?? null,
    status,
    txHash: txid,
    details: { blockNumber, contractRet, energyUsed, bandwidthUsed, actualFeeSun },
  });

  return {
    txid,
    status,
    blockNumber,
    confirmationsNote: confirmed
      ? 'The transaction is included in a block. Confirmation depth is not computed by this endpoint; wait for additional blocks before treating it as final.'
      : 'The transaction is known but not yet included in a block (pending).',
    actualFeeSun,
    energyUsed,
    bandwidthUsed,
    destinationBalance: null,
    raw: { transaction: tx, info },
    queriedAt,
    warnings,
  };
}

function parseTrxToSun(amount: string): bigint {
  const raw = parseTokenAmountToRaw(amount, 6);
  if (raw <= 0n) throw new Error('TRX amount must be greater than zero.');
  return raw;
}

function safeMaybeHex(value: string): string {
  if (!/^[0-9a-fA-F]+$/.test(value) || value.length % 2 !== 0) return value;
  try {
    const text = Buffer.from(value, 'hex').toString('utf8');
    return /^[^\x00-\x08\x0e-\x1f]*$/.test(text) ? text : value;
  } catch {
    return value;
  }
}

export function formatTrxFromSun(sun: string): string {
  return sunToTrx(sun);
}

export { USDT_MAINNET_CONTRACT };