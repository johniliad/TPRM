import type { JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { approveExitPlan, recordExitTest } from '@/application/exit';
import { exitReadiness } from '@/domain/monitoring';
import { Button, DataTable, LoadingState } from '@/components/ui';

export default function ExitPlans(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({ plans: await ctx.repo.list(ctx, 'exitPlans'), arrangements: await ctx.repo.list(ctx, 'arrangements'), suppliers: await ctx.repo.list(ctx, 'suppliers'), actors: await ctx.repo.list(ctx, 'actors'), evidence: await ctx.repo.list(ctx, 'evidence') }), []);
  const test = useMutation<{ id: string; outcome: 'PASS' | 'PARTIAL' | 'FAIL' }, undefined>(async (input) => { if (serviceContext && data) await recordExitTest(serviceContext, input.id, input.outcome, data.evidence.slice(0, 1).map((item) => item.id), `Recorded ${input.outcome} exit exercise`); });
  const approve = useMutation<string, undefined>(async (id) => { if (serviceContext) await approveExitPlan(serviceContext, id, 'Approve tested exit plan in synthetic workspace'); });
  if (loading || !data) return <LoadingState label="Loading exit plans…" />;
  const rows = data.plans.filter((item) => !item.archivedAt).map((plan) => ({ ...plan, readiness: exitReadiness(plan, now.slice(0, 10)) }));
  return (
    <section>
      <header className="page-header"><div><h1>Exit plans</h1><p>Documented triggers, alternatives, transition, data return/deletion and evidence-based test status.</p></div></header>
      <DataTable rows={rows} caption="Exit plan register" exportName="tprm-exit-plan-register" columns={[
        { key: 'arrangement', label: 'Arrangement', render: (row) => data.arrangements.find((item) => item.id === row.arrangementId)?.name },
        { key: 'owner', label: 'Owner', render: (row) => data.actors.find((item) => item.id === row.ownerId)?.displayName },
        { key: 'strategy', label: 'Strategy', render: (row) => row.replacementStrategy },
        { key: 'alternatives', label: 'Alternatives', render: (row) => row.alternativeSupplierIds.map((id) => data.suppliers.find((item) => item.id === id)?.legalName ?? id).join(', ') || 'None' },
        { key: 'test', label: 'Test', render: (row) => `${row.testOutcome} · due ${row.testDue ?? '—'}` },
        { key: 'readiness', label: 'Readiness', render: (row) => `${row.readiness.status}${row.readiness.gaps.length ? `: ${row.readiness.gaps[0]}` : ''}` },
        { key: 'actions', label: 'Actions', render: (row) => <span className="button-row">{(['PASS','PARTIAL','FAIL'] as const).map((outcome) => <Button key={outcome} disabled={test.pending} onClick={() => void test.run({ id: row.id, outcome })}>{outcome}</Button>)}<Button variant="primary" disabled={approve.pending || Boolean(row.approvedBy)} onClick={() => void approve.run(row.id)}>Approve</Button></span> },
      ]} />
      {(test.error || approve.error) ? <p className="danger-notice">{test.error ?? approve.error}</p> : null}
    </section>
  );
}
