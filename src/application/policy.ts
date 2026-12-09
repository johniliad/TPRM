import type { Id, PolicyVersion, RecordBase, ScopeDecision } from '@/domain/types';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase } from './helpers';

export async function approvePolicy(ctx: ServiceContext, policyId: Id, rationale: string): Promise<PolicyVersion> {
  requireRole(ctx, ['ADMIN', 'APPROVER']);
  const policy = await ctx.repo.get(ctx, 'policies', policyId);
  if (!policy) throw new ValidationError('Policy not found');
  if (policy.status !== 'DRAFT') throw new ValidationError('Only draft policy versions can be approved');
  if (policy.maxAcceptableScore <= 0 || policy.maxAcceptableScore > 25) throw new ValidationError('Policy risk threshold must be between 1 and 25');
  const values = Object.values(policy.reviewDays);
  if (values.some((days) => !Number.isInteger(days) || days <= 0)) throw new ValidationError('Policy review cadence must contain positive day intervals');
  const approved = await ctx.repo.update(ctx, 'policies', policyId, {
    status: 'APPROVED',
    approvedBy: ctx.actorId,
    approvedAt: ctx.now,
  }, { expectedRevision: policy.revision, rationale });
  const existing = await ctx.repo.list(ctx, 'policies');
  for (const prior of existing.filter((item) => item.id !== policyId && item.status === 'APPROVED' && !item.archivedAt)) {
    await ctx.repo.update(ctx, 'policies', prior.id, { status: 'RETIRED' }, { expectedRevision: prior.revision, rationale: 'Retire superseded approved policy version' });
  }
  return approved;
}

export async function recordScopeDecision(ctx: ServiceContext, input: Omit<ScopeDecision, keyof RecordBase>): Promise<ScopeDecision> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'LEGAL_REVIEWER']);
  if (input.sourceIds.length === 0) throw new ValidationError('Scope decisions require source references');
  if (input.applicability === 'NOT_APPLICABLE' && (!input.reviewerId || !input.reviewedAt)) {
    throw new ValidationError('Not-applicable scope requires reviewer and review date');
  }
  const record: ScopeDecision = { ...recordBase(ctx.workspaceId, ctx.now), ...input };
  return ctx.repo.create(ctx, 'scopeDecisions', record, { expectedRevision: null, rationale: 'Record regulatory applicability scope decision' });
}
