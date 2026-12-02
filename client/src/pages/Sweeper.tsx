import { useScan } from '../context/ScanContext';
import { Badge, Card, DangerBanner, NoScan, SectionTitle, SuspicionBadge, TxLink, WarningBanner } from '../components/ui';
import { formatDate } from '../lib/format';

export default function Sweeper() {
  const { scan, lastScanWasDemo } = useScan();
  if (!scan) return <NoScan page="Sweeper Detection" />;
  const report = scan.sweeper;

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Heuristic Detection"
        title="Sweeper Detection"
        subtitle="Identifies patterns consistent with automated balance sweeping. Findings include supporting transaction hashes, timestamps, confidence, and limitations."
        action={lastScanWasDemo ? <Badge className="border-violet-400/40 bg-violet-400/10 text-violet-200">DEMO DATA</Badge> : undefined}
      />

      <div className="mb-5">
        <DangerBanner>
          <strong>WARNING:</strong> if another person has access to the same private key, they may submit competing transactions. Resource sponsorship and transaction preparation do not guarantee asset recovery. Do not send additional TRX to a wallet that is automatically swept without understanding the risk.
        </DangerBanner>
      </div>

      {!report ? (
        <WarningBanner>No sweeper analysis is available for this scan. Transaction history may have been unavailable.</WarningBanner>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="card-pad"><div className="label">Transactions analyzed</div><div className="mt-2 text-2xl font-bold">{report.analyzedTransactionCount}</div></Card>
            <Card className="card-pad"><div className="label">TRC20 transfers</div><div className="mt-2 text-2xl font-bold">{report.analyzedTrc20Count}</div></Card>
            <Card className="card-pad"><div className="label">Findings</div><div className="mt-2 text-2xl font-bold">{report.findings.length}</div></Card>
          </div>

          {report.notes.length > 0 && (
            <Card className="card-pad">
              <div className="label mb-2">Method limitations</div>
              <ul className="space-y-1.5 text-sm text-slate-400">
                {report.notes.map((n) => <li key={n}>• {n}</li>)}
              </ul>
            </Card>
          )}

          <div className="space-y-4">
            {report.findings.map((finding) => (
              <Card key={finding.id} className="card-pad">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <SuspicionBadge classification={finding.classification} />
                    <Badge className="border-ink-600 bg-ink-800 text-slate-300">confidence: {finding.confidence}</Badge>
                    <span className="font-mono text-xs text-slate-500">{finding.id}</span>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-200">{finding.reason}</p>

                {finding.relevantTimestamps.length > 0 && (
                  <div className="mt-3">
                    <div className="label mb-1.5">Relevant timestamps</div>
                    <div className="flex flex-wrap gap-1.5">
                      {finding.relevantTimestamps.slice(0, 12).map((ts) => (
                        <span key={ts} className="rounded-md border border-ink-600 bg-ink-900 px-2 py-1 font-mono text-[10px] text-slate-400">{formatDate(ts)}</span>
                      ))}
                    </div>
                  </div>
                )}

                {finding.supportingTxHashes.length > 0 && (
                  <div className="mt-3">
                    <div className="label mb-1.5">Supporting transactions ({finding.supportingTxHashes.length})</div>
                    <div className="flex flex-wrap gap-2">
                      {finding.supportingTxHashes.slice(0, 20).map((hash) => <TxLink key={hash} hash={hash} network={scan.network} />)}
                    </div>
                  </div>
                )}

                <div className="mt-4 rounded-xl border border-ink-700 bg-ink-900/60 p-3">
                  <div className="label mb-1.5">Limitations of this evidence</div>
                  <ul className="space-y-1 text-xs text-slate-400">
                    {finding.limitations.map((l) => <li key={l}>• {l}</li>)}
                  </ul>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
