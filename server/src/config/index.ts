import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().optional(),
  SERVER_PORT: z.coerce.number().int().positive().optional(),
  APP_ENV: z.string().default('development'),
  /** Number of trusted reverse-proxy hops (Render/Railway use one). */
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).optional(),
  DATABASE_URL: z.string().default('./data/tron-rescue.db'),
  CORS_ORIGIN: z.string().optional(),
  CORS_ORIGINS: z.string().optional(),
  TRON_MAINNET_ENDPOINT: z.string().url().default('https://api.trongrid.io'),
  TRON_NILE_ENDPOINT: z.string().url().default('https://nile.trongrid.io'),
  TRON_SHASTA_ENDPOINT: z.string().url().default('https://api.shasta.trongrid.io'),
  TRONGRID_API_KEY: z.string().optional().default(''),
  RISK_RULES_PATH: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast on invalid configuration, without printing secrets.
  throw new Error(`Invalid environment configuration: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`);
}

const env = parsed.data;

export type NetworkId = 'mainnet' | 'nile' | 'shasta';

export interface NetworkConfig {
  id: NetworkId;
  /** Short label used by the UI. */
  label: string;
  /** Alias of label for callers that prefer `name`. */
  name: string;
  fullHost: string;
  /** TronGrid-compatible indexer root. Defaults to fullHost. */
  indexerBase: string;
  /** Explorer UI root. */
  explorerBase: string;
  /** Alias of explorerBase for callers that prefer `explorer`. */
  explorer: string;
  usdtContract: string | null;
  usdtDecimals: number | null;
  chainId: string;
}

export const USDT_MAINNET_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
/** Backwards-compatible alias. */
export const USDT_MAINNET = USDT_MAINNET_CONTRACT;

export const config = {
  appEnv: env.APP_ENV,
  nodeEnv: env.NODE_ENV,
  port: env.SERVER_PORT ?? env.PORT ?? 4000,
  trustProxy: env.TRUST_PROXY ?? 0,
  databaseUrl: env.DATABASE_URL,
  tronGridApiKey: env.TRONGRID_API_KEY ?? '',
  corsOrigins: (env.CORS_ORIGINS ?? env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  riskRulesPath: env.RISK_RULES_PATH ?? '',
  isTest: env.NODE_ENV === 'test' || process.env.VITEST === 'true',
  isProduction: env.NODE_ENV === 'production',
};

export const isProduction = config.isProduction;
export const databasePath = path.isAbsolute(config.databaseUrl)
  ? config.databaseUrl
  : path.resolve(process.cwd(), config.databaseUrl);

function makeNetwork(input: {
  id: NetworkId;
  label: string;
  fullHost: string;
  explorerBase: string;
  usdtContract: string | null;
  usdtDecimals: number | null;
  chainId: string;
}): NetworkConfig {
  return {
    ...input,
    name: input.label,
    explorer: input.explorerBase,
    indexerBase: input.fullHost,
  };
}

export const NETWORKS: Record<NetworkId, NetworkConfig> = {
  mainnet: makeNetwork({
    id: 'mainnet',
    label: 'Mainnet',
    fullHost: env.TRON_MAINNET_ENDPOINT,
    explorerBase: 'https://tronscan.org',
    usdtContract: USDT_MAINNET_CONTRACT,
    usdtDecimals: 6,
    chainId: '0x2b6653dc',
  }),
  nile: makeNetwork({
    id: 'nile',
    label: 'Nile Testnet',
    fullHost: env.TRON_NILE_ENDPOINT,
    explorerBase: 'https://nile.tronscan.org',
    usdtContract: null,
    usdtDecimals: null,
    chainId: '0xcd8690dc',
  }),
  shasta: makeNetwork({
    id: 'shasta',
    label: 'Shasta Testnet',
    fullHost: env.TRON_SHASTA_ENDPOINT,
    explorerBase: 'https://shasta.tronscan.org',
    usdtContract: null,
    usdtDecimals: null,
    chainId: '0x94a9059e',
  }),
};

/** Alias of NETWORKS for callers that prefer lower-case. */
export const networks = NETWORKS;

export function getNetwork(id: string): NetworkConfig {
  if (id === 'mainnet' || id === 'nile' || id === 'shasta') return NETWORKS[id];
  throw new Error(`Unsupported network: ${id}`);
}