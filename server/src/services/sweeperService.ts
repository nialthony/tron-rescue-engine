import { NormalizedTransaction, SweeperFinding, SweeperReport } from '../types.js';
import { secondsBetween, shortAddress } from '../utils/format.js';

export interface SweeperRules {
  rapidWindowSeconds: number;
  minRapidPairs: number;
  repeatedDestinationMinCount: number;
  similarAmountToleranceRatio: number;
  smallRemnantTrx: number;
}

export const DEFAULT_SWEEPER_RULES: SweeperRules = {
  rapidWindowSeconds: 120,
  minRapidPairs: 2,
  repeatedDestinationMinCount: 3,
  similarAmountToleranceRatio: 0.05,
  smallRemnantTrx: 1,
};

/**
 * Evidence-based sweeper heuristics. The engine never concludes automation
 * from timestamps alone and never invents millisecond ordering.
 */
export function detectSweeperActivity(
  transactions: NormalizedTransaction[],
  currentTrxBalance: string | null,
  rules: SweeperRules = DEFAULT_SWEEPER_RULES
): SweeperReport {
  const findings: SweeperFinding[] = [];
  const notes: string[] = [
    'Only the retrieved indexed transaction window is analyzed. The window is not a complete account history.',
    'Timestamps are second-level at best. Transactions sharing a timestamp are not ordered by this tool.',
    'Outgoing transfers can be legitimate (exchange withdrawals, payroll, bots, custody operations). Findings describe patterns, not proof of compromise.',
  ];

  const confirmed = transactions.filter((t) => t.status !== 'failed');
  const incoming = confirmed.filter((t) => t.direction === 'incoming' && t.timestampMs !== null);
  const outgoing = confirmed.filter((t) => t.direction === 'outgoing' && t.timestampMs !== null);

  if (confirmed.length < 4 || (incoming.length === 0 && outgoing.length === 0)) {
    findings.push({
      id: 'insufficient-data',
      classification: 'Insufficient data',
      reason: 'There are too few normalized transactions (or no directional transfers) in the retrieved window to evaluate sweeper behavior.',
      supportingTxHashes: [],
      relevantTimestamps: [],
      confidence: 'low',
      limitations: ['Increase the history window or retry when the indexer is available.', 'Absence of evidence in a small window is not evidence of safety.'],
    });
    return {
      findings,
      insufficientData: true,
      notes,
      analyzedTransactionCount: transactions.length,
      analyzedTrc20Count: transactions.filter((t) => t.asset !== 'TRX').length,
    };
  }

  // 1 & 2: incoming followed by outgoing shortly after.
  const rapidPairs: Array<{ inTx: NormalizedTransaction; outTx: NormalizedTransaction; seconds: number }> = [];
  for (const out of outgoing) {
    if (out.timestampMs === null) continue;
    const outTimestampMs = out.timestampMs;
    const candidates = incoming
      .filter((inc) => inc.timestampMs !== null && inc.timestampMs <= outTimestampMs)
      .map((inc) => ({ inc, seconds: secondsBetween(inc.timestampMs!, outTimestampMs) }))
      .filter((x) => x.seconds <= rules.rapidWindowSeconds)
      .sort((a, b) => a.seconds - b.seconds);
    if (candidates.length > 0) {
      rapidPairs.push({ inTx: candidates[0].inc, outTx: out, seconds: candidates[0].seconds });
    }
  }

  if (rapidPairs.length >= rules.minRapidPairs) {
    const supporting = [...new Set(rapidPairs.flatMap((p) => [p.inTx.hash, p.outTx.hash]))];
    const timestamps = [...new Set(rapidPairs.flatMap((p) => [p.inTx.timestamp, p.outTx.timestamp].filter(Boolean) as string[]))];
    findings.push({
      id: 'rapid-in-out',
      classification: rapidPairs.length >= 4 ? 'High suspicion' : 'Medium suspicion',
      reason: `${rapidPairs.length} outgoing transfers occurred within ${rules.rapidWindowSeconds}s of a preceding incoming transfer. Repeated short deposit-to-withdrawal intervals are consistent with automated sweeping, but can also be legitimate exchange or payment flows.`,
      supportingTxHashes: supporting,
      relevantTimestamps: timestamps,
      confidence: rapidPairs.length >= 4 ? 'high' : 'medium',
      limitations: [
        'Timing correlation does not prove common control or automation.',
        'Only the closest preceding incoming transfer is paired with each outgoing transfer.',
        'Second-level timestamps do not establish ordering inside the same second.',
      ],
    });
  } else if (rapidPairs.length === 1) {
    findings.push({
      id: 'rapid-in-out-single',
      classification: 'Low suspicion',
      reason: `One outgoing transfer occurred within ${rules.rapidWindowSeconds}s of an incoming transfer (${Math.round(rapidPairs[0].seconds)}s). A single pair is weak evidence.`,
      supportingTxHashes: [rapidPairs[0].inTx.hash, rapidPairs[0].outTx.hash],
      relevantTimestamps: [rapidPairs[0].inTx.timestamp, rapidPairs[0].outTx.timestamp].filter(Boolean) as string[],
      confidence: 'low',
      limitations: ['Single observations are easily explained by normal wallet use.', 'Timing alone does not demonstrate automation.'],
    });
  }

  // 3: repeated destination addresses.
  const destinationCounts = new Map<string, NormalizedTransaction[]>();
  for (const out of outgoing) {
    if (!out.to) continue;
    const list = destinationCounts.get(out.to) ?? [];
    list.push(out);
    destinationCounts.set(out.to, list);
  }
  const repeatedDestinations = [...destinationCounts.entries()].filter(([, list]) => list.length >= rules.repeatedDestinationMinCount);
  if (repeatedDestinations.length > 0) {
    const supporting = [...new Set(repeatedDestinations.flatMap(([, list]) => list.map((t) => t.hash)))].slice(0, 50);
    findings.push({
      id: 'repeated-destination',
      classification: repeatedDestinations.some(([, list]) => list.length >= 5) ? 'High suspicion' : 'Medium suspicion',
      reason: `Outgoing transfers repeatedly target the same destination(s): ${repeatedDestinations
        .map(([addr, list]) => `${shortAddress(addr)} (${list.length} transfers)`)
        .join(', ')}. Repeated destinations can indicate a sweeper collector, but also a known exchange or business wallet.`,
      supportingTxHashes: supporting,
      relevantTimestamps: repeatedDestinations.flatMap(([, list]) => list.map((t) => t.timestamp).filter(Boolean) as string[]).slice(0, 50),
      confidence: 'medium',
      limitations: ['Destination ownership is not inferred.', 'Repeated transfers to a known counterparty may be normal behavior.'],
    });
  }

  // 4: similar outgoing amounts.
  const trxOutgoing = outgoing.filter((t) => t.asset === 'TRX');
  const amountGroups = new Map<string, NormalizedTransaction[]>();
  for (const tx of trxOutgoing) {
    const amount = Number(tx.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    let matchedKey: string | null = null;
    for (const key of amountGroups.keys()) {
      const base = Number(key);
      if (Math.abs(amount - base) / base <= rules.similarAmountToleranceRatio) {
        matchedKey = key;
        break;
      }
    }
    const key = matchedKey ?? String(amount);
    const list = amountGroups.get(key) ?? [];
    list.push(tx);
    amountGroups.set(key, list);
  }
  const similarGroups = [...amountGroups.values()].filter((g) => g.length >= 3);
  if (similarGroups.length > 0) {
    const group = similarGroups.sort((a, b) => b.length - a.length)[0];
    findings.push({
      id: 'similar-amounts',
      classification: 'Low suspicion',
      reason: `${group.length} outgoing TRX transfers have similar amounts (within ${rules.similarAmountToleranceRatio * 100}%). Similar amounts alone are weak evidence and may reflect fixed payments or exchange withdrawals.`,
      supportingTxHashes: group.map((t) => t.hash),
      relevantTimestamps: group.map((t) => t.timestamp).filter(Boolean) as string[],
      confidence: 'low',
      limitations: ['Amount similarity is common in legitimate fixed-value payments.', 'Token transfers are not included in this TRX-only comparison.'],
    });
  }

  // 6: small balance remnant.
  if (currentTrxBalance !== null) {
    const balance = Number(currentTrxBalance);
    if (Number.isFinite(balance) && balance > 0 && balance < rules.smallRemnantTrx && outgoing.length > 0) {
      findings.push({
        id: 'small-remnant',
        classification: 'Low suspicion',
        reason: `Current TRX balance is a small remnant (${balance} TRX) after outgoing activity. Sweeper bots often leave only enough for fees, but small balances also occur after normal full withdrawals.`,
        supportingTxHashes: outgoing.slice(0, 5).map((t) => t.hash),
        relevantTimestamps: outgoing.slice(0, 5).map((t) => t.timestamp).filter(Boolean) as string[],
        confidence: 'low',
        limitations: ['Balance is a snapshot and may change immediately.', 'A small balance does not establish who controls the wallet.'],
      });
    }
  }

  // 7: repeated outgoing across multiple days.
  const outgoingDays = new Set(outgoing.map((t) => t.timestamp?.slice(0, 10)).filter(Boolean));
  if (outgoingDays.size >= 3 && outgoing.length >= 6) {
    findings.push({
      id: 'multi-day-outgoing',
      classification: 'Low suspicion',
      reason: `Outgoing transfers appear on ${outgoingDays.size} distinct days in the retrieved window, indicating persistent activity. Persistent outgoing activity is not inherently suspicious.`,
      supportingTxHashes: outgoing.slice(0, 20).map((t) => t.hash),
      relevantTimestamps: [...outgoingDays].slice(0, 20) as string[],
      confidence: 'low',
      limitations: ['Active wallets naturally transact across many days.', 'This signal is only meaningful in combination with stronger evidence.'],
    });
  }

  // 8: same block / timestamp clusters.
  const timestampGroups = new Map<number, NormalizedTransaction[]>();
  for (const out of outgoing) {
    if (out.timestampMs === null) continue;
    const list = timestampGroups.get(out.timestampMs) ?? [];
    list.push(out);
    timestampGroups.set(out.timestampMs, list);
  }
  const sameTimestamp = [...timestampGroups.values()].filter((g) => g.length >= 2);
  if (sameTimestamp.length > 0) {
    const group = sameTimestamp[0];
    findings.push({
      id: 'same-timestamp',
      classification: 'Low suspicion',
      reason: `${group.length} outgoing transactions share the same indexed timestamp (${group[0].timestamp}). They may be in the same block, but second-level timestamps do not establish exact ordering.`,
      supportingTxHashes: group.map((t) => t.hash),
      relevantTimestamps: group.map((t) => t.timestamp).filter(Boolean) as string[],
      confidence: 'low',
      limitations: [
        'Indexers may report second-level timestamps only.',
        'Second-level timestamps do not establish exact ordering within the same second.',
        'Same-timestamp transactions can be submitted by unrelated users.',
      ],
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: 'no-pattern',
      classification: 'Low suspicion',
      reason: 'No evaluated sweeper heuristic crossed its evidence threshold in the retrieved window.',
      supportingTxHashes: [],
      relevantTimestamps: [],
      confidence: 'low',
      limitations: ['This does not prove the wallet is safe or uncompromised.', 'A different history window may produce different findings.'],
    });
  }

  return {
    findings,
    insufficientData: false,
    notes,
    analyzedTransactionCount: transactions.length,
    analyzedTrc20Count: transactions.filter((t) => t.asset !== 'TRX').length,
  };
}

export function highestSuspicion(report: SweeperReport): SweeperFinding['classification'] {
  const rank = { 'Insufficient data': 0, 'Low suspicion': 1, 'Medium suspicion': 2, 'High suspicion': 3 };
  return report.findings.reduce<SweeperFinding['classification']>(
    (best, f) => (rank[f.classification] > rank[best] ? f.classification : best),
    'Insufficient data'
  );
}