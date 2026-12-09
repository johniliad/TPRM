import { useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { effectiveEvidenceLevel } from '@/domain/evidence';
import type { Evidence } from '@/domain/types';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';

export default function EvidencePage(): JSX.Element {
  const { serviceContext, now } = useWorkspace();
  const [filter, setFilter] = useState('');
  const [title, setTitle] = useState('');
  const [issuer, setIssuer] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({ evidence: await ctx.repo.list(ctx, 'evidence'), responses: await ctx.repo.list(ctx, 'responses') }), []);
  const create = useMutation<undefined, undefined>(async () => {
    if (!serviceContext) return;
    const record: Evidence = { id: crypto.randomUUID(), workspaceId: serviceContext.workspaceId, createdAt: serviceContext.now, updatedAt: serviceContext.now, revision: 0, archivedAt: null, title, kind: 'OTHER', issuer, level: 'ASSERTED', scope: 'Operator-described evidence scope', issuedOn: now.slice(0, 10), expiresOn: expiresOn || null, validatedAt: null, validatedBy: null, reference: null, sha256: null, sensitivity: 'INTERNAL', notes: 'Metadata only; no file upload in P0.' };
    await serviceContext.repo.create(serviceContext, 'evidence', record, { expectedRevision: null, rationale: 'Create evidence metadata record' });
    setTitle(''); setIssuer('');
  });
  if (loading || !data) return <LoadingState label="Loading evidence…" />;
  const rows = data.evidence.filter((item) => !item.archivedAt).map((item) => ({ ...item, effective: effectiveEvidenceLevel(item, now.slice(0, 10)), usedBy: data.responses.filter((response) => response.evidenceIds.includes(item.id)).length }));
  const filtered = rows.filter((item) => !filter || (filter === 'STALE' && item.effective === 'NONE') || (filter === 'UNVERIFIED' && item.effective !== 'VALIDATED'));
  return (
    <section>
      <header className="page-header"><div><h1>Evidence</h1><p>Metadata-only evidence register. Expired, future-dated or unreviewed evidence cannot establish a MET control.</p></div></header>
      <form className="form-panel" onSubmit={(event) => { event.preventDefault(); void create.run(undefined); }}>
        <h2>Add evidence metadata</h2>
        <div className="grid grid-3">
          <Field id="evidence-title" label="Title"><input id="evidence-title" value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
          <Field id="evidence-issuer" label="Issuer"><input id="evidence-issuer" value={issuer} onChange={(event) => setIssuer(event.target.value)} required /></Field>
          <Field id="evidence-expiry" label="Expires"><input id="evidence-expiry" type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} /></Field>
        </div>
        <Button type="submit" variant="primary" disabled={create.pending}>Add asserted evidence</Button>{create.error ? <p className="danger-notice">{create.error}</p> : null}
      </form>
      <Field id="evidence-filter" label="Filter"><select id="evidence-filter" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="">All</option><option value="STALE">Expired / ineffective</option><option value="UNVERIFIED">Not validated</option></select></Field>
      <DataTable rows={filtered} caption="Evidence register" exportName="tprm-evidence-register" columns={[
        { key: 'title', label: 'Title', render: (row) => row.title, sortValue: (row) => row.title },
        { key: 'issuer', label: 'Issuer', render: (row) => row.issuer, sortValue: (row) => row.issuer },
        { key: 'level', label: 'Recorded / effective', render: (row) => `${row.level} / ${row.effective}`, sortValue: (row) => row.effective },
        { key: 'scope', label: 'Scope', render: (row) => row.scope },
        { key: 'expiry', label: 'Expiry', render: (row) => row.expiresOn ?? '—', sortValue: (row) => row.expiresOn },
        { key: 'used', label: 'Linked controls', render: (row) => row.usedBy, sortValue: (row) => row.usedBy },
      ]} />
    </section>
  );
}
