import type { Id, KpiSnapshot, Obligation, RecordBase, RiskException } from '@/domain/types';
import { effectiveEvidenceLevel } from '@/domain/evidence';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase } from './helpers';

/* ---------- Risk exceptions (acceptance objects with mandatory expiry) ---------- */

export async function createRiskException(ctx: ServiceContext, input: Omit<RiskException, keyof RecordBase | 'state' | 'approverId' | 'approvedAt'>): Promise<RiskException> {
  requireRole(ctx, ['ADMIN', 'APPROVER', 'RISK_REVIEWER']);
  const arrangement = await ctx.repo.get(ctx, 'arrangements', input.arrangementId);
  if (!arrangement || arrangement.archivedAt) throw new ValidationError('Arrangement not found');
  if (!input.findingId && !input.scenarioId) throw new ValidationError('An exception must reference a finding or a risk scenario - acceptance never floats free');
  if (input.findingId) {
    const finding = await ctx.repo.get(ctx, 'findings', input.findingId);
    if (!finding || finding.archivedAt) throw new ValidationError('Finding not found');
  }
  if (input.scenarioId) {
    const scenario = await ctx.repo.get(ctx, 'scenarios', input.scenarioId);
    if (!scenario || scenario.archivedAt) throw new ValidationError('Scenario not found');
  }
  if (input.expiresOn <= ctx.now.slice(0, 10)) throw new ValidationError('Exception expiry must be in the future - expired acceptance is no acceptance');
  const record: RiskException = {
    ...recordBase(ctx.workspaceId, ctx.now),
    ...input,
    approverId: ctx.actorId,
    approvedAt: ctx.now,
    state: 'ACTIVE',
  };
  return ctx.repo.create(ctx, 'riskExceptions', record, { expectedRevision: null, rationale: `Accept risk with mandatory expiry: ${input.title}` });
}

export async function revokeRiskException(ctx: ServiceContext, exceptionId: Id, rationale: string): Promise<RiskException> {
  requireRole(ctx, ['ADMIN', 'APPROVER', 'RISK_REVIEWER']);
  const exception = await ctx.repo.get(ctx, 'riskExceptions', exceptionId);
  if (!exception) throw new ValidationError('Exception not found');
  if (exception.state !== 'ACTIVE') throw new ValidationError('Only active exceptions can be revoked');
  return ctx.repo.update(ctx, 'riskExceptions', exceptionId, { state: 'REVOKED' }, { expectedRevision: exception.revision, rationale });
}

/* ---------- Contract obligations ---------- */

export async function createObligation(ctx: ServiceContext, input: Omit<Obligation, keyof RecordBase | 'state' | 'evidenceIds'>): Promise<Obligation> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'LEGAL_REVIEWER']);
  const arrangement = await ctx.repo.get(ctx, 'arrangements', input.arrangementId);
  if (!arrangement || arrangement.archivedAt) throw new ValidationError('Arrangement not found');
  const record: Obligation = { ...recordBase(ctx.workspaceId, ctx.now), ...input, state: 'OPEN', evidenceIds: [] };
  return ctx.repo.create(ctx, 'obligations', record, { expectedRevision: null, rationale: `Register contract obligation: ${input.title}` });
}

export async function setObligationState(ctx: ServiceContext, obligationId: Id, state: Obligation['state'], rationale: string, evidenceIds: Id[] = []): Promise<Obligation> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'LEGAL_REVIEWER']);
  const obligation = await ctx.repo.get(ctx, 'obligations', obligationId);
  if (!obligation) throw new ValidationError('Obligation not found');
  if (state === 'FULFILLED' && evidenceIds.length === 0 && obligation.evidenceIds.length === 0) {
    throw new ValidationError('Fulfilling an obligation requires evidence - assertions alone do not close obligations');
  }
  return ctx.repo.update(ctx, 'obligations', obligationId, {
    state,
    evidenceIds: [...new Set([...obligation.evidenceIds, ...evidenceIds])],
  }, { expectedRevision: obligation.revision, rationale });
}

/* ---------- KPI trend snapshots ---------- */

export async function captureKpiSnapshot(ctx: ServiceContext): Promise<KpiSnapshot> {
  const asOf = ctx.now.slice(0, 10);
  const [findings, tasks, evidence, functions, arrangements] = await Promise.all([
    ctx.repo.list(ctx, 'findings'),
    ctx.repo.list(ctx, 'tasks'),
    ctx.repo.list(ctx, 'evidence'),
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'arrangements'),
  ]);
  const open = findings.filter((item) => !item.archivedAt && item.state !== 'CLOSED' && item.state !== 'ACCEPTED');
  const liveEvidence = evidence.filter((item) => !item.archivedAt);
  const metrics = {
    openFindingsCritical: open.filter((item) => item.severity === 'CRITICAL').length,
    openFindingsHigh: open.filter((item) => item.severity === 'HIGH').length,
    openFindingsOther: open.filter((item) => item.severity !== 'CRITICAL' && item.severity !== 'HIGH').length,
    overdueTasks: tasks.filter((item) => !item.archivedAt && item.state === 'OPEN' && item.dueDate !== null && item.dueDate < asOf).length,
    evidenceEffective: liveEvidence.filter((item) => effectiveEvidenceLevel(item, asOf) !== 'NONE').length,
    evidenceIneffective: liveEvidence.filter((item) => effectiveEvidenceLevel(item, asOf) === 'NONE').length,
    unknownCriticalityFunctions: functions.filter((item) => !item.archivedAt && item.criticality === 'UNKNOWN').length,
    arrangementsActive: arrangements.filter((item) => !item.archivedAt && item.stage === 'ACTIVE').length,
    arrangementsTotal: arrangements.filter((item) => !item.archivedAt).length,
  };
  const record: KpiSnapshot = { ...recordBase(ctx.workspaceId, ctx.now), capturedAt: ctx.now, metrics };
  return ctx.repo.create(ctx, 'kpiSnapshots', record, { expectedRevision: null, rationale: 'Capture periodic KPI snapshot' });
}

/** Capture at most one snapshot per interval; returns true when captured. */
export async function captureKpiIfDue(ctx: ServiceContext, intervalDays = 7): Promise<boolean> {
  const snapshots = await ctx.repo.list(ctx, 'kpiSnapshots');
  const latest = snapshots.filter((item) => !item.archivedAt).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0] ?? null;
  if (latest) {
    const ageMs = new Date(ctx.now).getTime() - new Date(latest.capturedAt).getTime();
    if (ageMs < intervalDays * 24 * 60 * 60 * 1000) return false;
  }
  await captureKpiSnapshot(ctx);
  return true;
}
