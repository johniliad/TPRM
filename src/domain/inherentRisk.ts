import type { Arrangement, BusinessFunction, ISODate, ISODateTime, RiskScaleConfigData } from './types';

/**
 * Inherent risk scoring: risk before considering control effectiveness.
 * Every factor is derived from recorded arrangement facts; nothing is
 * asserted without a traceable input. UNKNOWN inputs contribute a
 * deliberately non-zero score - absence of knowledge is itself risk -
 * and each contribution is surfaced so the score is fully explainable.
 */

export type Tier = 1 | 2 | 3;

export type RiskScaleConfig = RiskScaleConfigData;

export const DEFAULT_RISK_CONFIG: RiskScaleConfig = {
  weights: {
    functionCriticality: 5,
    personalData: 4,
    dataClasses: 2,
    accessLevel: 4,
    substitutability: 4,
    geography: 3,
    costConcentration: 1,
  },
  tierThresholds: { tier1: 65, tier2: 35 },
  reassessMonths: { 1: 12, 2: 24, 3: 36 },
  remediationDays: {
    1: { CRITICAL: 14, HIGH: 30, MEDIUM: 60, LOW: 90 },
    2: { CRITICAL: 21, HIGH: 45, MEDIUM: 90, LOW: 120 },
    3: { CRITICAL: 30, HIGH: 60, MEDIUM: 120, LOW: 180 },
  },
};

export interface RiskFactor {
  factor: string;
  input: string;
  /** Normalised contribution 0-100 before weighting. */
  rawScore: number;
  weight: number;
  /** weight * rawScore / 100 */
  contribution: number;
  unknown: boolean;
}

export interface InherentRiskResult {
  /** Weighted score normalised to 0-100. */
  score: number;
  tier: Tier;
  band: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  factors: RiskFactor[];
  unknownInputs: string[];
}

const NON_EU_EEA = new Set(['CN', 'RU', 'KP', 'IR']);

function clamp(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function computeInherentRisk(
  arrangement: Pick<Arrangement, 'functionIds' | 'personalData' | 'dataClasses' | 'substitutability' | 'processingCountries' | 'storageCountries' | 'deliveryCountries' | 'annualCostMinor' | 'accessLevel'>,
  linkedFunctions: readonly Pick<BusinessFunction, 'id' | 'criticality'>[],
  config: RiskScaleConfig = DEFAULT_RISK_CONFIG,
): InherentRiskResult {
  const factors: RiskFactor[] = [];
  const push = (factor: string, input: string, rawScore: number, weight: number, unknown = false) => {
    factors.push({ factor, input, rawScore: clamp(rawScore), weight, contribution: (weight * clamp(rawScore)) / 100, unknown });
  };

  // 1. Function criticality: highest criticality among supported functions.
  const criticalCount = linkedFunctions.filter((fn) => fn.criticality === 'CRITICAL_IMPORTANT').length;
  const unknownCriticality = linkedFunctions.length === 0 || linkedFunctions.some((fn) => fn.criticality === 'UNKNOWN');
  push(
    'functionCriticality',
    linkedFunctions.length === 0 ? 'no functions linked' : `${criticalCount}/${linkedFunctions.length} critical-or-important`,
    linkedFunctions.length === 0 ? 50 : criticalCount > 0 ? 100 : unknownCriticality ? 50 : 20,
    config.weights.functionCriticality,
    linkedFunctions.length === 0 || unknownCriticality,
  );

  // 2. Personal data involvement.
  push(
    'personalData',
    arrangement.personalData,
    arrangement.personalData === 'YES' ? 100 : arrangement.personalData === 'UNKNOWN' ? 60 : 10,
    config.weights.personalData,
    arrangement.personalData === 'UNKNOWN',
  );

  // 3. Data class breadth: more distinct classes means broader exposure.
  const classCount = arrangement.dataClasses.length;
  push(
    'dataClasses',
    classCount === 0 ? 'none recorded' : `${classCount} classes`,
    classCount === 0 ? 40 : Math.min(100, classCount * 25),
    config.weights.dataClasses,
    classCount === 0,
  );

  // 4. Access level into internal systems.
  const access = arrangement.accessLevel ?? 'UNKNOWN';
  push(
    'accessLevel',
    access,
    access === 'PRIVILEGED' ? 100 : access === 'LIMITED' ? 50 : access === 'UNKNOWN' ? 60 : 5,
    config.weights.accessLevel,
    access === 'UNKNOWN',
  );

  // 5. Substitutability / concentration.
  push(
    'substitutability',
    arrangement.substitutability,
    arrangement.substitutability === 'NONE' ? 100 : arrangement.substitutability === 'DIFFICULT' ? 70 : arrangement.substitutability === 'UNKNOWN' ? 60 : 15,
    config.weights.substitutability,
    arrangement.substitutability === 'UNKNOWN',
  );

  // 6. Geography: processing/storage in jurisdictions outside the EU/EEA
  //    increases legal and resilience exposure. This records the fact of
  //    cross-border exposure; it is not a judgement about any country.
  const geoCountries = [...new Set([...arrangement.processingCountries, ...arrangement.storageCountries])];
  const crossBorder = geoCountries.filter((code) => !EU_EEA.has(code));
  const elevated = crossBorder.filter((code) => NON_EU_EEA.has(code));
  push(
    'geography',
    geoCountries.length === 0 ? 'no processing locations recorded' : `${geoCountries.length} locations, ${crossBorder.length} outside EU/EEA`,
    geoCountries.length === 0 ? 40 : elevated.length > 0 ? 100 : crossBorder.length > 0 ? 60 : 10,
    config.weights.geography,
    geoCountries.length === 0,
  );

  // 7. Cost concentration: large annual cost signals material dependency.
  const cost = arrangement.annualCostMinor;
  push(
    'costConcentration',
    cost === null ? 'cost not recorded' : 'cost recorded',
    cost === null ? 40 : cost >= 10_000_000_00 ? 100 : cost >= 1_000_000_00 ? 60 : cost >= 100_000_00 ? 35 : 15,
    config.weights.costConcentration,
    cost === null,
  );

  const totalWeight = factors.reduce((sum, factor) => sum + factor.weight, 0);
  const score = totalWeight === 0 ? 0 : clamp((factors.reduce((sum, factor) => sum + factor.contribution, 0) / totalWeight) * 100);
  const tier: Tier = score >= config.tierThresholds.tier1 ? 1 : score >= config.tierThresholds.tier2 ? 2 : 3;
  const band = score >= 65 ? 'CRITICAL' : score >= 50 ? 'HIGH' : score >= 35 ? 'MODERATE' : 'LOW';
  return {
    score,
    tier,
    band,
    factors,
    unknownInputs: factors.filter((factor) => factor.unknown).map((factor) => factor.factor),
  };
}

// ISO 3166-1 alpha-2 codes for EU member states plus EEA members.
const EU_EEA = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'IS', 'LI', 'NO',
]);

