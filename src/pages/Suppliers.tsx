import { useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import type { Supplier } from '@/domain/types';
import { findDuplicateGroups, mergeSuppliers } from '@/application/merge';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';

export default function Suppliers(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [name, setName] = useState('');
  const [supplierCountry, setSupplierCountry] = useState('GR');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
  }), []);
  const create = useMutation<Supplier, Supplier>(async (record) => {
    if (!serviceContext) throw new Error('Workspace not ready');
    return serviceContext.repo.create(serviceContext, 'suppliers', record, { expectedRevision: null, rationale: 'Create supplier directory record' });
  });
  const merge = useMutation<{ keeperId: string; duplicateId: string }, undefined>(async (input) => {
    if (!serviceContext) throw new Error('Workspace not ready');
    await mergeSuppliers(serviceContext, input.keeperId, input.duplicateId, 'Merge duplicate supplier records');
  });
  const [mergeSelection, setMergeSelection] = useState<Record<string, { keeperId: string; duplicateId: string }>>({});
  if (loading || !data) return <LoadingState label="Loading suppliers…" />;
  const countries = [...new Set(data.suppliers.map((supplier) => supplier.country))].sort();
  const filtered = data.suppliers.filter((supplier) => {
    const text = `${supplier.legalName} ${supplier.tradingName ?? ''} ${supplier.identifier ?? ''}`.toLowerCase();
    return (!search || text.includes(search.toLowerCase())) && (!country || supplier.country === country) && !supplier.archivedAt;
  });
  const duplicateNames = new Set(data.suppliers.map((supplier) => supplier.legalName.toLowerCase()).filter((item, index, all) => all.indexOf(item) !== index));
  return (
    <section>
      <header className="page-header">
        <div><h1>Suppliers</h1><p>Direct supplier directory with identifiers, group relationships and duplicate warnings.</p></div>
      </header>
      <form className="form-panel" onSubmit={(event) => {
        event.preventDefault();
        if (!serviceContext) return;
        const record: Supplier = {
          id: crypto.randomUUID(), workspaceId: serviceContext.workspaceId, createdAt: serviceContext.now, updatedAt: serviceContext.now, revision: 0, archivedAt: null,
          legalName: name.trim(), tradingName: null, parentSupplierId: null, country: supplierCountry, identifierType: 'UNKNOWN', identifier: null, website: null, contactRole: null, contactEmail: null, notes: '',
        };
        void create.run(record).then(() => setName(''));
      }}>
        <h2>Add supplier</h2>
        <div className="grid grid-3">
          <Field id="supplier-name" label="Legal name"><input id="supplier-name" value={name} onChange={(event) => setName(event.target.value)} required /></Field>
          <Field id="supplier-country" label="Country"><input id="supplier-country" value={supplierCountry} onChange={(event) => setSupplierCountry(event.target.value.toUpperCase())} maxLength={2} required /></Field>
          <Field id="supplier-submit" label="Action"><Button type="submit" variant="primary" disabled={create.pending}>Add supplier</Button></Field>
        </div>
        {create.error ? <p className="danger-notice">{create.error}</p> : null}
      </form>
      {(() => {
        const groups = findDuplicateGroups(data.suppliers);
        if (groups.length === 0) return null;
        return (
          <section className="card">
            <h2>Duplicate suppliers — merge workflow</h2>
            <p className="muted">Merging repoints every arrangement, dependency edge and child record to the keeper, archives the duplicate (never hard-deletes), and records the action in the audit chain. Edges that would become self-referencing are archived.</p>
            {groups.map((group) => {
              const members = data.suppliers.filter((item) => group.supplierIds.includes(item.id));
              const selection = mergeSelection[group.legalName] ?? { keeperId: group.supplierIds[0] ?? '', duplicateId: group.supplierIds[1] ?? '' };
              const setSelection = (next: { keeperId: string; duplicateId: string }) => setMergeSelection((prev) => ({ ...prev, [group.legalName]: next }));
              return (
                <div key={group.legalName} className="merge-group">
                  <h3>{members[0]?.legalName ?? group.legalName} ({members.length} records)</h3>
                  <div className="grid grid-3">
                    <Field id={`keeper-${group.legalName}`} label="Keep this record">
                      <select id={`keeper-${group.legalName}`} value={selection.keeperId} onChange={(event) => setSelection({ ...selection, keeperId: event.target.value })}>
                        {members.map((item) => <option key={item.id} value={item.id}>{item.legalName} — {item.country} — {item.identifier ?? 'no identifier'}</option>)}
                      </select>
                    </Field>
                    <Field id={`dup-${group.legalName}`} label="Merge and archive this one">
                      <select id={`dup-${group.legalName}`} value={selection.duplicateId} onChange={(event) => setSelection({ ...selection, duplicateId: event.target.value })}>
                        {members.filter((item) => item.id !== selection.keeperId).map((item) => <option key={item.id} value={item.id}>{item.legalName} — {item.country} — {item.identifier ?? 'no identifier'}</option>)}
                      </select>
                    </Field>
                    <Field id={`merge-action-${group.legalName}`} label="Action">
                      <Button variant="danger" disabled={merge.pending || selection.keeperId === selection.duplicateId || selection.duplicateId === ''} onClick={() => {
                        if (window.confirm('Merge the duplicate into the keeper? This repoints all records and archives the duplicate.')) void merge.run({ keeperId: selection.keeperId, duplicateId: selection.duplicateId }).catch(() => undefined);
                      }}>Merge</Button>
                    </Field>
                  </div>
                </div>
              );
            })}
            {merge.error ? <p className="danger-notice">{merge.error}</p> : null}
          </section>
        );
      })()}
      <div className="filters">
        <Field id="supplier-search" label="Search"><input id="supplier-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or identifier" /></Field>
        <Field id="supplier-filter" label="Country"><select id="supplier-filter" value={country} onChange={(event) => setCountry(event.target.value)}><option value="">All</option>{countries.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
      </div>
      <DataTable
        rows={filtered}
        caption="Supplier directory" exportName="tprm-supplier-directory"
        onSelect={(supplier) => navigate(`/app/suppliers/${supplier.id}`)}
        columns={[
          { key: 'name', label: 'Legal name', render: (supplier) => <>{supplier.legalName}{duplicateNames.has(supplier.legalName.toLowerCase()) ? <span className="status-badge"> possible duplicate</span> : null}</>, sortValue: (supplier) => supplier.legalName },
          { key: 'country', label: 'Country', render: (supplier) => supplier.country, sortValue: (supplier) => supplier.country },
          { key: 'identifier', label: 'Identifier', render: (supplier) => supplier.identifier ?? 'Unknown', sortValue: (supplier) => supplier.identifier },
          { key: 'arrangements', label: 'Arrangements', render: (supplier) => data.arrangements.filter((item) => item.supplierId === supplier.id && !item.archivedAt).length, sortValue: (supplier) => data.arrangements.filter((item) => item.supplierId === supplier.id).length },
        ]}
      />
    </section>
  );
}
