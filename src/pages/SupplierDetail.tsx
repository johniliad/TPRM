import { useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { affectedFunctions } from '@/domain/dependencies';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';
import { RecordActivity } from '@/components/activity';

export default function SupplierDetail(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const { serviceContext, actors } = useWorkspace();
  const [notes, setNotes] = useState<string | null>(null);
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    supplier: id ? await ctx.repo.get(ctx, 'suppliers', id) : null,
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    functions: await ctx.repo.list(ctx, 'functions'),
    dependencies: await ctx.repo.list(ctx, 'dependencies'),
    audit: await ctx.repo.list(ctx, 'auditEvents'),
  }), [id]);
  const save = useMutation<string, undefined>(async (value) => {
    if (!serviceContext || !data?.supplier) return;
    await serviceContext.repo.update(serviceContext, 'suppliers', data.supplier.id, { notes: value }, { expectedRevision: data.supplier.revision, rationale: 'Update supplier notes' });
  });
  if (loading || !data) return <LoadingState label="Loading supplier…" />;
  if (!data.supplier) return <p>Supplier not found.</p>;
  const supplier = data.supplier;
  const parent = data.suppliers.find((item) => item.id === supplier.parentSupplierId) ?? null;
  const affected = affectedFunctions(supplier.id, data.arrangements, data.dependencies);
  const arrangements = data.arrangements.filter((item) => item.supplierId === supplier.id && !item.archivedAt);
  return (
    <section>
      <header className="page-header"><div><h1>{supplier.legalName}</h1><p>Supplier record, group context and direct or indirect functional exposure.</p></div><Button onClick={() => navigate('/app/suppliers')}>Back</Button></header>
      <div className="grid grid-2">
        <section className="card">
          <h2>Directory record</h2>
          <dl className="detail-list">
            <dt>Country</dt><dd>{supplier.country}</dd>
            <dt>Identifier</dt><dd>{supplier.identifierType}: {supplier.identifier ?? 'unknown'}</dd>
            <dt>Parent group</dt><dd>{parent?.legalName ?? 'None recorded'}</dd>
            <dt>Contact</dt><dd>{supplier.contactRole ?? 'Not recorded'}</dd>
          </dl>
          <Field id="supplier-notes" label="Notes"><textarea id="supplier-notes" value={notes ?? supplier.notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <Button variant="primary" disabled={save.pending} onClick={() => void save.run(notes ?? supplier.notes)}>Save notes</Button>
          {save.error ? <p className="danger-notice">{save.error}</p> : null}
        </section>
        <section className="card">
          <h2>Affected functions</h2>
          <ul>{affected.map((functionId) => <li key={functionId}>{data.functions.find((item) => item.id === functionId)?.name ?? functionId}</li>)}</ul>
          <h3>Indirect dependencies</h3>
          <ul>{data.dependencies.filter((item) => item.fromSupplierId === supplier.id).map((edge) => <li key={edge.id}>{edge.serviceDescription} → {data.suppliers.find((item) => item.id === edge.toSupplierId)?.legalName}</li>)}</ul>
        </section>
      </div>
      <h2>Arrangements</h2>
      <DataTable rows={arrangements} caption="Supplier arrangements" exportName="tprm-supplier-arrangements" onSelect={(row) => navigate(`/app/arrangements/${row.id}`)} columns={[
        { key: 'name', label: 'Name', render: (row) => row.name, sortValue: (row) => row.name },
        { key: 'kind', label: 'Kind', render: (row) => row.serviceKind, sortValue: (row) => row.serviceKind },
        { key: 'stage', label: 'Stage', render: (row) => row.stage, sortValue: (row) => row.stage },
        { key: 'renewal', label: 'Renewal', render: (row) => row.renewalDate ?? '—', sortValue: (row) => row.renewalDate },
      ]} />
      <h2>Record activity</h2>
      <RecordActivity events={data.audit} actors={actors} entityId={supplier.id} entityName={supplier.legalName} />
    </section>
  );
}
