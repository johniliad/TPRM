import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { exportBackup, importBackup } from '@/export/backup';
import { deleteWorkspace } from '@/storage/workspaces';
import { approvePolicy } from '@/application/policy';
import { recordBase } from '@/application/helpers';
import { Button, ConfirmDialog, DataTable, Field, LoadingState } from '@/components/ui';
import { RiskConfigEditor } from '@/components/RiskConfigEditor';
import type { Entity, PolicyVersion, Role, Workspace } from '@/domain/types';
import type { ServiceContext } from '@/application/context';
import { SyncPanel } from '@/components/SyncPanel';

const ROLES: Role[] = ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER', 'LEGAL_REVIEWER', 'APPROVER', 'AUDITOR'];

function createDraftPolicy(ctx: ServiceContext, sourceIds: string[]): PolicyVersion {
  return {
    ...recordBase(ctx.workspaceId, ctx.now),
    version: `Local policy ${new Date(ctx.now).getUTCFullYear()}`,
    status: 'DRAFT',
    approvedBy: null,
    approvedAt: null,
    nextReview: null,
    maxAcceptableScore: 9,
    reviewDays: { LOW: 365, MODERATE: 180, HIGH: 90, CRITICAL: 30 },
    mandatoryEvidenceLevel: 'VALIDATED',
    segregationRequired: true,
        riskConfig: null,
    sourceIds,
  };
}

