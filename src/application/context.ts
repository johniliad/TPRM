import type { Actor, Id, PolicyVersion, Role } from '@/domain/types';
import type { Repository, RequestContext } from '@/storage/repository';
import { ValidationError } from '@/storage/repository';

export interface ServiceContext extends RequestContext {
  repo: Repository;
  actor: Actor;
}

export function requireRole(ctx: ServiceContext, allowed: readonly Role[]): void {
  if (!ctx.actor.roles.some((role) => allowed.includes(role))) {
    throw new ValidationError(`This action requires one of: ${allowed.join(', ')}`);
  }
}

export function requireIndependentReviewer(ctx: ServiceContext, authorId: Id, required: boolean): void {
  if (required && ctx.actorId === authorId) {
    throw new ValidationError('Independent review requires a reviewer distinct from the author');
  }
}

export async function requireCurrentPolicy(ctx: ServiceContext): Promise<PolicyVersion> {
  const policies = await ctx.repo.list(ctx, 'policies');
  const approved = policies
    .filter((policy) => policy.status === 'APPROVED' && !policy.archivedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const today = ctx.now.slice(0, 10);
  if (!approved) throw new ValidationError('No approved policy version is current');
  if (approved.nextReview && approved.nextReview < today) throw new ValidationError('Approved policy review is overdue');
  return approved;
}
