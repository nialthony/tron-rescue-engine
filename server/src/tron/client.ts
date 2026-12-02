import { config, getNetwork, NetworkConfig } from '../config/index.js';
import { decodeBase58Check, normalizeAddress } from '../utils/tronAddress.js';

export interface SourceMeta {
  source: 'full-node' | 'api-indexed' | 'estimated' | 'unavailable';
  queriedAt: string;
  endpoint: string;
  note?: string;
}

export class TronApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly endpoint?: string,
    public readonly retryable = true
  ) {
    super(message);
    this.name = 'TronApiError';
  }
}

const DEFAULT_TIMEOUT_MS = 12_000;

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (config.tronGridApiKey) h['TRON-PRO-API-KEY'] = config.tronGridApiKey;
  return h;
}

async function requestJson<T>(url: string, init: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS, retries = 0): Promise<T> {
  let attempt = 0;
  // Retries are opt-in per read operation. Broadcast/transaction construction
  // calls pass 0 so the application never automatically resubmits.
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, headers: { ...headers(), ...(init.headers ?? {}) }, signal: controller.signal });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const retryable = res.status >= 500 || res.status === 429;
        if (retryable && attempt < retries) {
          attempt += 1;
          const retryAfter = Number(res.headers.get('retry-after'));
          const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 3000) : 350 * attempt;
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        throw new TronApiError(`TRON endpoint returned HTTP ${res.status}: ${text.slice(0, 300)}`, res.status, url, retryable);
      }
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof TronApiError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        if (attempt < retries) {
          attempt += 1;
          await new Promise((resolve) => setTimeout(resolve, 350 * attempt));
          continue;
        }
        throw new TronApiError(`Request timed out after ${timeoutMs}ms`, undefined, url, true);
      }
      if (attempt < retries) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 350 * attempt));
        continue;
      }
      throw new TronApiError(err instanceof Error ? err.message : 'Unknown network error', undefined, url, true);
    } finally {
      clearTimeout(timer);
    }
  }
}

export interface TronAccountResponse {
  address?: string;
  balance?: number;
  create_time?: number;
  latest_opration_time?: number;
  /** Legacy/camel-case alias returned by some clients. */
  ownerPermission?: RawPermission;
  /** Actual full-node HTTP field name. */
  owner_permission?: RawPermission;
  active_permission?: RawPermission[];
  witness_permission?: RawPermission;
  account_resource?: {
    energy_usage?: number;
    frozen_balance_for_energy?: { frozen_balance?: number; expire_time?: number };
    latest_consume_time_for_energy?: number;
    /** Delegated Energy received from other accounts, in SUN of staked TRX. */
    acquired_delegated_frozen_balance_for_energy?: number;
    acquired_delegated_frozenV2_balance_for_energy?: number;
    energy_window_size?: number;
    energy_window_optimized?: boolean;
  };
  frozenV2?: Array<{ type?: string; amount?: number }>;
  unfrozenV2?: Array<{ type?: string; unfreeze_amount?: number; unfreeze_expire_time?: number }>;
  net_window_size?: number;
  account_resource_template?: unknown;
  [key: string]: unknown;
}

export interface RawPermission {
  type?: number | string;
  id?: number;
  permission_name?: string;
  threshold?: number;
  operations?: string;
  keys?: Array<{ address: string; weight: number }>;parent_id?: number;
}

export interface AccountResourceResponse {
  freeNetUsed?: number;
  freeNetLimit?: number;
  NetUsed?: number;
  NetLimit?: number;
  TotalNetLimit?: number;
  TotalNetWeight?: number;
  EnergyUsed?: number;
  EnergyLimit?: number;
  TotalEnergyLimit?: number;
  TotalEnergyWeight?: number;
  tronPowerUsed?: number;
  tronPowerLimit?: number;
  [key: string]: unknown;
}

export interface ChainParametersResponse {
  chainParameter?: Array<{ key: string; value?: number }>;
}

export interface IndexedTransaction {
  txID: string;
  blockNumber?: number;
  block_timestamp?: number;
  raw_data?: {
    contract?: Array<{
      parameter?: { value?: Record<string, unknown>; type_url?: string };
      type?: string;
      permission_id?: number;
    }>;
    timestamp?: number;
    expiration?: number;
    fee_limit?: number;
  };
  raw_data_hex?: string;
  ret?: Array<{ contractRet?: string; fee?: number }>;
  signature?: string[];
  [key: string]: unknown;
}

