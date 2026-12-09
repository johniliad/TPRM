import Dexie, { type Table } from 'dexie';
import { parseRecord } from '@/domain/schemas';
import { RELATIONS, type ScopedTableName, type TableMap, type TableName } from '@/domain/tables';
import type { AuditEvent, Id, ISODateTime } from '@/domain/types';
import { buildAuditEvent } from './audit';
import type { TprmDatabase } from './db';

export interface RequestContext {
  workspaceId: Id;
  actorId: Id;
  now: ISODateTime;
}

export interface MutationOptions {
  expectedRevision: number | null;
  rationale: string;
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class GateError extends Error {
  public readonly blockers: string[];

  constructor(blockers: string[]) {
    super(blockers.join('; '));
    this.name = 'GateError';
    this.blockers = blockers;
  }
}

type MutableTableName = Exclude<ScopedTableName, 'auditEvents'>;
type ObjectWithScope = { id: Id; workspaceId?: Id; archivedAt?: string | null };

export class Repository {
  constructor(private readonly database: TprmDatabase) {}

  private table<K extends ScopedTableName>(table: K): Table<TableMap[K], Id> {
    return this.database.table(table) as Table<TableMap[K], Id>;
  }

  async list<K extends ScopedTableName>(ctx: RequestContext, table: K): Promise<TableMap[K][]> {
    const rows = await this.table(table).where('workspaceId').equals(ctx.workspaceId).toArray();
    return rows.map((row) => parseRecord(table, row));
  }

  async get<K extends ScopedTableName>(ctx: RequestContext, table: K, id: Id): Promise<TableMap[K] | null> {
    const row = await this.table(table).get(id);
    if (!row || row.workspaceId !== ctx.workspaceId) return null;
    return parseRecord(table, row);
  }

  async create<K extends MutableTableName>(
    ctx: RequestContext,
    table: K,
    record: TableMap[K],
    options: MutationOptions,
  ): Promise<TableMap[K]> {
    this.assertRationale(options.rationale);
    if (options.expectedRevision !== null) throw new ConflictError('Create expects no existing revision');
    const parsed = this.parseAndValidateIdentity(ctx, table, record);
    if (parsed.revision !== 0) throw new ValidationError('New records must start at revision 0');
    return this.mutate(ctx, table, 'create', options.rationale, async () => {
      await this.validateForeignKeys(ctx, table, parsed);
      await this.validateUniqueArrangementReference(ctx, table, parsed, null);
      try {
        await this.table(table).add(parsed);
      } catch (error) {
        throw this.mutationError(error, 'A record with the same unique key already exists');
      }
      return { before: null, after: parsed, result: parsed };
    });
  }

  async update<K extends MutableTableName>(
    ctx: RequestContext,
    table: K,
    id: Id,
    patch: Partial<TableMap[K]>,
    options: MutationOptions,
  ): Promise<TableMap[K]> {
    this.assertRationale(options.rationale);
    return this.mutate(ctx, table, 'update', options.rationale, async () => {
      const existing = await this.requireRecord(ctx, table, id);
      if (options.expectedRevision !== existing.revision) throw new ConflictError('Record was changed by another writer; refresh before saving');
      this.assertMutable(table, existing, patch as Record<string, unknown>);
      this.assertImmutablePatch(existing, patch as Record<string, unknown>);
      const merged = {
        ...(existing as unknown as Record<string, unknown>),
        ...(patch as Record<string, unknown>),
        id: existing.id,
        workspaceId: existing.workspaceId,
        createdAt: existing.createdAt,
        revision: existing.revision + 1,
        updatedAt: ctx.now,
      } as TableMap[K];
      const parsed = this.parseAndValidateIdentity(ctx, table, merged);
      await this.validateForeignKeys(ctx, table, parsed);
      await this.validateUniqueArrangementReference(ctx, table, parsed, id);
      await this.table(table).put(parsed);
      return { before: existing, after: parsed, result: parsed };
    });
  }

  async archive<K extends MutableTableName>(ctx: RequestContext, table: K, id: Id, options: MutationOptions): Promise<void> {
    this.assertRationale(options.rationale);
    return this.mutate(ctx, table, 'archive', options.rationale, async () => {
      const existing = await this.requireRecord(ctx, table, id);
      if (options.expectedRevision !== existing.revision) throw new ConflictError('Record was changed by another writer; refresh before archiving');
      await this.assertNoLiveDependents(ctx, table, id);
      const archived = {
        ...(existing as unknown as Record<string, unknown>),
        archivedAt: ctx.now,
        revision: existing.revision + 1,
        updatedAt: ctx.now,
      } as TableMap[K];
      const parsed = this.parseAndValidateIdentity(ctx, table, archived);
      await this.table(table).put(parsed);
      return { before: existing, after: parsed, result: undefined };
    });
  }

  private parseAndValidateIdentity<K extends ScopedTableName>(ctx: RequestContext, table: K, input: unknown): TableMap[K] {
    try {
      const parsed = parseRecord(table, input);
      if ((parsed as { workspaceId?: Id }).workspaceId !== ctx.workspaceId) throw new ValidationError('Record workspace does not match active workspace');
      return parsed;
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      throw new ValidationError(error instanceof Error ? `Invalid ${table} record: ${error.message}` : `Invalid ${table} record`);
    }
  }

  private async requireRecord<K extends ScopedTableName>(ctx: RequestContext, table: K, id: Id): Promise<TableMap[K]> {
    const row = (await this.table(table).get(id)) as ObjectWithScope | undefined;
    if (!row || row.workspaceId !== ctx.workspaceId || row.archivedAt) throw new ValidationError('Record not found in active workspace');
    return parseRecord(table, row);
  }

