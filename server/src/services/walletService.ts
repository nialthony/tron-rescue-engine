import { getNetwork, USDT_MAINNET_CONTRACT } from '../config/index.js';
import { SourceMeta, TronAccountResponse, Trc20Metadata, tronClient } from '../tron/client.js';
import { sunToTrx, formatTokenAmount, isoFromMillis } from '../utils/format.js';
import { TokenBalance, WalletOverview } from '../types.js';
import { fetchTransactions } from './transactionService.js';

export interface WalletOverviewInput {
  address: string;
  networkId: string;
  account: TronAccountResponse | null;
  accountMeta: SourceMeta;
  usdt: TokenBalance | null;
  usdtQueriedAt: string;
  history: Awaited<ReturnType<typeof fetchTransactions>>;
}

/** Pure builder: all data is supplied by the caller so a scan can share fetches. */
export function buildWalletOverview(input: WalletOverviewInput): WalletOverview {
  const net = getNetwork(input.networkId);
  const { address, account, accountMeta, usdt, history } = input;
  const trxSun = typeof account?.balance === 'number' ? String(account.balance) : '0';
  const incoming = history.transactions.filter((t) => t.direction === 'incoming').length;
  const outgoing = history.transactions.filter((t) => t.direction === 'outgoing').length;
  const lastTx = history.transactions.find((t) => t.timestampMs !== null);

  return {
    address,
    network: net.id,
    networkLabel: net.label,
    accountActivated: account !== null,
    activationNote: account
      ? 'Account exists in on-chain state.'
      : 'No account state was returned. The address may be valid but not yet activated on this network.',
    createTime: isoFromMillis(account?.create_time),
    lastOperationTime: isoFromMillis(account?.latest_opration_time),
    trxBalanceSun: trxSun,
    trxBalanceTrx: sunToTrx(trxSun),
    usdtBalance: usdt,
    trc20Balances: usdt ? [usdt] : [],
    totalIncomingTransactions: history.errors.length > 0 && history.transactions.length === 0 ? null : incoming,
    totalOutgoingTransactions: history.errors.length > 0 && history.transactions.length === 0 ? null : outgoing,
    lastTransactionTimestamp: lastTx?.timestamp ?? null,
    dataSources: [
      {
        name: 'Account balance and activation',
        provenance: accountMeta.source === 'full-node' ? 'on-chain-confirmed' : 'unavailable',
        queriedAt: accountMeta.queriedAt,
        endpoint: accountMeta.endpoint,
        note: accountMeta.note,
      },
      ...(usdt
        ? [
            {
              name: 'USDT TRC20 balance',
              provenance: 'on-chain-confirmed' as const,
              queriedAt: input.usdtQueriedAt,
              endpoint: '/wallet/triggerconstantcontract',
              note: 'balanceOf constant call against the official USDT contract.',
            },
          ]
        : []),
      {
        name: 'Transaction history',
        provenance: 'api-indexed',
        queriedAt: history.trxMeta.queriedAt,
        endpoint: history.trxMeta.endpoint,
        note: history.trxMeta.note,
      },
      {
        name: 'TRC20 transfer history',
        provenance: 'api-indexed',
        queriedAt: history.trc20Meta.queriedAt,
        endpoint: history.trc20Meta.endpoint,
        note: history.trc20Meta.note,
      },
    ],
  };
}

export async function getWalletOverview(address: string, networkId: string): Promise<WalletOverview> {
  const net = getNetwork(networkId);
  const [{ data: account, meta: accountMeta }, usdt, history] = await Promise.all([
    tronClient.getAccount(address, net),
    readUsdtBalance(address, networkId),
    fetchTransactions(address, networkId, 200),
  ]);
  return buildWalletOverview({
    address,
    networkId,
    account,
    accountMeta,
    usdt: usdt.usdt,
    usdtQueriedAt: usdt.usdtQueriedAt,
    history,
  });
}

export async function readUsdtBalance(address: string, networkId: string): Promise<{
  usdt: TokenBalance | null;
  trc20: TokenBalance[];
  usdtQueriedAt: string;
  errors: Array<{ section: string; message: string }>;
}> {
  const net = getNetwork(networkId);
  const errors: Array<{ section: string; message: string }> = [];
  if (!net.usdtContract) {
    return {
      usdt: null,
      trc20: [],
      usdtQueriedAt: new Date().toISOString(),
      errors: [
        {
          section: 'balances.usdt',
          message: `Official USDT TRC20 contract is only configured for Mainnet. No token contract is assumed on ${net.label}.`,
        },
      ],
    };
  }

  try {
    const [balance, metadata] = await Promise.all([
      tronClient.getTrc20Balance(net.usdtContract, address, net),
      tronClient.getTrc20Metadata(net.usdtContract, net),
    ]);
    if (!balance) {
      errors.push({ section: 'balances.usdt', message: 'USDT balance constant call failed.' });
      return { usdt: null, trc20: [], usdtQueriedAt: new Date().toISOString(), errors };
    }
    const token = toTokenBalance(net.usdtContract, balance.raw, metadata, true);
    return { usdt: token, trc20: [token], usdtQueriedAt: balance.meta.queriedAt, errors };
  } catch (err) {
    errors.push({ section: 'balances.usdt', message: err instanceof Error ? err.message : 'USDT balance retrieval failed.' });
    return { usdt: null, trc20: [], usdtQueriedAt: new Date().toISOString(), errors };
  }
}

function toTokenBalance(contractAddress: string, raw: string, metadata: Trc20Metadata, isOfficialUsdt: boolean): TokenBalance {
  return {
    contractAddress,
    symbol: metadata.symbol,
    name: metadata.name,
    decimals: metadata.decimals,
    rawBalance: raw,
    formattedBalance: formatTokenAmount(raw, metadata.decimals),
    isOfficialUsdt,
    verified: metadata.verified && (isOfficialUsdt ? contractAddress === USDT_MAINNET_CONTRACT : true),
    verificationNotes: [
      ...(isOfficialUsdt ? ['Contract address matches the official USDT TRC20 contract on TRON Mainnet.'] : []),
      ...metadata.verificationNotes,
      'Token symbol/name are not trusted as identity; the contract address is authoritative.',
    ],
  };
}

export interface BalancesInput {
  address: string;
  networkId: string;
  account: TronAccountResponse | null;
  usdt: TokenBalance | null;
  usdtErrors: Array<{ section: string; message: string }>;
}

export function buildBalances(input: BalancesInput): {
  trxSun: string;
  trxTrx: string;
  usdt: TokenBalance | null;
  trc20: TokenBalance[];
  queriedAt: string;
  errors: Array<{ section: string; message: string }>;
} {
  const trxSun = typeof input.account?.balance === 'number' ? String(input.account.balance) : '0';
  return {
    trxSun,
    trxTrx: sunToTrx(trxSun),
    usdt: input.usdt,
    trc20: input.usdt ? [input.usdt] : [],
    queriedAt: new Date().toISOString(),
    errors: input.usdtErrors,
  };
}

export async function getBalances(address: string, networkId: string): Promise<ReturnType<typeof buildBalances>> {
  const net = getNetwork(networkId);
  const [{ data: account }, usdt] = await Promise.all([
    tronClient.getAccount(address, net),
    readUsdtBalance(address, networkId),
  ]);
  return buildBalances({ address, networkId, account, usdt: usdt.usdt, usdtErrors: usdt.errors });
}
