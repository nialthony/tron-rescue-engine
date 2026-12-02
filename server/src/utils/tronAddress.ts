import { createHash } from 'node:crypto';
// TronWeb 5.x ships as CommonJS. The default import resolves to the
// TronWeb class under both tsx/ESM and the compiled NodeNext output.
import TronWeb from 'tronweb';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ALPHABET_MAP = new Map([...ALPHABET].map((c, i) => [c, i]));

function sha256(buf: Buffer): Buffer {
  return createHash('sha256').update(buf).digest();
}

/** Decode a TRON Base58Check address into its 21-byte payload (0x41 prefix). */
export function decodeBase58Check(address: string): Buffer | null {
  if (!address || typeof address !== 'string') return null;
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) return null;

  let num = 0n;
  for (const char of address) {
    const val = ALPHABET_MAP.get(char);
    if (val === undefined) return null;
    num = num * 58n + BigInt(val);
  }
  let hex = num.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  let bytes = Buffer.from(hex, 'hex');

  // Restore leading zero bytes represented by leading '1's.
  const leadingOnes = address.match(/^1*/)?.[0].length ?? 0;
  if (leadingOnes > 0) {
    bytes = Buffer.concat([Buffer.alloc(leadingOnes), bytes]);
  }

  if (bytes.length !== 25) return null;
  const payload = bytes.subarray(0, 21);
  const checksum = bytes.subarray(21);
  const expected = sha256(sha256(payload)).subarray(0, 4);
  if (!checksum.equals(expected)) return null;
  if (payload[0] !== 0x41) return null;
  return payload;
}

export function isValidTronAddress(address: string): boolean {
  return decodeBase58Check(address) !== null;
}

/**
 * Defense-in-depth validation: the local Base58Check codec verifies the
 * checksum and 0x41 prefix, and TronWeb independently confirms the address.
 * Both must agree before the API issues blockchain queries.
 */
export function isValidTronAddressStrict(address: string): boolean {
  if (!isValidTronAddress(address)) return false;
  try {
    return TronWeb.isAddress(address);
  } catch {
    return false;
  }
}

/** Convert 0x41-prefixed hex address to base58check. Used for permission key decoding. */
export function hexToBase58(hex: string): string | null {
  const clean = hex.replace(/^0x/, '');
  if (!/^[0-9a-fA-F]{42}$/.test(clean)) return null;
  const payload = Buffer.from(clean, 'hex');
  if (payload[0] !== 0x41) return null;
  const checksum = sha256(sha256(payload)).subarray(0, 4);
  let num = BigInt(`0x${Buffer.concat([payload, checksum]).toString('hex')}`);
  let encoded = '';
  while (num > 0n) {
    const rem = Number(num % 58n);
    num /= 58n;
    encoded = ALPHABET[rem] + encoded;
  }
  return encoded || null;
}

export function normalizeAddress(address: string): string {
  if (isValidTronAddress(address)) return address;
  const fromHex = hexToBase58(address);
  if (fromHex) return fromHex;
  return address;
}