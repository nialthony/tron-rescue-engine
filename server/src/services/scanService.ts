import { randomUUID } from 'node:crypto';
import { getNetwork } from '../config/index.js';
import { tronClient, TronAccountResponse, Trc20Metadata } from '../tron/client.js';
import { buildWalletOverview, readUsdtBalance } from './walletService.js';
import { fetchTransactions } from './transactionService.js';
import { inspectPermissions } from './permissionService.js';
import { analyzeResources } from './resourceService.js';
import { detectSweeperActivity } from './sweeperService.js';
import { assessRisk } from './riskService.js';
import { ScanResult } from '../types.js';
import { sunToTrx } from '../utils/format.js';

export interface ScanOptions {
  address: string;
  network: string;
  historyLimit?: number;
  persist?: boolean;
}

/**
 * Phase 1 orchestrator. Every section is independently fault-tolerant: a
 * failed data source is recorded in `errors` and never fabricated.
 *
 * To be respectful of public rate limits, each underlying source is fetched
 * once and shared by the analyzers. The full pipeline is:
 *
 *   account + USDT + history + resources + chain params (parallel)
 *     -> overview/balances (pure builders)
 *     -> permissions (account snapshot + raw indexed history)
 *     -> resources (prefetched account/resource/params)
 *     -> sweeper (normalized history)
 *     -> risk (all evidence)
 */
export async function scanWallet(options: ScanOptions): Promise<ScanResult> {
  const net = getNetwork(options.network);
  const scannedAt = new Date().toISOString();
  const errors: ScanResult['errors'] = [];

  const [accountRes, usdtRes, historyRes, resourceRes, paramsRes] = await Promise.allSettled([
    tronClient.getAccount(options.address, net),
    readUsdtBalance(options.address, options.network),
    fetchTransactions(options.address, options.network, options.historyLimit ?? 200),
    tronClient.getAccountResource(options.address, net),
    tronClient.getChainParameters(net),
  ]);

  const account: TronAccountResponse | null = accountRes.status === 'fulfilled' ? accountRes.value.data : null;
  if (accountRes.status === 'rejected') {
    errors.push({ section: 'overview.account', message: errorMessage(accountRes.reason), retryable: true });
  }

  const usdt = usdtRes.status === 'fulfilled' ? usdtRes.value : null;
  if (usdtRes.status === 'rejected') {
    errors.push({ section: 'balances.usdt', message: errorMessage(usdtRes.reason), retryable: true });
  } else if (usdt) {
    for (const e of usdt.errors) errors.push({ section: e.section, message: e.message, retryable: true });
  }

  const history = historyRes.status === 'fulfilled' ? historyRes.value : null;
  if (historyRes.status === 'rejected') {
    errors.push({ section: 'transactions', message: errorMessage(historyRes.reason), retryable: true });
  } else if (history) {
    for (const e of history.errors) errors.push({ section: e.section, message: e.message, retryable: true });
  }

  const accountResource = resourceRes.status === 'fulfilled' ? resourceRes.value.data : undefined;
  if (resourceRes.status === 'rejected') {
    errors.push({ section: 'resources', message: errorMessage(resourceRes.reason), retryable: true });
  }
  const chainParameters = paramsRes.status === 'fulfilled' ? paramsRes.value : undefined;
  if (paramsRes.status === 'rejected') {
    errors.push({ section: 'resources.chainParameters', message: errorMessage(paramsRes.reason), retryable: true });
  }

  const balances = accountRes.status === 'fulfilled'
    ? {
        trxSun: typeof account?.balance === 'number' ? String(account.balance) : '0',
        trxTrx: sunToTrx(account?.balance ?? 0),
        usdt: usdt?.usdt ?? null,
        trc20: usdt?.usdt ? [usdt.usdt] : [],
      }
    : null;

  const overview = accountRes.status === 'fulfilled' && historyRes.status === 'fulfilled'
    ? buildWalletOverview({
        address: options.address,
        networkId: options.network,
        account,
        accountMeta: accountRes.value.meta,
        usdt: usdt?.usdt ?? null,
        usdtQueriedAt: usdt?.usdtQueriedAt ?? scannedAt,
        history: history!,
      })
    : null;

  const transactions = history?.transactions ?? [];
  const rawTrx = history?.rawTrx ?? [];

  const [permissionsRes, resources] = await Promise.all([
    inspectPermissions(options.address, options.network, rawTrx, account).catch((err) => {
      errors.push({ section: 'permissions', message: errorMessage(err), retryable: true });
      return null;
    }),
    analyzeResources(options.address, options.network, {
      account,
      accountResource: accountResource ?? {},
      chainParameters: chainParameters ?? {},
    }).catch((err) => {
      errors.push({ section: 'resources.analysis', message: errorMessage(err), retryable: true });
      return null;
    }),
  ]);

  const sweeper = transactions.length > 0 ? detectSweeperActivity(transactions, balances?.trxTrx ?? null) : null;
  const risk = assessRisk({ transactions, sweeper, permissions: permissionsRes });
  const incoming = transactions.filter((t) => t.direction === 'incoming').length;
  const outgoing = transactions.filter((t) => t.direction === 'outgoing').length;

  return {
    scanId: randomUUID(),
    address: options.address,
    network: options.network,
    scannedAt,
    overview,
    balances,
    transactions,
    transactionMeta: {
      totalIncoming: transactions.length > 0 || !history?.errors.length ? incoming : null,
      totalOutgoing: transactions.length > 0 || !history?.errors.length ? outgoing : null,
      lastTransactionTimestamp: transactions.find((t) => t.timestamp)?.timestamp ?? null,
      note: 'Counts are computed from the retrieved indexer window, not the full account history.',
    },
    permissions: permissionsRes,
    resources,
    sweeper,
    risk,
    errors,
    disclaimer:
      'This report is a point-in-time snapshot. Blockchain state, balances, permissions, and transaction history can change immediately after the scan. Findings are heuristic and are not proof of compromise.',
  };
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Unknown failure';
}

export function getScanSummary(scan: ScanResult): Record<string, unknown> {
  return {
    scanId: scan.scanId,
    address: scan.address,
    network: scan.network,
    scannedAt: scan.scannedAt,
    accountActivated: scan.overview?.accountActivated ?? null,
    trxBalance: scan.overview?.trxBalanceTrx ?? null,
    usdtBalance: scan.overview?.usdtBalance?.formattedBalance ?? null,
    riskScore: scan.risk?.score ?? null,
    riskCategory: scan.risk?.category ?? null,
    sweeperFindings: scan.sweeper?.findings.length ?? 0,
    errorCount: scan.errors.length,
  };
}

export { getNetwork };