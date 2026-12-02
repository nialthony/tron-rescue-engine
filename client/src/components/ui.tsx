import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { riskColor, shortAddress, suspicionColor } from '../lib/format';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function SectionTitle({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <div className="label mb-1.5 text-cyber-cyan">{eyebrow}</div>}
        <h1 className="text-2xl font-bold tracking-tight text-slate-50 md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-3xl text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub, tone = 'default' }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'default' | 'good' | 'warn' | 'bad' | 'info' }) {
  const tones = {
    default: 'text-slate-50',
    good: 'text-emerald-300',
    warn: 'text-amber-300',
    bad: 'text-rose-300',
    info: 'text-cyber-cyan',
  };
  return (
    <Card className="card-pad">
      <div className="label">{label}</div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${tones[tone]}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
    </Card>
  );
}

export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`chip ${className}`}>{children}</span>;
}

export function RiskBadge({ category, score }: { category?: string; score?: number }) {
  return (
    <span className={`chip ${riskColor(category)}`}>
      {category ?? 'Unknown'}
      {typeof score === 'number' ? ` · ${score}/100` : ''}
    </span>
  );
}

export function SuspicionBadge({ classification }: { classification: string }) {
  return <span className={`chip ${suspicionColor(classification)}`}>{classification}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <Card className="card-pad flex flex-col items-center justify-center py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyber-cyan/30 bg-cyber-cyan/10 text-cyber-cyan">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/><path d="M9 12l2 2 4-4"/></svg>
      </div>
      <h3 className="text-lg font-semibold text-slate-100">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function AddressLink({ address, network, chars = 6 }: { address: string; network: string; chars?: number }) {
  const base = network === 'nile' ? 'https://nile.tronscan.org' : network === 'shasta' ? 'https://shasta.tronscan.org' : 'https://tronscan.org';
  return (
    <a href={`${base}/#/address/${address}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-cyber-cyan hover:underline" title={address}>
      {shortAddress(address, chars, chars)}
    </a>
  );
}

export function TxLink({ hash, network }: { hash: string; network: string }) {
  const base = network === 'nile' ? 'https://nile.tronscan.org' : network === 'shasta' ? 'https://shasta.tronscan.org' : 'https://tronscan.org';
  return (
    <a href={`${base}/#/transaction/${hash}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-cyber-cyan hover:underline" title={hash}>
      {shortAddress(hash, 8, 8)}
    </a>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2.5 text-sm text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-cyber-cyan/30 border-t-cyber-cyan" />
      {label}
    </div>
  );
}

export function ProgressBar({ value, max = 100, tone = 'cyan' }: { value: number; max?: number; tone?: 'cyan' | 'green' | 'amber' | 'red' }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const colors = { cyan: 'bg-cyber-cyan', green: 'bg-cyber-green', amber: 'bg-cyber-amber', red: 'bg-cyber-red' };
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ink-700">
      <div className={`h-full rounded-full transition-all ${colors[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function RiskGauge({ score, category }: { score: number; category: string }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const stroke = category === 'Critical' || category === 'High' ? '#fb7185' : category === 'Elevated' || category === 'Guarded' ? '#fbbf24' : '#34d399';
  return (
    <div className="relative flex h-36 w-36 items-center justify-center">
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 128 128">
        <circle cx="64" cy="64" r={radius} fill="none" stroke="#1d2938" strokeWidth="10" />
        <circle cx="64" cy="64" r={radius} fill="none" stroke={stroke} strokeWidth="10" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} />
      </svg>
      <div className="text-center">
        <div className="text-3xl font-bold text-slate-50">{score}</div>
        <div className="text-[10px] uppercase tracking-widest text-slate-400">/ 100</div>
      </div>
    </div>
  );
}

export function KeyValue({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex flex-col gap-1 border-b border-ink-700/60 py-2.5 last:border-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <span className="text-xs uppercase tracking-wider text-slate-500">{label}</span>
      <span className={`text-sm text-slate-200 sm:text-right ${mono ? 'font-mono text-xs break-all' : ''}`}>{value}</span>
    </div>
  );
}

export function NoScan({ page }: { page: string }) {
  return (
    <EmptyState
      title={`No scan loaded for ${page}`}
      description="Run a wallet scan or load the clearly labeled demo dataset to populate this view."
      action={<Link to="/scanner" className="btn-primary">Open Wallet Scanner</Link>}
    />
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return <div className="danger-banner"><strong>Error:</strong> {message}</div>;
}

export function WarningBanner({ children }: { children: ReactNode }) {
  return <div className="warning-banner">{children}</div>;
}

export function DangerBanner({ children }: { children: ReactNode }) {
  return <div className="danger-banner">{children}</div>;
}

export function SuccessBanner({ children }: { children: ReactNode }) {
  return <div className="success-banner">{children}</div>;
}

export function JsonViewer({ value }: { value: unknown }) {
  return (
    <pre className="max-h-[480px] overflow-auto rounded-xl border border-ink-700 bg-ink-950 p-4 text-xs leading-relaxed text-slate-300">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: Array<{ id: string; label: string }>; active: string; onChange: (id: string) => void }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2 border-b border-ink-700/70 pb-3">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            active === t.id ? 'bg-cyber-cyan/15 text-cyber-cyan' : 'text-slate-400 hover:bg-ink-800 hover:text-slate-200'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}