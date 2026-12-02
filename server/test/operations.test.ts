import { describe, it, expect } from 'vitest';
import { decodeOperations, MAX_KNOWN_CONTRACT_ID } from '../src/tron/operations.js';

describe('operations bitmap decoder', () => {
  it('decodes TransferContract (id 1) + VoteWitnessContract (id 4) from the documented example', () => {
    // Official docs: contractIds {1,4,54} -> "120000000000400000000000..."
    const result = decodeOperations('1200000000004000000000000000000000000000000000000000000000000000');
    const ids = result.operations.map((o) => o.id);
    expect(ids).toEqual([1, 4, 54]);
    expect(result.validLength).toBe(true);
    expect(result.unknownOperationIds).toEqual([]);
    expect(result.operations.find((o) => o.id === 1)?.name).toBe('TransferContract');
    expect(result.operations.find((o) => o.id === 54)?.name).toBe('FreezeBalanceV2Contract');
  });

  it('decodes the standard default active permission bitmap used in TronWeb docs', () => {
    const result = decodeOperations('7fff1fc0033e0300000000000000000000000000000000000000000000000000');
    const ids = result.operations.map((o) => o.id);
    // Documented default set: all standard contracts except AccountPermissionUpdate (46).
    expect(ids).toContain(0);
    expect(ids).toContain(1);
    expect(ids).toContain(31);
    expect(ids).toContain(45);
    expect(ids).not.toContain(46);
    expect(result.unknownOperationIds).toEqual([]);
    expect(result.hasBitsBeyondProtocolRange).toBe(false);
  });

  it('decodes a transfer-only permission', () => {
    const result = decodeOperations('0200000000000000000000000000000000000000000000000000000000000000');
    expect(result.operations.map((o) => o.id)).toEqual([1]);
    expect(result.operations[0].label).toBe('Transfer TRX');
  });

  it('never guesses unknown bits and reports them raw', () => {
    // Set bit for id 7 (undefined gap in ContractType enum) and id 255.
    const bytes = Buffer.alloc(32);
    bytes[0] |= 1 << 7;
    bytes[31] |= 1 << 7;
    const result = decodeOperations(bytes.toString('hex'));
    expect(result.unknownOperationIds).toContain(7);
    expect(result.unknownOperationIds).toContain(255);
    const unknown = result.operations.find((o) => o.id === 7)!;
    expect(unknown.known).toBe(false);
    expect(unknown.name).toBe('UnknownContractType(7)');
    expect(unknown.capability).toMatch(/not guessed|raw/i);
  });

  it('handles malformed and non-32-byte values without inventing data', () => {
    const malformed = decodeOperations('xyz');
    expect(malformed.validLength).toBe(false);
    expect(malformed.operations).toEqual([]);

    const short = decodeOperations('02');
    expect(short.validLength).toBe(false);
    expect(short.byteLength).toBe(1);
    expect(short.operations.map((o) => o.id)).toEqual([1]);

    const empty = decodeOperations('');
    expect(empty.operations).toEqual([]);
    expect(empty.notes.join(' ')).toMatch(/No operations bitmap/i);
  });

  it('flags bits beyond the protocol-defined 256-bit range', () => {
    const bytes = Buffer.alloc(33);
    bytes[32] = 1;
    const result = decodeOperations(bytes.toString('hex'));
    expect(result.hasBitsBeyondProtocolRange).toBe(true);
    expect(result.unknownOperationIds).toContain(256);
  });

  it('knows the highest contract id used by the protocol enum', () => {
    expect(MAX_KNOWN_CONTRACT_ID).toBe(59);
  });
});