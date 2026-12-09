import type { Answer, Clause, Contract, Control, Id, ISODate } from '@/domain/types';
import { controlApplicability } from '@/domain/applicability';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase } from './helpers';

export async function buildClauseChecklist(ctx: ServiceContext, arrangementId: Id): Promise<Control[]> {
  const arrangement = await ctx.repo.get(ctx, 'arrangements', arrangementId);
  if (!arrangement) throw new ValidationError('Arrangement not found');
  const [controls, functions, scopes] = await Promise.all([
    ctx.repo.list(ctx, 'controls'),
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'scopeDecisions'),
  ]);
  const linkedFunctions = functions.filter((item) => arrangement.functionIds.includes(item.id));
  return controls
    .filter((control) => ['CTR', 'CTR-C', 'SUB', 'PRIV', 'XFER', 'IR'].some((prefix) => control.code.startsWith(`${prefix}-`)))
    .filter((control) => controlApplicability(control, arrangement, linkedFunctions, scopes) !== 'NOT_APPLICABLE')
    .sort((a, b) => a.code.localeCompare(b.code));
}

export async function reviewClause(
  ctx: ServiceContext,
  contractId: Id,
  controlCode: string,
  input: { status: Answer; excerptReference: string; evidenceIds: Id[]; rationale: string },
): Promise<Clause> {
  requireRole(ctx, ['ADMIN', 'LEGAL_REVIEWER']);
  const contract = await ctx.repo.get(ctx, 'contracts', contractId);
  if (!contract) throw new ValidationError('Contract not found');
  const existing = (await ctx.repo.list(ctx, 'clauses')).find((item) => item.contractId === contractId && item.controlCode === controlCode && !item.archivedAt);
  const fields = {
    controlCode,
    status: input.status,
    excerptReference: input.excerptReference,
    evidenceIds: input.evidenceIds,
    reviewerId: ctx.actorId,
    rationale: input.rationale,
  };
  if (existing) {
    return ctx.repo.update(ctx, 'clauses', existing.id, fields, { expectedRevision: existing.revision, rationale: 'Update contractual clause review' });
  }
  const record: Clause = { ...recordBase(ctx.workspaceId, ctx.now), contractId, ...fields };
  return ctx.repo.create(ctx, 'clauses', record, { expectedRevision: null, rationale: 'Review contractual clause against control requirement' });
}

export async function signOffContract(ctx: ServiceContext, contractId: Id, signedOn: ISODate, evidenceIds: Id[]): Promise<Contract> {
  requireRole(ctx, ['ADMIN', 'LEGAL_REVIEWER']);
  const contract = await ctx.repo.get(ctx, 'contracts', contractId);
  if (!contract) throw new ValidationError('Contract not found');
  if (contract.state === 'SIGNED') throw new ValidationError('Signed contracts are immutable');
  if (evidenceIds.length === 0) throw new ValidationError('Signed contract evidence is required');
  const checklist = await buildClauseChecklist(ctx, contract.arrangementId);
  const clauses = await ctx.repo.list(ctx, 'clauses');
  const missing = checklist
    .filter((control) => control.mandatory)
    .filter((control) => {
      const clause = clauses.find((item) => item.contractId === contractId && item.controlCode === control.code && !item.archivedAt);
      return !clause || (clause.status !== 'MET' && clause.status !== 'NA');
    });
  if (missing.length > 0) throw new ValidationError(`Mandatory clauses require review before sign-off: ${missing.map((item) => item.code).join(', ')}`);
  return ctx.repo.update(ctx, 'contracts', contractId, {
    signedOn,
    evidenceIds,
    state: 'SIGNED',
  }, { expectedRevision: contract.revision, rationale: 'Record externally signed contract evidence; no electronic signature is generated' });
}
