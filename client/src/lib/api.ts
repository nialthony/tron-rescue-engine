import type { NetworkId, ScanResult, PreflightResult, PreparedProposal, MonitorResult } from './types';
import bundledDemo from '../demo/demo-scan.json';
import { getApiBase, isStaticDemoOnly } from './runtimeConfig';

/** True only when the site is a static demo and no backend has been configured. */
export const STATIC_DEMO_ONLY = isStaticDemoOnly();
export { isStaticDemoOnly } from './runtimeConfig';

function staticDemo(network: NetworkId): ScanResult {
  const clone = JSON.parse(JSON.stringify(bundledDemo)) as ScanResult;
  clone.network = network;
  if (clone.overview) {
    clone.overview.network = network;
    clone.overview.networkLabel = `${network === 'mainnet' ? 'Mainnet' : network === 'nile' ? 'Nile Testnet' : 'Shasta Testnet'} (STATIC DEMO DATA)`;
  }
  clone.disclaimer = 'STATIC GITHUB PAGES DEMO — synthetic data bundled with the frontend. No live blockchain request was made. Run the backend locally or configure VITE_API_BASE for real scans.';
  return clone;
}

function requireBackend(feature: string): never {
  throw new Error(
    `${feature} requires the TRON Rescue Engine backend. Open Settings and enter your backend API URL (for example https://your-api.onrender.com), then test the connection. Or deploy the API and set VITE_API_BASE at build time.`
  );
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getApiBase();
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const message =
      typeof body === 'object' && body !== null
        ? ((body as { error?: string; message?: string }).error ?? (body as { message?: string }).message ?? `Request failed (${res.status})`)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return body as T;
}

export const api = {
  health: () => {
    if (!getApiBase() && isStaticDemoOnly()) {
      return Promise.resolve({ status: 'static-demo', networks: [] });
    }
    return request<{ status: string; networks: Array<{ id: NetworkId; label: string; usdtConfigured: boolean }> }>('/api/health');
  },
  demoScan: (network: NetworkId) =>
    isStaticDemoOnly()
      ? Promise.resolve(staticDemo(network))
      : request<ScanResult>(`/api/wallet/scan/demo?network=${network}`),
  scan: (address: string, network: NetworkId, persist = true) => {
    if (isStaticDemoOnly()) return requireBackend('Live wallet scanning');
    return request<ScanResult>('/api/wallet/scan', {
      method: 'POST',
      body: JSON.stringify({ address, network, persist }),
    });
  },
  reportUrl: (reportId: string, format: 'json' | 'csv' | 'html') => `${getApiBase()}/api/reports/${reportId}?format=${format}`,
  rescueWarnings: () =>
    isStaticDemoOnly()
      ? Promise.resolve({
          warning:
            'STATIC DEMO: if another person has access to the same private key, they may submit competing transactions. Resource sponsorship and transaction preparation do not guarantee asset recovery.',
          disclaimer:
            'This GitHub Pages deployment is a static demonstration. No transaction can be prepared, signed, or submitted here. Run the backend to use the full non-custodial rescue workflow.',
        })
      : request<{ warning: string; disclaimer: string }>('/api/rescue/warnings'),
  preflight: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Rescue preflight');
    return request<PreflightResult>('/api/rescue/preflight', { method: 'POST', body: JSON.stringify(payload) });
  },
  estimate: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Resource estimation');
    return request<Record<string, unknown>>('/api/rescue/estimate', { method: 'POST', body: JSON.stringify(payload) });
  },
  prepare: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Transaction preparation');
    return request<PreparedProposal>('/api/rescue/prepare', { method: 'POST', body: JSON.stringify(payload) });
  },
  signingRequest: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Signing request');
    return request<Record<string, unknown>>('/api/rescue/signing-request', { method: 'POST', body: JSON.stringify(payload) });
  },
  submit: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Transaction submission');
    return request<{ submitted: boolean; result: unknown; warning: string }>('/api/rescue/submit', { method: 'POST', body: JSON.stringify(payload) });
  },
  monitor: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Transaction monitoring');
    return request<MonitorResult>('/api/rescue/monitor', { method: 'POST', body: JSON.stringify(payload) });
  },
  prepareDelegation: (payload: Record<string, unknown>) => {
    if (isStaticDemoOnly()) return requireBackend('Energy delegation preparation');
    return request<{ proposalId: string; unsignedTransaction: unknown; warnings: string[] }>('/api/rescue/energy-delegation/prepare', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  audit: () => {
    if (isStaticDemoOnly()) return Promise.resolve({ entries: [] });
    return request<{ entries: Array<Record<string, unknown>> }>('/api/rescue/audit');
  },
  riskRules: () =>
    isStaticDemoOnly()
      ? Promise.resolve({
          rules: {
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
          note: 'Static demo defaults. The backend is not configured.',
        })
      : request<{ rules: Record<string, number>; note: string }>('/api/risk/rules'),
};

export function isValidTronAddress(address: string): boolean {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address.trim());
}