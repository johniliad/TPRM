import type { ExitPlan, ISODate, ISODateTime, MaterialChange, Measurement, SLA } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function evaluateSla(sla: SLA, measurements: readonly Measurement[], now: ISODateTime): { status: 'MET' | 'BREACH' | 'UNKNOWN' | 'STALE'; latest: Measurement | null } {
  const completed = measurements
    .filter((measurement) => measurement.slaId === sla.id && !measurement.archivedAt && measurement.periodEnd <= now)
    .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  const latest = completed[0] ?? null;
  if (!latest) return { status: 'UNKNOWN', latest: null };
  const staleBefore = new Date(new Date(now).getTime() - sla.frequencyDays * DAY_MS).toISOString();
  if (latest.periodEnd < staleBefore) return { status: 'STALE', latest };
  const met = sla.comparator === 'GTE' ? latest.value >= sla.threshold : latest.value <= sla.threshold;
  return { status: met ? 'MET' : 'BREACH', latest };
}

export function overdue(date: ISODate | null, asOf: ISODate): boolean {
  if (date === null) return false;
  return date < asOf;
}

export function nextReviewDate(last: ISODate, intervalDays: number): ISODate {
  if (!Number.isInteger(intervalDays) || intervalDays <= 0) throw new RangeError('Review interval must be a positive integer number of days');
  const date = new Date(`${last}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid review date');
  date.setUTCDate(date.getUTCDate() + intervalDays);
  return date.toISOString().slice(0, 10);
}

export function evaluateChange(change: MaterialChange, now: ISODateTime): { blocked: boolean; overdue: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const pending = change.outcome === 'PENDING';
  if (pending) reasons.push('Material change is pending review and is not accepted by silence');
  if (change.outcome === 'OBJECTED' || change.outcome === 'REJECTED') reasons.push(`Material change was ${change.outcome.toLowerCase()}`);
  if (pending && !change.reviewerId) reasons.push('No independent reviewer assigned');
  const overdue = pending && change.proposedEffectiveAt !== null && change.proposedEffectiveAt <= now;
  if (overdue) reasons.push('Proposed effective time has passed without a decision');
  return { blocked: pending || change.outcome === 'OBJECTED' || change.outcome === 'REJECTED', overdue, reasons };
}

export function exitReadiness(plan: ExitPlan | null, asOf: ISODate): { status: 'READY' | 'GAP' | 'UNKNOWN'; gaps: string[] } {
  if (!plan) return { status: 'UNKNOWN', gaps: ['No exit plan recorded'] };
  const gaps: string[] = [];
  if (!plan.ownerId) gaps.push('Exit plan owner missing');
  if (plan.triggers.length === 0) gaps.push('Exit triggers missing');
  if (plan.transitionSteps.length === 0) gaps.push('Transition steps missing');
  if (plan.replacementStrategy.trim().length === 0) gaps.push('Replacement strategy missing');
  if (plan.alternativeSupplierIds.length === 0 && !/no alternative|manual|in-house|insource/i.test(plan.replacementStrategy)) {
    gaps.push('No alternative supplier or documented non-supplier alternative');
  }
  if (plan.dataReturnPlan.trim().length === 0) gaps.push('Data return plan missing');
  if (plan.deletionPlan.trim().length === 0) gaps.push('Data deletion plan missing');
  if (plan.dependencyRemovalPlan.trim().length === 0) gaps.push('Dependency removal plan missing');
  if (plan.estimatedDurationHours === null || plan.estimatedDurationHours <= 0) gaps.push('Realistic transition duration missing');
  if (!plan.approvedBy) gaps.push('Exit plan is not independently approved');
  if (plan.testOutcome === 'NOT_TESTED') gaps.push('Exit plan has not been tested');
  if (plan.testOutcome === 'PARTIAL' || plan.testOutcome === 'FAIL') gaps.push(`Latest exit test outcome was ${plan.testOutcome}`);
  if (plan.testDue && plan.testDue < asOf) gaps.push('Exit retest is overdue');
  return { status: gaps.length === 0 ? 'READY' : 'GAP', gaps };
}
