import { useScan } from '../context/ScanContext';
import { Badge, Card, NoScan, ProgressBar, SectionTitle, Stat, WarningBanner } from '../components/ui';
import { formatDate, formatNumber } from '../lib/format';

export default function Resources() {
  const { scan } = useScan();
  if (!scan) return <NoScan page="Resource Analyzer" />;
  const r = scan.resources;

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Network Resources"
        title="Resource Analyzer"
        subtitle="Energy and Bandwidth availability, staking, and unfreeze state. Resource availability is an estimate and never a promise of transaction success."
      />
      {!r ? <WarningBanner>Resource data could not be retrieved for this scan.</WarningBanner> : (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <Stat label="Energy Available" value={formatNumber(r.energy.available)} sub={`${formatNumber(r.energy.used)} used of ${formatNumber(r.energy.limit)} limit`} tone="info" />
            <Stat label="Bandwidth Available" value={formatNumber(r.bandwidth.available)} sub={`${formatNumber(r.bandwidth.freeAvailable)} free + ${formatNumber((r.bandwidth.available ?? 0) - (r.bandwidth.freeAvailable ?? 0))} staked`} tone="good" />
            <Stat label="Staked for Energy" value={`${formatNumber(Number(r.stakedForEnergySun) / 1e6)} TRX`} sub={`${formatNumber(r.stakedForEnergySun)} SUN`} />
            <Stat label="Staked for Bandwidth" value={`${formatNumber(Number(r.stakedForBandwidthSun) / 1e6)} TRX`} sub={`${formatNumber(r.stakedForBandwidthSun)} SUN`} />
            <Stat
              label="Delegated Energy (received)"
              value={r.delegatedEnergySun !== null ? `${formatNumber(Number(r.delegatedEnergySun) / 1e6)} TRX` : '—'}
              sub={r.delegatedEnergySun !== null ? 'TRX-denominated stake delegated to this account' : 'Not returned by node'}
              tone="info"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="card-pad">
              <div className="label mb-4">Energy</div>
              <div className="mb-2 flex justify-between text-sm"><span className="text-slate-400">Used</span><span>{formatNumber(r.energy.used)} / {formatNumber(r.energy.limit)}</span></div>
              <ProgressBar value={r.energy.used ?? 0} max={Math.max(1, r.energy.limit ?? 1)} tone="cyan" />
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <Metric label="Available" value={formatNumber(r.energy.available)} />
                <Metric label="Network limit" value={formatNumber(r.energy.totalNetworkLimit)} />
              </div>
            </Card>
            <Card className="card-pad">
              <div className="label mb-4">Bandwidth</div>
              <div className="mb-2 flex justify-between text-sm"><span className="text-slate-400">Used</span><span>{formatNumber(r.bandwidth.used)} / {formatNumber(r.bandwidth.limit)}</span></div>
              <ProgressBar value={r.bandwidth.used ?? 0} max={Math.max(1, r.bandwidth.limit ?? 1)} tone="green" />
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <Metric label="Free available" value={formatNumber(r.bandwidth.freeAvailable)} />
                <Metric label="Total available" value={formatNumber(r.bandwidth.available)} />
              </div>
            </Card>
          </div>

          <Card className="card-pad">
            <div className="label mb-4">Transaction feasibility estimates</div>
            <div className="grid gap-4 xl:grid-cols-2">
              {r.estimates.map((e) => (
                <div key={e.operation} className="rounded-xl border border-ink-700 bg-ink-900/60 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-100">{e.operation}</h3>
                    <Badge className={e.feasible === true ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : e.feasible === false ? 'border-rose-400/30 bg-rose-400/10 text-rose-200' : 'border-slate-500/30 bg-slate-500/10 text-slate-300'}>
                      {e.feasible === true ? 'Likely enough resources' : e.feasible === false ? 'May burn TRX' : 'Requires live estimate'}
                    </Badge>
                  </div>
                  <div className="mt-2 flex gap-4 text-xs text-slate-400">
                    <span>Energy: {e.energyRequired ?? 'dynamic'}</span>
                    <span>Bandwidth: {e.bandwidthRequired ?? 'dynamic'}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{e.explanation}</p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="card-pad">
              <div className="label mb-3">Unfreeze schedule</div>
              {r.unfreezeSchedule.length === 0 ? <p className="text-sm text-slate-500">No pending unfreeze entries returned.</p> : (
                <div className="space-y-2">
                  {r.unfreezeSchedule.map((u, i) => (
                    <div key={`${u.type}-${i}`} className="flex items-center justify-between rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2 text-sm">
                      <span>{u.type}</span>
                      <span className="font-mono">{formatNumber(Number(u.amountSun) / 1e6)} TRX</span>
                      <span className="text-xs text-slate-400">{formatDate(u.expireTime)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card className="card-pad">
              <div className="label mb-3">Notes & limitations</div>
              <ul className="space-y-1.5 text-xs text-slate-400">
                {r.notes.map((n) => <li key={n}>• {n}</li>)}
              </ul>
              <div className="mt-3 text-xs text-slate-500">Queried at {formatDate(r.queriedAt)}</div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-ink-700 bg-ink-900/60 p-3"><div className="text-[11px] uppercase tracking-wider text-slate-500">{label}</div><div className="mt-1 font-mono text-slate-200">{value}</div></div>;
}
