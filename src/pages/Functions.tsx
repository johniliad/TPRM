import type { JSX } from 'react';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { arrangementCriticality } from '@/domain/applicability';
import { DataTable, LoadingState, RiskBadge } from '@/components/ui';

export default function Functions(): JSX.Element {
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    functions: await ctx.repo.list(ctx, 'functions'),
    entities: await ctx.repo.list(ctx, 'entities'),
    actors: await ctx.repo.list(ctx, 'actors'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    dependencies: await ctx.repo.list(ctx, 'dependencies'),
  }), []);
  if (loading || !data) return <LoadingState label="Loading business functions…" />;
  return (
    <section>
      <header className="page-header"><div><h1>Business functions</h1><p>Criticality rationale, continuity tolerances and arrangement linkage.</p></div></header>
      <DataTable
        rows={data.functions.filter((item) => !item.archivedAt)}
        caption="Business function inventory" exportName="tprm-business-function-inventory"
        columns={[
          { key: 'name', label: 'Function', render: (row) => row.name, sortValue: (row) => row.name },
          { key: 'entity', label: 'Entity', render: (row) => data.entities.find((item) => item.id === row.entityId)?.name ?? row.entityId, sortValue: (row) => row.entityId },
          { key: 'owner', label: 'Owner', render: (row) => data.actors.find((item) => item.id === row.ownerId)?.displayName ?? row.ownerId, sortValue: (row) => row.ownerId },
          { key: 'criticality', label: 'Criticality', render: (row) => <RiskBadge band={row.criticality === 'CRITICAL_IMPORTANT' ? 'CRITICAL' : row.criticality === 'OTHER' ? 'LOW' : 'UNDETERMINED'} />, sortValue: (row) => row.criticality },
          { key: 'tolerances', label: 'RTO / RPO / tolerance', render: (row) => `${row.rtoHours ?? '?'}h / ${row.rpoHours ?? '?'}h / ${row.impactToleranceHours ?? '?'}h` },
          { key: 'arrangements', label: 'Arrangement criticality', render: (row) => data.arrangements.filter((item) => item.functionIds.includes(row.id)).map((item) => `${item.name}: ${arrangementCriticality(item, data.functions)}`).join('; ') || 'None' },
        ]}
      />
      <section className="card" style={{ marginTop: '1.5rem' }}>
        <h2>Criticality rationale</h2>
        {data.functions.map((item) => <p key={item.id}><strong>{item.name}:</strong> {item.criticalityRationale}</p>)}
      </section>
    </section>
  );
}
