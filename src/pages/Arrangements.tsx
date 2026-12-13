import { useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { arrangementCriticality } from '@/domain/applicability';
import { DataTable, Field, LoadingState } from '@/components/ui';
import { IntakeWizard } from '@/components/IntakeWizard';

export default function Arrangements(): JSX.Element {
  const navigate = useNavigate();
  const [stage, setStage] = useState('');
  const [kind, setKind] = useState('');
  const [criticality, setCriticality] = useState('');
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    entities: await ctx.repo.list(ctx, 'entities'),
    functions: await ctx.repo.list(ctx, 'functions'),
  }), []);
  if (loading || !data) return <LoadingState label="Loading arrangements…" />;
  const filtered = data.arrangements.filter((row) => !row.archivedAt && (!stage || row.stage === stage) && (!kind || row.serviceKind === kind) && (!criticality || arrangementCriticality(row, data.functions) === criticality));
  return (
    <section>
      <header className="page-header"><div><h1>Arrangements</h1><p>Contractual/service arrangements are the unit of risk ownership. Lifecycle gates are service-enforced.</p></div></header>
      <IntakeWizard entities={data.entities} suppliers={data.suppliers} functions={data.functions} />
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
