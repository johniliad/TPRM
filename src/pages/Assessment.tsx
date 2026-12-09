import { useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { approveNotApplicable, reviewAssessment, saveResponse, submitAssessment } from '@/application/assessments';
import { evaluateResponse, summarizeControls } from '@/domain/evidence';
import type { Answer, Control, ControlResponse, Evidence } from '@/domain/types';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';

function ResponseEditor(props: { ctxReady: boolean; control: Control; response: ControlResponse | undefined; evidence: Evidence[]; onSave: (input: { answer: Answer; explanation: string; evidenceIds: string[]; naRationale: string | null }) => Promise<void>; error: string | null; pending: boolean }): JSX.Element {
  const [answer, setAnswer] = useState<Answer>(props.response?.answer ?? 'UNKNOWN');
  const [explanation, setExplanation] = useState(props.response?.explanation ?? '');
  const [evidenceId, setEvidenceId] = useState(props.response?.evidenceIds[0] ?? '');
  return (
    <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void props.onSave({ answer, explanation, evidenceIds: evidenceId ? [evidenceId] : [], naRationale: answer === 'NA' ? explanation || 'Documented not-applicable rationale' : null }); }}>
      <h3>{props.control.code}: {props.control.domain}</h3>
      <p>{props.control.question}</p>
      <p className="muted">Evidence expected: {props.control.evidenceHint}</p>
      <div className="grid grid-3">
        <Field id={`answer-${props.control.id}`} label="Answer"><select id={`answer-${props.control.id}`} value={answer} onChange={(event) => setAnswer(event.target.value as Answer)}>{['MET','PARTIAL','NOT_MET','UNKNOWN','NA'].map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
        <Field id={`evidence-${props.control.id}`} label="Evidence"><select id={`evidence-${props.control.id}`} value={evidenceId} onChange={(event) => setEvidenceId(event.target.value)}><option value="">None</option>{props.evidence.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></Field>
        <Field id={`explanation-${props.control.id}`} label="Explanation / NA rationale"><textarea id={`explanation-${props.control.id}`} value={explanation} onChange={(event) => setExplanation(event.target.value)} required={answer !== 'UNKNOWN'} /></Field>
      </div>
      <Button type="submit" variant="primary" disabled={!props.ctxReady || props.pending}>Save response</Button>
      {props.error ? <p className="danger-notice">{props.error}</p> : null}
    </form>
  );
}

export default function AssessmentPage(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const { serviceContext } = useWorkspace();
  const [domain, setDomain] = useState('');
  const [status, setStatus] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    assessment: id ? await ctx.repo.get(ctx, 'assessments', id) : null,
    controls: await ctx.repo.list(ctx, 'controls'),
    responses: await ctx.repo.list(ctx, 'responses'),
    evidence: await ctx.repo.list(ctx, 'evidence'),
    policies: await ctx.repo.list(ctx, 'policies'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
  }), [id]);
  const save = useMutation<{ controlId: string; answer: Answer; explanation: string; evidenceIds: string[]; naRationale: string | null }, undefined>(async (input) => {
    if (!serviceContext || !data?.assessment) return;
    const existing = data.responses.find((item) => item.assessmentId === data.assessment?.id && item.controlId === input.controlId);
    await saveResponse(serviceContext, data.assessment.id, input.controlId, { answer: input.answer, explanation: input.explanation, evidenceIds: input.evidenceIds, naRationale: input.naRationale }, existing?.revision ?? null);
  });
  const submit = useMutation<undefined, undefined>(async () => { if (serviceContext && data?.assessment) await submitAssessment(serviceContext, data.assessment.id); });
  const review = useMutation<undefined, undefined>(async () => { if (serviceContext && data?.assessment) await reviewAssessment(serviceContext, data.assessment.id, 'Independent review completed in the synthetic workspace'); });
  const approveNa = useMutation<ControlResponse, undefined>(async (response) => { if (serviceContext) await approveNotApplicable(serviceContext, response.id, response.naRationale ?? 'Approved not applicable in synthetic workspace'); });
  if (loading || !data?.assessment) return <LoadingState label="Loading assessment…" />;
  const assessment = data.assessment;
  const arrangement = data.arrangements.find((item) => item.id === assessment.arrangementId);
  const policy = data.policies.find((item) => item.id === assessment.policyVersionId);
  const controls = data.controls.filter((control) => assessment.controlIds.includes(control.id));
  const responses = data.responses.filter((response) => response.assessmentId === assessment.id);
  const results = controls.map((control) => evaluateResponse(control, responses.find((response) => response.controlId === control.id), data.evidence, new Date().toISOString().slice(0, 10), policy?.mandatoryEvidenceLevel ?? 'DOCUMENTED'));
  const summary = summarizeControls(results);
  const filtered = controls.filter((control, index) => (!domain || control.domain === domain) && (!status || results[index]?.status === status));
  const selected = controls.find((control) => control.id === selectedId) ?? filtered[0] ?? controls[0];
  return (
    <section>
      <header className="page-header"><div><h1>Assessment</h1><p>{arrangement?.name} · {assessment.state} · template {assessment.templateVersion}</p></div><Button onClick={() => navigate(-1)}>Back</Button></header>
      <div className="kpi-grid">
        <div className="kpi-card"><span className="kpi-label">Met</span><strong>{summary.met}</strong><span className="kpi-detail">Controls with adequate evidence</span></div>
        <div className="kpi-card"><span className="kpi-label">Partial / failed</span><strong>{summary.partial + summary.failed}</strong><span className="kpi-detail">Findings retained</span></div>
        <div className="kpi-card"><span className="kpi-label">Unknown</span><strong>{summary.unknown}</strong><span className="kpi-detail">Missing or inadequate evidence</span></div>
        <div className="kpi-card"><span className="kpi-label">Coverage</span><strong>{summary.coverage === null ? 'N/A' : `${Math.round(summary.coverage * 100)}%`}</strong><span className="kpi-detail">Coverage is not compliance</span></div>
      </div>
      <div className="button-row">
        <Button variant="primary" disabled={assessment.state !== 'DRAFT' || submit.pending} onClick={() => void submit.run(undefined)}>Submit for review</Button>
        <Button variant="primary" disabled={assessment.state !== 'SUBMITTED' || review.pending} onClick={() => void review.run(undefined)}>Mark reviewed</Button>
      </div>
      {submit.error || review.error ? <p className="danger-notice">{submit.error ?? review.error}</p> : null}
      <div className="filters">
        <Field id="domain-filter" label="Domain"><select id="domain-filter" value={domain} onChange={(event) => setDomain(event.target.value)}><option value="">All</option>{[...new Set(controls.map((control) => control.domain))].map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
        <Field id="status-filter" label="Status"><select id="status-filter" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All</option>{['MET','PARTIAL','NOT_MET','UNKNOWN','NA'].map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
      </div>
      <DataTable
        rows={filtered}
        caption="Assessment controls" exportName="tprm-assessment-controls"
        onSelect={(row) => setSelectedId(row.id)}
        columns={[
          { key: 'code', label: 'Control', render: (control) => control.code, sortValue: (control) => control.code },
          { key: 'domain', label: 'Domain', render: (control) => control.domain, sortValue: (control) => control.domain },
          { key: 'question', label: 'Question', render: (control) => control.question },
          { key: 'locators', label: 'Source', render: (control) => control.locators.join(', ') },
          { key: 'status', label: 'Status', render: (control) => <span className="status-badge">{results.find((item) => item.controlId === control.id)?.status}</span> },
        ]}
      />
      {selected ? <ResponseEditor key={selected.id} ctxReady={serviceContext !== null} control={selected} response={responses.find((item) => item.controlId === selected.id)} evidence={data.evidence} pending={save.pending} error={save.error} onSave={async (input) => { await save.run({ controlId: selected.id, ...input }); }} /> : null}
      {responses.filter((item) => item.answer === 'NA').map((response) => <Button key={response.id} disabled={approveNa.pending || Boolean(response.naApprovedBy)} onClick={() => void approveNa.run(response)}>Approve NA {data.controls.find((control) => control.id === response.controlId)?.code}</Button>)}
    </section>
  );
}
