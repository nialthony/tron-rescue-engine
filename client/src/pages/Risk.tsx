import { useScan } from '../context/ScanContext';
import { Badge, Card, NoScan, RiskBadge, RiskGauge, SectionTitle, WarningBanner } from '../components/ui';
import { Link } from 'react-router-dom';

export default function Risk() {
  const { scan } = useScan();
  if (!scan) return <NoScan page="Risk Assessment" />;
  const risk = scan.risk;

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Transparent Scoring"
        title="Risk Assessment"
        subtitle="A configurable 0–100 heuristic score. Every point is tied to an indicator with evidence and limitations. The score is not proof of compromise."
        action={risk && <Link to="/rescue" className="btn-primary">Open Rescue Workflow</Link>}
      />

      {!risk ? <WarningBanner>Risk assessment is unavailable for this scan.</WarningBanner> : (
        <div className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
            <Card className="card-pad flex flex-col items-center justify-center text-center">
              <RiskGauge score={risk.score} category={risk.category} />
              <div className="mt-3"><RiskBadge category={risk.category} score={risk.score} /></div>
              <div className="mt-2 text-xs text-slate-400">Confidence: <strong className="text-slate-200">{risk.confidence}</strong></div>
            </Card>
            <Card className="card-pad">
              <div className="label mb-2">Assessment summary</div>
              <p className="text-sm leading-relaxed text-slate-200">{risk.summary}</p>
              <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">
                {risk.disclaimer}
              </div>
              <div className="mt-4">
                <div className="label mb-2">Recommended next steps</div>
                <ul className="space-y-2 text-sm text-slate-300">
                  {risk.recommendedNextSteps.map((s) => <li key={s} className="flex gap-2"><span className="text-cyber-cyan">›</span>{s}</li>)}
                </ul>
              </div>
            </Card>
          </div>

          <Card className="card-pad">
            <div className="label mb-4">Contributing indicators</div>
            {risk.indicators.length === 0 ? <p className="text-sm text-slate-500">No risk indicators crossed their configured thresholds.</p> : (
              <div className="space-y-3">
                {risk.indicators.map((indicator) => (
                  <div key={indicator.id} className="rounded-xl border border-ink-700 bg-ink-900/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold text-slate-100">{indicator.title}</h3>
                      <Badge className="border-rose-400/30 bg-rose-400/10 text-rose-200">+{indicator.weight} points</Badge>
                    </div>
                    {indicator.evidence.length > 0 && (
                      <div className="mt-2">
                        <div className="text-[11px] uppercase tracking-wider text-slate-500">Evidence</div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {indicator.evidence.slice(0, 12).map((e) => <span key={e} className="rounded-md border border-ink-600 bg-ink-950 px-2 py-1 font-mono text-[10px] text-slate-400">{e.length > 40 ? `${e.slice(0, 40)}…` : e}</span>)}
                        </div>
                      </div>
                    )}
                    <div className="mt-2">
                      <div className="text-[11px] uppercase tracking-wider text-slate-500">Limitations</div>
                      <ul className="mt-1 space-y-0.5 text-xs text-slate-400">
                        {indicator.limitations.map((l) => <li key={l}>• {l}</li>)}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
