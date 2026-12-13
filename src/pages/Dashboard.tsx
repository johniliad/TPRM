import type { JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { aggregateRisk, assessScenario } from '@/domain/risk';
import { concentrationReport } from '@/domain/dependencies';
import { deriveTasks } from '@/application/monitoring';
import { KpiCard, RiskMatrix, ConcentrationChart } from '@/components/dashboard';
import { assessDataQuality, collectDeadlines, DataQualityCard, DeadlineRadar, entityRollup, EntityRollupCard } from '@/components/insights';
import { DataTable, EmptyState, LoadingState } from '@/components/ui';

import { KpiTrendCard } from '@/components/governance';
import { AttentionQueue } from '@/components/AttentionQueue';
export default function Dashboard(): JSX.Element {
  const navigate = useNavigate();
  const { now } = useWorkspace();
  const { data, loading } = useWorkspaceQuery(async (ctx) => {
    const [arrangements, functions, scenarios, evidence, policies, suppliers, dependencies, findings, tasks, decisions, reviews, scopeDecisions, exitPlans, entities] = await Promise.all([
      ctx.repo.list(ctx, 'arrangements'), ctx.repo.list(ctx, 'functions'), ctx.repo.list(ctx, 'scenarios'), ctx.repo.list(ctx, 'evidence'), ctx.repo.list(ctx, 'policies'), ctx.repo.list(ctx, 'suppliers'), ctx.repo.list(ctx, 'dependencies'), ctx.repo.list(ctx, 'findings'), deriveTasks(ctx, ctx.now.slice(0, 10)), ctx.repo.list(ctx, 'decisions'), ctx.repo.list(ctx, 'reviews'), ctx.repo.list(ctx, 'scopeDecisions'), ctx.repo.list(ctx, 'exitPlans'), ctx.repo.list(ctx, 'entities'),
    ]);
    const policy = policies.find((item) => item.status === 'APPROVED' && !item.archivedAt) ?? null;
    const results = scenarios.map((scenario) => assessScenario(scenario, evidence, ctx.now.slice(0, 10)));
    const asOf = ctx.now.slice(0, 10);
    return {
      arrangements,
      functions,
      scenarios,
      findings,
      tasks,
      portfolio: policy ? aggregateRisk(results, policy) : null,
      concentration: concentrationReport(arrangements, suppliers, functions, dependencies),
      evidence,
      deadlines: collectDeadlines({ asOf, evidence, decisions, arrangements, reviews }),
      entities,
      quality: assessDataQuality({ functions, arrangements, scenarios, scopeDecisions, suppliers, evidence, exitPlans, asOf }),
    };
  }, [now]);

  if (loading || !data) return <LoadingState label="Loading dashboard…" />;
  const active = data.arrangements.filter((item) => item.stage === 'ACTIVE');
  const highRiskIds = new Set(data.scenarios.filter((scenario) => {
    const result = assessScenario(scenario, data.evidence, now.slice(0, 10));
    return result.residualBand === 'HIGH' || result.residualBand === 'CRITICAL';
  }).map((scenario) => scenario.arrangementId));
  const overdue = data.findings.filter((item) => item.dueDate < now.slice(0, 10) && item.state !== 'CLOSED' && item.state !== 'ACCEPTED');
  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Executive dashboard</h1>
          <p>What needs your attention now, how the portfolio stands, and where information is still missing.</p>
        </div>
      </header>
      <AttentionQueue deadlines={data.deadlines} tasks={data.tasks} quality={data.quality} overdueFindings={overdue.length} asOf={now.slice(0, 10)} onOpen={(path) => navigate(path)} />
      <div className="kpi-grid">
        <KpiCard label="Active arrangements" value={active.length} detail={`${data.arrangements.length} total arrangements`} onClick={() => navigate('/app/arrangements')} />
        <KpiCard label="High / critical risk" value={highRiskIds.size} detail={data.portfolio ? `${data.portfolio.aboveAppetiteCount} above appetite` : 'No approved policy'} onClick={() => navigate('/app/risks')} />
        <KpiCard label="Unknown risk" value={data.portfolio?.unknownCount ?? 0} detail="Unresolved scenario inputs" onClick={() => navigate('/app/risks')} />
        <KpiCard label="Overdue actions" value={overdue.length} detail={`${data.tasks.length} deterministic work items`} onClick={() => navigate('/app/findings')} />
      </div>
      <div className="grid grid-2">
        <section className="card">
          <h2>Residual risk matrix</h2>
          <RiskMatrix scenarios={data.scenarios} mode="RESIDUAL" onSelect={() => navigate('/app/risks')} />
        </section>
        <ConcentrationChart rows={data.concentration} onSelect={(id) => navigate(`/app/suppliers/${id}`)} />
      </div>
      <div className="grid grid-2" style={{ marginTop: '1.5rem' }}>
        <DeadlineRadar items={data.deadlines} onOpen={(path) => navigate(path)} />
        <DataQualityCard rows={data.quality} onOpen={(path) => navigate(path)} />
      </div>
      <div style={{ marginTop: '1.5rem' }}>
        <EntityRollupCard rows={entityRollup({
          entities: data.entities,
          arrangements: data.arrangements,
          highRiskArrangementIds: highRiskIds,
          overdueFindingArrangementIds: new Set(overdue.map((finding) => finding.arrangementId)),
        })} />
      </div>
      <section className="card" style={{ marginTop: '1.5rem' }}>
        <h2>Due work</h2>
        {data.tasks.length === 0 ? <EmptyState title="No deterministic tasks" description="Use monitoring refresh to derive current governance work." /> : (
          <DataTable
            rows={data.tasks.slice(0, 10)}
            caption="Current deterministic monitoring tasks" exportName="tprm-current-deterministic-monitoring-tasks"
            columns={[
              { key: 'title', label: 'Task', render: (task) => task.title, sortValue: (task) => task.title },
              { key: 'owner', label: 'Owner', render: (task) => task.ownerId.slice(-6), sortValue: (task) => task.ownerId },
              { key: 'due', label: 'Due', render: (task) => task.dueDate ?? 'Missing', sortValue: (task) => task.dueDate },
              { key: 'state', label: 'State', render: (task) => <span className="status-badge">{task.state}</span>, sortValue: (task) => task.state },
            ]}
          />
        )}
      </section>
          <KpiTrendCard />
    </section>
  );
}