export interface IndexedTrc20Transfer {
  transaction_id: string;
  token_info?: {
    symbol?: string;
    address?: string;
    decimals?: number;
    name?: string;
  };
  block_timestamp?: number;
  from?: string;
  to?: string;
  type?: string;
  value?: string;
  [key: string]: unknown;
}

export interface Trc20Metadata {
  contractAddress: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  verified: boolean;
  verificationNotes: string[];
}

/**
 * Thin, testable adapter over TRON full-node HTTP API and TronGrid indexer.
 * Read methods never sign or broadcast. Transaction construction methods return
 * unsigned proposals and are isolated in the rescue module.
 */
export class TronClient {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  private url(net: NetworkConfig, path: string): string {
    return `${net.fullHost.replace(/\/$/, '')}${path}`;
  }

  async post<T>(net: NetworkConfig, path: string, body: unknown, retries = 0): Promise<T> {
    return requestJson<T>(this.url(net, path), { method: 'POST', body: JSON.stringify(body) }, DEFAULT_TIMEOUT_MS, retries);
  }

  async getAccount(address: string, net: NetworkConfig): Promise<{ data: TronAccountResponse | null; meta: SourceMeta }> {
    const endpoint = this.url(net, '/wallet/getaccount');
    const data = await this.post<TronAccountResponse>(net, '/wallet/getaccount', { address, visible: true }, 2);
    const empty = !data || Object.keys(data).length === 0 || (!data.address && data.balance === undefined);
    return {
      data: empty ? null : data,
      meta: { source: 'full-node', queriedAt: new Date().toISOString(), endpoint: '/wallet/getaccount', note: 'On-chain account state from full node.' },
    };
  }

  async getAccountResource(address: string, net: NetworkConfig): Promise<{ data: AccountResourceResponse; meta: SourceMeta }> {
    const data = await this.post<AccountResourceResponse>(net, '/wallet/getaccountresource', { address, visible: true }, 2);
    return {
      data: data ?? {},
      meta: { source: 'full-node', queriedAt: new Date().toISOString(), endpoint: '/wallet/getaccountresource', note: 'On-chain resource state from full node.' },
    };
  }

  async getChainParameters(net: NetworkConfig): Promise<Record<string, number>> {
    const res = await this.post<ChainParametersResponse>(net, '/wallet/getchainparameters', {}, 2);
    const out: Record<string, number> = {};
    for (const p of res.chainParameter ?? []) {
      if (typeof p.value === 'number') out[p.key] = p.value;
    }
    return out;
  }

  async getIndexedTransactions(address: string, net: NetworkConfig, limit = 200): Promise<{ data: IndexedTransaction[]; meta: SourceMeta }> {
    const path = `/v1/accounts/${encodeURIComponent(address)}/transactions?only_confirmed=true&limit=${Math.min(limit, 200)}&order_by=block_timestamp,desc`;
    const url = `${net.indexerBase.replace(/\/$/, '')}${path}`;
    const res = await requestJson<{ data?: IndexedTransaction[]; success?: boolean; error?: string }>(url, { method: 'GET' }, DEFAULT_TIMEOUT_MS, 2);
    if (res.success === false) throw new TronApiError(res.error ?? 'Indexer returned an error', undefined, path, true);
    return {
      data: res.data ?? [],
      meta: { source: 'api-indexed', queriedAt: new Date().toISOString(), endpoint: path, note: 'Indexed and confirmed transactions from TronGrid. May lag behind the chain tip.' },
    };
  }

  async getIndexedTrc20Transfers(address: string, net: NetworkConfig, limit = 200): Promise<{ data: IndexedTrc20Transfer[]; meta: SourceMeta }> {
    const path = `/v1/accounts/${encodeURIComponent(address)}/transactions/trc20?only_confirmed=true&limit=${Math.min(limit, 200)}&order_by=block_timestamp,desc`;
    const url = `${net.indexerBase.replace(/\/$/, '')}${path}`;
    const res = await requestJson<{ data?: IndexedTrc20Transfer[]; success?: boolean; error?: string }>(url, { method: 'GET' }, DEFAULT_TIMEOUT_MS, 2);
    if (res.success === false) throw new TronApiError(res.error ?? 'Indexer returned an error', undefined, path, true);
    return {
      data: res.data ?? [],
      meta: { source: 'api-indexed', queriedAt: new Date().toISOString(), endpoint: path, note: 'Indexed confirmed TRC20 transfers from TronGrid. May lag behind the chain tip.' },
    };
  }

