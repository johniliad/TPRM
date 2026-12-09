import { describe, expect, it } from 'vitest';
import { evaluateChange, evaluateSla, exitReadiness, nextReviewDate, overdue } from '@/domain/monitoring';
import type { ExitPlan, MaterialChange, Measurement, SLA } from '@/domain/types';

const base = { workspaceId: 'w', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', revision: 0, archivedAt: null };
const sla: SLA = { ...base, id: 's1', arrangementId: 'a1', metric: 'uptime', unit: '%', comparator: 'GTE', threshold: 99, frequencyDays: 30, ownerId: 'o1', contractual: true };
const measurement = (id: string, value: number, periodEnd: string): Measurement => ({ ...base, id, slaId: 's1', value, periodStart: periodEnd, periodEnd, evidenceIds: [], measuredBy: 'o1' });

describe('monitoring', () => {
  it('classifies SLA state and stale measurement separately', () => {
    expect(evaluateSla(sla, [], '2026-02-01T00:00:00.000Z').status).toBe('UNKNOWN');
    expect(evaluateSla(sla, [measurement('m1', 99.5, '2026-01-20T00:00:00.000Z')], '2026-02-01T00:00:00.000Z').status).toBe('MET');
    expect(evaluateSla(sla, [measurement('m1', 98, '2026-01-20T00:00:00.000Z')], '2026-02-01T00:00:00.000Z').status).toBe('BREACH');
    expect(evaluateSla(sla, [measurement('m1', 99.5, '2025-12-01T00:00:00.000Z')], '2026-02-01T00:00:00.000Z').status).toBe('STALE');
  });

  it('tracks deterministic dates and overdue work', () => {
    expect(nextReviewDate('2026-01-31', 30)).toBe('2026-03-02');
    expect(overdue('2026-01-31', '2026-02-01')).toBe(true);
    expect(overdue(null, '2026-02-01')).toBe(false);
  });

  it('does not silently accept pending material changes', () => {
    const change: MaterialChange = { ...base, id: 'c1', arrangementId: 'a1', dependencyId: null, type: 'SUBCONTRACTOR', noticeReceivedAt: '2025-12-15T00:00:00.000Z', description: '', proposedEffectiveAt: '2026-01-01T00:00:00.000Z', outcome: 'PENDING', reviewerId: null, decisionAt: null, evidenceIds: [] };
    expect(evaluateChange(change, '2026-02-01T00:00:00.000Z')).toMatchObject({ blocked: true, overdue: true });
  });

  it('returns explicit exit readiness gaps', () => {
    const plan: ExitPlan = { ...base, id: 'x1', arrangementId: 'a1', ownerId: 'o1', triggers: [], transitionSteps: [], replacementStrategy: '', alternativeSupplierIds: [], dataReturnPlan: '', deletionPlan: '', dependencyRemovalPlan: '', estimatedDurationHours: null, testDue: '2026-01-01', lastTestAt: null, testOutcome: 'NOT_TESTED', evidenceIds: [], approvedBy: null };
    const result = exitReadiness(plan, '2026-02-01');
    expect(result.status).toBe('GAP');
    expect(result.gaps).toContain('Exit plan has not been tested');
  });
});
