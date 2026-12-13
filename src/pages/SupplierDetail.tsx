import { useState, type JSX } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { affectedFunctions } from '@/domain/dependencies';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';
import { RecordActivity } from '@/components/activity';
import { SignalsPanel } from '@/components/SignalsPanel';
import { updateSupplier } from '@/application/records';

export default function SupplierDetail(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const { serviceContext, actors } = useWorkspace();
  const [notes, setNotes] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [identifierType, setIdentifierType] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState<string | null>(null);
  const [website, setWebsite] = useState<string | null>(null);
  const [contactRole, setContactRole] = useState<string | null>(null);
  const [contactEmail, setContactEmail] = useState<string | null>(null);
  const [rationale, setRationale] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    supplier: id ? await ctx.repo.get(ctx, 'suppliers', id) : null,
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    functions: await ctx.repo.list(ctx, 'functions'),
    dependencies: await ctx.repo.list(ctx, 'dependencies'),
    audit: await ctx.repo.list(ctx, 'auditEvents'),
  }), [id]);
  const save = useMutation<undefined, undefined>(async () => {
    if (!serviceContext || !data?.supplier) return;
    await updateSupplier(serviceContext, data.supplier.id, {
      notes: notes ?? data.supplier.notes,
      country: (country ?? data.supplier.country).trim().toUpperCase(),
      identifierType: (identifierType ?? data.supplier.identifierType) as typeof data.supplier.identifierType,
      identifier: (identifier ?? data.supplier.identifier ?? '').trim() || null,
      website: (website ?? data.supplier.website ?? '').trim() || null,
      contactRole: (contactRole ?? data.supplier.contactRole ?? '').trim() || null,
      contactEmail: (contactEmail ?? data.supplier.contactEmail ?? '').trim() || null,
    }, data.supplier.revision, rationale.trim());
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
          <h3>Edit record</h3>
          <div className="grid grid-2">
            <Field id="supplier-country-edit" label="Country (ISO code)"><input id="supplier-country-edit" value={country ?? supplier.country} onChange={(event) => setCountry(event.target.value)} maxLength={2} /></Field>
            <Field id="supplier-idtype" label="Identifier type"><select id="supplier-idtype" value={identifierType ?? supplier.identifierType} onChange={(event) => setIdentifierType(event.target.value)}>
              <option value="UNKNOWN">Unknown</option><option value="LEI">LEI</option><option value="EUID">EUID</option><option value="NATIONAL">National registration number</option><option value="OTHER">Other</option>
            </select></Field>
            <Field id="supplier-identifier" label="Identifier value"><input id="supplier-identifier" value={identifier ?? supplier.identifier ?? ''} onChange={(event) => setIdentifier(event.target.value)} placeholder="e.g. LEI or registration number" /></Field>
            <Field id="supplier-website" label="Website"><input id="supplier-website" value={website ?? supplier.website ?? ''} onChange={(event) => setWebsite(event.target.value)} /></Field>
            <Field id="supplier-contactrole" label="Contact role"><input id="supplier-contactrole" value={contactRole ?? supplier.contactRole ?? ''} onChange={(event) => setContactRole(event.target.value)} /></Field>
            <Field id="supplier-contactemail" label="Contact email"><input id="supplier-contactemail" type="email" value={contactEmail ?? supplier.contactEmail ?? ''} onChange={(event) => setContactEmail(event.target.value)} /></Field>
          </div>
          <Field id="supplier-notes" label="Notes"><textarea id="supplier-notes" value={notes ?? supplier.notes} onChange={(event) => setNotes(event.target.value)} /></Field>
          <Field id="supplier-rationale" label="Why are you correcting this record? (recorded verbatim in the audit chain)"><textarea id="supplier-rationale" value={rationale} onChange={(event) => setRationale(event.target.value)} rows={2} placeholder="e.g. Received the supplier's LEI from the contract documentation" /></Field>
          <Button variant="primary" disabled={save.pending || rationale.trim().length < 10} onClick={() => void save.run(undefined).then(() => { if (!save.error) setRationale(''); })}>Save corrections</Button>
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
      <SignalsPanel supplierId={supplier.id} arrangements={arrangements} />
      <h2>Record activity</h2>
      <RecordActivity events={data.audit} actors={actors} entityId={supplier.id} entityName={supplier.legalName} />
    </section>
  );
}
