import type { JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { submitRemediation, verifyRemediation } from '@/application/findings';
import { overdue } from '@/domain/monitoring';
import { Button, DataTable, LoadingState, RiskBadge } from '@/components/ui';

export default function Findings(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({ findings: await ctx.repo.list(ctx, 'findings'), arrangements: await ctx.repo.list(ctx, 'arrangements'), actors: await ctx.repo.list(ctx, 'actors'), evidence: await ctx.repo.list(ctx, 'evidence') }), []);
  const submit = useMutation<string, undefined>(async (id) => {
    if (!serviceContext || !data) return;
    await submitRemediation(serviceContext, id, data.evidence.slice(0, 1).map((item) => item.id), 'Remediation evidence submitted for independent verification');
  });
  const verify = useMutation<{ id: string; accepted: boolean }, undefined>(async (input) => {
    if (!serviceContext) return;
    await verifyRemediation(serviceContext, input.id, input.accepted, input.accepted ? 'Evidence verified; remediation closed' : 'Evidence insufficient; returned to owner');
  });
  if (loading || !data) return <LoadingState label="Loading findings…" />;
  return (
    <section>
      <header className="page-header"><div><h1>Findings</h1><p>Actions require owner, due date and evidence-based closure. Accepted risk is distinct from verified remediation.</p></div></header>
      <DataTable rows={data.findings.filter((item) => !item.archivedAt)} caption="Remediation register" exportName="tprm-remediation-register" columns={[
        { key: 'title', label: 'Finding', render: (row) => row.title, sortValue: (row) => row.title },
        { key: 'arrangement', label: 'Arrangement', render: (row) => data.arrangements.find((item) => item.id === row.arrangementId)?.name },
        { key: 'severity', label: 'Severity', render: (row) => <RiskBadge band={row.severity} />, sortValue: (row) => row.severity },
        { key: 'owner', label: 'Owner', render: (row) => data.actors.find((item) => item.id === row.ownerId)?.displayName ?? row.ownerId },
        { key: 'due', label: 'Due', render: (row) => <>{row.dueDate}{overdue(row.dueDate, now.slice(0, 10)) && row.state !== 'CLOSED' && row.state !== 'ACCEPTED' ? <span className="status-badge"> overdue</span> : null}</>, sortValue: (row) => row.dueDate },
        { key: 'state', label: 'State', render: (row) => row.state, sortValue: (row) => row.state },
        { key: 'actions', label: 'Actions', render: (row) => <span className="button-row">{row.state !== 'VERIFY' && row.state !== 'CLOSED' && row.state !== 'ACCEPTED' ? <Button disabled={submit.pending} onClick={() => void submit.run(row.id)}>Submit remediation</Button> : null}{row.state === 'VERIFY' ? <><Button disabled={verify.pending} onClick={() => void verify.run({ id: row.id, accepted: true })}>Verify closed</Button><Button disabled={verify.pending} onClick={() => void verify.run({ id: row.id, accepted: false })}>Return</Button></> : null}</span> },
      ]} />
      {(submit.error || verify.error) ? <p className="danger-notice">{submit.error ?? verify.error}</p> : null}
    </section>
  );
}
