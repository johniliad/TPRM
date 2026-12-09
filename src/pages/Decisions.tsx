import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { currentDecision, proposeDecision, recordDecision } from '@/application/decisions';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';
import type { Decision } from '@/domain/types';

export default function Decisions(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [proposal, setProposal] = useState<{ assessmentId: string; snapshotHash: string; blockers: string[]; aboveAppetite: boolean } | null>(null);
  const [outcome, setOutcome] = useState<Decision['outcome']>('DEFER');
  const [rationale, setRationale] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    assessments: await ctx.repo.list(ctx, 'assessments'),
    decisions: await ctx.repo.list(ctx, 'decisions'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
  }), []);
  const propose = useMutation<string, undefined>(async (assessmentId) => {
    if (!serviceContext) return;
    setProposal({ assessmentId, ...(await proposeDecision(serviceContext, assessmentId)) });
  });
  const record = useMutation<undefined, Decision>(async () => {
    if (!serviceContext || !proposal) throw new Error('No decision proposal loaded');
    return recordDecision(serviceContext, { assessmentId: proposal.assessmentId, outcome, rationale, conditionIds: [], expiresOn: outcome === 'CONDITIONAL' ? new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10) : null, expectedSnapshotHash: proposal.snapshotHash });
  });
  if (loading || !data) return <LoadingState label="Loading decisions…" />;
  const rows = data.assessments.filter((item) => !item.archivedAt).map((assessment) => ({ id: assessment.id, arrangement: data.arrangements.find((item) => item.id === assessment.arrangementId)?.name ?? assessment.arrangementId, state: assessment.state, submittedAt: assessment.submittedAt, reviewedAt: assessment.reviewedAt }));
  return (
    <section>
      <header className="page-header"><div><h1>Decisions</h1><p>Immutable decision records are bound to material snapshots. Missing legal or mandatory blockers cannot be approved.</p></div></header>
      <DataTable rows={rows} caption="Assessment decision queue" exportName="tprm-assessment-decision-queue" onSelect={(row) => void propose.run(row.id)} columns={[
        { key: 'arrangement', label: 'Arrangement', render: (row) => row.arrangement, sortValue: (row) => row.arrangement },
        { key: 'state', label: 'Assessment', render: (row) => row.state, sortValue: (row) => row.state },
        { key: 'submitted', label: 'Submitted', render: (row) => row.submittedAt ?? '—' },
        { key: 'reviewed', label: 'Reviewed', render: (row) => row.reviewedAt ?? '—' },
        { key: 'action', label: 'Action', render: (row) => <Button disabled={propose.pending} onClick={(event) => { event.stopPropagation(); void propose.run(row.id); }}>Propose</Button> },
      ]} />
      {proposal ? (
        <section className="form-panel">
          <h2>Decision proposal</h2>
          <p className="mono">Snapshot: {proposal.snapshotHash.slice(0, 20)}…</p>
          {proposal.blockers.length > 0 ? <div className="danger-notice"><strong>Blockers</strong><ul>{proposal.blockers.map((item) => <li key={item}>{item}</li>)}</ul></div> : <p className="notice">No mandatory blockers detected.</p>}
          {proposal.aboveAppetite ? <p className="warning">Scenario exposure is above policy appetite or unknown.</p> : null}
          <div className="grid grid-2">
            <Field id="decision-outcome" label="Outcome"><select id="decision-outcome" value={outcome} onChange={(event) => setOutcome(event.target.value as Decision['outcome'])}>{['APPROVE','CONDITIONAL','REJECT','DEFER'].map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field id="decision-rationale" label="Rationale"><textarea id="decision-rationale" value={rationale} onChange={(event) => setRationale(event.target.value)} required /></Field>
          </div>
          <Button variant="primary" disabled={record.pending || rationale.trim().length === 0} onClick={() => void record.run(undefined)}>Record decision</Button>
          {record.error ? <p className="danger-notice">{record.error}</p> : null}
        </section>
      ) : null}
      <h2>History</h2>
      <DataTable rows={data.decisions.filter((item) => !item.archivedAt)} caption="Immutable decision history" exportName="tprm-immutable-decision-history" columns={[
        { key: 'arrangement', label: 'Arrangement', render: (row) => data.arrangements.find((item) => item.id === row.arrangementId)?.name },
        { key: 'outcome', label: 'Outcome', render: (row) => <span className="status-badge">{row.outcome}</span>, sortValue: (row) => row.outcome },
        { key: 'decided', label: 'Decided', render: (row) => row.decidedAt, sortValue: (row) => row.decidedAt },
        { key: 'expires', label: 'Expires', render: (row) => row.expiresOn ?? '—' },
        { key: 'current', label: 'Current validity', render: (row) => serviceContext ? <CurrentDecisionText arrangementId={row.arrangementId} ctx={serviceContext} /> : '—' },
      ]} />
    </section>
  );
}

function CurrentDecisionText(props: { arrangementId: string; ctx: NonNullable<ReturnType<typeof useWorkspace>['serviceContext']> }): JSX.Element {
  const { data } = useWorkspaceQuery((ctx) => currentDecision(ctx, props.arrangementId), [props.arrangementId]);
  return <span>{data ? (data.valid ? 'Valid' : data.reasons.join('; ')) : 'Loading…'}</span>;
}
