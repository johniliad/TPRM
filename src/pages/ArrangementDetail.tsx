import type { JSX } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { getGateContext, transitionArrangement } from '@/application/arrangements';
import { createAssessment } from '@/application/assessments';
import { allowedTransitions, checkTransition } from '@/domain/lifecycle';
import { controlApplicability } from '@/domain/applicability';
import type { LifecycleStage } from '@/domain/types';
import { Button, DataTable, LoadingState, RiskBadge } from '@/components/ui';
import { RecordActivity } from '@/components/activity';
import { InherentRiskPanel } from '@/components/InherentRiskPanel';
import { ArrangementFactsEditor } from '@/components/ArrangementFactsEditor';
import { RationalePrompt } from '@/components/RationalePrompt';
import { STAGE_LABELS, TRANSITION_VERBS, labelFor } from '@/components/labels';
import { ArrangementTaskList } from '@/components/ArrangementTaskList';
import { QuestionnairePanel } from '@/components/QuestionnairePanel';
import { ExceptionsPanel, ObligationsPanel } from '@/components/governance';

const STAGES: LifecycleStage[] = ['DRAFT', 'CLASSIFY', 'DUE_DILIGENCE', 'REVIEW', 'APPROVAL', 'CONTRACTING', 'ACTIVE', 'SUSPENDED', 'EXITING', 'CLOSED'];
const TABS = ['overview', 'assessment', 'risk', 'contracts', 'dependencies', 'monitoring', 'incidents', 'audit'] as const;

