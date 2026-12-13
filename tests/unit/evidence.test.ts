import { describe, expect, it } from 'vitest';
import { effectiveEvidenceLevel, evaluateResponse, summarizeControls } from '@/domain/evidence';
import type { Control, ControlResponse, Evidence } from '@/domain/types';

const base = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', revision: 0, archivedAt: null };
const control: Control = { ...base, id: 'c1', workspaceId: 'w1', code: 'SEC-01', framework: 'NIST', sourceIds: [], locators: [], domain: 'Security', question: 'Control?', evidenceHint: '', mandatory: true, criticalOnly: false, ictOnly: false, weight: 1, version: '1' };
const response: ControlResponse = { ...base, id: 'r1', workspaceId: 'w1', assessmentId: 'a1', controlId: 'c1', answer: 'MET', explanation: 'Test', evidenceIds: ['e1'], reviewerId: null, reviewedAt: null, naRationale: null, naApprovedBy: null };
const evidence: Evidence = { ...base, id: 'e1', workspaceId: 'w1', title: 'Report', kind: 'REPORT', issuer: 'Issuer', level: 'VALIDATED', scope: 'Scope', issuedOn: '2026-01-01', expiresOn: '2026-12-31', validatedAt: '2026-01-02T00:00:00.000Z', validatedBy: 'reviewer', reference: null, sha256: null, sensitivity: 'INTERNAL', notes: '', file: null };

describe('evidence evaluation', () => {
  it('downgrades expired, future-dated and inadequately validated evidence', () => {
    expect(effectiveEvidenceLevel(evidence, '2026-02-01')).toBe('VALIDATED');
    expect(effectiveEvidenceLevel({ ...evidence, expiresOn: '2026-01-31' }, '2026-02-01')).toBe('NONE');
    expect(effectiveEvidenceLevel({ ...evidence, issuedOn: '2026-02-02' }, '2026-02-01')).toBe('NONE');
    expect(effectiveEvidenceLevel({ ...evidence, validatedAt: null }, '2026-02-01')).toBe('DOCUMENTED');
  });

  it('does not allow asserted evidence to establish a mandatory MET control', () => {
    const asserted = { ...evidence, level: 'ASSERTED' as const };
    const result = evaluateResponse(control, response, [asserted], '2026-02-01', 'VALIDATED');
    expect(result.status).toBe('UNKNOWN');
    expect(result.blocker).toBe(true);
    expect(result.reasons.join(' ')).toContain('required level VALIDATED');
  });

  it('requires independent approval and rationale for NA', () => {
    const na = { ...response, answer: 'NA' as const, evidenceIds: [], naRationale: 'Not applicable to synthetic scope', naApprovedBy: null };
    const denied = evaluateResponse(control, na, [], '2026-02-01', 'ASSERTED');
    expect(denied.status).toBe('UNKNOWN');
    expect(denied.blocker).toBe(true);
    const approved = evaluateResponse(control, { ...na, naApprovedBy: 'other' }, [], '2026-02-01', 'ASSERTED');
    expect(approved.status).toBe('NA');
    expect(approved.blocker).toBe(false);
  });

  it('summarizes coverage excluding approved NA controls', () => {
    const summary = summarizeControls([
      { controlId: '1', status: 'MET', evidenceLevel: 'VALIDATED', blocker: false, reasons: [] },
      { controlId: '2', status: 'PARTIAL', evidenceLevel: 'ASSERTED', blocker: false, reasons: [] },
      { controlId: '3', status: 'NA', evidenceLevel: 'NONE', blocker: false, reasons: [] },
    ]);
    expect(summary.coverage).toBe(1);
  });
});
