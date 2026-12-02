import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, isValidTronAddress } from '../lib/api';
import { useScan } from '../context/ScanContext';
import { DEMO_ADDRESS } from '../context/demoConstants';
import type { NetworkId } from '../lib/types';
import { Badge, Card, ErrorBanner, SectionTitle, Spinner, SuccessBanner, WarningBanner } from '../components/ui';
import { isStaticDemoOnly } from '../lib/api';
import { formatDate } from '../lib/format';

const networks: Array<{ id: NetworkId; label: string; note: string }> = [
  { id: 'mainnet', label: 'Mainnet', note: 'Live TRON network — official USDT contract configured.' },
  { id: 'nile', label: 'Nile Testnet', note: 'Test network — no official USDT contract assumed.' },
  { id: 'shasta', label: 'Shasta Testnet', note: 'Test network — no official USDT contract assumed.' },
];

export default function Scanner() {
  const { address, setAddress, network, setNetwork, setScan, setDemoMode } = useScan();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const navigate = useNavigate();

  const valid = isValidTronAddress(address);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!valid) {
      setError('Enter a valid TRON Base58Check address. TRON addresses start with T and are 34 characters long.');
      return;
    }
    setLoading(true);
    try {
      const scan = await api.scan(address.trim(), network, true);
      setScan(scan);
      setDemoMode(false);
      setNotice(`Scan completed at ${formatDate(scan.scannedAt)}. ${scan.errors.length ? `${scan.errors.length} section(s) could not be fully retrieved.` : 'All sections retrieved.'}`);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setLoading(false);
    }
  }

  async function loadDemo() {
    setDemoLoading(true);
    setError(null);
    setNotice(null);
    try {
      const scan = await api.demoScan(network);
      setScan(scan);
      setAddress(DEMO_ADDRESS);
      setDemoMode(true);
      setNotice('Demo dataset loaded. This is synthetic data, not live blockchain data.');
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load demo');
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Read-Only"
        title="Wallet Scanner"
        subtitle="Inspect balances, transaction history, permissions, and resources. This module never requests private keys, signs transactions, or broadcasts anything."
      />

      {isStaticDemoOnly() && (
        <div className="mb-5">
          <WarningBanner>
            <strong>Static GitHub Pages demo:</strong> live wallet scanning and rescue transactions need the backend API. You can load the bundled synthetic demo to explore the dashboard. To enable live scans, deploy the server and set the <span className="font-mono">VITE_API_BASE</span> repository variable, then re-run the Pages workflow.
          </WarningBanner>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Card className="card-pad">
          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label className="label mb-2 block">TRON Wallet Address</label>
              <input
                className="input font-mono"
                placeholder="T…"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                spellCheck={false}
                autoComplete="off"
              />
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className={address ? (valid ? 'text-emerald-300' : 'text-rose-300') : 'text-slate-500'}>
                  {address ? (valid ? 'Valid Base58Check format' : 'Invalid address format or checksum') : 'Base58Check validation runs before any network request.'}
                </span>
                <button type="button" className="text-cyber-cyan hover:underline" onClick={() => setAddress(DEMO_ADDRESS)}>Use demo address</button>
              </div>
            </div>

            <div>
              <label className="label mb-2 block">Network</label>
              <div className="grid gap-3 sm:grid-cols-3">
                {networks.map((n) => (
                  <button
                    type="button"
                    key={n.id}
                    onClick={() => setNetwork(n.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      network === n.id ? 'border-cyber-cyan/60 bg-cyber-cyan/10' : 'border-ink-600 bg-ink-900/60 hover:border-ink-500'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-100">{n.label}</div>
                    <div className="mt-1 text-[11px] leading-relaxed text-slate-400">{n.note}</div>
                  </button>
                ))}
              </div>
            </div>

            {error && <ErrorBanner message={error} />}
            {notice && <SuccessBanner>{notice}</SuccessBanner>}

            <div className="flex flex-wrap gap-3">
              <button className="btn-primary" disabled={loading || !valid} type="submit">
                {loading ? <Spinner label="Scanning…" /> : 'Run Read-Only Scan'}
              </button>
              <button className="btn-ghost" type="button" onClick={loadDemo} disabled={demoLoading}>
                {demoLoading ? <Spinner label="Loading demo…" /> : 'Load Demo Data'}
              </button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="card-pad">
            <div className="label mb-3">What the scanner checks</div>
            <ul className="space-y-2.5 text-sm text-slate-300">
              {[ 'TRX and TRC20 balances with contract verification', 'Native and TRC20 transaction history', 'Owner, Active, and Witness permissions', 'Operations bitmap decoded from Tron.proto', 'Energy, Bandwidth, staking and unfreeze state', 'Sweeper-like patterns with supporting transaction hashes', 'Transparent 0–100 heuristic risk score' ].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyber-cyan" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
          <WarningBanner>
            <strong>Important:</strong> a valid address format does not prove ownership, and a low risk score does not prove safety. The scanner never asks for a private key or seed phrase.
          </WarningBanner>
          <Card className="card-pad">
            <div className="label mb-2">Data provenance</div>
            <div className="space-y-2 text-xs text-slate-400">
              <p><Badge className="border-emerald-400/30 bg-emerald-400/10 text-emerald-200">On-chain confirmed</Badge> account state, balances, permissions, resources.</p>
              <p><Badge className="border-sky-400/30 bg-sky-400/10 text-sky-200">API-indexed</Badge> transaction history; may lag behind the chain tip.</p>
              <p><Badge className="border-amber-400/30 bg-amber-400/10 text-amber-200">Estimated</Badge> resource sufficiency and burn estimates.</p>
              <p><Badge className="border-slate-500/30 bg-slate-500/10 text-slate-300">Unavailable</Badge> any section that failed is explicitly marked.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}