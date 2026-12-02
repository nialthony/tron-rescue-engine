import { ScanResult } from '../types.js';
import { getRepository } from '../db/index.js';

export function persistScan(scan: ScanResult): void {
  getRepository().saveReport({
    id: scan.scanId,
    address: scan.address,
    network: scan.network,
    created_at: scan.scannedAt,
    scan_json: JSON.stringify(scan),
  });
}

export function loadScan(reportId: string): ScanResult | null {
  const record = getRepository().getReport(reportId);
  if (!record) return null;
  return JSON.parse(record.scan_json) as ScanResult;
}

export function reportToJson(scan: ScanResult): string {
  return JSON.stringify(
    {
      reportType: 'TRON Rescue Engine — Phase 1 Wallet Intelligence',
      generatedAt: new Date().toISOString(),
      disclaimer:
        'Blockchain data can change after this report is generated. This report is a point-in-time snapshot and heuristic assessment, not proof of compromise or safety.',
      scan,
    },
    null,
    2
  );
}

export function reportToCsv(scan: ScanResult): string {
  const rows: string[][] = [];
  rows.push(['Section', 'Field', 'Value', 'Provenance / Note']);
  rows.push(['Scan', 'Scan ID', scan.scanId, '']);
  rows.push(['Scan', 'Address', scan.address, '']);
  rows.push(['Scan', 'Network', scan.network, '']);
  rows.push(['Scan', 'Scanned At', scan.scannedAt, '']);
  rows.push(['Overview', 'Activated', String(scan.overview?.accountActivated ?? 'unknown'), 'on-chain-confirmed']);
  rows.push(['Balances', 'TRX', scan.balances?.trxTrx ?? 'unavailable', 'on-chain-confirmed']);
  rows.push(['Balances', 'TRX (SUN)', scan.balances?.trxSun ?? 'unavailable', 'on-chain-confirmed']);
  rows.push(['Balances', 'USDT', scan.balances?.usdt?.formattedBalance ?? 'unavailable', scan.balances?.usdt?.contractAddress ?? '']);
  for (const token of scan.balances?.trc20 ?? []) {
    rows.push(['Balances', `Token ${token.symbol ?? token.contractAddress}`, token.formattedBalance, `contract=${token.contractAddress}; verified=${token.verified}`]);
  }
  for (const tx of scan.transactions) {
    rows.push([
      'Transaction',
      tx.hash,
      `${tx.direction} ${tx.amount} ${tx.asset} from ${tx.from} to ${tx.to}`,
      `block=${tx.blockNumber ?? 'unknown'}; time=${tx.timestamp ?? 'unknown'}; status=${tx.status}; type=${tx.contractType}`,
    ]);
  }
  for (const finding of scan.sweeper?.findings ?? []) {
    rows.push([
      'Sweeper Finding',
      finding.id,
      `${finding.classification}: ${finding.reason}`,
      `confidence=${finding.confidence}; txs=${finding.supportingTxHashes.join('|')}; limitations=${finding.limitations.join(' ')}`,
    ]);
  }
  if (scan.permissions?.owner) {
    rows.push([
      'Permission',
      `owner (id ${scan.permissions.owner.id})`,
      `threshold=${scan.permissions.owner.threshold}; signers=${scan.permissions.owner.signers.map((s) => `${s.address}:${s.weight}`).join('|')}`,
      'on-chain-confirmed',
    ]);
  }
  for (const active of scan.permissions?.actives ?? []) {
    rows.push([
      'Permission',
      `${active.name} (id ${active.id})`,
      `threshold=${active.threshold}; operations=${active.operations.map((o) => o.name).join('|')}; unknown=${active.unknownOperationIds.join('|')}`,
      `raw_operations=${active.operationsRaw}`,
    ]);
  }
  rows.push(['Resources', 'Energy available', String(scan.resources?.energy.available ?? 'unavailable'), 'estimated from on-chain resource state']);
  rows.push(['Resources', 'Bandwidth available', String(scan.resources?.bandwidth.available ?? 'unavailable'), 'estimated from on-chain resource state']);
  rows.push(['Risk', 'Score', String(scan.risk?.score ?? 'unavailable'), scan.risk?.category ?? '']);
  rows.push(['Risk', 'Summary', scan.risk?.summary ?? '', 'heuristic; not proof']);
  for (const err of scan.errors) {
    rows.push(['Data Error', err.section, err.message, `retryable=${err.retryable}`]);
  }
  rows.push(['Disclaimer', 'Snapshot', 'Blockchain data can change after this report was generated.', '']);

  return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

function csvEscape(value: string): string {
  const needsQuotes = /[",\r\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

export function reportToHtml(scan: ScanResult): string {
  const esc = (s: unknown) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const txRows = scan.transactions
    .slice(0, 500)
    .map(
      (t) => `<tr><td>${esc(t.timestamp)}</td><td>${esc(t.direction)}</td><td>${esc(t.amount)} ${esc(t.asset)}</td><td>${esc(t.from)}</td><td>${esc(t.to)}</td><td>${esc(t.status)}</td><td class="mono">${esc(t.hash)}</td></tr>`
    )
    .join('');

  const permissionRows = [
    scan.permissions?.owner
      ? `<tr><td>Owner</td><td>${scan.permissions.owner.id}</td><td>${scan.permissions.owner.threshold}</td><td>${esc(
          scan.permissions.owner.signers.map((s) => `${s.address} (weight ${s.weight})`).join(', ')
        )}</td><td>Full control</td></tr>`
      : '',
    ...(scan.permissions?.actives ?? []).map(
      (a) => `<tr><td>Active: ${esc(a.name)}</td><td>${a.id}</td><td>${a.threshold}</td><td>${esc(
        a.signers.map((s) => `${s.address} (weight ${s.weight})`).join(', ')
      )}</td><td>${esc(a.operations.map((o) => o.label).join(', '))}${a.unknownOperationIds.length ? ` [unknown ids: ${a.unknownOperationIds.join(', ')}]` : ''}</td></tr>`
    ),
  ].join('');

  const findingRows = (scan.sweeper?.findings ?? [])
    .map(
      (f) => `<li><strong>${esc(f.classification)}</strong> — ${esc(f.reason)}<br><span class="muted">Confidence: ${esc(
        f.confidence
      )}. Limitations: ${esc(f.limitations.join(' '))}</span><br><span class="mono">${esc(f.supportingTxHashes.join(', '))}</span></li>`
    )
    .join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>TRON Rescue Engine Report — ${esc(scan.address)}</title>
<style>
body{font-family:ui-sans-serif,system-ui,Segoe UI,Roboto,Arial;background:#0b0f14;color:#dbe7f3;margin:0;padding:32px;line-height:1.5}
h1,h2{color:#7dd3fc} .card{background:#111827;border:1px solid #1f2937;border-radius:12px;padding:20px;margin:16px 0}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;word-break:break-all}.muted{color:#94a3b8;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{border-bottom:1px solid #1f2937;padding:8px;text-align:left;vertical-align:top}th{color:#7dd3fc}
.badge{display:inline-block;padding:4px 10px;border-radius:999px;background:#164e63;color:#a5f3fc;font-weight:600}
.disclaimer{border-left:4px solid #f59e0b;padding:12px 16px;background:#1f1a0b;color:#fde68a}
</style></head><body>
<h1>TRON Rescue Engine — Wallet Intelligence Report</h1>
<p class="mono">${esc(scan.address)} · ${esc(scan.network)} · scanned ${esc(scan.scannedAt)}</p>
<div class="disclaimer"><strong>Disclaimer:</strong> Blockchain data can change after this report is generated. This is a point-in-time snapshot and heuristic assessment, not proof of compromise or safety.</div>
<div class="card"><h2>Wallet Overview</h2>
<p>Activated: <strong>${scan.overview?.accountActivated ? 'Yes' : 'No / not found'}</strong><br>
TRX balance: <strong>${esc(scan.balances?.trxTrx ?? 'unavailable')}</strong> (${esc(scan.balances?.trxSun ?? '?')} SUN)<br>
USDT balance: <strong>${esc(scan.balances?.usdt?.formattedBalance ?? 'unavailable')}</strong><br>
Risk: <span class="badge">${esc(scan.risk?.category ?? 'unknown')} (${esc(scan.risk?.score ?? '?')}/100)</span></p>
<p class="muted">${esc(scan.risk?.disclaimer ?? '')}</p></div>
<div class="card"><h2>Risk Indicators</h2><ul>${(scan.risk?.indicators ?? [])
    .map((i) => `<li><strong>+${i.weight} ${esc(i.title)}</strong><br><span class="muted">${esc(i.limitations.join(' '))}</span></li>`)
    .join('') || '<li>No indicators crossed their thresholds.</li>'}</ul></div>
<div class="card"><h2>Sweeper / Suspicious Activity Findings</h2><ul>${findingRows || '<li>No findings.</li>'}</ul></div>
<div class="card"><h2>Permissions</h2><table><thead><tr><th>Type</th><th>ID</th><th>Threshold</th><th>Signers</th><th>Capabilities / Operations</th></tr></thead><tbody>${permissionRows}</tbody></table></div>
<div class="card"><h2>Resources</h2><p>Energy available: ${esc(scan.resources?.energy.available ?? 'unavailable')}<br>Bandwidth available: ${esc(scan.resources?.bandwidth.available ?? 'unavailable')}<br>TRX staked for Energy: ${esc(scan.resources?.stakedForEnergySun ?? '0')} SUN</p></div>
<div class="card"><h2>Transactions (${scan.transactions.length})</h2>
<p class="muted">${scan.transactions.length > 500 ? 'Showing the first 500 transactions in this HTML report. Download JSON or CSV for the complete retrieved window.' : 'All retrieved transactions are shown.'}</p>
<table><thead><tr><th>Time</th><th>Direction</th><th>Amount</th><th>From</th><th>To</th><th>Status</th><th>Hash</th></tr></thead><tbody>${txRows}</tbody></table></div>
<div class="card"><h2>Data Sources & Errors</h2><ul>${scan.errors.map((e) => `<li>${esc(e.section)}: ${esc(e.message)}</li>`).join('') || '<li>No section-level retrieval errors.</li>'}</ul></div>
</body></html>`;
}