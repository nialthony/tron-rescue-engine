export function shortAddress(address: string | null | undefined, head = 6, tail = 6): string {
  if (!address) return '—';
  if (address.length <= head + tail + 2) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString();
}

export function formatNumber(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const n = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(n)) return String(value);
  return n.toLocaleString(undefined, { maximumFractionDigits: 6 });
}

export function riskColor(category: string | undefined): string {
  switch (category) {
    case 'Critical': return 'text-rose-300 border-rose-400/40 bg-rose-400/10';
    case 'High': return 'text-orange-300 border-orange-400/40 bg-orange-400/10';
    case 'Elevated': return 'text-amber-300 border-amber-400/40 bg-amber-400/10';
    case 'Guarded': return 'text-yellow-200 border-yellow-400/40 bg-yellow-400/10';
    default: return 'text-emerald-300 border-emerald-400/40 bg-emerald-400/10';
  }
}

export function suspicionColor(classification: string): string {
  switch (classification) {
    case 'High suspicion': return 'text-rose-300 border-rose-400/40 bg-rose-400/10';
    case 'Medium suspicion': return 'text-amber-300 border-amber-400/40 bg-amber-400/10';
    case 'Low suspicion': return 'text-emerald-300 border-emerald-400/40 bg-emerald-400/10';
    default: return 'text-slate-300 border-slate-500/40 bg-slate-500/10';
  }
}

export function explorerTx(network: string, txid: string): string {
  const base = network === 'nile' ? 'https://nile.tronscan.org' : network === 'shasta' ? 'https://shasta.tronscan.org' : 'https://tronscan.org';
  return `${base}/#/transaction/${txid}`;
}

export function explorerAddress(network: string, address: string): string {
  const base = network === 'nile' ? 'https://nile.tronscan.org' : network === 'shasta' ? 'https://shasta.tronscan.org' : 'https://tronscan.org';
  return `${base}/#/address/${address}`;
}