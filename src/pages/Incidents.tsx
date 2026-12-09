import type { JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { confirmReportability, recordSubmission } from '@/application/incidents';
import type { Framework } from '@/domain/types';
import { Button, DataTable, LoadingState } from '@/components/ui';

export default function Incidents(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({ incidents: await ctx.repo.list(ctx, 'incidents'), notifications: await ctx.repo.list(ctx, 'notifications'), arrangements: await ctx.repo.list(ctx, 'arrangements'), evidence: await ctx.repo.list(ctx, 'evidence') }), []);
  const confirm = useMutation<{ incidentId: string; framework: Framework; reportable: boolean }, undefined>(async (input) => {
    if (!serviceContext) return;
    await confirmReportability(serviceContext, input.incidentId, input.framework, { reportable: input.reportable, rationale: `Human-confirmed ${input.framework} ${input.reportable ? 'reportable' : 'not reportable'} in synthetic workflow`, triggerAt: now, authority: 'Synthetic authority' });
  });
  const submit = useMutation<string, undefined>(async (notificationId) => {
    if (!serviceContext || !data) return;
    await recordSubmission(serviceContext, notificationId, now, data.evidence.slice(0, 1).map((item) => item.id));
  });
  if (loading || !data) return <LoadingState label="Loading incidents…" />;
  return (
    <section>
      <header className="page-header"><div><h1>Incidents</h1><p>Supplier notice and entity awareness clocks are separate. The app never sends a report to an authority.</p></div></header>
      <DataTable rows={data.incidents.filter((item) => !item.archivedAt)} caption="Incident register" exportName="tprm-incident-register" columns={[
        { key: 'title', label: 'Incident', render: (row) => row.title },
        { key: 'services', label: 'Services', render: (row) => row.arrangementIds.map((id) => data.arrangements.find((item) => item.id === id)?.name ?? id).join(', ') },
        { key: 'detected', label: 'Detected', render: (row) => row.detectedAt },
        { key: 'awareness', label: 'Awareness', render: (row) => row.awarenessAt ?? 'Unknown' },
        { key: 'state', label: 'State', render: (row) => row.state },
        { key: 'actions', label: 'Reportability', render: (row) => <span className="button-row">{(['NIS2','GDPR','DORA'] as Framework[]).map((framework) => <Button key={framework} disabled={confirm.pending} onClick={() => void confirm.run({ incidentId: row.id, framework, reportable: true })}>{framework} reportable</Button>)}<Button disabled={confirm.pending} onClick={() => void confirm.run({ incidentId: row.id, framework: 'NIS2', reportable: false })}>Not reportable</Button></span> },
      ]} />
      <h2>Notifications</h2>
      <DataTable rows={data.notifications.filter((item) => !item.archivedAt)} caption="Regulatory notification work items" exportName="tprm-regulatory-notification-work-items" columns={[
        { key: 'framework', label: 'Framework', render: (row) => row.framework },
        { key: 'kind', label: 'Kind', render: (row) => row.kind },
        { key: 'classification', label: 'Classification', render: (row) => row.classification },
        { key: 'deadline', label: 'Deadline', render: (row) => row.deadlineAt ?? 'Legal determination required' },
        { key: 'submitted', label: 'Submitted', render: (row) => row.submittedAt ?? 'Not recorded' },
        { key: 'action', label: 'Action', render: (row) => !row.submittedAt && row.classification === 'REPORTABLE' ? <Button disabled={submit.pending} onClick={() => void submit.run(row.id)}>Record external submission</Button> : '—' },
      ]} />
      {(confirm.error || submit.error) ? <p className="danger-notice">{confirm.error ?? submit.error}</p> : null}
    </section>
  );
}
