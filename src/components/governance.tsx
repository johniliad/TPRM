import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { createRiskException, revokeRiskException, createObligation, setObligationState, captureKpiIfDue } from '@/application/governance';
import type { Arrangement, Finding, KpiSnapshot, Obligation, RiskException } from '@/domain/types';
import { Button, DataTable, Field } from './ui';

/** Risk acceptance exceptions: approver, rationale, mandatory expiry. */
export function ExceptionsPanel({ arrangement, findings }: { arrangement: Arrangement; findings: readonly Finding[] }): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [rows, setRows] = useState<readonly RiskException[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [show, setShow] = useState(false);
  const [title, setTitle] = useState('');
  const [rationale, setRationale] = useState('');
  const [compensating, setCompensating] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [findingId, setFindingId] = useState('');

  const refresh = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const all = await serviceContext.repo.list(serviceContext, 'riskExceptions');
    setRows(all.filter((item) => item.arrangementId === arrangement.id && !item.archivedAt));
    setLoaded(true);
  });
  if (!loaded && !refresh.pending) void refresh.run(undefined);

  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    await createRiskException(serviceContext, { arrangementId: arrangement.id, findingId: findingId || null, scenarioId: null, title, rationale, compensatingControls: compensating, expiresOn });
    setTitle(''); setRationale(''); setCompensating(''); setExpiresOn(''); setShow(false);
    await refresh.run(undefined);
  });
  const revoke = useMutation<string, undefined>(async (id) => {
    if (!serviceContext) return;
    await revokeRiskException(serviceContext, id, 'Operator revoked the risk acceptance');
    await refresh.run(undefined);
  });

  return (
    <section className="card" style={{ marginTop: '1rem' }}>
      <h2>Risk acceptance exceptions</h2>
      <p>Formal acceptance of a identified risk: approver, rationale, compensating controls and a mandatory expiry. Expired acceptances automatically demand re-decision through monitoring tasks - acceptance is never perpetual.</p>
      {!show ? <Button variant="primary" onClick={() => setShow(true)}>Record exception</Button> : (
        <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void create.run(undefined); }}>
          <div className="grid grid-2">
            <Field id="exc-title" label="Title"><input id="exc-title" value={title} onChange={(e) => setTitle(e.target.value)} required /></Field>
            <Field id="exc-expiry" label="Expires on (mandatory)"><input id="exc-expiry" type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} required /></Field>
            <Field id="exc-finding" label="Linked finding"><select id="exc-finding" value={findingId} onChange={(e) => setFindingId(e.target.value)}><option value="">None - arrangement level</option>{findings.filter((f) => !f.archivedAt && f.state !== 'CLOSED').map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}</select></Field>
            <Field id="exc-comp" label="Compensating controls"><input id="exc-comp" value={compensating} onChange={(e) => setCompensating(e.target.value)} /></Field>
          </div>
          <Field id="exc-rationale" label="Rationale (required)"><textarea id="exc-rationale" value={rationale} onChange={(e) => setRationale(e.target.value)} required /></Field>
          <div className="button-row"><Button type="submit" variant="primary" disabled={create.pending}>Record acceptance</Button><Button type="button" onClick={() => setShow(false)}>Cancel</Button></div>
          {create.error ? <p className="danger-notice">{create.error}</p> : null}
        </form>
      )}
      <DataTable rows={rows} caption="Risk exceptions" exportName="tprm-risk-exceptions" columns={[
        { key: 'title', label: 'Title', render: (row) => row.title },
        { key: 'state', label: 'State', render: (row) => row.state, sortValue: (row) => row.state },
        { key: 'expires', label: 'Expires', render: (row) => row.expiresOn, sortValue: (row) => row.expiresOn },
        { key: 'rationale', label: 'Rationale', render: (row) => row.rationale },
        { key: 'actions', label: '', render: (row) => row.state === 'ACTIVE' ? <Button disabled={revoke.pending} onClick={() => void revoke.run(row.id)}>Revoke</Button> : null },
      ]} />
    </section>
  );
}

