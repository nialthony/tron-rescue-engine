import { useEffect, useState } from 'react';
import { api, STATIC_DEMO_ONLY } from '../lib/api';
import { useScan } from '../context/ScanContext';
import { Badge, Card, SectionTitle, WarningBanner } from '../components/ui';
import type { NetworkId } from '../lib/types';

export default function Settings() {
  const { network, setNetwork, demoMode, setDemoMode } = useScan();
  const [health, setHealth] = useState<{ status: string; networks: Array<{ id: NetworkId; label: string; usdtConfigured: boolean }> } | null>(null);
  const [rules, setRules] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.health().then(setHealth).catch((e) => setError(e.message));
    api.riskRules().then((r) => setRules(r.rules)).catch(() => undefined);
  }, []);

  return (
    <div>
      <SectionTitle eyebrow="Configuration" title="Settings" subtitle="Network selection, demo mode, API health, and the active risk-scoring configuration. API keys are configured server-side only." />

      {error && (
        <div className="mb-5">
          <WarningBanner>
            {STATIC_DEMO_ONLY
              ? 'Static GitHub Pages demo: the backend API is intentionally not configured. Live scanning and rescue transactions are unavailable.'
              : `API health could not be retrieved: ${error}. Is the backend running and is VITE_API_BASE correct?`}
          </WarningBanner>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="card-pad">
          <div className="label mb-3">Network</div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(['mainnet', 'nile', 'shasta'] as NetworkId[]).map((n) => (
              <button key={n} onClick={() => setNetwork(n)} className={`rounded-xl border p-3 text-left ${network === n ? 'border-cyber-cyan/60 bg-cyber-cyan/10' : 'border-ink-600 bg-ink-900/60'}`}>
                <div className="text-sm font-semibold capitalize text-slate-100">{n}</div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {health?.networks.find((x) => x.id === n)?.usdtConfigured ? 'USDT contract configured' : 'No USDT contract assumed'}
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="card-pad">
          <div className="label mb-3">Demo mode</div>
          <p className="text-sm text-slate-400">Demo mode loads a clearly labeled synthetic dataset. It never issues blockchain requests and must not be confused with live data.</p>
          <label className="mt-4 flex items-center gap-3 text-sm text-slate-200">
            <input type="checkbox" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} />
            Show demo-mode indicator in the header
          </label>
          <div className="mt-3">{demoMode ? <Badge className="border-violet-400/40 bg-violet-400/10 text-violet-200">DEMO MODE ON</Badge> : <Badge className="border-ink-600 bg-ink-800 text-slate-300">Live mode</Badge>}</div>
        </Card>

        <Card className="card-pad">
          <div className="label mb-3">API status</div>
          {health ? (
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Backend healthy</div>
              <div className="text-slate-400">Phase 1: <span className="text-slate-200">read-only</span></div>
              <div className="text-slate-400">Phase 2: <span className="text-slate-200">non-custodial unsigned proposals</span></div>
              <div className="text-slate-400">Private key handling: <span className="text-emerald-300">never requested, never stored</span></div>
            </div>
          ) : <p className="text-sm text-slate-500">No health response.</p>}
        </Card>

        <Card className="card-pad">
          <div className="label mb-3">Security posture</div>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>✓ No private-key input or storage</li>
            <li>✓ No seed-phrase input or storage</li>
            <li>✓ No automatic transaction signing or broadcasting</li>
            <li>✓ Explicit confirmation before submission</li>
            <li>✓ Rate-limited API with input validation</li>
            <li>✓ Sensitive field names stripped from audit logs</li>
          </ul>
        </Card>
      </div>

      <Card className="card-pad mt-5">
        <div className="label mb-3">Active risk scoring rules</div>
        <p className="mb-4 text-xs text-slate-400">These weights are configurable via <span className="font-mono">RISK_RULES_PATH</span> or <span className="font-mono">config/risk-rules.json</span>. They are heuristic and documented.</p>
        {rules ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(rules).map(([key, value]) => (
              <div key={key} className="rounded-lg border border-ink-700 bg-ink-900/60 p-3">
                <div className="font-mono text-[10px] text-slate-500">{key}</div>
                <div className="mt-1 text-lg font-semibold text-slate-100">{value}</div>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-slate-500">Risk rules unavailable.</p>}
      </Card>
    </div>
  );
}