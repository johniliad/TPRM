import type { ISODateTime } from './types';

export interface DoraIncidentInput {
  criticalServices: 'YES' | 'NO' | 'UNKNOWN';
  observations: Record<string, number | string | boolean | null>;
  awarenessAt: ISODateTime | null;
  classifiedAt: ISODateTime | null;
}

export interface ApprovedThresholdPack {
  version: string;
  sourceIds: string[];
  approvedBy: string;
  rules: readonly ThresholdRule[];
}

export interface ThresholdRule {
  id: string;
  sourceLocator: string;
  field: string;
  operator: 'GT' | 'GTE' | 'EQ' | 'LT' | 'LTE';
  value: number | string | boolean;
}

export interface ClassificationResult {
  status: 'REPORTABLE' | 'NOT_REPORTABLE' | 'REVIEW_REQUIRED';
  reasons: string[];
  ruleVersion: string | null;
}

function asDate(value: ISODateTime): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid UTC ISO date-time');
  return date;
}

export function addHours(at: ISODateTime, hours: number): ISODateTime {
  if (!Number.isFinite(hours)) throw new RangeError('Hours must be finite');
  return new Date(asDate(at).getTime() + hours * 60 * 60 * 1000).toISOString();
}

export function addCalendarMonth(at: ISODateTime): ISODateTime {
  const date = asDate(at);
  const originalDay = date.getUTCDate();
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const firstOfTarget = new Date(Date.UTC(year, month + 1, 1, date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate();
  firstOfTarget.setUTCDate(Math.min(originalDay, lastDay));
  return firstOfTarget.toISOString();
}

export function nis2Deadlines(
  awarenessAt: ISODateTime,
  notificationSubmittedAt: ISODateTime | null,
  trustServiceProvider: boolean,
): { earlyWarning: ISODateTime; notification: ISODateTime; final: ISODateTime | null } {
  return {
    earlyWarning: addHours(awarenessAt, 24),
    notification: addHours(awarenessAt, trustServiceProvider ? 24 : 72),
    final: notificationSubmittedAt ? addCalendarMonth(notificationSubmittedAt) : null,
  };
}

export function gdprDeadline(awarenessAt: ISODateTime): ISODateTime {
  return addHours(awarenessAt, 72);
}

function compare(rule: ThresholdRule, observed: number | string | boolean): boolean {
  if (typeof rule.value === 'number' && typeof observed === 'number') {
    switch (rule.operator) {
      case 'GT': return observed > rule.value;
      case 'GTE': return observed >= rule.value;
      case 'EQ': return observed === rule.value;
      case 'LT': return observed < rule.value;
      case 'LTE': return observed <= rule.value;
    }
  }
  return rule.operator === 'EQ' && observed === rule.value;
}

export function classifyDoraIncident(input: DoraIncidentInput, pack: ApprovedThresholdPack | null): ClassificationResult {
  if (!pack) {
    return { status: 'REVIEW_REQUIRED', reasons: ['No approved official DORA incident threshold pack is loaded'], ruleVersion: null };
  }
  const reasons: string[] = [];
  if (input.criticalServices === 'UNKNOWN') reasons.push('Whether critical services are affected is unknown');
  if (!input.awarenessAt) reasons.push('Awareness time is missing');
  if (!input.classifiedAt) reasons.push('Classification time is missing');
  const missing = pack.rules.filter((rule) => input.observations[rule.field] === null || input.observations[rule.field] === undefined);
  for (const rule of missing) reasons.push(`Missing observation ${rule.field} for ${rule.sourceLocator}`);
  if (reasons.length > 0) return { status: 'REVIEW_REQUIRED', reasons, ruleVersion: pack.version };
  if (input.criticalServices === 'NO') {
    return { status: 'NOT_REPORTABLE', reasons: ['Human-confirmed input states no critical services are affected; legal review remains required'], ruleVersion: pack.version };
  }
  const passedRules = pack.rules.filter((rule) => compare(rule, input.observations[rule.field] as number | string | boolean));
  if (passedRules.length > 0) {
    return {
      status: 'REPORTABLE',
      reasons: [`Approved threshold pack rule(s) met: ${passedRules.map((rule) => rule.id).join(', ')}`],
      ruleVersion: pack.version,
    };
  }
  return { status: 'NOT_REPORTABLE', reasons: ['No approved threshold pack rule was met'], ruleVersion: pack.version };
}
