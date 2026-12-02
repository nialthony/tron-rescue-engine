export const SUN_PER_TRX = 1_000_000n;

export function sunToTrx(sun: number | string | bigint | undefined | null): string {
  if (sun === undefined || sun === null) return '0';
  const value = typeof sun === 'bigint' ? sun : BigInt(Math.trunc(Number(sun)));
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / SUN_PER_TRX;
  const frac = (abs % SUN_PER_TRX).toString().padStart(6, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`;
}

export function formatTokenAmount(raw: string, decimals: number | null): string {
  if (decimals === null) return `${raw} (raw units; decimals unverified)`;
  const value = BigInt(raw);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`;
}

export function parseTokenAmountToRaw(amount: string, decimals: number): bigint {
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) throw new Error('Amount must be a positive decimal number.');
  const [whole, frac = ''] = trimmed.split('.');
  if (frac.length > decimals) throw new Error(`Amount has more than ${decimals} decimal places.`);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0') || '0');
}

export function shortAddress(address: string | undefined | null): string {
  if (!address) return '—';
  if (address.length <= 14) return address;
  return `${address.slice(0, 6)}…${address.slice(-6)}`;
}

export function isoFromMillis(ms: number | undefined | null): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function secondsBetween(aMs: number, bMs: number): number {
  return Math.abs(aMs - bMs) / 1000;
}