  private assertRationale(rationale: string): void {
    if (rationale.trim().length === 0) throw new ValidationError('A mutation rationale is required');
  }

  private assertMutable<K extends ScopedTableName>(table: K, existing: TableMap[K], patch: Record<string, unknown>): void {
    if (table === 'decisions' || table === 'snapshots') throw new ValidationError('This record type is immutable');
    if (table === 'policies' && (existing as TableMap['policies']).status === 'APPROVED' && patch.status !== 'RETIRED') throw new ValidationError('Approved policies are immutable; create a new version');
    if (table === 'contracts' && (existing as TableMap['contracts']).state === 'SIGNED') throw new ValidationError('Signed contracts are immutable; create a superseding version');
    if (table === 'responses' && (existing as TableMap['responses']).reviewedAt) throw new ValidationError('Reviewed responses are immutable');
  }

  private assertImmutablePatch(existing: unknown, patch: Record<string, unknown>): void {
    const current = existing as Record<string, unknown>;
    for (const field of ['id', 'workspaceId', 'createdAt']) {
      if (field in patch && patch[field] !== current[field]) throw new ValidationError(`${field} is immutable`);
    }
  }

  private async validateForeignKeys<K extends ScopedTableName>(ctx: RequestContext, table: K, record: TableMap[K]): Promise<void> {
    const object = record as unknown as Record<string, unknown>;
    const relations = RELATIONS.filter((relation) => relation.table === table);
    for (const relation of relations) {
      const raw = object[relation.field];
      if (raw === null || raw === undefined) {
        if (relation.nullable) continue;
        throw new ValidationError(`Required reference ${relation.field} is missing`);
      }
      const ids = relation.array ? (Array.isArray(raw) ? raw : []) : [raw];
      if (relation.array && !Array.isArray(raw)) throw new ValidationError(`${relation.field} must be an array of references`);
      for (const value of ids) {
        if (typeof value !== 'string') throw new ValidationError(`${relation.field} contains a malformed reference`);
        const target = await this.getTargetRecord(relation.target, value);
        if (!target || target.archivedAt) throw new ValidationError(`${relation.field} references a missing record`);
        if (relation.target !== 'workspaces' && target.workspaceId !== ctx.workspaceId) throw new ValidationError(`${relation.field} references another workspace`);
      }
    }
  }

  private async getTargetRecord(table: TableName, id: Id): Promise<ObjectWithScope | null> {
    const targetTable = this.database.table(table) as Table<ObjectWithScope, Id>;
    return (await targetTable.get(id)) ?? null;
  }

  private async validateUniqueArrangementReference<K extends ScopedTableName>(
    ctx: RequestContext,
    table: K,
    record: TableMap[K],
    existingId: Id | null,
  ): Promise<void> {
    if (table !== 'arrangements') return;
    const arrangement = record as TableMap['arrangements'];
    const duplicates = await this.table('arrangements')
      .where('workspaceId')
      .equals(ctx.workspaceId)
      .filter((item) => item.entityId === arrangement.entityId && item.reference === arrangement.reference && item.id !== existingId && !item.archivedAt)
      .count();
    if (duplicates > 0) throw new ConflictError('Arrangement reference must be unique within the entity');
  }

  private async assertNoLiveDependents<K extends ScopedTableName>(ctx: RequestContext, table: K, id: Id): Promise<void> {
    const dependents = RELATIONS.filter((relation) => relation.target === table);
    for (const relation of dependents) {
      const rows = await this.table(relation.table).where('workspaceId').equals(ctx.workspaceId).toArray();
      const live = rows.some((row) => {
        if ((row as unknown as ObjectWithScope).archivedAt) return false;
        const value = (row as unknown as Record<string, unknown>)[relation.field];
        return Array.isArray(value) ? value.includes(id) : value === id;
      });
      if (live) throw new ConflictError('Record cannot be archived while live dependent records exist');
    }
  }

  private async mutate<K extends ScopedTableName, TResult>(
    ctx: RequestContext,
    table: K,
    action: string,
    rationale: string,
    operation: () => Promise<{ before: unknown | null; after: unknown | null; result: TResult }>,
  ): Promise<TResult> {
    try {
      return await this.database.transaction('rw', this.database.tables, async () => {
        const outcome = await operation();
        const prior = await this.database.auditEvents.where('workspaceId').equals(ctx.workspaceId).sortBy('at');
        const previousHash = prior.length > 0 ? prior[prior.length - 1]?.hash ?? null : null;
        const event = await Dexie.waitFor(buildAuditEvent(ctx, action, table, entityIdFromOutcome(outcome), outcome.before, outcome.after, rationale, previousHash));
        await this.database.auditEvents.add(event as AuditEvent);
        return outcome.result;
      });
    } catch (error) {
      if (error instanceof ConflictError || error instanceof ValidationError || error instanceof GateError) throw error;
      throw this.mutationError(error, 'Unable to complete the requested change');
    }
  }

  private mutationError(error: unknown, fallback: string): Error {
    if (error instanceof Error && error.name === 'ConstraintError') return new ConflictError(fallback);
    return error instanceof Error ? error : new Error(fallback);
  }
}

function entityIdFromOutcome(outcome: { before: unknown | null; after: unknown | null }): Id {
  const candidate = (outcome.after ?? outcome.before) as { id?: Id } | null;
  if (!candidate?.id) throw new ValidationError('Audit event requires an entity identifier');
  return candidate.id;
}
