import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/storage/db';
import { ConflictError, Repository, ValidationError } from '@/storage/repository';
import { seedDemo, demoFixtureIds } from '@/demo/seed';
import { proposeDecision, recordDecision } from '@/application/decisions';
import type { ServiceContext } from '@/application/context';
import type { Actor, Id } from '@/domain/types';

const NOW = '2026-02-01T00:00:00.000Z';
const workspaceId = crypto.randomUUID();
const repo = new Repository(db);
const fixtureIds = demoFixtureIds();
function requiredId(key: keyof typeof fixtureIds): Id {
  const value = fixtureIds[key];
  if (!value) throw new Error(`Fixture id ${String(key)} missing`);
  return value;
}

function serviceContext(actor: Actor): ServiceContext {
  return { workspaceId, actorId: actor.id, actor, repo, now: NOW };
}

describe('decision integration', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'Decision test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('blocks approval while mandatory evidence and risk blockers remain', async () => {
    const approver = await db.actors.get(requiredId('actorApprover'));
    if (!approver) throw new Error('Approver fixture missing');
    const ctx = serviceContext(approver);
    const proposal = await proposeDecision(ctx, requiredId('assessmentCloud'));
    expect(proposal.blockers.length).toBeGreaterThan(0);
    await expect(recordDecision(ctx, { assessmentId: requiredId('assessmentCloud'), outcome: 'APPROVE', rationale: 'Try approval', conditionIds: [], expiresOn: null, expectedSnapshotHash: proposal.snapshotHash })).rejects.toBeInstanceOf(ValidationError);
  });

  it('allows a rejection and invalidates stale snapshot decisions after material change', async () => {
    const approver = await db.actors.get(requiredId('actorApprover'));
    if (!approver) throw new Error('Approver fixture missing');
    const ctx = serviceContext(approver);
    const proposal = await proposeDecision(ctx, requiredId('assessmentRejected'));
    const decision = await recordDecision(ctx, { assessmentId: requiredId('assessmentRejected'), outcome: 'REJECT', rationale: 'Mandatory evidence is absent', conditionIds: [], expiresOn: null, expectedSnapshotHash: proposal.snapshotHash });
    expect(decision.outcome).toBe('REJECT');
    await repo.update(ctx, 'arrangements', requiredId('arrangementRejected'), { alternatives: ['different alternative'] }, { expectedRevision: 0, rationale: 'record material alternative change' });
    await expect(recordDecision(ctx, { assessmentId: requiredId('assessmentRejected'), outcome: 'REJECT', rationale: 'Repeat stale decision', conditionIds: [], expiresOn: null, expectedSnapshotHash: proposal.snapshotHash })).rejects.toBeInstanceOf(ConflictError);
  });
});
