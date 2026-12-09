import { describe, expect, it } from 'vitest';
import { addCalendarMonth, classifyDoraIncident, gdprDeadline, nis2Deadlines, type ApprovedThresholdPack } from '@/domain/notifications';

const pack: ApprovedThresholdPack = {
  version: 'synthetic-pack-v1',
  sourceIds: ['s15'],
  approvedBy: 'legal',
  rules: [
    { id: 'downtime', sourceLocator: 'Synthetic threshold', field: 'downtimeHours', operator: 'GTE', value: 4 },
    { id: 'impact', sourceLocator: 'Synthetic threshold', field: 'materialImpact', operator: 'EQ', value: true },
  ],
};

describe('notification clocks and DORA classification', () => {
  it('computes separate NIS2 and GDPR deadlines from awareness', () => {
    const awareness = '2026-01-31T12:00:00.000Z';
    const nis2 = nis2Deadlines(awareness, null, false);
    expect(nis2.earlyWarning).toBe('2026-02-01T12:00:00.000Z');
    expect(nis2.notification).toBe('2026-02-03T12:00:00.000Z');
    expect(nis2.final).toBeNull();
    expect(gdprDeadline(awareness)).toBe('2026-02-03T12:00:00.000Z');
    expect(nis2Deadlines(awareness, null, true).notification).toBe('2026-02-01T12:00:00.000Z');
  });

  it('clamps calendar month addition to the last day', () => {
    expect(addCalendarMonth('2026-01-31T12:00:00.000Z')).toBe('2026-02-28T12:00:00.000Z');
    expect(nis2Deadlines('2026-01-01T00:00:00.000Z', '2026-01-31T12:00:00.000Z', false).final).toBe('2026-02-28T12:00:00.000Z');
  });

  it('requires an approved threshold pack before claiming reportability', () => {
    const result = classifyDoraIncident({ criticalServices: 'YES', observations: { downtimeHours: 5, materialImpact: true }, awarenessAt: '2026-01-01T00:00:00.000Z', classifiedAt: '2026-01-01T01:00:00.000Z' }, null);
    expect(result.status).toBe('REVIEW_REQUIRED');
    expect(result.reasons[0]).toContain('No approved official');
  });

  it('requires human-supplied completeness and does not silently classify unknown impact', () => {
    const missing = classifyDoraIncident({ criticalServices: 'UNKNOWN', observations: { downtimeHours: 5 }, awarenessAt: null, classifiedAt: null }, pack);
    expect(missing.status).toBe('REVIEW_REQUIRED');
    expect(missing.reasons.join(' ')).toContain('critical services');
    expect(missing.reasons.join(' ')).toContain('Missing observation materialImpact');
  });

  it('returns reportable only when an approved rule is met', () => {
    const result = classifyDoraIncident({ criticalServices: 'YES', observations: { downtimeHours: 5, materialImpact: false }, awarenessAt: '2026-01-01T00:00:00.000Z', classifiedAt: '2026-01-01T01:00:00.000Z' }, pack);
    expect(result.status).toBe('REPORTABLE');
    expect(result.reasons[0]).toContain('downtime');
    expect(classifyDoraIncident({ criticalServices: 'YES', observations: { downtimeHours: 1, materialImpact: false }, awarenessAt: '2026-01-01T00:00:00.000Z', classifiedAt: '2026-01-01T01:00:00.000Z' }, pack).status).toBe('NOT_REPORTABLE');
  });
});
