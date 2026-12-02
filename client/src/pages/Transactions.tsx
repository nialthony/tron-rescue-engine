import { useMemo, useState } from 'react';
import { useScan } from '../context/ScanContext';
import { AddressLink, Badge, Card, JsonViewer, NoScan, SectionTitle, TxLink } from '../components/ui';
import { formatDate } from '../lib/format';
import type { NormalizedTransaction } from '../lib/types';

export default function Transactions() {
  const { scan } = useScan();
  const [direction, setDirection] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [asset, setAsset] = useState<'all' | 'TRX' | 'USDT' | 'OTHER'>('all');
  const [status, setStatus] = useState<'all' | 'success' | 'failed'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<NormalizedTransaction | null>(null);

  const filtered = useMemo(() => {
    if (!scan) return [];
    return scan.transactions.filter((tx) => {
      if (direction !== 'all' && tx.direction !== direction) return false;
      if (status !== 'all' && tx.status !== status) return false;
      if (asset === 'TRX' && tx.asset !== 'TRX') return false;
      if (asset === 'USDT' && tx.asset !== 'USDT') return false;
      if (asset === 'OTHER' && (tx.asset === 'TRX' || tx.asset === 'USDT')) return false;
      if (query) {
        const q = query.toLowerCase();
        if (![tx.hash, tx.from, tx.to, tx.asset, tx.contractType].some((v) => v?.toLowerCase().includes(q))) return false;
      }
      return true;
    });
  }, [scan, direction, asset, status, query]);

  if (!scan) return <NoScan page="Transaction Explorer" />;

  return (
    <div>
      <SectionTitle
        eyebrow="Phase 1 · Indexed History"
        title="Transaction Explorer"
        subtitle="Native TRX and TRC20 transfers normalized from the indexer. Indexed data may lag behind the chain tip; failed and successful transactions are distinguished where the API provides status."
        action={<Badge className="border-ink-600 bg-ink-800 text-slate-300">{filtered.length} / {scan.transactions.length} shown</Badge>}
      />

      <Card className="card-pad mb-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div>\n            <label className="label mb-1.5 block">Direction</label>
            <select className="input" value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)}>
              <option value="all">All</option><option value="incoming">Incoming</option><option value="outgoing">Outgoing</option>
            </select>
          </div>
          <div>
            <label className="label mb-1.5 block">Asset</label>
            <select className="input" value={asset} onChange={(e) => setAsset(e.target.value as typeof asset)}>
              <option value="all">All assets</option><option value="TRX">TRX</option><option value="USDT">USDT</option><option value="OTHER">Other TRC20</option>
            </select>
          </div>
          <div>
            <label className="label mb-1.5 block">Status</label>
            <select className="input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="all">All</option><option value="success">Successful</option><option value="failed">Failed</option>
            </select>
          </div>
          <div className="xl:col-span-2">
            <label className="label mb-1.5 block">Search hash / address / type</label>
            <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter…" />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px]">
            <thead className="bg-ink-900/60">
              <tr>
                <th className="table-head px-3 py-3">Time</th>
                <th className="table-head px-3 py-3">Direction</th>
                <th className="table-head px-3 py-3">Asset / Amount</th>
                <th className="table-head px-3 py-3">From</th>
                <th className="table-head px-3 py-3">To</th>
                <th className="table-head px-3 py-3">Type</th>
                <th className="table-head px-3 py-3">Status</th>
                <th className="table-head px-3 py-3">Hash</th>
                <th className="table-head px-3 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tx) => (
                <tr key={`${tx.hash}-${tx.asset}-${tx.direction}`} className="hover:bg-ink-800/40">
                  <td className="table-cell whitespace-nowrap text-xs text-slate-400">{formatDate(tx.timestamp)}</td>
                  <td className="table-cell">
                    <Badge className={tx.direction === 'outgoing' ? 'border-rose-400/30 bg-rose-400/10 text-rose-200' : tx.direction === 'incoming' ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-slate-500/30 bg-slate-500/10 text-slate-300'}>{tx.direction}</Badge>
                  </td>
                  <td className="table-cell"><div className="font-mono text-sm">{tx.amount}</div><div className="text-xs text-slate-500">{tx.asset}</div></td>
                  <td className="table-cell"><AddressLink address={tx.from} network={scan.network} /></td>
                  <td className="table-cell"><AddressLink address={tx.to} network={scan.network} /></td>
                  <td className="table-cell text-xs text-slate-400">{tx.contractType}</td>
                  <td className="table-cell"><Badge className={tx.status === 'success' ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : tx.status === 'failed' ? 'border-rose-400/30 bg-rose-400/10 text-rose-200' : 'border-slate-500/30 bg-slate-500/10 text-slate-300'}>{tx.status}</Badge></td>
                  <td className="table-cell"><TxLink hash={tx.hash} network={scan.network} /></td>
                  <td className="table-cell"><button className="text-xs font-semibold text-cyber-cyan hover:underline" onClick={() => setSelected(tx)}>Details</button></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td className="table-cell py-10 text-center text-slate-500" colSpan={9}>No transactions match the current filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setSelected(null)}>
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <Card className="card-pad">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-100">Transaction Detail</h3>
                <button className="btn-ghost px-3 py-1.5" onClick={() => setSelected(null)}>Close</button>
              </div>
              <div className="grid gap-x-6 sm:grid-cols-2">
                <Detail label="Hash" value={<TxLink hash={selected.hash} network={scan.network} />} />
                <Detail label="Block" value={selected.blockNumber ?? 'Unknown'} />
                <Detail label="Timestamp" value={formatDate(selected.timestamp)} />
                <Detail label="Direction" value={selected.direction} />
                <Detail label="Asset" value={selected.asset} />
                <Detail label="Amount" value={selected.amount} />
                <Detail label="Status" value={selected.status} />
                <Detail label="Contract type" value={selected.contractType} />
                <Detail label="From" value={<AddressLink address={selected.from} network={scan.network} />} />
                <Detail label="To" value={<AddressLink address={selected.to} network={scan.network} />} />
                <Detail label="Fee" value={selected.feeSun !== null ? `${selected.feeSun} SUN` : 'Not provided'} />
                <Detail label="Provenance" value={selected.provenance} />
              </div>
              <p className="mt-3 text-xs text-slate-500">{selected.resourceNote}</p>
              <div className="mt-4"><JsonViewer value={selected} /></div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-ink-700/60 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right text-slate-200">{value}</span>
    </div>
  );
}