import type { ExitPlan, Id, RecordBase } from '@/domain/types';
import { exitReadiness } from '@/domain/monitoring';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireIndependentReviewer, requireRole, requireCurrentPolicy } from './context';
import { recordBase } from './helpers';

export async function saveExitPlan(ctx: ServiceContext, input: Omit<ExitPlan, keyof RecordBase>, id: Id | null): Promise<ExitPlan> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER']);
  if (id === null) {
    const record: ExitPlan = { ...recordBase(ctx.workspaceId, ctx.now), ...input, approvedBy: null };
    return ctx.repo.create(ctx, 'exitPlans', record, { expectedRevision: null, rationale: 'Create exit and transition plan' });
  }
  const existing = await ctx.repo.get(ctx, 'exitPlans', id);
  if (!existing) throw new ValidationError('Exit plan not found');
  return ctx.repo.update(ctx, 'exitPlans', id, {
    ...input,
    approvedBy: null,
  }, { expectedRevision: existing.revision, rationale: 'Update exit plan; material edits invalidate prior approval' });
}

export async function recordExitTest(ctx: ServiceContext, planId: Id, outcome: 'PASS' | 'PARTIAL' | 'FAIL', evidenceIds: Id[], rationale: string): Promise<ExitPlan> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER']);
  const existing = await ctx.repo.get(ctx, 'exitPlans', planId);
  if (!existing) throw new ValidationError('Exit plan not found');
  return ctx.repo.update(ctx, 'exitPlans', planId, {
    testOutcome: outcome,
    lastTestAt: ctx.now,
    evidenceIds: [...new Set([...existing.evidenceIds, ...evidenceIds])],
    approvedBy: outcome === 'PASS' ? existing.approvedBy : null,
  }, { expectedRevision: existing.revision, rationale });
}

export async function approveExitPlan(ctx: ServiceContext, planId: Id, rationale: string): Promise<ExitPlan> {
  requireRole(ctx, ['ADMIN', 'APPROVER', 'RISK_REVIEWER']);
  const existing = await ctx.repo.get(ctx, 'exitPlans', planId);
  if (!existing) throw new ValidationError('Exit plan not found');
  const policy = await requireCurrentPolicy(ctx);
  requireIndependentReviewer(ctx, existing.ownerId, policy.segregationRequired);
  const readiness = exitReadiness({ ...existing, approvedBy: ctx.actorId }, ctx.now.slice(0, 10));
  if (readiness.status !== 'READY') throw new ValidationError(`Exit plan is not ready for approval: ${readiness.gaps.join('; ')}`);
  return ctx.repo.update(ctx, 'exitPlans', planId, {
    approvedBy: ctx.actorId,
  }, { expectedRevision: existing.revision, rationale });
}