/** Contract obligations register: notice deadlines, audit rights, key commitments. */
export function ObligationsPanel({ arrangement }: { arrangement: Arrangement }): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [rows, setRows] = useState<readonly Obligation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [show, setShow] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<Obligation['kind']>('NOTICE_DEADLINE');
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');

  const refresh = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const all = await serviceContext.repo.list(serviceContext, 'obligations');
    setRows(all.filter((item) => item.arrangementId === arrangement.id && !item.archivedAt));
    setLoaded(true);
  });
  if (!loaded && !refresh.pending) void refresh.run(undefined);

  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    await createObligation(serviceContext, { arrangementId: arrangement.id, contractId: null, kind, title, description, dueDate: dueDate || null, ownerId: serviceContext.actorId });
    setTitle(''); setDescription(''); setDueDate(''); setShow(false);
    await refresh.run(undefined);
  });
  const transition = useMutation<{ id: string; state: Obligation['state'] }, undefined>(async ({ id, state }) => {
    if (!serviceContext) return;
    await setObligationState(serviceContext, id, state, `Operator marked obligation ${state.toLowerCase()}`);
    await refresh.run(undefined);
  });

  return (
    <section className="card" style={{ marginTop: '1rem' }}>
      <h2>Contract obligations</h2>
      <p>Operational commitments with owners and deadlines: notice periods, audit rights, data location commitments, exit assistance, subcontracting consent. Fulfilling an obligation requires evidence; deadlines feed the monitoring radar.</p>
      {!show ? <Button variant="primary" onClick={() => setShow(true)}>Register obligation</Button> : (
        <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void create.run(undefined); }}>
          <div className="grid grid-2">
            <Field id="obl-title" label="Title"><input id="obl-title" value={title} onChange={(e) => setTitle(e.target.value)} required /></Field>
            <Field id="obl-kind" label="Kind"><select id="obl-kind" value={kind} onChange={(e) => setKind(e.target.value as Obligation['kind'])}>{['NOTICE_DEADLINE', 'AUDIT_RIGHT', 'DATA_LOCATION', 'EXIT_ASSISTANCE', 'SUBCONTRACTING_CONSENT', 'TERMINATION', 'OTHER'].map((k) => <option key={k} value={k}>{k.replace(/_/g, ' ')}</option>)}</select></Field>
            <Field id="obl-due" label="Due date"><input id="obl-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          </div>
          <Field id="obl-desc" label="Description"><textarea id="obl-desc" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          <div className="button-row"><Button type="submit" variant="primary" disabled={create.pending}>Register</Button><Button type="button" onClick={() => setShow(false)}>Cancel</Button></div>
          {create.error ? <p className="danger-notice">{create.error}</p> : null}
        </form>
      )}
      <DataTable rows={rows} caption="Obligations" exportName="tprm-obligations" columns={[
        { key: 'title', label: 'Obligation', render: (row) => row.title },
        { key: 'kind', label: 'Kind', render: (row) => row.kind.replace(/_/g, ' '), sortValue: (row) => row.kind },
        { key: 'due', label: 'Due', render: (row) => row.dueDate ?? '—', sortValue: (row) => row.dueDate },
        { key: 'state', label: 'State', render: (row) => row.state, sortValue: (row) => row.state },
        { key: 'actions', label: '', render: (row) => row.state === 'OPEN' ? (
          <span className="button-row">
            <Button disabled={transition.pending} onClick={() => void transition.run({ id: row.id, state: 'FULFILLED' })}>Fulfil</Button>
            <Button disabled={transition.pending} onClick={() => void transition.run({ id: row.id, state: 'WAIVED' })}>Waive</Button>
          </span>
        ) : null },
      ]} />
    </section>
  );
}

/** KPI trend card: periodic snapshots with capture-on-visit when due. */
export function KpiTrendCard(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [snapshots, setSnapshots] = useState<readonly KpiSnapshot[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    await captureKpiIfDue(serviceContext, 7);
    const all = await serviceContext.repo.list(serviceContext, 'kpiSnapshots');
    setSnapshots(all.filter((item) => !item.archivedAt).sort((a, b) => b.capturedAt.localeCompare(a.capturedAt)).slice(0, 12));
    setLoaded(true);
  });
  if (!loaded && !refresh.pending) void refresh.run(undefined);

  if (!loaded) return <section className="card"><h2>KPI trends</h2><p className="muted">Capturing…</p></section>;
  if (snapshots.length === 0) return <section className="card"><h2>KPI trends</h2><p className="muted">Snapshots capture automatically at most weekly when this dashboard is opened.</p></section>;
  const latest = snapshots[0] as KpiSnapshot;
  const previous: KpiSnapshot | null = snapshots.length > 1 ? (snapshots[1] as KpiSnapshot) : null;
  const delta = (key: keyof KpiSnapshot['metrics']): string => {
    if (!previous) return '';
    const diff = latest.metrics[key] - previous.metrics[key];
    return diff === 0 ? ' (=)' : diff > 0 ? ` (+${diff})` : ` (${diff})`;
  };
  const rows = snapshots.map((item) => ({ id: item.id, captured: item.capturedAt.slice(0, 10), ...item.metrics }));
  return (
    <section className="card">
      <h2>KPI trends</h2>
      <p>Latest snapshot {latest.capturedAt.slice(0, 10)}: {latest.metrics.openFindingsCritical} critical{delta('openFindingsCritical')} / {latest.metrics.openFindingsHigh} high findings{delta('openFindingsHigh')}, {latest.metrics.overdueTasks} overdue tasks{delta('overdueTasks')}, {latest.metrics.evidenceIneffective} ineffective evidence{delta('evidenceIneffective')}, {latest.metrics.unknownCriticalityFunctions} functions with unknown criticality{delta('unknownCriticalityFunctions')}. Deltas against the prior snapshot.</p>
      <div className="radar-wrap" tabIndex={0}>
        <DataTable rows={rows} caption="KPI snapshot history" exportName="tprm-kpi-snapshots" columns={[
          { key: 'captured', label: 'Captured', render: (row) => row.captured, sortValue: (row) => row.captured },
          { key: 'crit', label: 'Crit findings', render: (row) => row.openFindingsCritical, sortValue: (row) => row.openFindingsCritical },
          { key: 'high', label: 'High findings', render: (row) => row.openFindingsHigh, sortValue: (row) => row.openFindingsHigh },
          { key: 'overdue', label: 'Overdue tasks', render: (row) => row.overdueTasks, sortValue: (row) => row.overdueTasks },
          { key: 'evidence', label: 'Evidence eff/ineff', render: (row) => `${row.evidenceEffective}/${row.evidenceIneffective}` },
          { key: 'unknown', label: 'Unknown criticality', render: (row) => row.unknownCriticalityFunctions, sortValue: (row) => row.unknownCriticalityFunctions },
          { key: 'arrangements', label: 'Active arrangements', render: (row) => `${row.arrangementsActive}/${row.arrangementsTotal}` },
        ]} />
      </div>
    </section>
  );
}