  private async constantCall(net: NetworkConfig, contractAddress: string, functionSelector: string, parameter: string, ownerAddress: string): Promise<string | null> {
    const body = {
      owner_address: ownerAddress,
      contract_address: contractAddress,
      function_selector: functionSelector,
      parameter,
      visible: true,
    };
    const res = await this.post<{ result?: { result?: boolean; message?: string }; constant_result?: string[]; transaction?: unknown }>(
      net,
      '/wallet/triggerconstantcontract',
      body,
      2
    );
    if (res.result?.result === false) return null;
    return res.constant_result?.[0] ?? null;
  }

  private addressParam(address: string): string {
    // ABI address argument: 32-byte left-padded 20-byte EVM-style address.
    const payload = decodeBase58Check(address);
    if (!payload) throw new Error(`Cannot encode address parameter: ${address}`);
    return payload.subarray(1).toString('hex').padStart(64, '0');
  }

  async getTrc20Balance(contractAddress: string, holderAddress: string, net: NetworkConfig): Promise<{ raw: string; meta: SourceMeta } | null> {
    const parameter = this.addressParam(holderAddress);
    const result = await this.constantCall(net, contractAddress, 'balanceOf(address)', parameter, holderAddress);
    if (result === null) return null;
    const raw = BigInt(`0x${result || '0'}`).toString();
    return {
      raw,
      meta: { source: 'full-node', queriedAt: new Date().toISOString(), endpoint: '/wallet/triggerconstantcontract', note: 'balanceOf(address) constant call against the token contract.' },
    };
  }

  async getTrc20Metadata(contractAddress: string, net: NetworkConfig): Promise<Trc20Metadata> {
    const notes: string[] = [];
    const readString = async (selector: string): Promise<string | null> => {
      try {
        const result = await this.constantCall(net, contractAddress, selector, '', configSafeOwner);
        if (!result) return null;
        return decodeAbiString(result);
      } catch (err) {
        notes.push(`${selector} could not be read: ${err instanceof Error ? err.message : 'unknown error'}`);
        return null;
      }
    };
    const readUint = async (selector: string): Promise<number | null> => {
      try {
        const result = await this.constantCall(net, contractAddress, selector, '', configSafeOwner);
        if (!result) return null;
        return Number(BigInt(`0x${result}`));
      } catch (err) {
        notes.push(`${selector} could not be read: ${err instanceof Error ? err.message : 'unknown error'}`);
        return null;
      }
    };

    const [name, symbol, decimals] = await Promise.all([readString('name()'), readString('symbol()'), readUint('decimals()')]);
    const verified = decimals !== null;
    if (decimals === null) notes.push('Decimals could not be verified. Displayed token amounts may be inaccurate; raw units are preserved.');
    return { contractAddress, name, symbol, decimals, verified, verificationNotes: notes };
  }

  async triggerTransferEstimate(
    net: NetworkConfig,
    params: { ownerAddress: string; contractAddress: string; toAddress: string; amountRaw: string }
  ): Promise<{ energyUsed: number; energyPenalty: number; result: boolean; message?: string; raw: unknown }> {
    const toParam = this.addressParam(params.toAddress);
    const amount = BigInt(params.amountRaw);
    const amountParam = amount.toString(16).padStart(64, '0');
    const body = {
      owner_address: params.ownerAddress,
      contract_address: params.contractAddress,
      function_selector: 'transfer(address,uint256)',
      parameter: `${toParam}${amountParam}`,
      fee_limit: 1_000_000_000,
      call_value: 0,
      visible: true,
    };
    const res = await this.post<{
      result?: { result?: boolean; message?: string };
      energy_used?: number;
      energy_penalty?: number;
      constant_result?: string[];
      transaction?: unknown;
    }>(net, '/wallet/triggerconstantcontract', body, 2);
    return {
      energyUsed: res.energy_used ?? 0,
      energyPenalty: res.energy_penalty ?? 0,
      result: res.result?.result ?? false,
      message: res.result?.message ? safeHexToString(res.result.message) : undefined,
      raw: res,
    };
  }

