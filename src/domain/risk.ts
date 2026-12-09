import type { Score, RiskBand, RiskScenario, Evidence, PolicyVersion, ISODate } from './types';

export interface ScenarioResult {
  scenarioId: string;
  inherentScore: number | null;
  residualScore: number | null;
  inherentBand: RiskBand;
  residualBand: RiskBand;
  verified: boolean;
  issues: string[];
}

export interface PortfolioRisk {
  worstScore: number | null;
  band: RiskBand;
  unknownCount: number;
  aboveAppetiteCount: number;
}

export function scoreRisk(likelihood: Score | null, impact: Score | null): number | null {
  if (likelihood === null || impact === null) return null;
  for (const value of [likelihood, impact]) {
    if (!Number.isInteger(value) || value < 1 || value > 5) throw new RangeError('Risk scores must be integers from 1 to 5');
  }
  return likelihood * impact;
}

export function riskBand(score: number | null): RiskBand {
  if (score === null) return 'UNDETERMINED';
  if (!Number.isFinite(score) || score < 1 || score > 25) throw new RangeError('Risk score must be finite and between 1 and 25');
  if (score <= 4) return 'LOW';
  if (score <= 9) return 'MODERATE';
  if (score <= 16) return 'HIGH';
  return 'CRITICAL';
}

function evidenceUsable(evidence: Evidence, asOf: ISODate): boolean {
  if (evidence.archivedAt) return false;
  if (evidence.issuedOn && evidence.issuedOn > asOf) return false;
  if (evidence.expiresOn && evidence.expiresOn < asOf) return false;
  if (evidence.validatedAt && evidence.validatedAt.slice(0, 10) > asOf) return false;
  return true;
}

export function assessScenario(scenario: RiskScenario, evidence: readonly Evidence[], asOf: ISODate): ScenarioResult {
  const issues: string[] = [];
  const inherentScore = scoreRisk(scenario.inherentLikelihood, scenario.inherentImpact);
  const residualScore = scoreRisk(scenario.residualLikelihood, scenario.residualImpact);
  if (inherentScore === null) issues.push('Inherent likelihood or impact is unknown');
  if (residualScore === null) issues.push('Residual likelihood or impact is unknown');
  if (inherentScore !== null && residualScore !== null && residualScore !== inherentScore && scenario.residualRationale.trim().length === 0) {
    issues.push('Changed residual risk requires documented rationale');
  }
  const linkedEvidence = evidence.filter((item) => scenario.evidenceIds.includes(item.id));
  const missingEvidence = scenario.evidenceIds.filter((id) => !linkedEvidence.some((item) => item.id === id));
  if (missingEvidence.length > 0) issues.push('One or more linked evidence records are missing');
  const staleEvidence = linkedEvidence.filter((item) => !evidenceUsable(item, asOf));
  if (staleEvidence.length > 0) issues.push('One or more linked evidence records are expired, future-dated or archived');
  if (!scenario.reviewedBy || !scenario.reviewedAt) issues.push('Scenario has not been independently reviewed');
  const verified = issues.length === 0;
  return {
    scenarioId: scenario.id,
    inherentScore,
    residualScore,
    inherentBand: riskBand(inherentScore),
    residualBand: riskBand(residualScore),
    verified,
    issues,
  };
}

export function aggregateRisk(results: readonly ScenarioResult[], policy: PolicyVersion): PortfolioRisk {
  const knownScores = results.map((result) => result.residualScore).filter((score): score is number => score !== null);
  const worstScore = knownScores.length === 0 ? null : Math.max(...knownScores);
  return {
    worstScore,
    band: riskBand(worstScore),
    unknownCount: results.filter((result) => result.residualScore === null).length,
    aboveAppetiteCount: results.filter((result) => result.residualScore !== null && result.residualScore > policy.maxAcceptableScore).length,
  };
}

export function exceedsAppetite(score: number | null, policy: PolicyVersion): 'YES' | 'NO' | 'UNKNOWN' {
  if (score === null) return 'UNKNOWN';
  if (!Number.isFinite(score) || score < 1 || score > 25) throw new RangeError('Risk score must be finite and between 1 and 25');
  return score > policy.maxAcceptableScore ? 'YES' : 'NO';
}