export default function Settings(): JSX.Element {
  const { serviceContext, workspace, workspaces, refresh, selectWorkspace, createWorkspace } = useWorkspace();
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    actors: await ctx.repo.list(ctx, 'actors'),
    policies: await ctx.repo.list(ctx, 'policies'),
    entities: await ctx.repo.list(ctx, 'entities'),
    sources: await ctx.repo.list(ctx, 'sources'),
  }), []);
  const [actorId, setActorId] = useState('');
  const [role, setRole] = useState<Role>('BUSINESS_OWNER');
  const [replaceConfirmation, setReplaceConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [newWorkspaceMode, setNewWorkspaceMode] = useState<Workspace['mode']>('LOCAL_PRIVATE');
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [entityName, setEntityName] = useState('');
  const [entityCountry, setEntityCountry] = useState('GR');
  const [entityType, setEntityType] = useState('');
  const [entityParentId, setEntityParentId] = useState('');

  const changeRole = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !actorId || !data) throw new Error('Workspace not ready');
    const actor = data.actors.find((item) => item.id === actorId);
    if (!actor) throw new Error('Actor not found');
    await serviceContext.repo.update(serviceContext, 'actors', actorId, { roles: [role] }, { expectedRevision: actor.revision, rationale: `Assign local demonstration role ${role}` });
    await refresh();
  });
  const backupExport = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    const file = await exportBackup(serviceContext.workspaceId);
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `tprm-backup-${serviceContext.workspaceId.slice(0, 8)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  });
  const backupImport = useMutation<File, undefined>(async (file) => {
    const workspaceId = await importBackup(file, 'REPLACE', replaceConfirmation);
    setMessage(`Imported workspace ${workspaceId.slice(0, 8)}. Refreshing local state…`);
    await refresh();
  });
  const addWorkspace = useMutation<undefined, undefined>(async () => {
    if (!newWorkspaceName.trim()) throw new Error('Workspace name is required');
    await createWorkspace(newWorkspaceName.trim(), newWorkspaceMode);
    setNewWorkspaceName('');
  });
  const removeWorkspace = useMutation<undefined, undefined>(async () => {
    if (!deleteTarget) throw new Error('No workspace selected');
    await deleteWorkspace(deleteTarget.id, deleteConfirmation);
    setDeleteTarget(null);
    setDeleteConfirmation('');
    await refresh();
  });
  const addEntity = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    const record: Entity = {
      ...recordBase(serviceContext.workspaceId, serviceContext.now),
      name: entityName.trim(),
      parentId: entityParentId || null,
      country: entityCountry,
      lei: null,
      entityType: entityType.trim() || 'Unspecified entity type',
      competentAuthority: null,
    };
    await serviceContext.repo.create(serviceContext, 'entities', record, { expectedRevision: null, rationale: 'Register legal entity or business unit' });
    setEntityName('');
    setEntityType('');
  });
  const createPolicy = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !data) throw new Error('Workspace not ready');
    const record = createDraftPolicy(serviceContext, data.sources.map((source) => source.id));
    await serviceContext.repo.create(serviceContext, 'policies', record, { expectedRevision: null, rationale: 'Create draft local third-party risk policy version' });
  });
  const approve = useMutation<string, undefined>(async (policyId) => {
    if (!serviceContext) throw new Error('Workspace not ready');
    await approvePolicy(serviceContext, policyId, 'Approve local policy version for demonstration workflow');
  });

  if (loading || !data) return <LoadingState label="Loading settings…" />;
  if (actorId === '' && data.actors[0]) setActorId(data.actors[0].id);
  const liveEntities = data.entities.filter((entity) => !entity.archivedAt);
  return (
    <section>
      <header className="page-header"><div><h1>Settings</h1><p>Workspace, entity, policy, simulated role and local backup administration.</p></div></header>

      <section className="card">
        <h2>Workspaces</h2>
        <p className="muted">PRIVATE workspaces contain your own records in this browser only. SYNTHETIC workspaces reset to the demonstration fixture. No data leaves the browser in either mode.</p>
        <ul className="workspace-list">
          {workspaces.map((item) => (
            <li key={item.id}>
              <span><strong>{item.name}</strong> · {item.mode} · created {item.createdAt.slice(0, 10)}</span>
              <span className="button-row">
                {item.id !== workspace?.id ? <Button onClick={() => void selectWorkspace(item.id)}>Switch</Button> : <span className="status-badge">active</span>}
                <Button variant="danger" onClick={() => { setDeleteTarget(item); setDeleteConfirmation(''); }}>Delete</Button>
              </span>
            </li>
          ))}
        </ul>
        <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void addWorkspace.run(undefined).catch(() => undefined); }}>
          <h3>Create workspace</h3>
          <div className="grid grid-3">
            <Field id="ws-name" label="Name"><input id="ws-name" value={newWorkspaceName} onChange={(event) => setNewWorkspaceName(event.target.value)} required /></Field>
            <Field id="ws-mode" label="Mode"><select id="ws-mode" value={newWorkspaceMode} onChange={(event) => setNewWorkspaceMode(event.target.value as Workspace['mode'])}><option value="PRIVATE">PRIVATE — own records</option><option value="SYNTHETIC">SYNTHETIC — demo fixture</option></select></Field>
            <Field id="ws-submit" label="Action"><Button type="submit" variant="primary" disabled={addWorkspace.pending}>Create workspace</Button></Field>
          </div>
          {addWorkspace.error ? <p className="danger-notice">{addWorkspace.error}</p> : null}
        </form>
      </section>
      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete workspace ${deleteTarget?.name ?? ''}?`}
        description={`This permanently deletes every record in the workspace from this browser. Type DELETE ${deleteTarget?.name ?? ''} into the confirmation field to proceed.`}
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void removeWorkspace.run(undefined).catch(() => undefined)}
      />
      {deleteTarget ? (
        <div className="dialog-inline">
          <Field id="delete-confirmation" label={`Type DELETE ${deleteTarget.name} to confirm`}>
            <input id="delete-confirmation" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} />
          </Field>
          {removeWorkspace.error ? <p className="danger-notice">{removeWorkspace.error}</p> : null}
        </div>
      ) : null}

      <section className="card">
        <h2>Entities</h2>
        <p className="muted">Legal entities or business units whose arrangements are in scope. Regulatory scope decisions are recorded per entity.</p>
        <DataTable rows={liveEntities} caption="Entity register" exportName="tprm-entity-register" columns={[
          { key: 'name', label: 'Name', render: (row) => row.name, sortValue: (row) => row.name },
          { key: 'country', label: 'Country', render: (row) => row.country, sortValue: (row) => row.country },
          { key: 'type', label: 'Type', render: (row) => row.entityType },
          { key: 'parent', label: 'Parent', render: (row) => liveEntities.find((item) => item.id === row.parentId)?.name ?? '—' },
        ]} />
        <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void addEntity.run(undefined).catch(() => undefined); }}>
          <h3>Add entity</h3>
          <div className="grid grid-4">
            <Field id="entity-name" label="Name"><input id="entity-name" value={entityName} onChange={(event) => setEntityName(event.target.value)} required /></Field>
            <Field id="entity-country" label="Country"><input id="entity-country" value={entityCountry} onChange={(event) => setEntityCountry(event.target.value.toUpperCase())} maxLength={2} required /></Field>
            <Field id="entity-type" label="Type"><input id="entity-type" value={entityType} onChange={(event) => setEntityType(event.target.value)} placeholder="e.g. Bank, payment institution" /></Field>
            <Field id="entity-parent" label="Parent"><select id="entity-parent" value={entityParentId} onChange={(event) => setEntityParentId(event.target.value)}><option value="">None</option>{liveEntities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          </div>
          <Button type="submit" variant="primary" disabled={addEntity.pending}>Add entity</Button>
          {addEntity.error ? <p className="danger-notice">{addEntity.error}</p> : null}
        </form>
      </section>

      <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void changeRole.run(undefined).catch(() => undefined); }}>
        <h2>Actor role</h2>
        <div className="grid grid-3">
          <Field id="actor-role-actor" label="Actor"><select id="actor-role-actor" value={actorId} onChange={(event) => setActorId(event.target.value)}>{data.actors.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></Field>
          <Field id="actor-role" label="Role"><select id="actor-role" value={role} onChange={(event) => setRole(event.target.value as Role)}>{ROLES.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
        </div>
        <Button variant="primary" disabled={changeRole.pending}>Change role</Button>{changeRole.error ? <p className="danger-notice">{changeRole.error}</p> : null}
      </form>

      <SyncPanel />
      <section className="card"><h2>Local backup</h2><p>Export one passwordless JSON snapshot or replace an existing workspace only after typing the required confirmation.</p><div className="button-row"><Button variant="primary" disabled={backupExport.pending} onClick={() => void backupExport.run(undefined).catch(() => undefined)}>Export snapshot</Button></div><Field id="replace-confirmation" label="Replace confirmation"><input id="replace-confirmation" value={replaceConfirmation} onChange={(event) => setReplaceConfirmation(event.target.value)} placeholder={`REPLACE ${serviceContext?.workspaceId ?? ''}`} /></Field><label className="file-button"><input type="file" accept=".json,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void backupImport.run(file).catch(() => undefined); }} />Import and replace</label>{(backupExport.error || backupImport.error || message) ? <p className="danger-notice">{backupExport.error ?? backupImport.error ?? message}</p> : null}</section>

      <h2>Policy history</h2>
      <div className="button-row"><Button variant="primary" disabled={createPolicy.pending} onClick={() => void createPolicy.run(undefined).catch(() => undefined)}>Create draft policy</Button></div>
      {createPolicy.error ? <p className="danger-notice">{createPolicy.error}</p> : null}
      <DataTable rows={data.policies} caption="Policy revisions" exportName="tprm-policy-revisions" columns={[
        { key: 'version', label: 'Version', render: (row) => row.version },
        { key: 'status', label: 'Status', render: (row) => row.status, sortValue: (row) => row.status },
        { key: 'threshold', label: 'Risk threshold', render: (row) => row.maxAcceptableScore },
        { key: 'review', label: 'Next review', render: (row) => row.nextReview ?? '—' },
        { key: 'updated', label: 'Updated', render: (row) => row.updatedAt },
        { key: 'actions', label: 'Actions', render: (row) => (
          <span className="button-row">
            {row.status === 'DRAFT' ? <Button variant="primary" disabled={approve.pending} onClick={() => void approve.run(row.id).catch(() => undefined)}>Approve</Button> : null}
            <RiskConfigEditor policy={row} />
          </span>
        ) },
      ]} />
      {approve.error ? <p className="danger-notice">{approve.error}</p> : null}
    </section>
  );
}
