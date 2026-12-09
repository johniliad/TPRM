import type { Finding, Id, RecordBase } from '@/domain/types';
import { effectiveEvidenceLevel } from '@/domain/evidence';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireIndependentReviewer, requireRole, requireCurrentPolicy } from './context';
import { recordBase } from './helpers';

export async function createFinding(ctx: ServiceContext, input: Omit<Finding, keyof RecordBase>): Promise<Finding> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  if (!input.ownerId || !input.dueDate) throw new ValidationError('Finding owner and due date are required');
  const record: Finding = { ...recordBase(ctx.workspaceId, ctx.now), ...input, state: 'OPEN' };
  return ctx.repo.create(ctx, 'findings', record, { expectedRevision: null, rationale: 'Create remediation finding' });
}

export async function submitRemediation(ctx: ServiceContext, findingId: Id, evidenceIds: Id[], rationale: string): Promise<Finding> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER']);
  const finding = await ctx.repo.get(ctx, 'findings', findingId);
  if (!finding) throw new ValidationError('Finding not found');
  if (finding.state === 'CLOSED' || finding.state === 'ACCEPTED') throw new ValidationError('Closed or accepted findings cannot be resubmitted');
  return ctx.repo.update(ctx, 'findings', findingId, {
    state: 'VERIFY',
    closureEvidenceIds: evidenceIds,
  }, { expectedRevision: finding.revision, rationale });
}

export async function verifyRemediation(ctx: ServiceContext, findingId: Id, accepted: boolean, rationale: string): Promise<Finding> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const finding = await ctx.repo.get(ctx, 'findings', findingId);
  if (!finding) throw new ValidationError('Finding not found');
  if (finding.state !== 'VERIFY') throw new ValidationError('Only findings submitted for verification can be verified');
  const policy = await requireCurrentPolicy(ctx);
  requireIndependentReviewer(ctx, finding.ownerId, policy.segregationRequired);
  const evidence = await ctx.repo.list(ctx, 'evidence');
  const adequate = finding.closureEvidenceIds.some((id) => {
    const item = evidence.find((candidate) => candidate.id === id);
    return item && effectiveEvidenceLevel(item, ctx.now.slice(0, 10)) !== 'NONE';
  });
  if (!adequate) throw new ValidationError('Closure requires at least one current evidence record');
  return ctx.repo.update(ctx, 'findings', findingId, {
    state: accepted ? 'CLOSED' : 'IN_PROGRESS',
    verifiedBy: accepted ? ctx.actorId : null,
    verifiedAt: accepted ? ctx.now : null,
  }, { expectedRevision: finding.revision, rationale });
}
