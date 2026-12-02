import { useEffect, useState } from 'react';
import { api, isStaticDemoOnly } from '../lib/api';
import { clearApiBase, getApiBase, getApiBaseSource, setApiBase, STATIC_DEMO_BUILD } from '../lib/runtimeConfig';
import { useScan } from '../context/ScanContext';
import { Badge, Card, ErrorBanner, SectionTitle, Spinner, SuccessBanner, WarningBanner } from '../components/ui';
import type { NetworkId } from '../lib/types';

export default function Settings() {
  const { network, setNetwork, demoMode, setDemoMode } = useScan();
  const [health, setHealth] = useState<{ status: string; networks: Array<{ id: NetworkId; label: string; usdtConfigured: boolean }> } | null>(null);
  const [rules, setRules] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apiUrl, setApiUrl] = useState(getApiBase());
  const [apiSource, setApiSource] = useState(getApiBaseSource());
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function refreshHealth() {
    try {
      const h = await api.health();
      if (h.status === 'static-demo') {
        setHealth(null);
        return;
      }
      setHealth(h);
      setError(null);
    } catch (e) {
      setHealth(null);
      setError(e instanceof Error ? e.message : 'API health could not be retrieved.');
    }
  }

  useEffect(() => {
    refreshHealth();
    api.riskRules().then((r) => setRules(r.rules)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function testConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const base = apiUrl.trim().replace(/\/$/, '');
      if (!base) throw new Error('Enter a backend API URL first.');
      const res = await fetch(`${base}/api/health`, { headers: { Accept: 'application/json' } });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body || body.status !== 'ok') {
        throw new Error(`Backend returned HTTP ${res.status}. Check the URL and CORS configuration.`);
      }
      setTestResult({ ok: true, message: `Connected to ${body.app ?? 'TRON Rescue Engine'} (${base}).` });
    } catch (e) {
      setTestResult({
        ok: false,
        message:
          e instanceof Error
            ? `${e.message} If this is a browser CORS error, ensure the backend allows the GitHub Pages origin.`
            : 'Connection failed.',
      });
    } finally {
      setTesting(false);
    }
  }

  function saveApiUrl() {
    setTestResult(null);
    try {
      setApiBase(apiUrl);
      setApiSource(getApiBaseSource());
      // Re-evaluate static-demo mode with the new backend URL.
      window.location.reload();
    } catch (e) {
      setTestResult({ ok: false, message: e instanceof Error ? e.message : 'Invalid API URL.' });
    }
  }

  function resetApiUrl() {
    clearApiBase();
    setApiUrl('');
    setApiSource(getApiBaseSource());
    window.location.reload();
  }

  const staticDemo = isStaticDemoOnly();

  return (
    <div>
      <SectionTitle eyebrow="Configuration" title="Settings" subtitle="Network selection, backend connection, demo mode, API health, and the active risk-scoring configuration. API keys are configured server-side only." />

      {error && !staticDemo && (
        <div className="mb-5">
          <WarningBanner>
            API health could not be retrieved: {error}. Check that the backend is running, the URL is correct, and CORS allows this origin.
          </WarningBanner>
        </div>
      )}

      <div className="mb-5">
        <Card className="card-pad">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="label">Backend API Connection</div>
              <p className="mt-1 max-w-2xl text-sm text-slate-400">
                A static GitHub Pages frontend needs a running backend for live scans and rescue transactions. Enter the HTTPS origin of your deployed API here. It is saved only in this browser's localStorage.
              </p>
            </div>
            <Badge className={staticDemo ? 'border-violet-400/40 bg-violet-400/10 text-violet-200' : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'}>
              {staticDemo ? 'STATIC DEMO' : 'BACKEND CONFIGURED'}
            </Badge>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto_auto]">
            <input
              className="input font-mono"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://tron-rescue-api.onrender.com"
              spellCheck={false}
              autoComplete="off"
            />
            <button className="btn-ghost" onClick={testConnection} disabled={testing}>
              {testing ? <Spinner label="Testing…" /> : 'Test Connection'}
            </button>
            <button className="btn-primary" onClick={saveApiUrl}>Save & Reload</button>
          </div>
          {testResult && (
            <div className="mt-3">
              {testResult.ok ? <SuccessBanner>{testResult.message}</SuccessBanner> : <ErrorBanner message={testResult.message} />}
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>
              Active source: <strong className="text-slate-300">{apiSource === 'runtime' ? 'browser setting' : apiSource === 'build' ? 'build-time VITE_API_BASE' : 'none'}</strong>
            </span>
            {STATIC_DEMO_BUILD && <span>· Static demo build</span>}
            {apiSource !== 'none' && <button className="text-cyber-cyan hover:underline" onClick={resetApiUrl}>Reset to build-time default</button>}
          </div>
          <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">
            Use HTTPS in production. The backend must allow this site's origin via CORS. A backend URL is not a secret; never enter private keys, seed phrases, or API admin tokens here.
          </div>
        </Card>
      </div>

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
          ) : <p className="text-sm text-slate-500">{staticDemo ? 'No backend configured. Enter an API URL above to enable live scans.' : 'No health response.'}</p>}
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