import { beforeAll, describe, expect, it } from 'vitest';
import { TprmDatabase, db } from '@/storage/db';
import { ConflictError, Repository, ValidationError, type RequestContext } from '@/storage/repository';
import { seedDemo } from '@/demo/seed';
import type { Arrangement, Supplier, Workspace } from '@/domain/types';

const NOW = '2026-02-01T00:00:00.000Z';
const workspaceId = crypto.randomUUID();
const otherWorkspaceId = crypto.randomUUID();
const ctx: RequestContext = { workspaceId, actorId: '00000000-0000-4000-8000-000000000001', now: NOW };
const repo = new Repository(db);

function supplier(id: string, scopeId: string): Supplier {
  return { id, workspaceId: scopeId, createdAt: NOW, updatedAt: NOW, revision: 0, archivedAt: null, legalName: `Supplier ${id.slice(-4)}`, tradingName: null, parentSupplierId: null, country: 'GR', identifierType: 'UNKNOWN', identifier: null, website: null, contactRole: null, contactEmail: null, notes: 'test' };
}

function arrangement(id: string, entityId: string, supplierId: string, ownerId: string, functionId: string): Arrangement {
  return { id, workspaceId, createdAt: NOW, updatedAt: NOW, revision: 0, archivedAt: null, entityId, supplierId, reference: `T-${id.slice(-4)}`, name: 'Test arrangement', serviceKind: 'ICT', serviceTypeCode: null, ownerId, functionIds: [functionId], stage: 'DRAFT', startDate: null, endDate: null, renewalDate: null, noticeDays: null, deliveryCountries: ['GR'], processingCountries: ['GR'], storageCountries: ['GR'], personalData: 'NO', dataClasses: [], substitutability: 'UNKNOWN', alternatives: [], annualCostMinor: null, currency: null, accessLevel: 'UNKNOWN' };
}

describe('Repository', () => {
  beforeAll(async () => {
    expect(db).toBeInstanceOf(TprmDatabase);
    await Promise.all(db.tables.map((table) => table.clear()));
    const workspace: Workspace = { id: workspaceId, name: 'Repository test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 };
    await db.workspaces.add(workspace);
    await db.workspaces.add({ ...workspace, id: otherWorkspaceId, name: 'Other' });
    await seedDemo(workspaceId, NOW);
  });

  it('rejects cross-workspace foreign keys', async () => {
    const foreignSupplier = supplier(crypto.randomUUID(), otherWorkspaceId);
    await db.suppliers.add(foreignSupplier);
    const record = arrangement(crypto.randomUUID(), '00000000-0000-4000-8000-000000000020', foreignSupplier.id, ctx.actorId, '00000000-0000-4000-8000-000000000060');
    await expect(repo.create(ctx, 'arrangements', record, { expectedRevision: null, rationale: 'test cross workspace' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('enforces optimistic revisions and writes audit atomically', async () => {
    const row = supplier(crypto.randomUUID(), workspaceId);
    await repo.create(ctx, 'suppliers', row, { expectedRevision: null, rationale: 'create supplier' });
    await expect(repo.update(ctx, 'suppliers', row.id, { notes: 'stale' }, { expectedRevision: 99, rationale: 'stale update' })).rejects.toBeInstanceOf(ConflictError);
    const auditBefore = await db.auditEvents.where('workspaceId').equals(workspaceId).count();
    await expect(repo.update(ctx, 'suppliers', row.id, { country: 'XX' }, { expectedRevision: row.revision, rationale: 'invalid update' })).rejects.toBeInstanceOf(ValidationError);
    expect(await db.auditEvents.where('workspaceId').equals(workspaceId).count()).toBe(auditBefore);
  });

  it('rejects immutable decision updates and archiving records with live dependents', async () => {
    const decisions = await repo.list(ctx, 'decisions');
    const decision = decisions[0];
    if (!decision) throw new Error('Decision fixture missing');
    await expect(repo.update(ctx, 'decisions', decision.id, { rationale: 'change history' }, { expectedRevision: decision.revision, rationale: 'tamper decision' })).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.archive(ctx, 'suppliers', '00000000-0000-4000-8000-000000000040', { expectedRevision: 0, rationale: 'archive supplier with dependents' })).rejects.toBeInstanceOf(ConflictError);
  });
});
