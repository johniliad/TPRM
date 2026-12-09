import type { Id, ISODateTime, RecordBase } from '@/domain/types';
import { sha256 } from '@/storage/audit';

export function recordBase(workspaceId: Id, now: ISODateTime, id: Id = crypto.randomUUID()): RecordBase {
  return { id, workspaceId, createdAt: now, updatedAt: now, revision: 0, archivedAt: null };
}

export async function deterministicUuid(input: string): Promise<Id> {
  const hash = await sha256(input);
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export function compareByUpdatedAt<T extends { updatedAt: string }>(rows: readonly T[]): T | null {
  return [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
}
