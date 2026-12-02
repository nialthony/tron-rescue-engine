import { describe, it, expect } from 'vitest';
import { assessRisk, DEFAULT_RISK_RULES } from '../src/services/riskService.js';
import { detectSweeperActivity } from '../src/services/sweeperService.js';
import { NormalizedTransaction, PermissionAnalysis } from '../src/types.js';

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

function basePermissions(): PermissionAnalysis {
  return {
    address: SELF,
    owner: { id: 0, name: 'owner', type: 'Owner', threshold: 1, totalSignerWeight: 1, signers: [{ address: SELF, weight: 1, isSelf: true }] },
    actives: [],
    witness: null,
    unexpectedSigners: [],
    unexpectedPermissionIds: [],
    thresholdFindings: [],
    permissionChangeFindings: [],
    capabilitySummary: [],
    notes: [],
    queriedAt: new Date().toISOString(),
  };
}

describe('risk engine', () => {
  it('returns low score when no indicators cross thresholds', () => {
    const risk = assessRisk({ transactions: [], sweeper: null, permissions: basePermissions() });
    expect(risk.score).toBe(0);
    expect(risk.category).toBe('Low');
    expect(risk.indicators).toEqual([]);
    expect(risk.disclaimer).toMatch(/not proof/i);
  });

  it('adds documented weights for unexpected signers and permission changes', () => {
    const permissions = basePermissions();
    permissions.unexpectedSigners = [{ permissionId: 2, permissionName: 'active0', signer: OTHER, reason: 'test' }];
    permissions.permissionChangeFindings = [
      {
        id: 'permission-change-0',
        classification: 'Medium suspicion',
        reason: 'test',
        supportingTxHashes: ['abc'],
        relevantTimestamps: [],
        confidence: 'medium',
        limitations: ['test limitation'],
      },
    ];
    const risk = assessRisk({ transactions: [], sweeper: null, permissions });
    expect(risk.score).toBe(DEFAULT_RISK_RULES.unexpectedSignerWeight + DEFAULT_RISK_RULES.permissionChangeWeight);
    expect(risk.indicators.map((i) => i.id)).toContain('unexpected-signers');
    expect(risk.indicators.map((i) => i.id)).toContain('permission-change');
    expect(risk.indicators.every((i) => i.limitations.length > 0)).toBe(true);
  });

  it('caps the score at maxScore and keeps evidence transparent', () => {
    const base = Date.parse('2026-11-30T08:00:00.000Z');
    const txs: NormalizedTransaction[] = [];
    for (let i = 0; i < 6; i++) {
      txs.push(
        tx({ hash: `in-${i}`, direction: 'incoming', from: OTHER, to: SELF, timestampMs: base + i * 1000, timestamp: new Date(base + i * 1000).toISOString() }),
        tx({ hash: `out-${i}`, timestampMs: base + i * 1000 + 10_000, timestamp: new Date(base + i * 1000 + 10_000).toISOString() })
      );
    }
    const sweeper = detectSweeperActivity(txs, '0.1');
    const permissions = basePermissions();
    permissions.unexpectedSigners = [{ permissionId: 2, permissionName: 'active0', signer: OTHER, reason: 'test' }];
    permissions.permissionChangeFindings = [{ id: 'permission-change-0', classification: 'Medium suspicion', reason: 'test', supportingTxHashes: ['p'], relevantTimestamps: [], confidence: 'medium', limitations: ['x'] }];
    const risk = assessRisk({ transactions: txs, sweeper, permissions });
    expect(risk.score).toBeLessThanOrEqual(100);
    expect(risk.indicators.reduce((s, i) => s + i.weight, 0)).toBeGreaterThanOrEqual(risk.score);
    expect(risk.summary).toMatch(/not proof of compromise/i);
  });

  it('does not treat a low score as a guarantee of safety', () => {
    const risk = assessRisk({ transactions: [], sweeper: null, permissions: null });
    expect(risk.recommendedNextSteps.join(' ')).toMatch(/does not prove/i);
  });
});