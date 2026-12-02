import { describe, it, expect } from 'vitest';
import { detectSweeperActivity, highestSuspicion } from '../src/services/sweeperService.js';
import { NormalizedTransaction } from '../src/types.js';

const SELF = 'TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7';
const DEST = 'TXF8x9y2z7aBcDeFgHiJkLmNoPqRsTuVwXy';
const OTHER = 'TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4E';

function tx(partial: Partial<NormalizedTransaction> & { hash: string }): NormalizedTransaction {
  return {
    blockNumber: 1,
    timestamp: '2026-11-30T08:00:00.000Z',
    timestampMs: Date.parse('2026-11-30T08:00:00.000Z'),
    from: SELF,
    to: DEST,
    asset: 'TRX',
    assetContract: null,
    amount: '100',
    rawAmount: '100000000',
    direction: 'outgoing',
    status: 'success',
    contractType: 'TransferContract',
    feeSun: 0,
    resourceNote: '',
    provenance: 'api-indexed',
    ...partial,
  };
}

describe('sweeper detection', () => {
  it('returns insufficient data for tiny windows', () => {
    const report = detectSweeperActivity([tx({ hash: 'a' })], '10');
    expect(report.insufficientData).toBe(true);
    expect(report.findings[0].classification).toBe('Insufficient data');
  });

  it('detects repeated rapid incoming-to-outgoing patterns with evidence', () => {
    const txs: NormalizedTransaction[] = [];
    for (let i = 0; i < 4; i++) {
      const base = Date.parse('2026-11-30T08:00:00.000Z') + i * 3_600_000;
      txs.push(
        tx({
          hash: `in-${i}`,
          direction: 'incoming',
          from: OTHER,
          to: SELF,
          timestampMs: base,
          timestamp: new Date(base).toISOString(),
        }),
        tx({
          hash: `out-${i}`,
          direction: 'outgoing',
          timestampMs: base + 25_000,
          timestamp: new Date(base + 25_000).toISOString(),
        })
      );
    }
    const report = detectSweeperActivity(txs, '0.5');
    const rapid = report.findings.find((f) => f.id === 'rapid-in-out');
    expect(rapid).toBeDefined();
    expect(rapid!.classification).toBe('High suspicion');
    expect(rapid!.supportingTxHashes).toContain('in-0');
    expect(rapid!.supportingTxHashes).toContain('out-0');
    expect(rapid!.limitations.length).toBeGreaterThan(0);
    expect(highestSuspicion(report)).toBe('High suspicion');
  });

  it('does not claim automation from a single timestamp pair', () => {
    const base = Date.parse('2026-11-30T08:00:00.000Z');
    const txs = [
      tx({ hash: 'in', direction: 'incoming', from: OTHER, to: SELF, timestampMs: base, timestamp: new Date(base).toISOString() }),
      tx({ hash: 'out', timestampMs: base + 10_000, timestamp: new Date(base + 10_000).toISOString() }),
      tx({ hash: 'x', direction: 'self', timestampMs: base + 20_000, timestamp: new Date(base + 20_000).toISOString() }),
      tx({ hash: 'y', direction: 'self', timestampMs: base + 30_000, timestamp: new Date(base + 30_000).toISOString() }),
    ];
    const report = detectSweeperActivity(txs, '100');
    const rapid = report.findings.find((f) => f.id === 'rapid-in-out');
    expect(rapid).toBeUndefined();
    const single = report.findings.find((f) => f.id === 'rapid-in-out-single');
    expect(single?.classification).toBe('Low suspicion');
    expect(single?.confidence).toBe('low');
  });

  it('detects repeated destination addresses without inferring ownership', () => {
    const txs = Array.from({ length: 6 }, (_, i) =>
      tx({
        hash: `out-${i}`,
        timestampMs: Date.parse('2026-11-30T08:00:00.000Z') + i * 60_000,
        timestamp: new Date(Date.parse('2026-11-30T08:00:00.000Z') + i * 60_000).toISOString(),
      })
    );
    const report = detectSweeperActivity(txs, '100');
    const repeated = report.findings.find((f) => f.id === 'repeated-destination');
    expect(repeated).toBeDefined();
    expect(repeated!.reason).toMatch(/Repeated destinations can indicate/);
    expect(repeated!.limitations.join(' ')).toMatch(/ownership is not inferred/i);
  });

  it('notes that timestamps do not establish ordering', () => {
    const base = Date.parse('2026-11-30T08:00:00.000Z');
    const txs = [
      tx({ hash: 'a', timestampMs: base, timestamp: new Date(base).toISOString() }),
      tx({ hash: 'b', timestampMs: base, timestamp: new Date(base).toISOString() }),
      tx({ hash: 'c', direction: 'incoming', from: OTHER, to: SELF, timestampMs: base, timestamp: new Date(base).toISOString() }),
      tx({ hash: 'd', direction: 'incoming', from: OTHER, to: SELF, timestampMs: base, timestamp: new Date(base).toISOString() }),
    ];
    const report = detectSweeperActivity(txs, '100');
    const same = report.findings.find((f) => f.id === 'same-timestamp');
    expect(same?.limitations.join(' ')).toMatch(/do not establish exact ordering/i);
  });
});