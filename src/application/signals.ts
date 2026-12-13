import type { ExternalSignal, Finding, Id, RecordBase } from '@/domain/types';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase } from './helpers';

export async function recordSignal(ctx: ServiceContext, input: Omit<ExternalSignal, keyof RecordBase | 'state' | 'findingId' | 'triagedBy' | 'triagedAt'>): Promise<ExternalSignal> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const supplier = await ctx.repo.get(ctx, 'suppliers', input.supplierId);
  if (!supplier || supplier.archivedAt) throw new ValidationError('Supplier not found for signal');
  if (input.arrangementId) {
    const arrangement = await ctx.repo.get(ctx, 'arrangements', input.arrangementId);
    if (!arrangement || arrangement.archivedAt) throw new ValidationError('Arrangement not found for signal');
    if (arrangement.supplierId !== input.supplierId) throw new ValidationError('Arrangement does not belong to the signal supplier');
  }
  const record: ExternalSignal = {
    ...recordBase(ctx.workspaceId, ctx.now),
    ...input,
    state: 'NEW',
    findingId: null,
    triagedBy: null,
    triagedAt: null,
  };
  return ctx.repo.create(ctx, 'externalSignals', record, { expectedRevision: null, rationale: 'Record external risk signal for supplier' });
}

export async function triageSignal(ctx: ServiceContext, signalId: Id, outcome: 'TRIAGED' | 'DISMISSED', rationale: string): Promise<ExternalSignal> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const signal = await ctx.repo.get(ctx, 'externalSignals', signalId);
  if (!signal) throw new ValidationError('Signal not found');
  if (signal.state !== 'NEW') throw new ValidationError('Only new signals can be triaged');
  return ctx.repo.update(ctx, 'externalSignals', signalId, {
    state: outcome,
    triagedBy: ctx.actorId,
    triagedAt: ctx.now,
  }, { expectedRevision: signal.revision, rationale });
}

/** Link a signal to a finding created from it. The finding must already exist. */
export async function linkSignalToFinding(ctx: ServiceContext, signalId: Id, findingId: Id): Promise<ExternalSignal> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const signal = await ctx.repo.get(ctx, 'externalSignals', signalId);
  if (!signal) throw new ValidationError('Signal not found');
  const finding = await ctx.repo.get(ctx, 'findings', findingId) as Finding | null;
  if (!finding || finding.archivedAt) throw new ValidationError('Finding not found');
  return ctx.repo.update(ctx, 'externalSignals', signalId, {
    state: 'FINDING_RAISED',
    findingId,
    triagedBy: signal.triagedBy ?? ctx.actorId,
    triagedAt: signal.triagedAt ?? ctx.now,
  }, { expectedRevision: signal.revision, rationale: 'Link external signal to raised finding' });
}
