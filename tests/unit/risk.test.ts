import { describe, expect, it } from 'vitest';
import { aggregateRisk, exceedsAppetite, riskBand, scoreRisk } from '@/domain/risk';
import type { PolicyVersion } from '@/domain/types';

const policy = { maxAcceptableScore: 9 } as PolicyVersion;

describe('risk scoring', () => {
  it('scores only complete integer likelihood-impact pairs', () => {
    expect(scoreRisk(4, 5)).toBe(20);
    expect(scoreRisk(null, 5)).toBeNull();
    expect(scoreRisk(4, null)).toBeNull();
    expect(() => scoreRisk(0 as 1, 5)).toThrow(RangeError);
    expect(() => scoreRisk(3, 6 as 5)).toThrow(RangeError);
  });

  it('maps scores to conservative bands and preserves unknown state', () => {
    expect(riskBand(null)).toBe('UNDETERMINED');
    expect(riskBand(4)).toBe('LOW');
    expect(riskBand(9)).toBe('MODERATE');
    expect(riskBand(16)).toBe('HIGH');
    expect(riskBand(17)).toBe('CRITICAL');
    expect(() => riskBand(26)).toThrow(RangeError);
  });

  it('aggregates portfolio risk without hiding unknowns', () => {
    const result = aggregateRisk([
      { scenarioId: 'a', inherentScore: 25, residualScore: 20, inherentBand: 'CRITICAL', residualBand: 'CRITICAL', verified: true, issues: [] },
      { scenarioId: 'b', inherentScore: null, residualScore: null, inherentBand: 'UNDETERMINED', residualBand: 'UNDETERMINED', verified: false, issues: ['unknown'] },
    ], policy);
    expect(result.worstScore).toBe(20);
    expect(result.band).toBe('CRITICAL');
    expect(result.unknownCount).toBe(1);
    expect(result.aboveAppetiteCount).toBe(1);
    expect(exceedsAppetite(9, policy)).toBe('NO');
    expect(exceedsAppetite(10, policy)).toBe('YES');
    expect(exceedsAppetite(null, policy)).toBe('UNKNOWN');
  });
});
