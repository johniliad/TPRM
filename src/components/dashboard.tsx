import type { JSX } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ConcentrationRow } from '@/domain/dependencies';
import type { Id, RiskScenario } from '@/domain/types';

export function KpiCard(props: { label: string; value: string | number; detail: string; onClick?: () => void }): JSX.Element {
  const content = (
    <>
      <span className="kpi-label">{props.label}</span>
      <strong>{props.value}</strong>
      <span className="kpi-detail">{props.detail}</span>
    </>
  );
  if (!props.onClick) return <article className="kpi-card">{content}</article>;
  return <button type="button" className="kpi-card kpi-click" onClick={props.onClick}>{content}</button>;
}

export function RiskMatrix(props: { scenarios: readonly RiskScenario[]; mode: 'INHERENT' | 'RESIDUAL'; onSelect: (ids: Id[]) => void }): JSX.Element {
  const cells: { likelihood: number; impact: number; ids: Id[] }[] = [];
  for (let likelihood = 1; likelihood <= 5; likelihood += 1) {
    for (let impact = 1; impact <= 5; impact += 1) {
      const ids = props.scenarios.filter((scenario) => {
        const l = props.mode === 'INHERENT' ? scenario.inherentLikelihood : scenario.residualLikelihood;
        const i = props.mode === 'INHERENT' ? scenario.inherentImpact : scenario.residualImpact;
        return l === likelihood && i === impact;
      }).map((scenario) => scenario.id);
      cells.push({ likelihood, impact, ids });
    }
  }
  const unknown = props.scenarios.filter((scenario) => props.mode === 'INHERENT' ? scenario.inherentLikelihood === null || scenario.inherentImpact === null : scenario.residualLikelihood === null || scenario.residualImpact === null);
  return (
    <section className="risk-matrix" aria-label={`${props.mode.toLowerCase()} risk matrix`}>
      <div className="risk-grid" role="group" aria-label={`${props.mode.toLowerCase()} risk cells`}>
        {cells.map((cell) => (
          <button
            key={`${cell.likelihood}-${cell.impact}`}
            type="button"
            className={`risk-cell score-${cell.likelihood * cell.impact >= 17 ? 'critical' : cell.likelihood * cell.impact >= 10 ? 'high' : cell.likelihood * cell.impact >= 5 ? 'moderate' : 'low'}`}
            onClick={() => props.onSelect(cell.ids)}
            aria-label={`Likelihood ${cell.likelihood}, impact ${cell.impact}, ${cell.ids.length} scenarios`}
          >
            <span>{cell.likelihood}×{cell.impact}</span>
            <strong>{cell.ids.length}</strong>
          </button>
        ))}
      </div>
      <p>{unknown.length} scenario(s) have unknown {props.mode.toLowerCase()} scores and are not shown in the matrix.</p>
      <table className="visually-hidden">
        <caption>Scenario count by likelihood and impact</caption>
        <tbody>{cells.map((cell) => <tr key={`${cell.likelihood}-${cell.impact}-table`}><td>{cell.likelihood}×{cell.impact}</td><td>{cell.ids.length}</td></tr>)}</tbody>
      </table>
    </section>
  );
}

export function ConcentrationChart(props: { rows: readonly ConcentrationRow[]; onSelect: (id: Id) => void }): JSX.Element {
  const data = props.rows.map((row) => ({ name: row.supplierId.slice(0, 8), critical: row.criticalFunctionIds.length, incomplete: row.incomplete, supplierId: row.supplierId }));
  return (
    <section className="chart-card">
      <h3>Critical function concentration</h3>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data}>
          <XAxis dataKey="name" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="critical" fill="var(--color-primary)" onClick={(datum) => props.onSelect(String((datum as unknown as { supplierId?: string }).supplierId ?? ''))} />
        </BarChart>
      </ResponsiveContainer>
      <table>
        <caption>Supplier concentration details</caption>
        <thead><tr><th>Supplier</th><th>Critical functions</th><th>Visibility</th></tr></thead>
        <tbody>
          {props.rows.map((row) => <tr key={row.supplierId}><td>{row.supplierId}</td><td>{row.criticalFunctionIds.length}</td><td>{row.incomplete ? 'Incomplete' : 'Known'}</td></tr>)}
        </tbody>
      </table>
    </section>
  );
}
