import type { AuditEvent, Id } from '@/domain/types';
import type { RequestContext } from './repository';

function normalize(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Cannot canonicalize non-finite number');
    return value;
  }
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((item) => normalize(item));
  if (typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const output: Record<string, unknown> = {};
    for (const key of Object.keys(input).sort()) {
      const item = input[key];
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
        throw new TypeError(`Cannot canonicalize unsupported value at ${key}`);
      }
      output[key] = normalize(item);
    }
    return output;
  }
  throw new TypeError('Cannot canonicalize unsupported value');
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value));
}

export async function sha256(value: string | ArrayBuffer): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto SHA-256 is unavailable in this environment');
  const input = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  const digest = await subtle.digest('SHA-256', input);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function buildAuditEvent(
  ctx: RequestContext,
  action: string,
  entityType: string,
  entityId: Id,
  before: unknown | null,
  after: unknown | null,
  rationale: string,
  previousHash: string | null,
): Promise<AuditEvent> {
  const beforeHash = before === null ? null : await sha256(canonicalJson(before));
  const afterHash = after === null ? null : await sha256(canonicalJson(after));
  const unsigned = {
    id: crypto.randomUUID(),
    workspaceId: ctx.workspaceId,
    actorId: ctx.actorId,
    at: ctx.now,
    action,
    entityType,
    entityId,
    beforeHash,
    afterHash,
    rationale,
    previousHash,
  };
  const hash = await sha256(canonicalJson(unsigned));
  return { ...unsigned, hash };
}

export async function verifyAuditChain(events: readonly AuditEvent[]): Promise<{ valid: boolean; brokenAt: Id | null }> {
  if (events.length === 0) return { valid: true, brokenAt: null };
  const ids = new Set<Id>();
  const ordered = [...events].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  let previousHash: string | null = null;
  for (const event of ordered) {
    if (ids.has(event.id)) return { valid: false, brokenAt: event.id };
    ids.add(event.id);
    if (event.previousHash !== previousHash) return { valid: false, brokenAt: event.id };
    const unsigned = {
      id: event.id,
      workspaceId: event.workspaceId,
      actorId: event.actorId,
      at: event.at,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      beforeHash: event.beforeHash,
      afterHash: event.afterHash,
      rationale: event.rationale,
      previousHash: event.previousHash,
    };
    const expected = await sha256(canonicalJson(unsigned));
    if (expected !== event.hash) return { valid: false, brokenAt: event.id };
    previousHash = event.hash;
  }
  return { valid: true, brokenAt: null };
}
