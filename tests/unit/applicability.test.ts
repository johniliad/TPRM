import { describe, expect, it } from 'vitest';
import { arrangementCriticality, controlApplicability, resolveFrameworks } from '@/domain/applicability';
import type { Arrangement, BusinessFunction, Control, ScopeDecision } from '@/domain/types';

const base = { workspaceId: 'w', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', revision: 0, archivedAt: null };
const fn = (id: string, criticality: BusinessFunction['criticality']): BusinessFunction => ({ ...base, id, entityId: 'e', name: id, ownerId: 'o', criticality, criticalityRationale: '', rtoHours: null, rpoHours: null, impactToleranceHours: null, lastAssessment: null });
const arrangement = (overrides: Partial<Arrangement> = {}): Arrangement => ({ ...base, id: 'a', entityId: 'e', supplierId: 's', reference: 'A', name: 'A', serviceKind: 'ICT', serviceTypeCode: null, ownerId: 'o', functionIds: ['f'], stage: 'ACTIVE', startDate: null, endDate: null, renewalDate: null, noticeDays: null, deliveryCountries: [], processingCountries: [], storageCountries: [], personalData: 'NO', dataClasses: [], substitutability: 'UNKNOWN', alternatives: [], annualCostMinor: null, currency: null, accessLevel: 'UNKNOWN', ...overrides });
const scope = (framework: ScopeDecision['framework'], applicability: ScopeDecision['applicability'], updatedAt = '2026-01-01T00:00:00.000Z'): ScopeDecision => ({ ...base, id: `${framework}-${updatedAt}`, updatedAt, entityId: 'e', framework, applicability, rationale: '', sourceIds: ['s'], reviewerId: null, reviewedAt: null, nextReview: null });
const control = (overrides: Partial<Control> = {}): Control => ({ ...base, id: 'c', code: 'X-01', framework: 'DORA', sourceIds: [], locators: [], domain: 'd', question: 'q', evidenceHint: 'e', mandatory: true, criticalOnly: false, ictOnly: false, weight: 1, version: 'v', ...overrides });

describe('applicability', () => {
  it('derives criticality conservatively from linked functions', () => {
    expect(arrangementCriticality(arrangement(), [fn('f', 'OTHER')])).toBe('OTHER');
    expect(arrangementCriticality(arrangement(), [fn('f', 'CRITICAL_IMPORTANT')])).toBe('CRITICAL_IMPORTANT');
    expect(arrangementCriticality(arrangement({ functionIds: [] }), [])).toBe('UNKNOWN');
    expect(arrangementCriticality(arrangement({ functionIds: ['f', 'g'] }), [fn('f', 'OTHER'), fn('g', 'UNKNOWN')])).toBe('UNKNOWN');
    expect(arrangementCriticality(arrangement({ functionIds: ['missing'] }), [])).toBe('UNKNOWN');
  });

  it('uses latest scope decision and defaults to review required', () => {
    const scopes = [scope('DORA', 'NOT_APPLICABLE'), scope('DORA', 'APPLICABLE', '2026-01-02T00:00:00.000Z')];
    expect(resolveFrameworks(scopes, 'e').DORA).toBe('APPLICABLE');
    expect(resolveFrameworks(scopes, 'e').GR_NIS2).toBe('REVIEW_REQUIRED');
  });

  it('keeps ICT-only controls applicable to noncritical ICT but not non-ICT', () => {
    const scopes = [scope('DORA', 'APPLICABLE')];
    const functions = [fn('f', 'OTHER')];
    const ictOnly = control({ ictOnly: true });
    expect(controlApplicability(ictOnly, arrangement(), functions, scopes)).toBe('APPLICABLE');
    expect(controlApplicability(ictOnly, arrangement({ serviceKind: 'NON_ICT' }), functions, scopes)).toBe('NOT_APPLICABLE');
    expect(controlApplicability(ictOnly, arrangement({ serviceKind: 'MIXED' }), functions, scopes)).toBe('REVIEW_REQUIRED');
  });

  it('keeps Greek and EBA scopes separate from EU NIS2/DORA scope', () => {
    const scopes = [scope('NIS2', 'APPLICABLE'), scope('GR_NIS2', 'REVIEW_REQUIRED'), scope('EBA_NON_ICT', 'REVIEW_REQUIRED')];
    expect(controlApplicability(control({ framework: 'NIS2' }), arrangement(), [fn('f', 'OTHER')], scopes)).toBe('APPLICABLE');
    expect(controlApplicability(control({ framework: 'GR_NIS2' }), arrangement(), [fn('f', 'OTHER')], scopes)).toBe('REVIEW_REQUIRED');
    expect(controlApplicability(control({ framework: 'EBA_NON_ICT' }), arrangement({ serviceKind: 'NON_ICT' }), [fn('f', 'OTHER')], scopes)).toBe('REVIEW_REQUIRED');
  });
});
