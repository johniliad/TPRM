import { describe, expect, it } from 'vitest';
import { buildAuditEvent, canonicalJson, sha256, verifyAuditChain } from '@/storage/audit';

const ctx = { workspaceId: 'w', actorId: 'actor', now: '2026-02-01T00:00:00.000Z' };

describe('audit chain', () => {
  it('canonicalizes JSON with stable key ordering', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [true, null] } })).toBe('{"a":{"c":[true,null],"d":2},"b":1}');
    expect(() => canonicalJson({ bad: undefined })).toThrow(TypeError);
  });

  it('creates deterministic payload hashes and verifies a clean chain', async () => {
    const first = await buildAuditEvent(ctx, 'create', 'suppliers', 's1', null, { id: 's1' }, 'Create supplier', null);
    const second = await buildAuditEvent({ ...ctx, now: '2026-02-01T00:00:01.000Z' }, 'update', 'suppliers', 's1', { id: 's1' }, { id: 's1', name: 'x' }, 'Update supplier', first.hash);
    expect(first.hash).toHaveLength(64);
    expect(await sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    await expect(verifyAuditChain([second, first])).resolves.toEqual({ valid: true, brokenAt: null });
  });

  it('detects hash tampering and broken previous links', async () => {
    const first = await buildAuditEvent(ctx, 'create', 'suppliers', 's1', null, { id: 's1' }, 'Create supplier', null);
    const tampered = { ...first, rationale: 'changed' };
    const linked = await buildAuditEvent(ctx, 'update', 'suppliers', 's1', { id: 's1' }, { id: 's1', x: true }, 'Update', 'wrong');
    await expect(verifyAuditChain([tampered])).resolves.toMatchObject({ valid: false, brokenAt: first.id });
    await expect(verifyAuditChain([first, linked])).resolves.toMatchObject({ valid: false, brokenAt: linked.id });
  });
});