export default function ArrangementDetail(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const { serviceContext, actors } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: (typeof TABS)[number] = TABS.includes(tabParam as (typeof TABS)[number]) ? tabParam as (typeof TABS)[number] : 'overview';
  const setTab = (next: (typeof TABS)[number]) => setSearchParams((prev) => { const copy = new URLSearchParams(prev); copy.set('tab', next); return copy; }, { replace: true });
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    gate: id ? await getGateContext(ctx, id) : null,
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    entities: await ctx.repo.list(ctx, 'entities'),
    functions: await ctx.repo.list(ctx, 'functions'),
    assessments: await ctx.repo.list(ctx, 'assessments'),
    scenarios: await ctx.repo.list(ctx, 'scenarios'),
    contracts: await ctx.repo.list(ctx, 'contracts'),
    dependencies: await ctx.repo.list(ctx, 'dependencies'),
    reviews: await ctx.repo.list(ctx, 'reviews'),
    changes: await ctx.repo.list(ctx, 'changes'),
    incidents: await ctx.repo.list(ctx, 'incidents'),
    audit: await ctx.repo.list(ctx, 'auditEvents'),
    controls: await ctx.repo.list(ctx, 'controls'),
    scopes: await ctx.repo.list(ctx, 'scopeDecisions'),
    policies: await ctx.repo.list(ctx, 'policies'),
  }), [id]);
  const transition = useMutation<{ target: LifecycleStage; rationale: string }, undefined>(async ({ target, rationale }) => {
    if (!serviceContext || !data?.gate) return;
    await transitionArrangement(serviceContext, data.gate.arrangement.id, target, data.gate.arrangement.revision, rationale);
  });
  const assess = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !data?.gate) return;
    const assessment = await createAssessment(serviceContext, data.gate.arrangement.id);
    navigate(`/app/assessments/${assessment.id}`);
  });
  if (loading || !data?.gate) return <LoadingState label="Loading arrangement…" />;
  const { gate } = data;
  const supplier = data.suppliers.find((item) => item.id === gate.arrangement.supplierId);
  const currentIndex = STAGES.indexOf(gate.arrangement.stage);
  const relatedAssessments = data.assessments.filter((item) => item.arrangementId === gate.arrangement.id && !item.archivedAt);
  return (
    <section>
      <header className="page-header">
        <div><h1>{gate.arrangement.name}</h1><p>{supplier?.legalName} · {gate.arrangement.serviceKind} · criticality {gate.criticality}</p></div>
        <Button onClick={() => navigate('/app/arrangements')}>Back</Button>
      </header>
      <ol className="timeline" aria-label="Lifecycle">
        {STAGES.map((stage, index) => <li key={stage} className={index < currentIndex ? 'done' : index === currentIndex ? 'current' : ''}><span>{labelFor(STAGE_LABELS, stage)}</span></li>)}
      </ol>
      <section className="card" style={{ marginTop: '1rem' }}>
        <h2>Moving forward</h2>
        <div className="button-row">
          {allowedTransitions(gate.arrangement.stage).map((target) => {
            const result = checkTransition(target, gate);
            return <RationalePrompt key={target} actionLabel={labelFor(TRANSITION_VERBS, target)} variant={result.allowed ? 'primary' : 'secondary'} disabled={!result.allowed || transition.pending} pending={transition.pending} promptLabel={`Why is the arrangement moving to ${labelFor(STAGE_LABELS, target)}? (recorded in the audit chain)`} placeholder="e.g. Due diligence completed - supplier responses verified, moving forward" onConfirm={(rationale) => void transition.run({ target, rationale })} />;
          })}
        </div>
        {allowedTransitions(gate.arrangement.stage).map((target) => {
          const result = checkTransition(target, gate);
          return result.blockers.length > 0 ? <p key={target} className="warning"><strong>{labelFor(TRANSITION_VERBS, target)}:</strong> {result.blockers.join('; ')}</p> : null;
        })}
        {transition.error ? <p className="danger-notice">{transition.error}</p> : null}
      </section>
      <div className="tabs" role="tablist" aria-label="Arrangement sections">
        {TABS.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)}>{item}</button>)}
      </div>
      {tab === 'overview' ? (
        <div>
        <ArrangementTaskList gate={gate} functions={data.functions} assessmentCount={relatedAssessments.length} reviewedAssessment={relatedAssessments.some((item) => item.state === 'REVIEWED')} onOpenTab={(target) => setTab(target as (typeof TABS)[number])} />
        <div className="grid grid-2">
          <section className="card"><h2>Record</h2><dl className="detail-list"><dt>Reference</dt><dd>{gate.arrangement.reference}</dd><dt>Entity</dt><dd>{data.entities.find((item) => item.id === gate.arrangement.entityId)?.name}</dd><dt>Owner</dt><dd>{actors.find((item) => item.id === gate.arrangement.ownerId)?.displayName ?? gate.arrangement.ownerId}</dd><dt>Countries</dt><dd>{[...gate.arrangement.deliveryCountries, ...gate.arrangement.processingCountries, ...gate.arrangement.storageCountries].join(', ')}</dd><dt>Substitutability</dt><dd>{gate.arrangement.substitutability}</dd><dt>Access level</dt><dd>{gate.arrangement.accessLevel}</dd></dl><ArrangementFactsEditor arrangement={gate.arrangement} functions={data.functions} /></section>
          <section className="card"><h2>Gate status</h2><p><RiskBadge band={gate.controlBlockers.length > 0 || gate.riskBlockers.length > 0 ? 'HIGH' : 'LOW'} /></p><p>{gate.controlBlockers.length} control blockers; {gate.riskBlockers.length} risk issues.</p><ul>{[...gate.controlBlockers, ...gate.riskBlockers].map((item) => <li key={item}>{item}</li>)}</ul></section>
          <InherentRiskPanel arrangement={gate.arrangement} functions={data.functions} policy={data.policies.filter((item) => item.status === 'APPROVED' && !item.archivedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null} />
        </div>
        </div>
      ) : null}
      {tab === 'assessment' ? (
        <section className="card"><h2>Assessments</h2>{(() => {
          const linkedFunctions = data.functions.filter((item) => gate.arrangement.functionIds.includes(item.id));
          const preview = data.controls.filter((item) => !item.archivedAt).map((control) => ({ control, applicability: controlApplicability(control, gate.arrangement, linkedFunctions, data.scopes) }));
          const applicable = preview.filter((item) => item.applicability === 'APPLICABLE');
          const reviewRequired = preview.filter((item) => item.applicability === 'REVIEW_REQUIRED');
          const excluded = preview.filter((item) => item.applicability === 'NOT_APPLICABLE');
          const byFramework = new Map<string, number>();
          for (const item of [...applicable, ...reviewRequired]) byFramework.set(item.control.framework, (byFramework.get(item.control.framework) ?? 0) + 1);
          return (
            <div className="template-preview">
              <h3>Template preview — what a new assessment will contain</h3>
              <p>
                <strong>{applicable.length}</strong> applicable controls, <strong>{reviewRequired.length}</strong> requiring scope review, <strong>{excluded.length}</strong> excluded.
                {' '}Framework coverage: {[...byFramework.entries()].map(([framework, count]) => `${framework}: ${count}`).join(' · ') || 'none'}.
              </p>
              {applicable.length + reviewRequired.length === 0 ? <p className="danger-notice">No controls are applicable — assessment creation will fail until scope decisions are resolved. Resolve framework applicability in Regulatory scope first.</p> : null}
              {reviewRequired.length > 0 ? (
                <details>
                  <summary>{reviewRequired.length} control(s) land in REVIEW_REQUIRED — they will be included but flag data-quality gaps</summary>
                  <table className="simulation-detail"><thead><tr><th>Control</th><th>Framework</th><th>Question</th></tr></thead><tbody>
                    {reviewRequired.map((item) => <tr key={item.control.id}><td>{item.control.code}</td><td>{item.control.framework}</td><td>{item.control.question}</td></tr>)}
                  </tbody></table>
                </details>
              ) : null}
              <details>
                <summary>All {applicable.length} applicable controls</summary>
                <table className="simulation-detail"><thead><tr><th>Control</th><th>Framework</th><th>Domain</th><th>Question</th></tr></thead><tbody>
                  {applicable.map((item) => <tr key={item.control.id}><td>{item.control.code}</td><td>{item.control.framework}</td><td>{item.control.domain}</td><td>{item.control.question}</td></tr>)}
                </tbody></table>
              </details>
            </div>
          );
        })()}<Button variant="primary" onClick={() => void assess.run(undefined)} disabled={assess.pending}>Create assessment</Button>{assess.error ? <p className="danger-notice">{assess.error}</p> : null}<ul>{relatedAssessments.map((item) => <li key={item.id}><Link to={`/app/assessments/${item.id}`}>{item.state} · {item.templateVersion}</Link></li>)}</ul></section>
      ) : null}
      {tab === 'assessment' ? <QuestionnairePanel arrangementId={gate.arrangement.id} assessments={relatedAssessments} /> : null}
      {tab === 'risk' ? <DataTable rows={data.scenarios.filter((item) => item.arrangementId === gate.arrangement.id)} caption="Risk scenarios" exportName="tprm-risk-scenarios" columns={[{ key: 'title', label: 'Scenario', render: (row) => row.title }, { key: 'cause', label: 'Cause', render: (row) => row.cause }, { key: 'consequence', label: 'Consequence', render: (row) => row.consequence }]} /> : null}
      {tab === 'risk' ? <ExceptionsPanel arrangement={gate.arrangement} findings={data.gate.findings} /> : null}
      {tab === 'contracts' ? <ObligationsPanel arrangement={gate.arrangement} /> : null}
      {tab === 'contracts' ? <DataTable rows={data.contracts.filter((item) => item.arrangementId === gate.arrangement.id)} caption="Contracts" exportName="tprm-contracts" columns={[{ key: 'title', label: 'Title', render: (row) => row.title }, { key: 'state', label: 'State', render: (row) => row.state }, { key: 'signed', label: 'Signed', render: (row) => row.signedOn ?? '—' }]} /> : null}
      {tab === 'dependencies' ? <DataTable rows={data.dependencies.filter((item) => item.arrangementId === gate.arrangement.id)} caption="Dependencies" exportName="tprm-dependencies" columns={[{ key: 'service', label: 'Service', render: (row) => row.serviceDescription }, { key: 'to', label: 'To supplier', render: (row) => data.suppliers.find((supplierItem) => supplierItem.id === row.toSupplierId)?.legalName }, { key: 'material', label: 'Material', render: (row) => row.material }]} /> : null}
      {tab === 'monitoring' ? <section className="card" style={{ marginTop: '1rem' }}><h2>Exit plan</h2>{gate.exitPlan ? <p>{gate.exitPlan.replacementStrategy} · test outcome: {gate.exitPlan.testOutcome}</p> : <p>No exit plan recorded{gate.criticality === 'CRITICAL_IMPORTANT' ? ' - required for critical or important arrangements' : ''}.</p>}</section> : null}
      {tab === 'monitoring' ? <DataTable rows={[...data.reviews.filter((item) => item.arrangementId === gate.arrangement.id).map((item) => ({ id: item.id, title: `${item.kind} review`, due: item.dueDate, state: item.completedAt ? 'DONE' : 'OPEN' })), ...data.changes.filter((item) => item.arrangementId === gate.arrangement.id).map((item) => ({ id: item.id, title: `Material change: ${item.type}`, due: item.proposedEffectiveAt?.slice(0, 10) ?? null, state: item.outcome }))]} caption="Monitoring records" exportName="tprm-monitoring-records" columns={[{ key: 'title', label: 'Item', render: (row) => row.title }, { key: 'due', label: 'Due', render: (row) => row.due ?? '—' }, { key: 'state', label: 'State', render: (row) => row.state }]} /> : null}
      {tab === 'incidents' ? <DataTable rows={data.incidents.filter((item) => item.arrangementIds.includes(gate.arrangement.id))} caption="Incidents" exportName="tprm-incidents" columns={[{ key: 'title', label: 'Incident', render: (row) => row.title }, { key: 'state', label: 'State', render: (row) => row.state }, { key: 'detected', label: 'Detected', render: (row) => row.detectedAt }]} /> : null}
      
      {tab === 'audit' ? <RecordActivity events={data.audit} actors={actors} entityId={gate.arrangement.id} entityName={gate.arrangement.name} /> : null}
    </section>
  );
}
