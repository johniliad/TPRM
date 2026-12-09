import { db } from '@/storage/db';
import { canonicalJson, sha256 } from '@/storage/audit';
import { parseRecord } from '@/domain/schemas';
import { RELATIONS, TABLE_NAMES, type TableMap, type TableName } from '@/domain/tables';
import type { Id } from '@/domain/types';
import { ValidationError } from '@/storage/repository';

export interface BackupEnvelope {
  format: 'TPRM_BACKUP';
  schemaVersion: number;
  exportedAt: string;
  workspaceId: Id;
  tables: Partial<{ [K in TableName]: TableMap[K][] }>;
  checksum: string;
}

const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

type MutableTable = { toArray: () => Promise<unknown[]>; bulkAdd: (rows: unknown[]) => Promise<unknown>; where: (index: string) => { equals: (value: string) => { delete: () => Promise<number> } }; clear: () => Promise<void>; get: (id: string) => Promise<unknown> };

function table(name: TableName): MutableTable {
  return db.table(name) as unknown as MutableTable;
}

async function payloadChecksum(tables: BackupEnvelope['tables']): Promise<string> {
  return sha256(canonicalJson(tables));
}

export async function exportBackup(workspaceId: Id): Promise<Blob> {
  const tables: BackupEnvelope['tables'] = {};
  await db.transaction('r', db.tables, async () => {
    for (const name of TABLE_NAMES) {
      const rows = await table(name).toArray();
      if (name === 'workspaces') {
        tables.workspaces = rows.filter((row) => (row as { id?: Id }).id === workspaceId) as TableMap['workspaces'][];
      } else {
        tables[name] = rows.filter((row) => (row as { workspaceId?: Id }).workspaceId === workspaceId) as never;
      }
    }
  });
  const envelope: BackupEnvelope = {
    format: 'TPRM_BACKUP',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    workspaceId,
    tables,
    checksum: await payloadChecksum(tables),
  };
  return new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
}

async function inputToObject(input: unknown): Promise<{ value: unknown; bytes: number }> {
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    if (input.size > MAX_BACKUP_BYTES) throw new ValidationError('Backup exceeds the 20 MB import limit');
    return { value: JSON.parse(await input.text()) as unknown, bytes: input.size };
  }
  if (typeof input === 'string') {
    const bytes = new TextEncoder().encode(input).length;
    if (bytes > MAX_BACKUP_BYTES) throw new ValidationError('Backup exceeds the 20 MB import limit');
    return { value: JSON.parse(input) as unknown, bytes };
  }
  return { value: input, bytes: new TextEncoder().encode(JSON.stringify(input)).length };
}

function validateForeignKeys(envelope: BackupEnvelope): string[] {
  const errors: string[] = [];
  const tables = envelope.tables;
  const idsByTable = new Map<TableName, Set<Id>>();
  for (const name of TABLE_NAMES) {
    const rows = tables[name] ?? [];
    idsByTable.set(name, new Set(rows.map((row) => row.id)));
  }
  for (const relation of RELATIONS) {
    const rows = tables[relation.table] ?? [];
    const targets = idsByTable.get(relation.target) ?? new Set<Id>();
    for (const row of rows) {
      const raw = (row as unknown as Record<string, unknown>)[relation.field];
      const ids = relation.array && Array.isArray(raw) ? raw : [raw];
      for (const value of ids) {
        if (value === null) {
          if (!relation.nullable) errors.push(`${relation.table}.${relation.field} has a missing required reference`);
          continue;
        }
        if (typeof value !== 'string' || !targets.has(value)) errors.push(`${relation.table}.${relation.field} references a missing ${relation.target} record`);
      }
    }
  }
  return errors;
}

export async function validateBackup(input: unknown): Promise<{ valid: boolean; errors: string[]; envelope: BackupEnvelope | null }> {
  const errors: string[] = [];
  let envelope: BackupEnvelope | null = null;
  try {
    const { value, bytes } = await inputToObject(input);
    if (bytes > MAX_BACKUP_BYTES) errors.push('Backup exceeds the 20 MB import limit');
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      errors.push('Backup must be a JSON object');
      return { valid: false, errors, envelope: null };
    }
    const candidate = value as BackupEnvelope;
    if (candidate.format !== 'TPRM_BACKUP') errors.push('Unsupported backup format');
    if (candidate.schemaVersion !== 1) errors.push('Unsupported backup schema version');
    if (typeof candidate.workspaceId !== 'string') errors.push('Backup workspace identifier is malformed');
    if (typeof candidate.tables !== 'object' || candidate.tables === null || Array.isArray(candidate.tables)) errors.push('Backup tables are malformed');
    if (typeof candidate.checksum !== 'string') errors.push('Backup checksum is malformed');
    if (errors.length > 0) return { valid: false, errors, envelope: null };
    const checksum = await payloadChecksum(candidate.tables);
    if (checksum !== candidate.checksum) errors.push('Backup checksum mismatch');
    for (const name of TABLE_NAMES) {
      const rows = candidate.tables[name];
      if (rows === undefined) continue;
      if (!Array.isArray(rows)) {
        errors.push(`Table ${name} is not an array`);
        continue;
      }
      for (const row of rows) {
        try {
          const parsed = parseRecord(name, row);
          if (name === 'workspaces') {
            if ((parsed as TableMap['workspaces']).id !== candidate.workspaceId) errors.push('Workspace record does not match backup workspace');
          } else if ((parsed as { workspaceId: Id }).workspaceId !== candidate.workspaceId) {
            errors.push(`Record in ${name} belongs to another workspace`);
          }
        } catch (error) {
          errors.push(`${name}: ${error instanceof Error ? error.message : 'invalid record'}`);
        }
      }
    }
    errors.push(...validateForeignKeys(candidate));
    envelope = candidate;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'Unable to read backup');
  }
  return { valid: errors.length === 0, errors, envelope };
}

export async function importBackup(file: File, mode: 'NEW_WORKSPACE' | 'REPLACE', confirmation: string): Promise<Id> {
  const result = await validateBackup(file);
  if (!result.valid || !result.envelope) throw new ValidationError(`Invalid backup: ${result.errors.join('; ')}`);
  const envelope = result.envelope;
  if (mode === 'REPLACE' && confirmation !== `REPLACE ${envelope.workspaceId}`) {
    throw new ValidationError(`Type REPLACE ${envelope.workspaceId} to confirm replacement`);
  }
  const existing = await db.workspaces.get(envelope.workspaceId);
  if (mode === 'NEW_WORKSPACE' && existing) throw new ValidationError('Backup workspace identifier already exists; use explicit replace mode');
  await db.transaction('rw', db.tables, async () => {
    if (mode === 'REPLACE') {
      for (const name of TABLE_NAMES) {
        if (name === 'workspaces') continue;
        await table(name).where('workspaceId').equals(envelope.workspaceId).delete();
      }
      await db.workspaces.delete(envelope.workspaceId);
    }
    for (const name of TABLE_NAMES) {
      const rows = envelope.tables[name] ?? [];
      if (rows.length > 0) await table(name).bulkAdd(rows);
    }
  });
  return envelope.workspaceId;
}
