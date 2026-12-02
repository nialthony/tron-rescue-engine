import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/index.js';
import { PermissionAnalysis, RiskAssessment, RiskRules, SweeperReport, NormalizedTransaction } from '../types.js';

export const DEFAULT_RISK_RULES: RiskRules = {
  rapidOutgoingWeight: 22,
  repeatedDestinationWeight: 18,
  unexpectedSignerWeight: 25,
  permissionChangeWeight: 16,
  unusualFrequencyWeight: 10,
  sweeperEvidenceWeight: 25,
  unusualContractWeight: 8,
  maxScore: 100,
  rapidOutgoingWindowSeconds: 120,
  rapidOutgoingMinCount: 2,
  repeatedDestinationMinCount: 3,
  unusualFrequencyPerHour: 12,
};

export function loadRiskRules(): RiskRules {
  const candidates = [
    config.riskRulesPath,
    path.resolve(process.cwd(), 'config/risk-rules.json'),
    path.resolve(process.cwd(), '../config/risk-rules.json'),
  ].filter(Boolean);
  for (const file of candidates) {
    try {
      if (file && fs.existsSync(file)) {
        const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<RiskRules>;
        return { ...DEFAULT_RISK_RULES, ...parsed };
      }
    } catch {
      // Fall through to defaults; invalid custom config must not crash scanning.
    }
  }
  return { ...DEFAULT_RISK_RULES };
}

function categoryFor(score: number): RiskAssessment['category'] {
  if (score >= 80) return 'Critical';
  if (score >= 60) return 'High';
  if (score >= 40) return 'Elevated';
  if (score >= 20) return 'Guarded';
  return 'Low';
}

/**
 * Transparent, configurable heuristic score. The score is NOT proof of
 * compromise. Every point is tied to an indicator with evidence and limits.
 */