  async createUnsignedTrxTransfer(net: NetworkConfig, params: { from: string; to: string; amountSun: number }): Promise<unknown> {
    return this.post(net, '/wallet/createtransaction', {
      owner_address: params.from,
      to_address: params.to,
      amount: params.amountSun,
      visible: true,
    }, 0);
  }

  async createUnsignedTrc20Transfer(
    net: NetworkConfig,
    params: { from: string; contractAddress: string; to: string; amountRaw: string; feeLimitSun: number }
  ): Promise<{ transaction: unknown; result: boolean; message?: string; energyUsed?: number }> {
    const toParam = this.addressParam(params.to);
    const amountParam = BigInt(params.amountRaw).toString(16).padStart(64, '0');
    const res = await this.post<{
      result?: { result?: boolean; message?: string };
      transaction?: unknown;
      energy_used?: number;
    }>(net, '/wallet/triggersmartcontract', {
      owner_address: params.from,
      contract_address: params.contractAddress,
      function_selector: 'transfer(address,uint256)',
      parameter: `${toParam}${amountParam}`,
      fee_limit: params.feeLimitSun,
      call_value: 0,
      visible: true,
    }, 0);
    return {
      transaction: res.transaction,
      result: res.result?.result ?? false,
      message: res.result?.message ? safeHexToString(res.result.message) : undefined,
      energyUsed: res.energy_used,
    };
  }

  async createUnsignedDelegateResource(
    net: NetworkConfig,
    params: { from: string; receiver: string; amountSun: number; resource: 'ENERGY' | 'BANDWIDTH'; lock: boolean }
  ): Promise<unknown> {
    return this.post(net, '/wallet/delegateresource', {
      owner_address: params.from,
      receiver_address: params.receiver,
      balance: params.amountSun,
      resource: params.resource,
      lock: params.lock,
      visible: true,
    }, 0);
  }

  async broadcastSignedTransaction(net: NetworkConfig, signedTransaction: unknown): Promise<unknown> {
    // Never auto-retry a broadcast: duplicate submission must remain a
    // deliberate user decision even though the same signed tx is idempotent.
    return this.post(net, '/wallet/broadcasttransaction', signedTransaction, 0);
  }

  async getTransactionById(net: NetworkConfig, txid: string): Promise<unknown> {
    return this.post(net, '/wallet/gettransactionbyid', { value: txid, visible: true }, 2);
  }

  async getTransactionInfoById(net: NetworkConfig, txid: string): Promise<unknown> {
    return this.post(net, '/wallet/gettransactioninfobyid', { value: txid, visible: true }, 2);
  }
}

// Constant-call owner used for metadata reads. The zero-ish burn address keeps
// metadata reads independent of user funds; the call is read-only.
const configSafeOwner = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';

function decodeAbiString(hex: string): string | null {
  try {
    const clean = hex.replace(/^0x/, '');
    if (clean.length === 0) return null;
    const bytes = Buffer.from(clean, 'hex');
    // Standard ABI: offset(32) + length(32) + data. Some tokens return raw bytes32.
    if (bytes.length >= 64) {
      const offset = Number(BigInt(`0x${clean.slice(0, 64)}`));
      if (offset === 32 && bytes.length >= 64) {
        const len = Number(BigInt(`0x${clean.slice(64, 128)}`));
        if (len > 0 && len <= bytes.length - 64) {
          return Buffer.from(bytes.subarray(64, 64 + len)).toString('utf8').replace(/\0+$/g, '');
        }
      }
    }
    return Buffer.from(bytes).toString('utf8').replace(/\0+$/g, '').trim() || null;
  } catch {
    return null;
  }
}

function safeHexToString(hex: string): string {
  try {
    if (!/^[0-9a-fA-F]+$/.test(hex)) return hex;
    const text = Buffer.from(hex, 'hex').toString('utf8');
    return /^[^\x00-\x08\x0e-\x1f]*$/.test(text) ? text : hex;
  } catch {
    return hex;
  }
}

export const tronClient = new TronClient();

export function explorerTxUrl(net: NetworkConfig, txid: string): string {
  return `${net.explorerBase}/#/transaction/${txid}`;
}

export function formatAddress(address: string): string {
  return normalizeAddress(address);
}