import type { Answer, Control, ControlResponse, Evidence, EvidenceLevel, Id, ISODate } from './types';

export interface ControlResult {
  controlId: Id;
  status: Answer;
  evidenceLevel: EvidenceLevel;
  blocker: boolean;
  reasons: string[];
}

const LEVEL_ORDER: Record<EvidenceLevel, number> = {
  NONE: 0,
  ASSERTED: 1,
  DOCUMENTED: 2,
  VALIDATED: 3,
};

export function effectiveEvidenceLevel(evidence: Evidence, asOf: ISODate): EvidenceLevel {
  if (evidence.archivedAt) return 'NONE';
  if (evidence.issuedOn && evidence.issuedOn > asOf) return 'NONE';
  if (evidence.expiresOn && evidence.expiresOn < asOf) return 'NONE';
  if (evidence.validatedAt && evidence.validatedAt.slice(0, 10) > asOf) return 'NONE';
  if (evidence.level === 'VALIDATED' && (!evidence.validatedAt || !evidence.validatedBy || evidence.scope.trim().length === 0)) return 'DOCUMENTED';
  return evidence.level;
}

function bestEvidenceLevel(response: ControlResponse, evidence: readonly Evidence[], asOf: ISODate): { level: EvidenceLevel; missing: number; scoped: number } {
  const linked = evidence.filter((item) => response.evidenceIds.includes(item.id));
  const missing = response.evidenceIds.length - linked.length;
  const effective = linked.map((item) => ({ item, level: effectiveEvidenceLevel(item, asOf) }));
  const best = effective.reduce<EvidenceLevel>((current, item) => (LEVEL_ORDER[item.level] > LEVEL_ORDER[current] ? item.level : current), 'NONE');
  return { level: best, missing, scoped: linked.length };
}

export function evaluateResponse(
  control: Control,
  response: ControlResponse | undefined,
  evidence: readonly Evidence[],
  asOf: ISODate,
  minimum: EvidenceLevel,
): ControlResult {
  const reasons: string[] = [];
  if (!response) {
    return {
      controlId: control.id,
      status: 'UNKNOWN',
      evidenceLevel: 'NONE',
      blocker: control.mandatory,
      reasons: ['No response recorded'],
    };
  }
  const evidenceSummary = bestEvidenceLevel(response, evidence, asOf);
  let status = response.answer;
  let evidenceLevel = evidenceSummary.level;
  if (evidenceSummary.missing > 0) reasons.push('One or more linked evidence records are missing');
  if (response.answer === 'NA') {
    if (!response.naRationale || !response.naApprovedBy) {
      status = 'UNKNOWN';
      evidenceLevel = 'NONE';
      reasons.push('NA requires rationale and independent approval');
    }
  } else if (response.answer === 'MET') {
    if (LEVEL_ORDER[evidenceLevel] < LEVEL_ORDER[minimum]) {
      status = 'UNKNOWN';
      reasons.push(`MET answer lacks current evidence at required level ${minimum}`);
    }
    if (evidenceSummary.scoped === 0 && response.evidenceIds.length > 0) {
      status = 'UNKNOWN';
      reasons.push('Linked evidence could not be resolved');
    }
  }
  if (response.answer === 'PARTIAL') reasons.push('Control is only partially implemented');
  if (response.answer === 'NOT_MET') reasons.push('Control is not implemented');
  if (response.answer === 'UNKNOWN') reasons.push('Control status remains unknown');
  const blocker = control.mandatory && status !== 'MET' && status !== 'NA';
  return { controlId: control.id, status, evidenceLevel, blocker, reasons };
}

export function summarizeControls(results: readonly ControlResult[]): { met: number; partial: number; failed: number; unknown: number; na: number; coverage: number | null } {
  const summary = {
    met: results.filter((result) => result.status === 'MET').length,
    partial: results.filter((result) => result.status === 'PARTIAL').length,
    failed: results.filter((result) => result.status === 'NOT_MET').length,
    unknown: results.filter((result) => result.status === 'UNKNOWN').length,
    na: results.filter((result) => result.status === 'NA').length,
    coverage: null as number | null,
  };
  const denominator = results.length - summary.na;
  summary.coverage = denominator === 0 ? null : (summary.met + summary.partial + summary.failed) / denominator;
  return summary;
}