export function assessRisk(input: {
  transactions: NormalizedTransaction[];
  sweeper: SweeperReport | null;
  permissions: PermissionAnalysis | null;
  rules?: RiskRules;
}): RiskAssessment {
  const rules = input.rules ?? loadRiskRules();
  const indicators: RiskAssessment['indicators'] = [];
  let score = 0;

  const outgoing = input.transactions.filter((t) => t.direction === 'outgoing');
  const rapidFindings = input.sweeper?.findings.filter((f) => f.id.startsWith('rapid-in-out')) ?? [];
  const rapidEvidence = rapidFindings.flatMap((f) => f.supportingTxHashes);
  if (rapidFindings.some((f) => f.classification === 'Medium suspicion' || f.classification === 'High suspicion')) {
    score += rules.rapidOutgoingWeight;
    indicators.push({
      id: 'rapid-outgoing',
      title: 'Repeated rapid outgoing transfers after incoming funds',
      weight: rules.rapidOutgoingWeight,
      evidence: rapidEvidence,
      limitations: rapidFindings.flatMap((f) => f.limitations),
    });
  }

  const repeatedDestination = input.sweeper?.findings.find((f) => f.id === 'repeated-destination');
  if (repeatedDestination) {
    score += rules.repeatedDestinationWeight;
    indicators.push({
      id: 'repeated-destination',
      title: 'Repeated outgoing destination addresses',
      weight: rules.repeatedDestinationWeight,
      evidence: repeatedDestination.supportingTxHashes,
      limitations: repeatedDestination.limitations,
    });
  }

  if (input.permissions && input.permissions.unexpectedSigners.length > 0) {
    score += rules.unexpectedSignerWeight;
    indicators.push({
      id: 'unexpected-signers',
      title: 'Permission signers other than the scanned address',
      weight: rules.unexpectedSignerWeight,
      evidence: input.permissions.unexpectedSigners.map((s) => `${s.permissionName} (id ${s.permissionId}): ${s.signer}`),
      limitations: [
        'Multi-signature and delegated permissions legitimately include other signers.',
        'The scanner does not know which signers the wallet owner intended.',
      ],
    });
  }

  const permissionUpdates = input.permissions?.permissionChangeFindings.filter((f) => f.id !== 'permission-change-none') ?? [];
  if (permissionUpdates.length > 0) {
    score += rules.permissionChangeWeight;
    indicators.push({
      id: 'permission-change',
      title: 'Permission update transaction(s) in the retrieved window',
      weight: rules.permissionChangeWeight,
      evidence: permissionUpdates.flatMap((f) => f.supportingTxHashes),
      limitations: permissionUpdates.flatMap((f) => f.limitations),
    });
  }

  const hourBuckets = new Map<string, number>();
  for (const tx of outgoing) {
    if (!tx.timestamp) continue;
    const bucket = tx.timestamp.slice(0, 13);
    hourBuckets.set(bucket, (hourBuckets.get(bucket) ?? 0) + 1);
  }
  const busiestHour = Math.max(0, ...hourBuckets.values());
  if (busiestHour >= rules.unusualFrequencyPerHour) {
    const evidence = outgoing
      .filter((t) => t.timestamp && hourBuckets.get(t.timestamp.slice(0, 13)) === busiestHour)
      .map((t) => t.hash);
    score += rules.unusualFrequencyWeight;
    indicators.push({
      id: 'unusual-frequency',
      title: `High outgoing frequency (${busiestHour} in one hour)`,
      weight: rules.unusualFrequencyWeight,
      evidence,
      limitations: ['Exchange hot wallets and payment processors can legitimately produce high frequency.', 'Hour bucketing uses indexed timestamps.'],
    });
  }

  const strongSweeper = input.sweeper?.findings.some((f) => f.id === 'rapid-in-out' && f.classification === 'High suspicion') ?? false;
  if (strongSweeper) {
    score += rules.sweeperEvidenceWeight;
    indicators.push({
      id: 'sweeper-evidence',
      title: 'Strong repeated deposit-to-sweep pattern',
      weight: rules.sweeperEvidenceWeight,
      evidence: input.sweeper?.findings.find((f) => f.id === 'rapid-in-out')?.supportingTxHashes ?? [],
      limitations: ['Pattern-based evidence is not proof of unauthorized control.', 'Legitimate automated treasury systems can produce similar patterns.'],
    });
  }

  const contractInteractions = outgoing.filter((t) => t.contractType !== 'TransferContract' && t.contractType !== 'TriggerSmartContract (TRC20 transfer)');
  if (contractInteractions.length >= 3) {
    score += rules.unusualContractWeight;
    indicators.push({
      id: 'unusual-contracts',
      title: 'Multiple outgoing non-transfer contract interactions',
      weight: rules.unusualContractWeight,
      evidence: contractInteractions.slice(0, 20).map((t) => `${t.hash} (${t.contractType})`),
      limitations: ['Contract interactions can be normal DeFi or staking usage.', 'Contract reputation is not evaluated by this scanner.'],
    });
  }

  const finalScore = Math.min(rules.maxScore, score);
  const category = categoryFor(finalScore);
  const evidenceCount = indicators.length;
  const confidence: RiskAssessment['confidence'] = evidenceCount >= 3 ? 'high' : evidenceCount >= 1 ? 'medium' : 'low';

  const recommendedNextSteps: string[] = [];
  if (category === 'High' || category === 'Critical') {
    recommendedNextSteps.push(
      'Treat the wallet as potentially compromised until you have reviewed the evidence. Do not send additional funds to it without understanding the risk.',
      'Review Owner and Active permissions and remove any signer or permission you do not recognize using a wallet you control.',
      'If you still control the key, prepare a rescue transaction to a new, independently controlled wallet using the Phase 2 workflow. There is no guarantee of beating a competing sweeper transaction.'
    );
  } else if (category === 'Elevated' || category === 'Guarded') {
    recommendedNextSteps.push(
      'Review the supporting transactions and permission signers manually before taking action.',
      'Verify destination addresses and permission changes against your own records.',
      'Re-scan after any permission change; blockchain state can change at any time.'
    );
  } else {
    recommendedNextSteps.push(
      'No strong risk indicator crossed its threshold in the retrieved window. Continue normal key hygiene and verify permissions periodically.',
      'A low heuristic score does not prove that the wallet is safe.'
    );
  }

  return {
    score: finalScore,
    category,
    confidence,
    indicators,
    summary:
      evidenceCount === 0
        ? 'No risk indicators crossed their configured thresholds in the retrieved data window.'
        : `${evidenceCount} risk indicator(s) contributed ${finalScore} point(s). The score is a transparent heuristic, not proof of compromise.`,
    recommendedNextSteps,
    configuration: rules,
    disclaimer:
      'This risk assessment is heuristic and evidence-based. It is not proof that a wallet is compromised, and a low score is not a guarantee of safety. Blockchain state can change after the scan.',
  };
}