import type { ServiceContext } from '@/application/context';
import { ValidationError } from '@/storage/repository';
import type { Id } from '@/domain/types';

export interface MergeResult {
  arrangementsRepointed: number;
  dependencyEdgesRepointed: number;
  dependencyEdgesDropped: number;
  childrenRepointed: number;
}

/**
 * Merges a duplicate supplier record into a keeper. All foreign references are
 * repointed, edges that would become self-referencing are archived, and the
 * duplicate is archived — never hard-deleted, so the action is reversible in
 * the audit trail.
 */
export async function mergeSuppliers(ctx: ServiceContext, keeperId: Id, duplicateId: Id, rationale: string): Promise<MergeResult> {
  if (keeperId === duplicateId) throw new ValidationError('Cannot merge a supplier into itself');
  const [keeper, duplicate] = await Promise.all([
    ctx.repo.get(ctx, 'suppliers', keeperId),
    ctx.repo.get(ctx, 'suppliers', duplicateId),
  ]);
  if (!keeper || keeper.archivedAt) throw new ValidationError('Keeper supplier not found or archived');
  if (!duplicate || duplicate.archivedAt) throw new ValidationError('Duplicate supplier not found or already archived');

  const result: MergeResult = { arrangementsRepointed: 0, dependencyEdgesRepointed: 0, dependencyEdgesDropped: 0, childrenRepointed: 0 };

  const arrangements = await ctx.repo.list(ctx, 'arrangements');
  for (const arrangement of arrangements.filter((item) => item.supplierId === duplicateId && !item.archivedAt)) {
    await ctx.repo.update(ctx, 'arrangements', arrangement.id, { supplierId: keeperId }, { expectedRevision: arrangement.revision, rationale });
    result.arrangementsRepointed += 1;
  }

  const dependencies = await ctx.repo.list(ctx, 'dependencies');
  for (const edge of dependencies.filter((item) => !item.archivedAt && (item.fromSupplierId === duplicateId || item.toSupplierId === duplicateId))) {
    const from = edge.fromSupplierId === duplicateId ? keeperId : edge.fromSupplierId;
    const to = edge.toSupplierId === duplicateId ? keeperId : edge.toSupplierId;
    if (from === to) {
      // The merge would create a self-loop — archive the edge instead.
      await ctx.repo.update(ctx, 'dependencies', edge.id, { archivedAt: ctx.now }, { expectedRevision: edge.revision, rationale: `${rationale} — edge archived because the merge makes it self-referencing` });
      result.dependencyEdgesDropped += 1;
    } else {
      await ctx.repo.update(ctx, 'dependencies', edge.id, { fromSupplierId: from, toSupplierId: to }, { expectedRevision: edge.revision, rationale });
      result.dependencyEdgesRepointed += 1;
    }
  }

  const suppliers = await ctx.repo.list(ctx, 'suppliers');
  for (const child of suppliers.filter((item) => item.parentSupplierId === duplicateId && !item.archivedAt)) {
    await ctx.repo.update(ctx, 'suppliers', child.id, { parentSupplierId: keeperId }, { expectedRevision: child.revision, rationale });
    result.childrenRepointed += 1;
  }

  const mergedNotes = duplicate.notes.trim() === '' ? keeper.notes : `${keeper.notes}${keeper.notes.trim() === '' ? '' : '\n\n'}— Merged duplicate record (${duplicate.legalName}, ${ctx.now.slice(0, 10)}): ${duplicate.notes}`.trim();
  await ctx.repo.update(ctx, 'suppliers', keeperId, { notes: mergedNotes }, { expectedRevision: keeper.revision, rationale });
  await ctx.repo.update(ctx, 'suppliers', duplicateId, { archivedAt: ctx.now }, { expectedRevision: duplicate.revision, rationale: `${rationale} — archived as duplicate of ${keeper.legalName}` });
  return result;
}

export interface DuplicateGroup {
  legalName: string;
  supplierIds: Id[];
}

export function findDuplicateGroups(suppliers: readonly { id: Id; legalName: string; archivedAt: string | null }[]): DuplicateGroup[] {
  const byName = new Map<string, Id[]>();
  for (const supplier of suppliers.filter((item) => !item.archivedAt)) {
    const key = supplier.legalName.trim().toLowerCase();
    const list = byName.get(key) ?? [];
    list.push(supplier.id);
    byName.set(key, list);
  }
  return [...byName.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([legalName, supplierIds]) => ({ legalName, supplierIds }));
}