export interface TierRequirements {
  tier: Tier;
  assessmentDepth: 'FULL' | 'STANDARD' | 'LIGHT';
  reassessMonths: number;
  description: string;
}

export function tierRequirements(tier: Tier, config: RiskScaleConfig = DEFAULT_RISK_CONFIG): TierRequirements {
  const depth: TierRequirements['assessmentDepth'] = tier === 1 ? 'FULL' : tier === 2 ? 'STANDARD' : 'LIGHT';
  const description =
    tier === 1
      ? 'Tier 1 - highest inherent risk: full control catalogue, annual reassessment, shortest remediation targets'
      : tier === 2
        ? 'Tier 2 - material inherent risk: mandatory and weighted controls, reassessment every two years'
        : 'Tier 3 - lower inherent risk: mandatory controls only, reassessment every three years';
  return { tier, assessmentDepth: depth, reassessMonths: config.reassessMonths[String(tier) as '1' | '2' | '3'], description };
}

/** Whether a control belongs in the assessment for the given depth. */
export function controlIncludedAtDepth(control: { mandatory: boolean; weight: number }, depth: TierRequirements['assessmentDepth']): boolean {
  if (depth === 'FULL') return true;
  if (depth === 'STANDARD') return control.mandatory || control.weight >= 2;
  return control.mandatory;
}

export function defaultRemediationDays(severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', tier: Tier, config: RiskScaleConfig = DEFAULT_RISK_CONFIG): number {
  return config.remediationDays[String(tier) as '1' | '2' | '3'][severity];
}

export function addMonths(date: ISODate, months: number): ISODate {
  if (!Number.isInteger(months) || months <= 0) throw new RangeError('Months must be a positive integer');
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCMonth(value.getUTCMonth() + months);
  return value.toISOString().slice(0, 10);
}

/** Days elapsed since the given ISO date-time, or null if never. */
export function monthsSince(iso: ISODateTime | ISODate | null, asOf: ISODate): number | null {
  if (!iso) return null;
  const from = new Date(iso.slice(0, 10));
  const to = new Date(`${asOf}T00:00:00.000Z`);
  if (Number.isNaN(from.getTime())) return null;
  return (to.getTime() - from.getTime()) / (30.44 * 24 * 60 * 60 * 1000);
}
