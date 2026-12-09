import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/storage/db';
import { Repository } from '@/storage/repository';
import { seedDemo, demoFixtureIds } from '@/demo/seed';
import { deriveTasks, refreshMonitoring } from '@/application/monitoring';
import type { ServiceContext } from '@/application/context';
import type { Actor } from '@/domain/types';

const NOW = '2026-02-01T00:00:00.000Z';
const workspaceId = crypto.randomUUID();
const repo = new Repository(db);

function serviceContext(actor: Actor): ServiceContext {
  return { workspaceId, actorId: actor.id, actor, repo, now: NOW };
}

describe('monitoring integration', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'Monitoring test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('derives deterministic open work without hiding overdue or unknown state', async () => {
    const actorId = demoFixtureIds().actorAdmin;
    if (!actorId) throw new Error('Fixture actor missing');
    const actor = await db.actors.get(actorId);
    if (!actor) throw new Error('Actor fixture missing');
    const ctx = serviceContext(actor);
    const tasks = await deriveTasks(ctx, NOW.slice(0, 10));
    expect(tasks.some((task) => task.sourceType === 'finding' && task.dueDate === '2026-01-25')).toBe(true);
    expect(tasks.some((task) => task.sourceType === 'sla' && task.title.includes('breach'))).toBe(true);
    expect(tasks.some((task) => task.sourceType === 'material-change')).toBe(true);
    expect(tasks.every((task) => task.state === 'OPEN')).toBe(true);
  });

  it('refreshMonitoring is idempotent and reports existing deterministic tasks', async () => {
    const actorId = demoFixtureIds().actorAdmin;
    if (!actorId) throw new Error('Fixture actor missing');
    const actor = await db.actors.get(actorId);
    if (!actor) throw new Error('Actor fixture missing');
    const ctx = serviceContext(actor);
    const first = await refreshMonitoring(ctx);
    const second = await refreshMonitoring(ctx);
    expect(first.created).toBeGreaterThan(0);
    expect(second.created).toBe(0);
    expect(second.existing).toBe(first.created);
    expect(second.overdue).toBeGreaterThan(0);
    const stored = await repo.list(ctx, 'tasks');
    const keys = stored.map((task) => task.dedupeKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
