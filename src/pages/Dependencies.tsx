import { useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { useWorkspaceQuery } from '@/hooks/useWorkspaceQuery';
import { useMutation } from '@/hooks/useMutation';
import { detectCycles, concentrationReport, simulateDisruption } from '@/domain/dependencies';
import { resolveMaterialChange } from '@/application/arrangements';
import { ConcentrationChart } from '@/components/dashboard';
import { Button, DataTable, Field, LoadingState } from '@/components/ui';

export default function DependenciesPage(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const navigate = useNavigate();
  const [supplierId, setSupplierId] = useState('');
  const [hours, setHours] = useState(4);
  const { data, loading } = useWorkspaceQuery(async (ctx) => ({
    suppliers: await ctx.repo.list(ctx, 'suppliers'),
    arrangements: await ctx.repo.list(ctx, 'arrangements'),
    functions: await ctx.repo.list(ctx, 'functions'),
    dependencies: await ctx.repo.list(ctx, 'dependencies'),
    changes: await ctx.repo.list(ctx, 'changes'),
  }), []);
  const resolve = useMutation<{ id: string; outcome: 'APPROVED' | 'OBJECTED' | 'REJECTED' }, undefined>(async (input) => {
    if (!serviceContext) return;
    await resolveMaterialChange(serviceContext, input.id, input.outcome, `Operator ${input.outcome.toLowerCase()} material change`, []);
  });
  if (loading || !data) return <LoadingState label="Loading dependencies…" />;
  const cycles = detectCycles(data.dependencies);
  const concentration = concentrationReport(data.arrangements, data.suppliers, data.functions, data.dependencies);
  const selectedSupplier = supplierId || data.suppliers[0]?.id || '';
  const disruption = selectedSupplier ? simulateDisruption(selectedSupplier, hours, data.arrangements, data.dependencies, data.functions) : null;
  return (
    <section>
      <header className="page-header"><div><h1>Dependencies</h1><p>Direct and indirect supplier chains. Unknown chain visibility is a gap, not proof of low concentration.</p></div></header>
      {cycles.length > 0 ? <div className="danger-notice">Dependency cycle detected: {cycles.map((cycle) => cycle.join(' → ')).join('; ')}</div> : null}
      <div className="grid grid-2">
        <ConcentrationChart rows={concentration} onSelect={(id) => navigate(`/app/suppliers/${id}`)} />
        <section className="card">
          <h2>Disruption simulation</h2>
          <Field id="supplier-sim" label="Supplier"><select id="supplier-sim" value={selectedSupplier} onChange={(event) => setSupplierId(event.target.value)}>{data.suppliers.map((item) => <option key={item.id} value={item.id}>{item.legalName}</option>)}</select></Field>
          <Field id="outage-hours" label={`Outage duration: ${hours} hours`}><input id="outage-hours" type="range" min="0" max="72" value={hours} onChange={(event) => setHours(Number(event.target.value))} /></Field>
          {disruption ? <div>
            <p><strong>{disruption.affectedFunctionIds.length}</strong> function(s) affected; <strong>{disruption.toleranceExceededIds.length}</strong> tolerance(s) exceeded; <strong>{disruption.unknownToleranceIds.length}</strong> unknown tolerances.</p>
            {disruption.incomplete ? <p className="text-warning">Dependency information is incomplete — results are a lower bound, not a worst case.</p> : null}
            {disruption.affectedFunctionIds.length > 0 ? (
              <table className="simulation-detail"><thead><tr><th>Function</th><th>Tolerance</th><th>Outcome</th></tr></thead><tbody>
                {disruption.affectedFunctionIds.map((fid) => {
                  const fn = data.functions.find((item) => item.id === fid);
                  if (!fn) return null;
                  const outcome = disruption.toleranceExceededIds.includes(fid) ? 'TOLERANCE EXCEEDED' : disruption.unknownToleranceIds.includes(fid) ? 'UNKNOWN' : 'Within tolerance';
                  return <tr key={fid}><td>{fn.name}</td><td>{fn.impactToleranceHours === null ? 'Unknown' : `${fn.impactToleranceHours}h`}</td><td className={outcome === 'TOLERANCE EXCEEDED' ? 'deadline-overdue' : outcome === 'UNKNOWN' ? 'warning' : ''}>{outcome}</td></tr>;
                })}
              </tbody></table>
            ) : <p className="muted">No supported functions identified for this supplier in current data.</p>}
          </div> : null}
        </section>
      </div>
      <h2>Concentration by country</h2>
      {(() => {
        const criticalFunctionIds = new Set(data.functions.filter((item) => item.criticality === 'CRITICAL_IMPORTANT').map((item) => item.id));
        const liveArrangements = data.arrangements.filter((item) => !item.archivedAt);
        const rows = new Map<string, { suppliers: Set<string>; arrangements: number; criticalArrangements: number }>();
        for (const supplier of data.suppliers.filter((item) => !item.archivedAt)) {
          const entry = rows.get(supplier.country) ?? { suppliers: new Set<string>(), arrangements: 0, criticalArrangements: 0 };
          entry.suppliers.add(supplier.id);
          rows.set(supplier.country, entry);
        }
        for (const arrangement of liveArrangements) {
          const supplier = data.suppliers.find((item) => item.id === arrangement.supplierId);
          if (!supplier) continue;
          const entry = rows.get(supplier.country) ?? { suppliers: new Set<string>(), arrangements: 0, criticalArrangements: 0 };
          entry.arrangements += 1;
          if (arrangement.functionIds.some((id) => criticalFunctionIds.has(id))) entry.criticalArrangements += 1;
          rows.set(supplier.country, entry);
        }
        const sorted = [...rows.entries()].sort((a, b) => b[1].criticalArrangements - a[1].criticalArrangements || b[1].arrangements - a[1].arrangements);
        if (sorted.length === 0) return <p className="muted">No suppliers recorded.</p>;
        const totalCritical = sorted.reduce((sum, [, row]) => sum + row.criticalArrangements, 0);
        return (
          <table className="simulation-detail">
            <thead><tr><th>Country</th><th>Suppliers</th><th>Arrangements</th><th>Critical-function arrangements</th><th>Share of critical exposure</th></tr></thead>
            <tbody>
              {sorted.map(([country, row]) => (
                <tr key={country}>
                  <td><strong>{country}</strong></td>
                  <td>{row.suppliers.size}</td>
                  <td>{row.arrangements}</td>
                  <td className={row.criticalArrangements > 0 && row.criticalArrangements >= totalCritical / 2 ? 'deadline-overdue' : ''}>{row.criticalArrangements}</td>
                  <td>{totalCritical === 0 ? '—' : `${Math.round((row.criticalArrangements / totalCritical) * 100)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      })()}
      <p className="muted">A country holding half or more of critical-function exposure is flagged — concentration is a dependency fact, not a judgement of the country itself.</p>
      <h2>Dependency edges</h2>
      <DataTable rows={data.dependencies.filter((item) => !item.archivedAt)} caption="Supplier dependency edges" exportName="tprm-supplier-dependency-edges" columns={[
        { key: 'from', label: 'From', render: (row) => data.suppliers.find((item) => item.id === row.fromSupplierId)?.legalName },
        { key: 'to', label: 'To', render: (row) => data.suppliers.find((item) => item.id === row.toSupplierId)?.legalName },
        { key: 'service', label: 'Service', render: (row) => row.serviceDescription },
        { key: 'material', label: 'Material', render: (row) => row.material },
        { key: 'critical', label: 'Critical support', render: (row) => row.supportsCriticalFunction },
      ]} />
      <h2>Material changes</h2>
      <DataTable rows={data.changes.filter((item) => !item.archivedAt)} caption="Material subcontracting and service changes" exportName="tprm-material-subcontracting-and-service-changes" columns={[
        { key: 'type', label: 'Type', render: (row) => row.type, sortValue: (row) => row.type },
        { key: 'description', label: 'Description', render: (row) => row.description },
        { key: 'effective', label: 'Proposed effective', render: (row) => row.proposedEffectiveAt ?? 'Unknown', sortValue: (row) => row.proposedEffectiveAt },
        { key: 'outcome', label: 'Outcome', render: (row) => row.outcome, sortValue: (row) => row.outcome },
        { key: 'actions', label: 'Decision', render: (row) => row.outcome === 'PENDING' ? <span className="button-row">{(['APPROVED','OBJECTED','REJECTED'] as const).map((outcome) => <Button key={outcome} disabled={resolve.pending} onClick={() => void resolve.run({ id: row.id, outcome })}>{outcome}</Button>)}</span> : 'Recorded' },
      ]} />
    </section>
  );
}
