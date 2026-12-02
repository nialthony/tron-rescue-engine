import { describe, it, expect } from 'vitest';
import { normalizeTrxTransaction, normalizeTrc20Transfer, applyTransactionFilters } from '../src/services/transactionService.js';
import { IndexedTransaction, IndexedTrc20Transfer } from '../src/tron/client.js';
import { parseTokenAmountToRaw, formatTokenAmount, sunToTrx } from '../src/utils/format.js';

const SELF = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
const OTHER = 'TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4E';

describe('transaction normalization', () => {
  const rawTx: IndexedTransaction = {
    txID: 'a'.repeat(64),
    blockNumber: 12345,
    block_timestamp: Date.parse('2026-11-30T08:00:00.000Z'),
    raw_data: {
      contract: [
        {
          type: 'TransferContract',
          parameter: { value: { owner_address: SELF, to_address: OTHER, amount: 1_500_000 } },
        },
      ],
    },
    ret: [{ contractRet: 'SUCCESS', fee: 0 }],
  };

  it('normalizes a TRX transfer and identifies direction', () => {
    const tx = normalizeTrxTransaction(rawTx, SELF);
    expect(tx.asset).toBe('TRX');
    expect(tx.amount).toBe('1.5');
    expect(tx.direction).toBe('outgoing');
    expect(tx.status).toBe('success');
    expect(tx.blockNumber).toBe(12345);
    expect(tx.provenance).toBe('api-indexed');
  });

  it('normalizes a TRC20 transfer using token decimals', () => {
    const raw: IndexedTrc20Transfer = {
      transaction_id: 'b'.repeat(64),
      token_info: { symbol: 'USDT', address: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', decimals: 6 },
      block_timestamp: Date.parse('2026-11-30T08:00:00.000Z'),
      from: OTHER,
      to: SELF,
      type: 'Transfer',
      value: '2500000000',
    };
    const tx = normalizeTrc20Transfer(raw, SELF);
    expect(tx.asset).toBe('USDT');
    expect(tx.amount).toBe('2500');
    expect(tx.direction).toBe('incoming');
    expect(tx.assetContract).toBe('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
  });

  it('filters by direction, asset, status, and date range', () => {
    const outgoing = normalizeTrxTransaction(rawTx, SELF);
    const incoming = normalizeTrxTransaction({ ...rawTx, txID: 'c'.repeat(64), raw_data: { contract: [{ type: 'TransferContract', parameter: { value: { owner_address: OTHER, to_address: SELF, amount: 1 } } }] } }, SELF);
    const all = [outgoing, incoming];
    expect(applyTransactionFilters(all, { direction: 'outgoing' })).toHaveLength(1);
    expect(applyTransactionFilters(all, { asset: 'TRX' })).toHaveLength(2);
    expect(applyTransactionFilters(all, { asset: 'USDT' })).toHaveLength(0);
    expect(applyTransactionFilters(all, { status: 'success' })).toHaveLength(2);
    expect(applyTransactionFilters(all, { from: Date.parse('2027-01-01T00:00:00.000Z') })).toHaveLength(0);
  });
});

describe('amount formatting and parsing', () => {
  it('formats SUN to TRX exactly', () => {
    expect(sunToTrx(1_000_000)).toBe('1');
    expect(sunToTrx(1_500_000)).toBe('1.5');
    expect(sunToTrx(1)).toBe('0.000001');
    expect(sunToTrx(0)).toBe('0');
  });

  it('formats token raw units with decimals and preserves raw units when decimals are unknown', () => {
    expect(formatTokenAmount('2500000000', 6)).toBe('2500');
    expect(formatTokenAmount('1234567', 6)).toBe('1.234567');
    expect(formatTokenAmount('123', null)).toMatch(/raw units/);
  });

  it('parses decimal amounts to raw units and rejects excess precision', () => {
    expect(parseTokenAmountToRaw('1.5', 6)).toBe(1_500_000n);
    expect(parseTokenAmountToRaw('0.000001', 6)).toBe(1n);
    expect(() => parseTokenAmountToRaw('1.0000001', 6)).toThrow(/decimal places/);
    expect(() => parseTokenAmountToRaw('-1', 6)).toThrow(/positive decimal/);
  });
});