import { workspaceSchema } from '@/domain/schemas';
import { TABLE_NAMES } from '@/domain/tables';
import type { Id, Workspace } from '@/domain/types';
import { seedDemo, seedSkeleton, demoFixtureIds } from '@/demo/seed';
import { db } from './db';

export const LOCAL_MODE_DISCLAIMER = 'Browser storage is not encrypted by this application. Anyone with access to this browser profile or device may expose records. Do not enter confidential or personal supplier data in the public synthetic demonstration. Local roles are simulated and are not enforced against the device owner.';

export async function createWorkspace(name: string, mode: Workspace['mode']): Promise<Workspace> {
  const now = new Date().toISOString();
  const workspace = workspaceSchema.parse({
    id: crypto.randomUUID(),
    name: name.trim(),
    mode,
    createdAt: now,
    policyVersionId: null,
    schemaVersion: 1,
  }) satisfies Workspace;
  await db.transaction('rw', db.workspaces, async () => {
    await db.workspaces.add(workspace);
  });
  if (mode === 'SYNTHETIC') {
    await seedDemo(workspace.id, now);
    const policyId = demoFixtureIds().policy as Id | undefined;
    if (!policyId) throw new Error('Synthetic fixture did not create the expected policy');
    await db.workspaces.update(workspace.id, { policyVersionId: policyId });
    return { ...workspace, policyVersionId: policyId };
  }
  await seedSkeleton(workspace.id, now);
  return workspace;
}

export async function listWorkspaces(): Promise<Workspace[]> {
  const rows = await db.workspaces.orderBy('createdAt').toArray();
  return rows.map((row) => workspaceSchema.parse(row));
}

export async function getWorkspace(id: Id): Promise<Workspace | null> {
  const row = await db.workspaces.get(id);
  return row ? workspaceSchema.parse(row) : null;
}

export async function deleteWorkspace(id: Id, confirmation: string): Promise<void> {
  const workspace = await getWorkspace(id);
  if (!workspace) throw new Error('Workspace not found');
  const expected = `DELETE ${workspace.name}`;
  if (confirmation !== expected) throw new Error(`Type ${expected} to confirm deletion`);
  await db.transaction('rw', db.tables, async () => {
    for (const tableName of TABLE_NAMES) {
      if (tableName === 'workspaces') continue;
      const table = db.table(tableName) as { where: (index: string) => { equals: (value: string) => { delete: () => Promise<number> } } };
      await table.where('workspaceId').equals(id).delete();
    }
    await db.workspaces.delete(id);
  });
}
