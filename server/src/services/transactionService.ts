import { getNetwork } from '../config/index.js';
import { IndexedTrc20Transfer, IndexedTransaction, tronClient } from '../tron/client.js';
import { normalizeAddress } from '../utils/tronAddress.js';
import { formatTokenAmount, isoFromMillis, sunToTrx } from '../utils/format.js';
import { NormalizedTransaction } from '../types.js';

function addressFromHexOrBase58(value: unknown): string {
  if (typeof value !== 'string') return '';
  return normalizeAddress(value);
}

/** Normalize native TRX transaction records from the TronGrid indexer. */
export function normalizeTrxTransaction(tx: IndexedTransaction, selfAddress: string): NormalizedTransaction {
  const contract = tx.raw_data?.contract?.[0];
  const value = (contract?.parameter?.value ?? {}) as Record<string, unknown>;
  const type = contract?.type ?? 'Unknown';
  const from = addressFromHexOrBase58(value.owner_address ?? value.from ?? '');
  const to = addressFromHexOrBase58(value.to_address ?? value.to ?? value.receiver_address ?? value.contract_address ?? '');
  const amountSun = typeof value.amount === 'number' || typeof value.amount === 'string' ? BigInt(value.amount) : 0n;
  const statusRaw = tx.ret?.[0]?.contractRet ?? 'UNKNOWN';
  const status: NormalizedTransaction['status'] = statusRaw === 'SUCCESS' ? 'success' : statusRaw === 'UNKNOWN' || !tx.ret ? 'unknown' : 'failed';

  let direction: NormalizedTransaction['direction'] = 'unknown';
  if (from && to) {
    if (from === selfAddress && to === selfAddress) direction = 'self';
    else if (from === selfAddress) direction = 'outgoing';
    else if (to === selfAddress) direction = 'incoming';
    else direction = 'unknown';
  }

  return {
    hash: tx.txID,
    blockNumber: typeof tx.blockNumber === 'number' ? tx.blockNumber : null,
    timestamp: isoFromMillis(tx.block_timestamp),
    timestampMs: typeof tx.block_timestamp === 'number' ? tx.block_timestamp : null,
    from,
    to,
    asset: type === 'TransferContract' ? 'TRX' : type,
    assetContract: null,
    amount: type === 'TransferContract' ? sunToTrx(amountSun) : '0',
    rawAmount: amountSun.toString(),
    direction,
    status,
    contractType: type,
    feeSun: typeof tx.ret?.[0]?.fee === 'number' ? tx.ret[0].fee : null,
    resourceNote: 'Resource consumption is recorded in transaction info when available; fee shown is the indexed result fee.',
    provenance: 'api-indexed',
  };
}

export function normalizeTrc20Transfer(tx: IndexedTrc20Transfer, selfAddress: string): NormalizedTransaction {
  const from = addressFromHexOrBase58(tx.from);
  const to = addressFromHexOrBase58(tx.to);
  let direction: NormalizedTransaction['direction'] = 'unknown';
  if (from === selfAddress && to === selfAddress) direction = 'self';
  else if (from === selfAddress) direction = 'outgoing';
  else if (to === selfAddress) direction = 'incoming';

  const decimals = typeof tx.token_info?.decimals === 'number' ? tx.token_info.decimals : null;
  const raw = tx.value ?? '0';
  return {
    hash: tx.transaction_id,
    blockNumber: null,
    timestamp: isoFromMillis(tx.block_timestamp),
    timestampMs: typeof tx.block_timestamp === 'number' ? tx.block_timestamp : null,
    from,
    to,
    asset: tx.token_info?.symbol ?? 'TRC20',
    assetContract: tx.token_info?.address ?? null,
    amount: formatTokenAmount(raw, decimals),
    rawAmount: raw,
    direction,
    status: tx.type === 'Transfer' ? 'success' : 'unknown',
    contractType: 'TriggerSmartContract (TRC20 transfer)',
    feeSun: null,
    resourceNote: 'TRC20 transfers consume Energy/Bandwidth; the indexer transfer record does not include resource usage.',
    provenance: 'api-indexed',
  };
}

export interface TransactionQuery {
  direction?: 'incoming' | 'outgoing';
  asset?: 'TRX' | 'USDT' | 'OTHER_TRC20' | string;
  status?: 'success' | 'failed';
  from?: number;
  to?: number;
}

export function applyTransactionFilters(txs: NormalizedTransaction[], query: TransactionQuery): NormalizedTransaction[] {
  return txs.filter((tx) => {
    if (query.direction && tx.direction !== query.direction) return false;
    if (query.status && tx.status !== query.status) return false;
    if (query.from && (!tx.timestampMs || tx.timestampMs < query.from)) return false;
    if (query.to && (!tx.timestampMs || tx.timestampMs > query.to)) return false;
    if (query.asset) {
      const asset = query.asset.toUpperCase();
      if (asset === 'TRX' && tx.asset !== 'TRX') return false;
      if (asset === 'USDT' && !(tx.asset === 'USDT' || tx.assetContract === 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')) return false;
      if (asset === 'OTHER_TRC20' && (tx.asset === 'TRX' || tx.asset === 'USDT')) return false;
    }
    return true;
  });
}

export async function fetchTransactions(address: string, networkId: string, limit = 200): Promise<{
  transactions: NormalizedTransaction[];
  trxMeta: { queriedAt: string; endpoint: string; note: string };
  trc20Meta: { queriedAt: string; endpoint: string; note: string };
  errors: Array<{ section: string; message: string }>;
  rawTrx: IndexedTransaction[];
  rawTrc20: IndexedTrc20Transfer[];
}> {
  const net = getNetwork(networkId);
  const errors: Array<{ section: string; message: string }> = [];
  let trx: IndexedTransaction[] = [];
  let trc20: IndexedTrc20Transfer[] = [];
  let trxMeta = { queriedAt: new Date().toISOString(), endpoint: '', note: 'TRX history unavailable.' };
  let trc20Meta = { queriedAt: new Date().toISOString(), endpoint: '', note: 'TRC20 history unavailable.' };

  try {
    const res = await tronClient.getIndexedTransactions(address, net, limit);
    trx = res.data;
    trxMeta = { queriedAt: res.meta.queriedAt, endpoint: res.meta.endpoint, note: res.meta.note ?? '' };
  } catch (err) {
    errors.push({ section: 'transactions.trx', message: err instanceof Error ? err.message : 'Failed to retrieve TRX history.' });
  }

  try {
    const res = await tronClient.getIndexedTrc20Transfers(address, net, limit);
    trc20 = res.data;
    trc20Meta = { queriedAt: res.meta.queriedAt, endpoint: res.meta.endpoint, note: res.meta.note ?? '' };
  } catch (err) {
    errors.push({ section: 'transactions.trc20', message: err instanceof Error ? err.message : 'Failed to retrieve TRC20 history.' });
  }

  const normalized = [
    ...trx.map((tx) => normalizeTrxTransaction(tx, address)),
    ...trc20.map((tx) => normalizeTrc20Transfer(tx, address)),
  ].sort((a, b) => (b.timestampMs ?? 0) - (a.timestampMs ?? 0));

  return { transactions: normalized, trxMeta, trc20Meta, errors, rawTrx: trx, rawTrc20: trc20 };
}