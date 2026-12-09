import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { assessScenario, aggregateRisk, exceedsAppetite } from '@/domain/risk';
import { RiskMatrix } from '@/components/dashboard';
import { Button, DataTable, Field, LoadingState, RiskBadge } from '@/components/ui';
import type { RiskScenario, Score } from '@/domain/types';

function score(value: string): Score | null {
  if (!value) return null;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= 5 ? parsed as Score : null;
}

export default function RiskPage(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const [arrangementId, setArrangementId] = useState('');
  const [title, setTitle] = useState('');
  const [likelihood, setLikelihood] = useState('3');
  const [impact, setImpact] = useState('4');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    scenarios: await ctx.repo.list(ctx, 'scenarios'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    functions: await ctx.repo.list(ctx, 'functions'),
    evidence: await ctx.repo.list(ctx, 'evidence'),
    policies: await ctx.repo.list(ctx, 'policies'),
  }), []);
  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const arrangement = data?.arrangements.find((item) => item.id === arrangementId);
    const record: RiskScenario = {
      id: crypto.randomUUID(), workspaceId: serviceContext.workspaceId, createdAt: serviceContext.now, updatedAt: serviceContext.now, revision: 0, archivedAt: null,
      arrangementId, title, cause: 'Operator-entered synthetic cause', consequence: 'Operator-entered business consequence', functionIds: arrangement?.functionIds ?? [],
      inherentLikelihood: score(likelihood), inherentImpact: score(impact), residualLikelihood: score(likelihood), residualImpact: score(impact), residualRationale: '', evidenceIds: [], ownerId: serviceContext.actorId, reviewedBy: null, reviewedAt: null,
    };
    await serviceContext.repo.create(serviceContext, 'scenarios', record, { expectedRevision: null, rationale: 'Create risk scenario' });
    setTitle('');
  });
  if (loading || !data) return <LoadingState label="Loading risks…" />;
  const policy = data.policies.find((item) => item.status === 'APPROVED' && !item.archivedAt) ?? null;
  const results = data.scenarios.map((scenario) => assessScenario(scenario, data.evidence, now.slice(0, 10)));
  const portfolio = policy ? aggregateRisk(results, policy) : null;
  return (
    <section>
      <header className="page-header"><div><h1>Risk scenarios</h1><p>Inherent and residual likelihood × impact. Residual risk is never auto-derived from questionnaire completion.</p></div>{portfolio ? <RiskBadge band={portfolio.band} /> : null}</header>
      <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void create.run(undefined); }}>
        <h2>Add scenario</h2>
        <div className="grid grid-4">
          <Field id="risk-arrangement" label="Arrangement"><select id="risk-arrangement" value={arrangementId} onChange={(event) => setArrangementId(event.target.value)} required><option value="">Select</option>{data.arrangements.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field id="risk-title" label="Title"><input id="risk-title" value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
          <Field id="risk-likelihood" label="Likelihood 1–5"><input id="risk-likelihood" type="number" min="1" max="5" value={likelihood} onChange={(event) => setLikelihood(event.target.value)} /></Field>
          <Field id="risk-impact" label="Impact 1–5"><input id="risk-impact" type="number" min="1" max="5" value={impact} onChange={(event) => setImpact(event.target.value)} /></Field>
        </div>
        <Button type="submit" variant="primary" disabled={create.pending}>Create scenario</Button>{create.error ? <p className="danger-notice">{create.error}</p> : null}
      </form>
      <div className="grid grid-2"><section className="card"><h2>Inherent</h2><RiskMatrix scenarios={data.scenarios} mode="INHERENT" onSelect={() => undefined} /></section><section className="card"><h2>Residual</h2><RiskMatrix scenarios={data.scenarios} mode="RESIDUAL" onSelect={() => undefined} /></section></div>
      <DataTable rows={data.scenarios} caption="Risk scenario register" exportName="tprm-risk-scenario-register" columns={[
        { key: 'title', label: 'Scenario', render: (row) => row.title, sortValue: (row) => row.title },
        { key: 'arrangement', label: 'Arrangement', render: (row) => data.arrangements.find((item) => item.id === row.arrangementId)?.name },
        { key: 'inherent', label: 'Inherent', render: (row) => <RiskBadge band={assessScenario(row, data.evidence, now.slice(0, 10)).inherentBand} /> },
        { key: 'residual', label: 'Residual', render: (row) => <RiskBadge band={assessScenario(row, data.evidence, now.slice(0, 10)).residualBand} /> },
        { key: 'appetite', label: 'Appetite', render: (row) => policy ? exceedsAppetite(assessScenario(row, data.evidence, now.slice(0, 10)).residualScore, policy) : 'UNKNOWN' },
        { key: 'issues', label: 'Issues', render: (row) => assessScenario(row, data.evidence, now.slice(0, 10)).issues.join('; ') || 'None' },
      ]} />
    </section>
  );
}
