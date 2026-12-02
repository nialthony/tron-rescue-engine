import { useScan } from '../context/ScanContext';
import type { ActivePermissionView, PermissionView } from '../lib/types';
import { AddressLink, Badge, Card, NoScan, SectionTitle, WarningBanner } from '../components/ui';

export default function Permissions() {
  const { scan } = useScan();
  if (!scan) return <NoScan page="Permission Analyzer" />;
  const p = scan.permissions;

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Access Control"
        title="Permission Analyzer"
        subtitle="Owner, Active, and Witness permissions with thresholds, signer weights, and the operations bitmap decoded using the published Tron.proto ContractType enum."
      />

      {!p ? (
        <WarningBanner>Permission data could not be retrieved for this scan.</WarningBanner>
      ) : (
        <div className="space-y-5">
          {p.unexpectedSigners.length > 0 && (
            <WarningBanner>
              <strong>{p.unexpectedSigners.length} signer(s) differ from the scanned address.</strong> This is not automatically malicious — multi-sig and delegated operation are legitimate TRON features — but every signer should be verified.
            </WarningBanner>
          )}

          <div className="grid gap-5 xl:grid-cols-2">
            {p.owner && <PermissionCard permission={p.owner} network={scan.network} title="Owner Permission" accent="rose" />}
            {p.witness && <PermissionCard permission={p.witness} network={scan.network} title="Witness Permission" accent="violet" />}
          </div>

          <div>
            <div className="label mb-3">Active Permissions ({p.actives.length})</div>
            <div className="space-y-4">
              {p.actives.map((active) => <ActiveCard key={active.id} active={active} network={scan.network} />)}
              {p.actives.length === 0 && <WarningBanner>No Active permission was returned in the account response.</WarningBanner>}
            </div>
          </div>

          <Card className="card-pad">
            <div className="label mb-3">Capability Summary</div>
            <ul className="space-y-2 text-sm text-slate-300">
              {p.capabilitySummary.map((c) => <li key={c} className="flex gap-2"><span className="text-cyber-cyan">›</span>{c}</li>)}
            </ul>
          </Card>

          {p.thresholdFindings.length > 0 && (
            <Card className="card-pad">
              <div className="label mb-3">Threshold & signer findings</div>
              <ul className="space-y-2 text-sm text-amber-100">
                {p.thresholdFindings.map((f) => <li key={f}>• {f}</li>)}
              </ul>
            </Card>
          )}

          <Card className="card-pad">
            <div className="label mb-3">Permission change evidence</div>
            <div className="space-y-3">
              {p.permissionChangeFindings.map((f) => (
                <div key={f.id} className="rounded-xl border border-ink-700 bg-ink-900/60 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="border-amber-400/30 bg-amber-400/10 text-amber-200">{f.classification}</Badge>
                    <span className="text-xs text-slate-500">confidence: {f.confidence}</span>
                  </div>
                  <p className="mt-2 text-sm text-slate-300">{f.reason}</p>
                  {f.supportingTxHashes.length > 0 && <div className="mt-2 font-mono text-xs text-cyber-cyan">{f.supportingTxHashes.join(', ')}</div>}
                  <ul className="mt-2 space-y-1 text-xs text-slate-500">{f.limitations.map((l) => <li key={l}>• {l}</li>)}</ul>
                </div>
              ))}
            </div>
          </Card>

          <Card className="card-pad">
            <div className="label mb-2">How to read this</div>
            <ul className="space-y-1.5 text-xs text-slate-400">
              {p.notes.map((n) => <li key={n}>• {n}</li>)}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

function PermissionCard({ permission, network, title, accent }: { permission: PermissionView; network: string; title: string; accent: 'rose' | 'violet' }) {
  const colors = accent === 'rose' ? 'border-rose-400/30 bg-rose-400/5' : 'border-violet-400/30 bg-violet-400/5';
  return (
    <Card className={`card-pad ${colors}`}>
      <div className="flex items-center justify-between">
        <div className="label">{title}</div>
        <Badge className="border-ink-600 bg-ink-800 text-slate-300">id {permission.id}</Badge>
      </div>
      <div className="mt-2 text-xl font-semibold text-slate-100">{permission.name}</div>
      <div className="mt-1 text-sm text-slate-400">Type: {permission.type} · Threshold: <strong className="text-slate-200">{permission.threshold}</strong> · Total weight: <strong className="text-slate-200">{permission.totalSignerWeight}</strong></div>
      <SignerList permission={permission} network={network} />
    </Card>
  );
}

function ActiveCard({ active, network }: { active: ActivePermissionView; network: string }) {
  return (
    <Card className="card-pad">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold text-slate-100">{active.name}</h3>
            <Badge className="border-cyber-cyan/30 bg-cyber-cyan/10 text-cyber-cyan">Active · id {active.id}</Badge>
          </div>
          <div className="mt-1 text-sm text-slate-400">Threshold <strong className="text-slate-200">{active.threshold}</strong> · Total weight <strong className="text-slate-200">{active.totalSignerWeight}</strong> · Bitmap {active.operationsByteLength} bytes {active.operationsValidLength ? '' : '(non-standard length)'}</div>
        </div>
        <Badge className="border-ink-600 bg-ink-800 text-slate-300">{active.operations.length} operation(s)</Badge>
      </div>

      <SignerList permission={active} network={network} />

      <div className="mt-4">
        <div className="label mb-2">Operations bitmap</div>
        <div className="rounded-xl border border-ink-700 bg-ink-950 p-3 font-mono text-[11px] break-all text-slate-400">{active.operationsRaw || '(empty)'}</div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {active.operations.map((op) => (
            <div key={`${op.id}-${op.byteIndex}-${op.bitIndex}`} className={`rounded-xl border p-3 ${op.known ? 'border-ink-600 bg-ink-900/70' : 'border-amber-400/40 bg-amber-400/5'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">{op.label}</span>
                <span className="font-mono text-[10px] text-slate-500">id {op.id}</span>
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500">{op.name} · byte {op.byteIndex} bit {op.bitIndex}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{op.capability}</p>
              {op.securityNote && <p className="mt-1.5 text-xs font-medium text-amber-200">⚠ {op.securityNote}</p>}
            </div>
          ))}
        </div>
        {active.unknownOperationIds.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-100">
            Unknown operation ids: <span className="font-mono">{active.unknownOperationIds.join(', ')}</span>. These bits are shown raw and are not interpreted.
          </div>
        )}
        {active.notes.length > 0 && <ul className="mt-2 space-y-1 text-xs text-slate-500">{active.notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
      </div>
    </Card>
  );
}

function SignerList({ permission, network }: { permission: PermissionView; network: string }) {
  return (
    <div className="mt-4">
      <div className="label mb-2">Signers ({permission.signers.length})</div>
      <div className="space-y-1.5">
        {permission.signers.map((s) => (
          <div key={`${s.address}-${s.weight}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-700 bg-ink-900/60 px-3 py-2">
            <div className="flex items-center gap-2">
              <AddressLink address={s.address} network={network} />
              {!s.isSelf && <Badge className="border-amber-400/30 bg-amber-400/10 text-amber-200">not scanned address</Badge>}
            </div>
            <span className="font-mono text-xs text-slate-400">weight {s.weight}</span>
          </div>
        ))}
      </div>
    </div>
  );
}