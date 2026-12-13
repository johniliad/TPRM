import type { JSX } from 'react';
import type { GateContext } from '@/domain/lifecycle';
import { computeInherentRisk } from '@/domain/inherentRisk';
import type { BusinessFunction } from '@/domain/types';

export interface TaskListItem {
  key: string;
  title: string;
  status: 'done' | 'in-progress' | 'not-started' | 'blocked';
  note: string;
  tab: string;
}

const STATUS_LABELS: Record<TaskListItem['status'], string> = {
  'done': 'Done',
  'in-progress': 'In progress',
  'not-started': 'Not started',
  'blocked': 'Needs attention',
};

/**
 * GOV.UK-style task list: what this arrangement needs, in plain language,
 * each row linking to the workspace tab where the work happens. The lifecycle
 * engine underneath is unchanged - this is the user's mental model of it.
 */
export function ArrangementTaskList(props: {
  gate: GateContext;
  functions: BusinessFunction[];
  assessmentCount: number;
  reviewedAssessment: boolean;
  onOpenTab: (tab: string) => void;
}): JSX.Element {
  const { gate } = props;
  const linked = props.functions.filter((item) => gate.arrangement.functionIds.includes(item.id));
  const risk = computeInherentRisk(gate.arrangement, linked);
  const unknownCount = risk.unknownInputs.length;
  const items: TaskListItem[] = [
    {
      key: 'facts',
      title: 'Record arrangement facts',
      status: unknownCount === 0 ? 'done' : unknownCount >= 4 ? 'not-started' : 'in-progress',
      note: unknownCount === 0
        ? `Tier ${risk.tier} inherent risk from recorded facts`
        : `${unknownCount} fact(s) still unknown - unknowns score as risk. Edit facts on this tab`,
      tab: 'overview',
    },
    {
      key: 'assessment',
      title: 'Complete a control assessment',
      status: props.reviewedAssessment ? 'done' : props.assessmentCount > 0 ? 'in-progress' : 'not-started',
      note: props.reviewedAssessment
        ? 'A reviewed assessment exists'
        : props.assessmentCount > 0
          ? 'Assessment started - answer controls, submit and review'
          : 'No assessment yet - create one on the assessment tab',
      tab: 'assessment',
    },
    {
      key: 'contract',
      title: 'Contract reviewed and signed',
      status: gate.contract && gate.contract.state === 'SIGNED' ? 'done' : gate.contract ? 'in-progress' : 'not-started',
      note: gate.contract
        ? `Contract state: ${gate.contract.state}`
        : 'No contract recorded - required before activation',
      tab: 'contracts',
    },
    {
      key: 'risk',
      title: 'Risk scenarios evaluated',
      status: gate.riskBlockers.length === 0 ? 'done' : 'blocked',
      note: gate.riskBlockers.length === 0 ? 'No open risk evaluation blockers' : gate.riskBlockers[0] ?? 'Risk evaluation incomplete',
      tab: 'risk',
    },
    {
      key: 'exit',
      title: 'Exit readiness',
      status: gate.exitPlan ? (gate.criticality === 'CRITICAL_IMPORTANT' && gate.exitPlan.testOutcome !== 'PASS' ? 'in-progress' : 'done') : gate.criticality === 'CRITICAL_IMPORTANT' ? 'not-started' : 'done',
      note: gate.exitPlan
        ? `Exit plan recorded - test outcome: ${gate.exitPlan.testOutcome}`
        : gate.criticality === 'CRITICAL_IMPORTANT'
          ? 'Critical arrangements need a tested exit plan'
          : 'Not critical - exit plan optional',
      tab: 'monitoring',
    },
  ];
  return (
    <section className="card arrangement-tasklist">
      <h2>What this arrangement needs</h2>
      <table className="radar-table">
        <caption className="visually-hidden">Arrangement readiness checklist</caption>
        <thead><tr><th>Task</th><th>Status</th><th>Where things stand</th></tr></thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key} tabIndex={0} onClick={() => props.onOpenTab(item.tab)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); props.onOpenTab(item.tab); } }}>
              <td>{item.title}</td>
              <td><span className={`status-badge tasklist-${item.status}`}>{STATUS_LABELS[item.status]}</span></td>
              <td className="muted">{item.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
