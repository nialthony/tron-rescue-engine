import { ReactNode, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import { Badge } from './ui';
import { isStaticDemoOnly } from '../lib/api';

const nav = [
  { to: '/', label: 'Dashboard', icon: 'M4 13h6V4H4v9zm0 7h6v-4H4v4zm10 0h6v-9h-6v9zm0-16v4h6V4h-6z' },
  { to: '/scanner', label: 'Wallet Scanner', icon: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z' },
  { to: '/transactions', label: 'Transaction Explorer', icon: 'M4 7h16M4 12h16M4 17h10' },
  { to: '/sweeper', label: 'Sweeper Detection', icon: 'M13 2L4 14h6l-1 8 9-12h-6l1-8z' },
  { to: '/permissions', label: 'Permission Analyzer', icon: 'M12 11a3 3 0 100-6 3 3 0 000 6zm0 2c-4 0-7 2-7 5v2h14v-2c0-3-3-5-7-5z' },
  { to: '/resources', label: 'Resource Analyzer', icon: 'M4 19V9m6 10V5m6 14v-7m4 7H2' },
  { to: '/risk', label: 'Risk Assessment', icon: 'M12 9v4m0 4h.01M10.3 3.7L2.6 17a2 2 0 001.7 3h15.4a2 2 0 001.7-3L13.7 3.7a2 2 0 00-3.4 0z' },
  { to: '/rescue', label: 'Rescue Workflow', icon: 'M5 12h14M13 6l6 6-6 6' },
  { to: '/reports', label: 'Reports', icon: 'M7 3h7l5 5v13H7V3zm7 0v5h5M10 13h6M10 17h6' },
  { to: '/settings', label: 'Settings', icon: 'M12 8a4 4 0 100 8 4 4 0 000-8zm9 4a7 7 0 01-.2 1.6l2 1.6-2 3.4-2.4-1a7 7 0 01-2.8 1.6L15 21h-4l-.6-2.8a7 7 0 01-2.8-1.6l-2.4 1-2-3.4 2-1.6A7 7 0 013 12a7 7 0 01.2-1.6l-2-1.6 2-3.4 2.4 1A7 7 0 018.4 4.8L9 2h4l.6 2.8a7 7 0 012.8 1.6l2.4-1 2 3.4-2 1.6c.2.5.2 1 .2 1.6z' },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { scan, network, demoMode, lastScanWasDemo } = useScan();
  const [open, setOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <aside className={`fixed inset-y-0 left-0 z-40 w-[264px] transform border-r border-ink-700/70 bg-ink-900/95 backdrop-blur-xl transition-transform lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-ink-700/70 px-5 py-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyber-cyan/30 bg-cyber-cyan/10 text-cyber-cyan">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4z"/><path d="M13 7l-4 6h3l-1 4 4-6h-3l1-4z" fill="currentColor" stroke="none"/></svg>
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide text-slate-50">TRON RESCUE</div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-cyber-cyan">Engine</div>
            </div>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto p-3">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                end={item.to === '/'}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></svg>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="border-t border-ink-700/70 p-4 text-xs text-slate-500">
            <div className="mb-2 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.8)]" />
              Phase 1 read-only · Phase 2 non-custodial
            </div>
            <div className="font-mono">{network.toUpperCase()}</div>
            {scan && <div className="mt-1 truncate font-mono text-[10px]" title={scan.address}>{scan.address}</div>}
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-ink-700/70 bg-ink-950/80 px-4 py-3 backdrop-blur-xl md:px-8">
          <div className="flex items-center gap-3">
            <button className="btn-ghost px-2.5 py-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
            <div className="hidden text-sm text-slate-400 md:block">
              {nav.find((n) => n.to === location.pathname)?.label ?? 'TRON Rescue Engine'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isStaticDemoOnly() && <Badge className="border-violet-400/40 bg-violet-400/10 text-violet-200">STATIC PAGES DEMO</Badge>}
            {(demoMode || lastScanWasDemo) && <Badge className="border-violet-400/40 bg-violet-400/10 text-violet-200">DEMO DATA</Badge>}
            <Badge className="border-emerald-400/30 bg-emerald-400/10 text-emerald-200">No private keys</Badge>
            <Badge className="border-cyber-cyan/30 bg-cyber-cyan/10 text-cyber-cyan">{network}</Badge>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}