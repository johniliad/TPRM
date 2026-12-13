import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useMutation } from '@/hooks/useMutation';
import { recordSignal, triageSignal } from '@/application/signals';
import type { Arrangement, ExternalSignal } from '@/domain/types';
import { Button, DataTable, Field } from './ui';

const CATEGORIES = ['BREACH_NEWS', 'SANCTIONS', 'RATING_CHANGE', 'ADVERSE_MEDIA', 'OUTAGE', 'FINANCIAL', 'OTHER'] as const;
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'] as const;

/**
 * External risk signals: the honest form of continuous monitoring. Signals
 * are recorded manually from external sources (breach news, sanctions lists,
 * rating changes) with their source noted, then triaged. Nothing is
 * auto-generated or asserted without an operator decision.
 */
export function SignalsPanel({ supplierId, arrangements }: {
  supplierId: string;
  arrangements: readonly Arrangement[];
}): JSX.Element {
  const { serviceContext } = useWorkspace();
  const [signals, setSignals] = useState<readonly ExternalSignal[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('BREACH_NEWS');
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('MEDIUM');
  const [arrangementId, setArrangementId] = useState('');
  const [observedAt, setObservedAt] = useState('');
  const [details, setDetails] = useState('');
  const [showForm, setShowForm] = useState(false);

  const refresh = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const all = await serviceContext.repo.list(serviceContext, 'externalSignals');
    setSignals(all.filter((item) => item.supplierId === supplierId && !item.archivedAt).sort((a, b) => b.observedAt.localeCompare(a.observedAt)));
    setLoaded(true);
  });
  if (!loaded && !refresh.pending) void refresh.run(undefined);

  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    await recordSignal(serviceContext, {
      supplierId,
      arrangementId: arrangementId || null,
      observedAt: observedAt || serviceContext.now.slice(0, 10),
      source,
      category,
      severity,
      title,
      details,
    });
    setTitle(''); setSource(''); setDetails(''); setShowForm(false);
    await refresh.run(undefined);
  });
  const triage = useMutation<{ id: string; outcome: 'TRIAGED' | 'DISMISSED' }, undefined>(async ({ id, outcome }) => {
    if (!serviceContext) return;
    await triageSignal(serviceContext, id, outcome, outcome === 'DISMISSED' ? 'Operator reviewed and dismissed signal as not relevant' : 'Operator triaged signal for monitoring follow-up');
    await refresh.run(undefined);
  });

  return (
    <section className="card" style={{ marginTop: '1rem' }}>
      <h2>External risk signals</h2>
      <p>Continuous monitoring inputs recorded with their source: breach news, sanctions listings, rating changes, adverse media, outages. Signals are operator-recorded facts, not automated scanning output. Where the EU publishes coordinated supply-chain security assessments (NIS2 Art. 22), record the relevant findings here with the official publication as source.</p>
      {!showForm ? <Button variant="primary" onClick={() => setShowForm(true)}>Record signal</Button> : null}
      {showForm ? (
        <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void create.run(undefined); }}>
          <div className="grid grid-3">
            <Field id="signal-title" label="Title"><input id="signal-title" value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
            <Field id="signal-source" label="Source"><input id="signal-source" value={source} onChange={(event) => setSource(event.target.value)} placeholder="e.g. national CSIRT advisory, news URL" required /></Field>
            <Field id="signal-date" label="Observed on"><input id="signal-date" type="date" value={observedAt} onChange={(event) => setObservedAt(event.target.value)} /></Field>
            <Field id="signal-category" label="Category"><select id="signal-category" value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>{CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field id="signal-severity" label="Severity"><select id="signal-severity" value={severity} onChange={(event) => setSeverity(event.target.value as typeof severity)}>{SEVERITIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field id="signal-arrangement" label="Arrangement"><select id="signal-arrangement" value={arrangementId} onChange={(event) => setArrangementId(event.target.value)}><option value="">Supplier-level</option>{arrangements.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          </div>
          <Field id="signal-details" label="Details"><textarea id="signal-details" value={details} onChange={(event) => setDetails(event.target.value)} /></Field>
          <div className="button-row">
            <Button type="submit" variant="primary" disabled={create.pending}>Record signal</Button>
            <Button type="button" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
          {create.error ? <p className="danger-notice">{create.error}</p> : null}
        </form>
      ) : null}
      <DataTable rows={signals} caption="External signals" exportName="tprm-external-signals" columns={[
        { key: 'observed', label: 'Observed', render: (row) => row.observedAt, sortValue: (row) => row.observedAt },
        { key: 'title', label: 'Signal', render: (row) => row.title, sortValue: (row) => row.title },
        { key: 'category', label: 'Category', render: (row) => row.category, sortValue: (row) => row.category },
        { key: 'severity', label: 'Severity', render: (row) => row.severity, sortValue: (row) => row.severity },
        { key: 'state', label: 'State', render: (row) => row.state, sortValue: (row) => row.state },
        { key: 'actions', label: 'Triage', render: (row) => row.state === 'NEW' ? (
          <span className="button-row">
            <Button disabled={triage.pending} onClick={() => void triage.run({ id: row.id, outcome: 'TRIAGED' })}>Triage</Button>
            <Button disabled={triage.pending} onClick={() => void triage.run({ id: row.id, outcome: 'DISMISSED' })}>Dismiss</Button>
          </span>
        ) : null },
      ]} />
    </section>
  );
}
