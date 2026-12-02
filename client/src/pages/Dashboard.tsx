import { Link } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import { AddressLink, Badge, Card, DangerBanner, EmptyState, RiskBadge, SectionTitle, Stat, WarningBanner } from '../components/ui';
import { formatDate, formatNumber } from '../lib/format';
import { isStaticDemoOnly } from '../lib/api';

export default function Dashboard() {
  const { scan, lastScanWasDemo } = useScan();

  return (
    <div>
      <SectionTitle
        eyebrow="Operational Overview"
        title="TRON Rescue Engine"
        subtitle="Read-only wallet intelligence and a strictly non-custodial rescue workflow. No private keys, no seed phrases, no automatic broadcasting."
        action={<Link to="/scanner" className="btn-primary">New Wallet Scan</Link>}
      />

      {isStaticDemoOnly() && (
        <div className="mb-5">
          <WarningBanner>
            <strong>STATIC GITHUB PAGES DEMO:</strong> live scanning and rescue transactions are disabled because the backend API is not configured. Load the bundled synthetic demo to explore the interface.
          </WarningBanner>
        </div>
      )}
      {lastScanWasDemo && !isStaticDemoOnly() && (
        <div className="mb-5">
          <WarningBanner>
            <strong>DEMO MODE:</strong> the loaded dataset is synthetic and was not retrieved from a blockchain. Run a real scan to replace it.
          </WarningBanner>
        </div>
      )}

      {!scan ? (
        <EmptyState
          title="No wallet intelligence loaded"
          description="Start with a read-only scan. The scanner validates the TRON address, retrieves balances, history, permissions, and resources, then produces an evidence-based risk assessment."
          action={<Link to="/scanner" className="btn-primary">Open Wallet Scanner</Link>}
        />
      ) : (
        <div className="space-y-5">
          {scan.risk && (scan.risk.category === 'High' || scan.risk.category === 'Critical') && (
            <DangerBanner>
              <strong>Potential compromise indicators detected.</strong> {scan.risk.summary} Review the risk and permission evidence before sending any funds to this wallet.
            </DangerBanner>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="TRX Balance" value={formatNumber(scan.balances?.trxTrx ?? scan.overview?.trxBalanceTrx)} sub={`${formatNumber(scan.balances?.trxSun ?? scan.overview?.trxBalanceSun)} SUN`} tone="info" />
            <Stat label="USDT Balance" value={scan.balances?.usdt?.formattedBalance ?? '—'} sub={scan.balances?.usdt ? 'Official Mainnet contract' : 'Unavailable on this network/scan'} />
            <Stat label="Risk Score" value={scan.risk ? `${scan.risk.score}/100` : '—'} sub={scan.risk?.category ?? 'Not assessed'} tone={scan.risk && scan.risk.score >= 60 ? 'bad' : scan.risk && scan.risk.score >= 30 ? 'warn' : 'good'} />
            <Stat label="Transactions" value={scan.transactions.length} sub={`${scan.transactionMeta.totalIncoming ?? '—'} in · ${scan.transactionMeta.totalOutgoing ?? '—'} out`} />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Card className="card-pad xl:col-span-2">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="label">Wallet</div>
                  <div className="mt-1 font-mono text-sm text-slate-200">{scan.address}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <RiskBadge category={scan.risk?.category} score={scan.risk?.score} />
                  <Badge className="border-ink-600 bg-ink-800 text-slate-300">{scan.network}</Badge>
                  {lastScanWasDemo && <Badge className="border-violet-400/40 bg-violet-400/10 text-violet-200">DEMO</Badge>}
                </div>
              </div>
              <div className="grid gap-x-8 sm:grid-cols-2">
                <Row label="Account status" value={scan.overview?.accountActivated ? 'Activated' : 'Not found / not activated'} />
                <Row label="Last activity" value={formatDate(scan.transactionMeta.lastTransactionTimestamp)} />
                <Row label="Scanned at" value={formatDate(scan.scannedAt)} />
                <Row label="Data errors" value={String(scan.errors.length)} />
                <Row label="Sweeper findings" value={String(scan.sweeper?.findings.length ?? 0)} />
                <Row label="Unexpected signers" value={String(scan.permissions?.unexpectedSigners.length ?? 0)} />
              </div>
            </Card>

            <Card className="card-pad">
              <div className="label mb-3">Quick Actions</div>
              <div className="space-y-2">
                <Link to="/sweeper" className="btn-ghost w-full justify-start">Review sweeper evidence</Link>
                <Link to="/permissions" className="btn-ghost w-full justify-start">Inspect permissions</Link>
                <Link to="/risk" className="btn-ghost w-full justify-start">Open risk assessment</Link>
                <Link to="/rescue" className="btn-ghost w-full justify-start">Prepare rescue workflow</Link>
                <Link to="/reports" className="btn-ghost w-full justify-start">Download report</Link>
              </div>
            </Card>
          </div>

          <Card className="card-pad">
            <div className="label mb-3">Recent Transactions</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px]">
                <thead>
                  <tr>
                    <th className="table-head px-3 py-2">Time</th>
                    <th className="table-head px-3 py-2">Direction</th>
                    <th className="table-head px-3 py-2">Asset</th>
                    <th className="table-head px-3 py-2">Amount</th>
                    <th className="table-head px-3 py-2">Counterparty</th>
                    <th className="table-head px-3 py-2">Status</th>
                    <th className="table-head px-3 py-2">Hash</th>
                  </tr>
                </thead>
                <tbody>
                  {scan.transactions.slice(0, 8).map((tx) => (
                    <tr key={`${tx.hash}-${tx.asset}`}>
                      <td className="table-cell whitespace-nowrap text-slate-400">{formatDate(tx.timestamp)}</td>
                      <td className="table-cell">
                        <Badge className={tx.direction === 'outgoing' ? 'border-rose-400/30 bg-rose-400/10 text-rose-200' : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'}>{tx.direction}</Badge>
                      </td>
                      <td className="table-cell">{tx.asset}</td>
                      <td className="table-cell font-mono">{tx.amount}</td>
                      <td className="table-cell"><AddressLink address={tx.direction === 'outgoing' ? tx.to : tx.from} network={scan.network} /></td>
                      <td className="table-cell">{tx.status}</td>
                      <td className="table-cell font-mono text-xs text-slate-400">{tx.hash.slice(0, 12)}…</td>
                    </tr>
                  ))}
                  {scan.transactions.length === 0 && (
                    <tr><td className="table-cell text-slate-500" colSpan={7}>No transactions in the retrieved window.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-ink-700/60 py-2.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right text-slate-200">{value}</span>
    </div>
  );
}