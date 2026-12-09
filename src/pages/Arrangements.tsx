import { useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { createArrangement } from '@/application/arrangements';
import { arrangementCriticality } from '@/domain/applicability';
import type { Arrangement } from '@/domain/types';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';

export default function Arrangements(): JSX.Element {
  const navigate = useNavigate();
  const { serviceContext } = useWorkspace();
  const [stage, setStage] = useState('');
  const [kind, setKind] = useState('');
  const [criticality, setCriticality] = useState('');
  const [name, setName] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [entityId, setEntityId] = useState('');
  const [functionId, setFunctionId] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    entities: await ctx.repo.list(ctx, 'entities'),
    functions: await ctx.repo.list(ctx, 'functions'),
  }), []);
  const create = useMutation<Omit<Arrangement, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt' | 'revision' | 'archivedAt'>, Arrangement>(async (input) => {
    if (!serviceContext) throw new Error('Workspace not ready');
    return createArrangement(serviceContext, input);
  });
  if (loading || !data) return <LoadingState label="Loading arrangements…" />;
  const filtered = data.arrangements.filter((row) => !row.archivedAt && (!stage || row.stage === stage) && (!kind || row.serviceKind === kind) && (!criticality || arrangementCriticality(row, data.functions) === criticality));
  return (
    <section>
      <header className="page-header"><div><h1>Arrangements</h1><p>Contractual/service arrangements are the unit of risk ownership. Lifecycle gates are service-enforced.</p></div></header>
      <form className="form-panel" onSubmit={(event) => {
        event.preventDefault();
        const input: Omit<Arrangement, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt' | 'revision' | 'archivedAt'> = {
          entityId, supplierId, reference: `ARR-${Date.now().toString().slice(-6)}`, name, serviceKind: kind === 'NON_ICT' ? 'NON_ICT' : kind === 'MIXED' ? 'MIXED' : 'ICT', serviceTypeCode: null,
          ownerId: serviceContext?.actorId ?? '', functionIds: functionId ? [functionId] : [], stage: 'DRAFT', startDate: null, endDate: null, renewalDate: null, noticeDays: null,
          deliveryCountries: ['GR'], processingCountries: ['GR'], storageCountries: ['GR'], personalData: 'UNKNOWN', dataClasses: [], substitutability: 'UNKNOWN', alternatives: [], annualCostMinor: null, currency: null,
        };
        void create.run(input).then((record) => { if (record) navigate(`/app/arrangements/${record.id}`); });
      }}>
        <h2>Create arrangement</h2>
        <div className="grid grid-4">
          <Field id="arr-name" label="Name"><input id="arr-name" value={name} onChange={(event) => setName(event.target.value)} required /></Field>
          <Field id="arr-entity" label="Entity"><select id="arr-entity" value={entityId} onChange={(event) => setEntityId(event.target.value)} required><option value="">Select</option>{data.entities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <Field id="arr-supplier" label="Supplier"><select id="arr-supplier" value={supplierId} onChange={(event) => setSupplierId(event.target.value)} required><option value="">Select</option>{data.suppliers.map((item) => <option key={item.id} value={item.id}>{item.legalName}</option>)}</select></Field>
          <Field id="arr-function" label="Function"><select id="arr-function" value={functionId} onChange={(event) => setFunctionId(event.target.value)}><option value="">Select</option>{data.functions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        </div>
        <Button type="submit" variant="primary" disabled={create.pending}>Create draft</Button>
        {create.error ? <p className="danger-notice">{create.error}</p> : null}
      </form>
      <div className="filters">
        <Field id="filter-stage" label="Stage"><select id="filter-stage" value={stage} onChange={(event) => setStage(event.target.value)}><option value="">All</option>{['DRAFT','CLASSIFY','DUE_DILIGENCE','REVIEW','APPROVAL','CONTRACTING','ACTIVE','SUSPENDED','EXITING','CLOSED'].map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
        <Field id="filter-kind" label="Service kind"><select id="filter-kind" value={kind} onChange={(event) => setKind(event.target.value)}><option value="">All</option><option value="ICT">ICT</option><option value="NON_ICT">Non-ICT</option><option value="MIXED">Mixed</option><option value="UNKNOWN">Unknown</option></select></Field>
        <Field id="filter-criticality" label="Criticality"><select id="filter-criticality" value={criticality} onChange={(event) => setCriticality(event.target.value)}><option value="">All</option><option value="CRITICAL_IMPORTANT">Critical/important</option><option value="OTHER">Other</option><option value="UNKNOWN">Unknown</option></select></Field>
      </div>
      <DataTable rows={filtered} caption="Arrangement inventory" exportName="tprm-arrangement-inventory" onSelect={(row) => navigate(`/app/arrangements/${row.id}`)} columns={[
        { key: 'ref', label: 'Reference', render: (row) => row.reference, sortValue: (row) => row.reference },
        { key: 'name', label: 'Name', render: (row) => row.name, sortValue: (row) => row.name },
        { key: 'supplier', label: 'Supplier', render: (row) => data.suppliers.find((item) => item.id === row.supplierId)?.legalName ?? row.supplierId },
        { key: 'kind', label: 'Kind', render: (row) => row.serviceKind, sortValue: (row) => row.serviceKind },
        { key: 'criticality', label: 'Criticality', render: (row) => arrangementCriticality(row, data.functions), sortValue: (row) => arrangementCriticality(row, data.functions) },
        { key: 'stage', label: 'Stage', render: (row) => <span className="status-badge">{row.stage}</span>, sortValue: (row) => row.stage },
      ]} />
    </section>
  );
}
