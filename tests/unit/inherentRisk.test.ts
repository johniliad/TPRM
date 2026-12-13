import { describe, expect, it } from 'vitest';
import { computeInherentRisk, tierRequirements, controlIncludedAtDepth, DEFAULT_RISK_CONFIG, addMonths } from '@/domain/inherentRisk';

const base = {
  functionIds: ['f1'],
  personalData: 'YES' as const,
  dataClasses: ['transactions'],
  substitutability: 'DIFFICULT' as const,
  processingCountries: ['IE'],
  storageCountries: ['IE'],
  deliveryCountries: ['IE'],
  annualCostMinor: 24000000,
  accessLevel: 'PRIVILEGED' as const,
};

const criticalFunction = [{ id: 'f1', criticality: 'CRITICAL_IMPORTANT' as const }];

describe('computeInherentRisk', () => {
  it('scores a critical privileged arrangement as tier 1', () => {
    const result = computeInherentRisk(base, criticalFunction);
    expect(result.tier).toBe(1);
    expect(result.score).toBeGreaterThanOrEqual(65);
    expect(result.unknownInputs).toHaveLength(0);
  });

  it('treats unknown inputs as non-zero risk and surfaces them', () => {
    const result = computeInherentRisk({ ...base, personalData: 'UNKNOWN', accessLevel: 'UNKNOWN' }, criticalFunction);
    expect(result.unknownInputs).toContain('personalData');
    expect(result.unknownInputs).toContain('accessLevel');
    const known = computeInherentRisk({ ...base, personalData: 'NO', accessLevel: 'NONE' }, criticalFunction);
    expect(result.score).toBeGreaterThan(known.score);
  });

  it('scores low-exposure arrangements as tier 3', () => {
    const result = computeInherentRisk({
      ...base,
      personalData: 'NO',
      dataClasses: [],
      substitutability: 'EASY',
      annualCostMinor: 100000,
      accessLevel: 'NONE',
    }, [{ id: 'f1', criticality: 'OTHER' }]);
    expect(result.tier).toBe(3);
    expect(result.band).toBe('LOW');
  });

  it('raises geography contribution for processing outside the EU/EEA', () => {
    const inside = computeInherentRisk(base, criticalFunction);
    const outside = computeInherentRisk({ ...base, processingCountries: ['US'] }, criticalFunction);
    const insideGeo = inside.factors.find((factor) => factor.factor === 'geography');
    const outsideGeo = outside.factors.find((factor) => factor.factor === 'geography');
    if (!insideGeo || !outsideGeo) throw new Error('geography factor missing');
    expect(outsideGeo.rawScore).toBeGreaterThan(insideGeo.rawScore);
  });

  it('flags missing function linkage as unknown', () => {
    const result = computeInherentRisk({ ...base, functionIds: [] }, []);
    expect(result.unknownInputs).toContain('functionCriticality');
  });

  it('every factor contribution is weight times raw score', () => {
    const result = computeInherentRisk(base, criticalFunction);
    for (const factor of result.factors) {
      expect(factor.contribution).toBeCloseTo((factor.weight * factor.rawScore) / 100, 5);
    }
  });
});

describe('tierRequirements', () => {
  it('maps tiers to depth and cadence', () => {
    expect(tierRequirements(1).assessmentDepth).toBe('FULL');
    expect(tierRequirements(2).assessmentDepth).toBe('STANDARD');
    expect(tierRequirements(3).assessmentDepth).toBe('LIGHT');
    expect(tierRequirements(1).reassessMonths).toBeLessThan(tierRequirements(3).reassessMonths);
  });
});

describe('controlIncludedAtDepth', () => {
  it('FULL includes everything, LIGHT mandatory only', () => {
    const optional = { mandatory: false, weight: 1 };
    const heavy = { mandatory: false, weight: 3 };
    expect(controlIncludedAtDepth(optional, 'FULL')).toBe(true);
    expect(controlIncludedAtDepth(optional, 'LIGHT')).toBe(false);
    expect(controlIncludedAtDepth(heavy, 'STANDARD')).toBe(true);
    expect(controlIncludedAtDepth(optional, 'STANDARD')).toBe(false);
    expect(controlIncludedAtDepth({ mandatory: true, weight: 1 }, 'LIGHT')).toBe(true);
  });
});

describe('addMonths', () => {
  it('adds calendar months', () => {
    expect(addMonths('2026-01-15', 12)).toBe('2027-01-15');
    expect(addMonths('2026-01-31', 1)).toBe('2026-03-03');
  });
  it('rejects non-positive input', () => {
    expect(() => addMonths('2026-01-15', 0)).toThrow(RangeError);
  });
});

describe('DEFAULT_RISK_CONFIG', () => {
  it('has positive weights and ordered thresholds', () => {
    expect(Object.values(DEFAULT_RISK_CONFIG.weights).every((weight) => weight > 0)).toBe(true);
    expect(DEFAULT_RISK_CONFIG.tierThresholds.tier1).toBeGreaterThan(DEFAULT_RISK_CONFIG.tierThresholds.tier2);
  });
});
