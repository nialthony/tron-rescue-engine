import { getNetwork } from '../config/index.js';
import { AccountResourceResponse, TronAccountResponse, tronClient } from '../tron/client.js';
import { isoFromMillis, sunToTrx } from '../utils/format.js';
import { ResourceAnalysis } from '../types.js';

/**
 * Typical transaction envelope estimates are based on published network
 * formulas (bandwidth = transaction byte size; TRX transfer ~ 268 bytes).
 * Energy for TRC20 is NOT fixed: it must be estimated with a constant call
 * in the rescue workflow. Here we only state whether resources may be enough
 * for a simple TRX transfer, and never promise success.
 */
const TYPICAL_TRX_TRANSFER_BANDWIDTH = 268;

export interface ResourcePrefetch {
  /** Presence of the key means the caller already attempted this fetch. */
  account?: TronAccountResponse | null;
  accountResource?: AccountResourceResponse;
  chainParameters?: Record<string, number>;
}

export async function analyzeResources(address: string, networkId: string, prefetch: ResourcePrefetch = {}): Promise<ResourceAnalysis> {
  const net = getNetwork(networkId);
  const queriedAt = new Date().toISOString();
  const has = (key: keyof ResourcePrefetch) => Object.prototype.hasOwnProperty.call(prefetch, key);

  let account: TronAccountResponse | null = null;
  let accountFailed = false;
  if (has('account')) {
    account = prefetch.account ?? null;
  } else {
    try {
      account = (await tronClient.getAccount(address, net)).data;
    } catch {
      accountFailed = true;
    }
  }

  let resources: AccountResourceResponse = {};
  let resourceFailed = false;
  if (has('accountResource')) {
    resources = prefetch.accountResource ?? {};
  } else {
    try {
      resources = (await tronClient.getAccountResource(address, net)).data;
    } catch {
      resourceFailed = true;
    }
  }

  let params: Record<string, number> = {};
  let paramsFailed = false;
  if (has('chainParameters')) {
    params = prefetch.chainParameters ?? {};
  } else {
    try {
      params = await tronClient.getChainParameters(net);
    } catch {
      paramsFailed = true;
    }
  }

  const notes: string[] = [];
  if (accountFailed) notes.push('Account state could not be retrieved; staking fields may be incomplete.');
  if (resourceFailed) notes.push('Resource endpoint failed; Energy/Bandwidth availability is unverified.');
  if (paramsFailed) notes.push('Chain parameters could not be retrieved; burn pricing is unavailable.');

  const energyLimit = numOrNull(resources.EnergyLimit);
  const energyUsed = numOrNull(resources.EnergyUsed);
  const freeNetLimit = numOrNull(resources.freeNetLimit);
  const freeNetUsed = numOrNull(resources.freeNetUsed);
  const netLimit = numOrNull(resources.NetLimit);
  const netUsed = numOrNull(resources.NetUsed);

  // The full node omits usage fields when they are zero (e.g. EnergyUsed,
  // freeNetUsed, NetUsed). A present limit with an omitted usage field therefore
  // means usage = 0, not unknown.
  const energyUsedEffective = energyUsed ?? (energyLimit !== null ? 0 : null);
  const freeNetUsedEffective = freeNetUsed ?? (freeNetLimit !== null ? 0 : null);
  const netUsedEffective = netUsed ?? (netLimit !== null ? 0 : null);
  const energyAvailable = energyLimit !== null ? Math.max(0, energyLimit - (energyUsedEffective ?? 0)) : null;
  const freeBandwidthAvailable =
    freeNetLimit !== null ? Math.max(0, freeNetLimit - (freeNetUsedEffective ?? 0)) : null;
  const stakedBandwidthAvailable = netLimit !== null ? Math.max(0, netLimit - (netUsedEffective ?? 0)) : null;
  const bandwidthAvailable =
    freeBandwidthAvailable !== null || stakedBandwidthAvailable !== null
      ? (freeBandwidthAvailable ?? 0) + (stakedBandwidthAvailable ?? 0)
      : null;

  const frozenForEnergy = account?.account_resource?.frozen_balance_for_energy?.frozen_balance;
  const stakedForEnergySun = typeof frozenForEnergy === 'number' ? String(frozenForEnergy) : '0';
  const delegatedEnergySun = [
    account?.account_resource?.acquired_delegated_frozen_balance_for_energy,
    account?.account_resource?.acquired_delegated_frozenV2_balance_for_energy,
  ]
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .reduce((sum, v) => sum + BigInt(Math.trunc(v)), 0n);
  const hasDelegatedEnergyField =
    typeof account?.account_resource?.acquired_delegated_frozen_balance_for_energy === 'number' ||
    typeof account?.account_resource?.acquired_delegated_frozenV2_balance_for_energy === 'number';

  // Stake 2.0 frozenV2 entries are summed by resource type when present.
  let stakedEnergyV2 = 0n;
  let stakedBandwidthV2 = 0n;
  for (const f of account?.frozenV2 ?? []) {
    const amount = BigInt(Math.trunc(Number(f.amount ?? 0)));
    if (f.type === 'ENERGY') stakedEnergyV2 += amount;
    else if (f.type === 'BANDWIDTH' || f.type === undefined) stakedBandwidthV2 += amount;
  }
  const totalEnergyStake = BigInt(stakedForEnergySun) + stakedEnergyV2;
  const totalBandwidthStake = stakedBandwidthV2;

  const unfreezeSchedule = (account?.unfrozenV2 ?? []).map((u) => ({
    type: u.type ?? 'BANDWIDTH',
    amountSun: String(u.unfreeze_amount ?? 0),
    expireTime: isoFromMillis(u.unfreeze_expire_time),
  }));

  const energyFeeSun = params.getEnergyFee ?? null;
  const transactionFeeSunPerByte = params.getTransactionFee ?? null;

  const trxBandwidthFeasible = bandwidthAvailable === null ? null : bandwidthAvailable >= TYPICAL_TRX_TRANSFER_BANDWIDTH;
  const estimates: ResourceAnalysis['estimates'] = [
    {
      operation: 'Typical TRX transfer',
      energyRequired: 0,
      bandwidthRequired: TYPICAL_TRX_TRANSFER_BANDWIDTH,
      feasible: trxBandwidthFeasible,
      explanation:
        'A simple TRX transfer consumes Bandwidth (roughly the serialized transaction size, about 268 bytes). It does not require Energy. If Bandwidth is insufficient, TRX may be burned according to current chain parameters. This is an estimate, not a guarantee.',
    },
    {
      operation: 'USDT TRC20 transfer',
      energyRequired: null,
      bandwidthRequired: null,
      feasible: null,
      explanation:
        'Energy depends on contract state, recipient balance slot, and network conditions. A fixed Energy number is not reliable. Use the rescue estimation workflow, which performs a live constant-call simulation for the actual transfer parameters.',
    },
  ];

  if (energyFeeSun !== null) {
    notes.push(`Current chain parameter getEnergyFee = ${energyFeeSun} SUN per Energy unit. Actual burn depends on Energy consumed and current parameters.`);
  }
  if (transactionFeeSunPerByte !== null) {
    notes.push(`Current chain parameter getTransactionFee = ${transactionFeeSunPerByte} SUN per byte when Bandwidth is unavailable.`);
  }
  notes.push(
    hasDelegatedEnergyField
      ? 'Delegated Energy shown is the TRX-denominated stake delegated TO this account (acquired_delegated_frozen*_balance_for_energy), not Energy delegated BY this account to others.'
      : 'Delegated Energy fields were not returned by the node. Use the delegation index or TronScan to inspect delegations; the rescue sponsorship planner performs explicit checks where available.'
  );

  return {
    energy: {
      available: energyAvailable,
      used: energyUsedEffective,
      limit: energyLimit,
      totalNetworkLimit: numOrNull(resources.TotalEnergyLimit),
    },
    bandwidth: {
      available: bandwidthAvailable,
      freeAvailable: freeBandwidthAvailable,
      used: (freeNetUsedEffective ?? 0) + (netUsedEffective ?? 0),
      limit: (freeNetLimit ?? 0) + (netLimit ?? 0),
      freeLimit: freeNetLimit,
    },
    stakedForEnergySun: totalEnergyStake.toString(),
    stakedForBandwidthSun: totalBandwidthStake.toString(),
    delegatedEnergySun: hasDelegatedEnergyField ? delegatedEnergySun.toString() : null,
    unfreezeSchedule,
    estimates,
    queriedAt,
    notes,
  };
}

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function formatResourceSummary(resources: ResourceAnalysis): string {
  return `Energy available: ${resources.energy.available ?? 'unknown'}; Bandwidth available: ${resources.bandwidth.available ?? 'unknown'}; TRX staked for Energy: ${sunToTrx(resources.stakedForEnergySun)} TRX.`;
}