import { useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { cancelTask, completeTask, refreshMonitoring } from '@/application/monitoring';
import { Button, DataTable, EmptyState, Field, LoadingState } from '@/components/ui';
import { RationalePrompt } from '@/components/RationalePrompt';
import type { Task } from '@/domain/types';

function sourcePath(task: Task): string | null {
  switch (task.sourceType) {
    case 'arrangement': return task.arrangementId ? `/app/arrangements/${task.arrangementId}` : '/app/arrangements';
    case 'review':
    case 'sla':
    case 'material-change': return '/app/monitoring';
    case 'evidence': return '/app/evidence';
    case 'finding': return '/app/findings';
    case 'decision': return '/app/decisions';
    case 'exit-plan': return '/app/exit';
    case 'notification': return '/app/incidents';
    default: return null;
  }
}

export default function MyWork(): JSX.Element {
  const navigate = useNavigate();
  const { serviceContext, actor, actors, now, refresh } = useWorkspace();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    tasks: await ctx.repo.list(ctx, 'tasks'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
  }), [now]);
  const complete = useMutation<{ taskId: string; rationale: string }, undefined>(async ({ taskId, rationale }) => {
    if (!serviceContext) throw new Error('Workspace not ready');
    await completeTask(serviceContext, taskId, rationale);
  });
  const cancel = useMutation<{ taskId: string; rationale: string }, undefined>(async ({ taskId, rationale }) => {
    if (!serviceContext) throw new Error('Workspace not ready');
    await cancelTask(serviceContext, taskId, rationale);
  });
  const refreshTasks = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    await refreshMonitoring(serviceContext);
    await refresh();
  });
  if (loading || !data) return <LoadingState label="Loading work queue…" />;

  const asOf = now.slice(0, 10);
  const visible = data.tasks
    .filter((task) => !task.archivedAt)
    .filter((task) => scope === 'all' || task.ownerId === actor?.id)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const open = visible.filter((task) => task.state === 'OPEN');
  const closed = visible.filter((task) => task.state !== 'OPEN');
  const arrangementName = (task: Task) => task.arrangementId ? data.arrangements.find((item) => item.id === task.arrangementId)?.name ?? '—' : '—';
  const ownerName = (task: Task) => actors.find((item) => item.id === task.ownerId)?.displayName ?? task.ownerId.slice(-6);

  const columns = (actions: boolean) => [
    { key: 'title', label: 'Task', render: (task: Task) => task.title, sortValue: (task: Task) => task.title },
    { key: 'arrangement', label: 'Arrangement', render: arrangementName },
    { key: 'owner', label: 'Owner', render: ownerName },
    { key: 'due', label: 'Due', render: (task: Task) => task.dueDate ?? 'No date', sortValue: (task: Task) => task.dueDate },
    { key: 'state', label: 'Status', render: (task: Task) => {
      const isOverdue = task.state === 'OPEN' && task.dueDate !== null && task.dueDate < asOf;
      return <span className={`status-badge ${isOverdue ? 'deadline-overdue' : ''}`}>{isOverdue ? 'OVERDUE' : task.state}</span>;
    }, sortValue: (task: Task) => task.state },
    ...(actions ? [{
      key: 'actions', label: 'Actions', render: (task: Task) => {
        const path = sourcePath(task);
        return (
          <span className="button-row">
            {path ? <Button onClick={() => navigate(path)}>Open</Button> : null}
            <RationalePrompt actionLabel="Done" variant="primary" pending={complete.pending} promptLabel="How was this work resolved? (recorded in the audit chain)" placeholder="e.g. Renewal reviewed with the account manager - contract extended to 2027" onConfirm={(rationale) => void complete.run({ taskId: task.id, rationale }).catch(() => undefined)} />
            <RationalePrompt actionLabel="Cancel" pending={cancel.pending} promptLabel="Why is this work item being cancelled? (recorded in the audit chain)" placeholder="e.g. Arrangement terminated - task no longer applicable" onConfirm={(rationale) => void cancel.run({ taskId: task.id, rationale }).catch(() => undefined)} />
          </span>
        );
      },
    }] : []),
  ];

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>My work</h1>
          <p>Work items owned by you. Marking a task done here records that you handled it - open the source record to resolve the underlying obligation.</p>
        </div>
        <Button variant="primary" disabled={refreshTasks.pending} onClick={() => void refreshTasks.run(undefined).catch(() => undefined)}>Refresh work items</Button>
      </header>
      <div className="filters">
        <Field id="work-scope" label="Scope"><select id="work-scope" value={scope} onChange={(event) => setScope(event.target.value as 'mine' | 'all')}><option value="mine">Owned by {actor?.displayName ?? 'me'}</option><option value="all">All actors</option></select></Field>
      </div>
      {(complete.error || cancel.error || refreshTasks.error) ? <p className="danger-notice">{complete.error ?? cancel.error ?? refreshTasks.error}</p> : null}
      <h2>Open ({open.length})</h2>
      {open.length === 0 ? <EmptyState title="Queue clear" description="No open work items. Refreshing scans renewals, reviews, expired evidence, overdue findings, expiring decisions, pending changes, exit tests and notifications for new work." /> : (
        <DataTable rows={open} caption="Open work items" exportName="tprm-open-work-items" columns={columns(true)} />
      )}
      <h2>Completed and cancelled ({closed.length})</h2>
      {closed.length > 0 ? <DataTable rows={closed} caption="Closed work items" exportName="tprm-closed-work-items" columns={columns(false)} /> : <p className="muted">No closed items yet.</p>}
    </section>
  );
}
