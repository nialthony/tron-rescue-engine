import { useScan } from '../context/ScanContext';
import { api, STATIC_DEMO_ONLY } from '../lib/api';
import { Badge, Card, NoScan, SectionTitle, WarningBanner } from '../components/ui';
import { formatDate } from '../lib/format';

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';
function auditDownloadUrl(): string {
  return `${API_BASE}/api/rescue/audit/download`;
}

export default function Reports() {
  const { scan, lastScanWasDemo } = useScan();
  if (!scan) return <NoScan page="Reports" />;

  const isPersisted = !scan.scanId.startsWith('demo-');

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Export"
        title="Reports"
        subtitle="Download a point-in-time wallet intelligence report as JSON, CSV, or HTML. Reports include the scan timestamp, data sources, findings, permissions, resources, and risk assessment."
      />

      {lastScanWasDemo && <div className="mb-5"><WarningBanner>The loaded scan is DEMO data. Exports will contain synthetic values and must not be treated as a real blockchain report.</WarningBanner></div>}
      {!isPersisted && <div className="mb-5"><WarningBanner>Demo scans are not persisted to the report database. Run a live scan to enable server-generated downloads.</WarningBanner></div>}

      <div className="grid gap-5 md:grid-cols-3">
        {(['json', 'csv', 'html'] as const).map((format) => (
          <Card key={format} className="card-pad flex flex-col">
            <div className="label">{format.toUpperCase()}</div>
            <h3 className="mt-2 text-lg font-semibold text-slate-100">
              {format === 'json' ? 'Complete structured data' : format === 'csv' ? 'Spreadsheet-friendly evidence' : 'Human-readable report'}
            </h3>
            <p className="mt-2 flex-1 text-sm text-slate-400">
              {format === 'json'
                ? 'Full scan object including transactions, permissions, operations, resources, risk configuration, and errors.'
                : format === 'csv'
                  ? 'Flattened rows for balances, transactions, findings, permissions, resources, and data errors.'
                  : 'Styled standalone HTML report with a prominent snapshot disclaimer and evidence tables.'}
            </p>
            <a
              className={`mt-5 ${isPersisted ? 'btn-primary' : 'btn-ghost pointer-events-none opacity-50'}`}
              href={isPersisted ? api.reportUrl(scan.scanId, format) : undefined}
              download
            >
              Download {format.toUpperCase()}
            </a>
          </Card>
        ))}
      </div>

      <Card className="card-pad mt-5">
        <div className="label mb-3">Report contents</div>
        <div className="grid gap-2 text-sm text-slate-300 sm:grid-cols-2 lg:grid-cols-3">
          {['Wallet overview', 'Balance snapshot', 'Transaction history', 'Suspicious transaction findings', 'Owner permission', 'Active permissions + operations', 'Energy and Bandwidth', 'Risk assessment and evidence', 'Data source information', 'Scan timestamp', 'Data retrieval errors', 'Snapshot disclaimer'].map((item) => (
            <div key={item} className="flex items-center gap-2"><span className="text-cyber-cyan">✓</span>{item}</div>
          ))}
        </div>
        <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-100">
          Blockchain data can change after the report is generated. A report is a point-in-time snapshot, not a guarantee of current state or proof of compromise.
        </div>
        <div className="mt-3 text-xs text-slate-500">Scan ID: <span className="font-mono">{scan.scanId}</span> · {formatDate(scan.scannedAt)}</div>
      </Card>

      <Card className="card-pad mt-5">
        <div className="label mb-3">Phase 2 audit report</div>
        <p className="mb-4 text-sm text-slate-400">Download the rescue workflow audit log. It contains actions, addresses, proposal ids, statuses, and transaction hashes — never private keys, seed phrases, or sensitive signing material.</p>
        {STATIC_DEMO_ONLY ? (
          <WarningBanner>The audit log requires the backend API. It is unavailable in this static GitHub Pages demo.</WarningBanner>
        ) : (
          <>
            <a className="btn-ghost" href={auditDownloadUrl()} download>Download Audit JSON</a>
            <Badge className="ml-3 border-emerald-400/30 bg-emerald-400/10 text-emerald-200">Sensitive fields filtered</Badge>
          </>
        )}
      </Card>
    </div>
  );
}
