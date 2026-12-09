import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/storage/db';
import { seedDemo } from '@/demo/seed';
import { exportBackup, importBackup, validateBackup, type BackupEnvelope } from '@/export/backup';
import { verifyAuditChain } from '@/storage/audit';
import { ValidationError } from '@/storage/repository';

const NOW = '2026-02-01T00:00:00.000Z';
const workspaceId = crypto.randomUUID();

describe('backup integration', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'Backup test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('exports a checksummed workspace and validates it', async () => {
    const blob = await exportBackup(workspaceId);
    const envelope = JSON.parse(await blob.text()) as BackupEnvelope;
    expect(envelope.workspaceId).toBe(workspaceId);
    expect(envelope.tables.suppliers?.length).toBeGreaterThan(0);
    const result = await validateBackup(blob);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects malformed JSON, checksum tampering and ID collisions', async () => {
    await expect(validateBackup('{bad json')).resolves.toMatchObject({ valid: false });
    const envelope = JSON.parse(await (await exportBackup(workspaceId)).text()) as BackupEnvelope;
    envelope.checksum = '0'.repeat(64);
    await expect(validateBackup(envelope)).resolves.toMatchObject({ valid: false });
    const file = new File([JSON.stringify({ ...envelope, checksum: envelope.checksum })], 'bad.json', { type: 'application/json' });
    await expect(importBackup(file, 'NEW_WORKSPACE', '')).rejects.toBeInstanceOf(ValidationError);
    const original = JSON.parse(await (await exportBackup(workspaceId)).text()) as BackupEnvelope;
    const validFile = new File([JSON.stringify(original)], 'backup.json', { type: 'application/json' });
    await expect(importBackup(validFile, 'NEW_WORKSPACE', '')).rejects.toBeInstanceOf(ValidationError);
  });

  it('requires explicit replacement confirmation and preserves the audit chain', async () => {
    const original = JSON.parse(await (await exportBackup(workspaceId)).text()) as BackupEnvelope;
    const file = new File([JSON.stringify(original)], 'backup.json', { type: 'application/json' });
    await expect(importBackup(file, 'REPLACE', 'wrong')).rejects.toBeInstanceOf(ValidationError);
    await expect(importBackup(file, 'REPLACE', `REPLACE ${workspaceId}`)).resolves.toBe(workspaceId);
    const events = await db.auditEvents.where('workspaceId').equals(workspaceId).toArray();
    expect((await verifyAuditChain(events)).valid).toBe(true);
  });
});
