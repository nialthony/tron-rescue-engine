import { describe, it, expect } from 'vitest';
import { isValidTronAddress, isValidTronAddressStrict, decodeBase58Check, hexToBase58 } from '../src/utils/tronAddress.js';

describe('TRON address validation', () => {
  it('accepts valid Base58Check addresses', () => {
    expect(isValidTronAddress('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')).toBe(true);
    expect(isValidTronAddress('TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7')).toBe(true);
    expect(isValidTronAddress('T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb')).toBe(true);
  });

  it('rejects malformed, wrong-checksum, and wrong-prefix addresses', () => {
    expect(isValidTronAddress('')).toBe(false);
    expect(isValidTronAddress('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6u')).toBe(false);
    expect(isValidTronAddress('0x742d35Cc6634C0532925a3b844Bc454e4438f44e')).toBe(false);
    expect(isValidTronAddress('T123')).toBe(false);
    expect(isValidTronAddress('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6tExtra')).toBe(false);
    expect(isValidTronAddress('AR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')).toBe(false);
  });

  it('cross-validates with TronWeb as a second layer', () => {
    expect(isValidTronAddressStrict('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')).toBe(true);
    expect(isValidTronAddressStrict('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6u')).toBe(false);
    expect(isValidTronAddressStrict('not-an-address')).toBe(false);
  });

  it('decodes a valid address to a 21-byte 0x41 payload', () => {
    const payload = decodeBase58Check('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    expect(payload).not.toBeNull();
    expect(payload!.length).toBe(21);
    expect(payload![0]).toBe(0x41);
  });

  it('converts hex permission keys back to Base58Check', () => {
    const payload = decodeBase58Check('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')!;
    expect(hexToBase58(payload.toString('hex'))).toBe('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    expect(hexToBase58('not-hex')).toBeNull();
  });
});