/**
 * Plain-language rendering of domain enums. Enums stay in the domain layer;
 * everything user-facing passes through these mappers. Methodology language
 * belongs in Help - the UI says what things are and what to do next.
 */

export const STAGE_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  CLASSIFY: 'Classification',
  DUE_DILIGENCE: 'Due diligence',
  REVIEW: 'Review',
  APPROVAL: 'Approval',
  CONTRACTING: 'Contracting',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  EXITING: 'Exiting',
  CLOSED: 'Closed',
};

export const TRANSITION_VERBS: Record<string, string> = {
  CLASSIFY: 'Begin classification',
  DUE_DILIGENCE: 'Begin due diligence',
  REVIEW: 'Send for review',
  APPROVAL: 'Seek approval',
  CONTRACTING: 'Move to contracting',
  ACTIVE: 'Activate arrangement',
  SUSPENDED: 'Suspend arrangement',
  EXITING: 'Begin exit',
  CLOSED: 'Close arrangement',
  DRAFT: 'Return to draft',
};

export const CRITICALITY_LABELS: Record<string, string> = {
  CRITICAL_IMPORTANT: 'Critical or important',
  OTHER: 'Standard',
  UNKNOWN: 'Unknown',
};

export const SERVICE_KIND_LABELS: Record<string, string> = {
  ICT: 'ICT service',
  NON_ICT: 'Non-ICT service',
  MIXED: 'Mixed',
  UNKNOWN: 'Unknown',
};

export const ANSWER_LABELS: Record<string, string> = {
  MET: 'Met',
  PARTIAL: 'Partially met',
  NOT_MET: 'Not met',
  UNKNOWN: 'Unknown',
  NA: 'Not applicable',
};

export const EVIDENCE_LEVEL_LABELS: Record<string, string> = {
  NONE: 'No effective evidence',
  ASSERTED: 'Asserted (unverified)',
  DOCUMENTED: 'Documented',
  VALIDATED: 'Validated',
};

export function labelFor(map: Record<string, string>, key: string): string {
  return map[key] ?? key;
}
