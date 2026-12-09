import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { completeReview, recordMeasurement, refreshMonitoring } from '@/application/monitoring';
import { evaluateSla } from '@/domain/monitoring';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';
import type { Measurement } from '@/domain/types';

export default function Monitoring(): JSX.Element {
  const { serviceContext, now, refresh } = useWorkspace();
  const [slaId, setSlaId] = useState('');
  const [value, setValue] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    slas: await ctx.repo.list(ctx, 'slas'), measurements: await ctx.repo.list(ctx, 'measurements'), reviews: await ctx.repo.list(ctx, 'reviews'), tasks: await ctx.repo.list(ctx, 'tasks'), changes: await ctx.repo.list(ctx, 'changes'), arrangements: await ctx.repo.list(ctx, 'arrangements'), evidence: await ctx.repo.list(ctx, 'evidence'),
  }), [now]);
  const refreshTasks = useMutation<undefined, { created: number; existing: number; overdue: number }>(async () => {
    if (!serviceContext) throw new Error('Workspace not ready');
    const result = await refreshMonitoring(serviceContext);
    await refresh();
    return result;
  });
  const measure = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !slaId) return;
    const selected = data?.slas.find((item) => item.id === slaId);
    const record: Measurement = { id: crypto.randomUUID(), workspaceId: serviceContext.workspaceId, createdAt: serviceContext.now, updatedAt: serviceContext.now, revision: 0, archivedAt: null, slaId, value: Number(value), periodStart: new Date(Date.now() - 31 * 86400000).toISOString(), periodEnd: now, evidenceIds: data?.evidence.slice(0, 1).map((item) => item.id) ?? [], measuredBy: serviceContext.actorId };
    await recordMeasurement(serviceContext, record);
    setValue('');
    void selected;
  });
  const complete = useMutation<string, undefined>(async (reviewId) => {
    if (!serviceContext) return;
    await completeReview(serviceContext, reviewId, 'Synthetic review conclusion', []);
  });
  if (loading || !data) return <LoadingState label="Loading monitoring…" />;
  const slaRows = data.slas.map((sla) => ({ ...sla, evaluation: evaluateSla(sla, data.measurements, now), arrangement: data.arrangements.find((item) => item.id === sla.arrangementId)?.name ?? sla.arrangementId }));
  return (
    <section>
      <header className="page-header"><div><h1>Monitoring</h1><p>Manual deterministic refresh. This browser-local demo cannot monitor while closed and does not claim background coverage.</p></div><Button variant="primary" disabled={refreshTasks.pending} onClick={() => void refreshTasks.run(undefined)}>Refresh work items</Button></header>
      {refreshTasks.error ? <p className="danger-notice">{refreshTasks.error}</p> : null}
      <h2>SLAs</h2>
      <DataTable rows={slaRows} caption="SLA status" exportName="tprm-sla-status" columns={[
        { key: 'arrangement', label: 'Arrangement', render: (row) => row.arrangement },
        { key: 'metric', label: 'Metric', render: (row) => `${row.metric} ${row.comparator} ${row.threshold} ${row.unit}` },
        { key: 'status', label: 'Status', render: (row) => <span className="status-badge">{row.evaluation.status}</span>, sortValue: (row) => row.evaluation.status },
        { key: 'latest', label: 'Latest', render: (row) => row.evaluation.latest ? `${row.evaluation.latest.value} ${row.unit} at ${row.evaluation.latest.periodEnd.slice(0, 10)}` : 'Missing' },
      ]} />
      <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void measure.run(undefined); }}>
        <h2>Record measurement</h2>
        <div className="grid grid-3">
          <Field id="measurement-sla" label="SLA"><select id="measurement-sla" value={slaId} onChange={(event) => setSlaId(event.target.value)} required><option value="">Select</option>{data.slas.map((item) => <option key={item.id} value={item.id}>{item.metric}</option>)}</select></Field>
          <Field id="measurement-value" label="Value"><input id="measurement-value" type="number" step="0.01" value={value} onChange={(event) => setValue(event.target.value)} required /></Field>
        </div>
        <Button type="submit" variant="primary" disabled={measure.pending}>Save measurement</Button>{measure.error ? <p className="danger-notice">{measure.error}</p> : null}
      </form>
      <div className="grid grid-2">
        <section><h2>Tasks</h2><DataTable rows={data.tasks.filter((item) => item.state === 'OPEN' && !item.archivedAt)} caption="Open monitoring tasks" exportName="tprm-open-monitoring-tasks" columns={[{ key: 'title', label: 'Task', render: (row) => row.title }, { key: 'due', label: 'Due', render: (row) => row.dueDate ?? 'Missing' }, { key: 'owner', label: 'Owner', render: (row) => row.ownerId.slice(-6) }]} /></section>
        <section><h2>Reviews</h2><DataTable rows={data.reviews.filter((item) => !item.archivedAt)} caption="Reviews" exportName="tprm-reviews" columns={[{ key: 'kind', label: 'Kind', render: (row) => row.kind }, { key: 'due', label: 'Due', render: (row) => row.dueDate }, { key: 'done', label: 'Completed', render: (row) => row.completedAt ?? 'Open' }, { key: 'action', label: 'Action', render: (row) => !row.completedAt ? <Button disabled={complete.pending} onClick={() => void complete.run(row.id)}>Complete</Button> : 'Recorded' }]} /></section>
      </div>
      <h2>Material changes</h2>
      <DataTable rows={data.changes} caption="Material change register" exportName="tprm-material-change-register" columns={[{ key: 'type', label: 'Type', render: (row) => row.type }, { key: 'description', label: 'Description', render: (row) => row.description }, { key: 'outcome', label: 'Outcome', render: (row) => row.outcome }]} />
    </section>
  );
}
