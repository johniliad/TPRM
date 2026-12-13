import type { JSX } from 'react';
import type { Arrangement, BusinessFunction, Decision, Evidence, ExitPlan, Review, RiskScenario, ScopeDecision, Supplier } from '@/domain/types';

export interface DeadlineItem {
  key: string;
  label: string;
  date: string;
  kind: string;
  severity: 'overdue' | 'soon' | 'upcoming';
  path: string;
}

function daysBetween(asOfDate: string, date: string): number {
  return Math.round((new Date(date).getTime() - new Date(asOfDate).getTime()) / 86_400_000);
}

function severityFor(days: number): DeadlineItem['severity'] {
  if (days < 0) return 'overdue';
  if (days <= 30) return 'soon';
  return 'upcoming';
}

export function collectDeadlines(input: {
  asOf: string;
  evidence: readonly Evidence[];
  decisions: readonly Decision[];
  arrangements: readonly Arrangement[];
  reviews: readonly Review[];
  horizonDays?: number;
}): DeadlineItem[] {
  const horizon = input.horizonDays ?? 90;
  const items: DeadlineItem[] = [];
  const push = (key: string, label: string, date: string | null, kind: string, path: string) => {
    if (!date) return;
    const days = daysBetween(input.asOf, date);
    if (days > horizon) return;
    items.push({ key, label, date, kind, severity: severityFor(days), path });
  };
  for (const evidence of input.evidence.filter((item) => !item.archivedAt && item.expiresOn)) {
    push(`evidence-${evidence.id}`, `Evidence expires: ${evidence.title}`, evidence.expiresOn, 'Evidence', '/app/evidence');
  }
  const activeIds = new Set(input.arrangements.filter((item) => item.stage === 'ACTIVE').map((item) => item.id));
  for (const decision of input.decisions.filter((item) => !item.archivedAt && activeIds.has(item.arrangementId))) {
    push(`decision-${decision.id}`, `Decision expiry: ${decision.outcome} arrangement`, decision.expiresOn, 'Decision', '/app/decisions');
  }
  for (const arrangement of input.arrangements.filter((item) => !item.archivedAt && (item.stage === 'ACTIVE' || item.stage === 'EXITING'))) {
    push(`renewal-${arrangement.id}`, `Renewal: ${arrangement.name}`, arrangement.renewalDate, 'Renewal', `/app/arrangements/${arrangement.id}`);
    if (arrangement.renewalDate && arrangement.noticeDays !== null) {
      const noticeDeadline = new Date(new Date(arrangement.renewalDate).getTime() - arrangement.noticeDays * 86_400_000).toISOString().slice(0, 10);
      push(`notice-${arrangement.id}`, `Notice deadline: ${arrangement.name}`, noticeDeadline, 'Contract notice', `/app/arrangements/${arrangement.id}`);
    }
    push(`end-${arrangement.id}`, `Contract end: ${arrangement.name}`, arrangement.endDate, 'Contract end', `/app/arrangements/${arrangement.id}`);
  }
  for (const review of input.reviews.filter((item) => !item.archivedAt && !item.completedAt)) {
    push(`review-${review.id}`, `Review due: ${review.kind}`, review.dueDate, 'Review', '/app/monitoring');
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function DeadlineRadar({ items, onOpen }: { items: readonly DeadlineItem[]; onOpen: (path: string) => void }): JSX.Element {
  const overdue = items.filter((item) => item.severity === 'overdue').length;
  return (
    <section className="card">
      <h2>Deadline radar <span className="muted">next 90 days</span></h2>
      {items.length === 0 ? <p className="muted">No evidence, decision, renewal, notice or review deadlines in the horizon.</p> : (
        <div className="radar-wrap" tabIndex={0}><table className="radar-table">
          <caption className="visually-hidden">Upcoming and overdue deadlines</caption>
          <thead><tr><th>Date</th><th>Kind</th><th>Item</th><th>Status</th></tr></thead>
          <tbody>
            {items.slice(0, 12).map((item) => (
              <tr key={item.key} tabIndex={0} onClick={() => onOpen(item.path)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(item.path); } }}>
                <td><time dateTime={item.date}>{item.date}</time></td>
                <td>{item.kind}</td>
                <td>{item.label}</td>
                <td><span className={`status-badge deadline-${item.severity}`}>{item.severity === 'overdue' ? 'Overdue' : item.severity === 'soon' ? '≤ 30 days' : 'Upcoming'}</span></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {overdue > 0 ? <p className="danger-notice">{overdue} deadline(s) already overdue.</p> : null}
    </section>
  );
}

export interface DataQualityRow {
  key: string;
  label: string;
  count: number;
  detail: string;
  path: string;
}

export function assessDataQuality(input: {
  functions: readonly BusinessFunction[];
  arrangements: readonly Arrangement[];
  scenarios: readonly RiskScenario[];
  scopeDecisions: readonly ScopeDecision[];
  suppliers: readonly Supplier[];
  evidence: readonly Evidence[];
  exitPlans: readonly ExitPlan[];
  asOf: string;
}): DataQualityRow[] {
  const live = <T extends { archivedAt: string | null }>(rows: readonly T[]): T[] => rows.filter((row) => !row.archivedAt);
  const functionsLive = live(input.functions);
  const arrangementsLive = live(input.arrangements);
  const activeArrangements = arrangementsLive.filter((item) => item.stage === 'ACTIVE');
  const criticalFunctionIds = new Set(functionsLive.filter((item) => item.criticality === 'CRITICAL_IMPORTANT').map((item) => item.id));
  const criticalArrangements = activeArrangements.filter((item) => item.functionIds.some((id) => criticalFunctionIds.has(id)));
  const exitArrangementIds = new Set(live(input.exitPlans).map((item) => item.arrangementId));
  const rows: DataQualityRow[] = [
    { key: 'fn-unknown', label: 'Functions with unknown criticality', count: functionsLive.filter((item) => item.criticality === 'UNKNOWN').length, detail: 'Criticality drives control applicability and gates', path: '/app/functions' },
    { key: 'svc-unknown', label: 'Arrangements with unknown service kind', count: arrangementsLive.filter((item) => item.serviceKind === 'UNKNOWN').length, detail: 'ICT/non-ICT classification is a legal scoping input', path: '/app/arrangements' },
    { key: 'risk-unknown', label: 'Scenarios with unscored inputs', count: live(input.scenarios).filter((item) => item.inherentLikelihood === null || item.inherentImpact === null || item.residualLikelihood === null || item.residualImpact === null).length, detail: 'Unknown risk is never averaged away', path: '/app/risks' },
    { key: 'scope-review', label: 'Scope decisions requiring review', count: live(input.scopeDecisions).filter((item) => item.applicability === 'REVIEW_REQUIRED').length, detail: 'Applicability is a human legal determination', path: '/app/regulatory' },
    { key: 'supplier-id', label: 'Suppliers without identifier', count: live(input.suppliers).filter((item) => !item.identifier).length, detail: 'Register of information expects identification', path: '/app/suppliers' },
    { key: 'evidence-expired', label: 'Expired evidence records', count: live(input.evidence).filter((item) => item.expiresOn !== null && item.expiresOn < input.asOf).length, detail: 'Expired evidence cannot establish a MET control', path: '/app/evidence' },
    { key: 'exit-missing', label: 'Critical arrangements without exit plan', count: criticalArrangements.filter((item) => !exitArrangementIds.has(item.id)).length, detail: 'Critical ICT arrangements require tested exit readiness', path: '/app/exit' },
    { key: 'tolerance-missing', label: 'Functions without continuity tolerances', count: functionsLive.filter((item) => item.rtoHours === null || item.impactToleranceHours === null).length, detail: 'Disruption impact cannot be evaluated without tolerances', path: '/app/functions' },
  ];
  return rows;
}

export function DataQualityCard({ rows, onOpen }: { rows: readonly DataQualityRow[]; onOpen: (path: string) => void }): JSX.Element {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <section className="card">
      <h2>Data quality</h2>
      <p className="muted">Unresolved unknowns stay visible — they are gaps to close, not noise to hide. {total === 0 ? 'No tracked gaps detected.' : `${total} tracked gap(s).`}</p>
      <div className="radar-wrap" tabIndex={0}><table className="radar-table">
        <caption className="visually-hidden">Data quality gaps</caption>
        <thead><tr><th>Gap</th><th>Count</th><th>Why it matters</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} tabIndex={0} className={row.count > 0 ? '' : 'quality-clear'} onClick={() => onOpen(row.path)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(row.path); } }}>
              <td>{row.label}</td>
              <td><strong>{row.count}</strong></td>
              <td className="muted">{row.detail}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

export interface EntityRollupRow {
  entityId: string;
  name: string;
  depth: number;
  ownArrangements: number;
  totalArrangements: number;
  activeArrangements: number;
  highRiskCount: number;
  overdueFindings: number;
}

export function entityRollup(input: {
  entities: readonly { id: string; name: string; parentId: string | null; archivedAt: string | null }[];
  arrangements: readonly { id: string; entityId: string; stage: string; archivedAt: string | null }[];
  highRiskArrangementIds: ReadonlySet<string>;
  overdueFindingArrangementIds: ReadonlySet<string>;
}): EntityRollupRow[] {
  const liveEntities = input.entities.filter((item) => !item.archivedAt);
  const childrenOf = new Map<string | null, string[]>();
  for (const entity of liveEntities) {
    const list = childrenOf.get(entity.parentId) ?? [];
    list.push(entity.id);
    childrenOf.set(entity.parentId, list);
  }
  const descendants = (id: string): string[] => {
    const result: string[] = [];
    const queue = [...(childrenOf.get(id) ?? [])];
    while (queue.length > 0) {
      const next = queue.shift();
      if (next === undefined || result.includes(next)) continue;
      result.push(next);
      queue.push(...(childrenOf.get(next) ?? []));
    }
    return result;
  };
  const live = input.arrangements.filter((item) => !item.archivedAt);
  const rows: EntityRollupRow[] = [];
  const walk = (id: string, depth: number): void => {
    const entity = liveEntities.find((item) => item.id === id);
    if (!entity) return;
    const scope = [id, ...descendants(id)];
    const inScope = live.filter((item) => scope.includes(item.entityId));
    const own = live.filter((item) => item.entityId === id);
    rows.push({
      entityId: id,
      name: entity.name,
      depth,
      ownArrangements: own.length,
      totalArrangements: inScope.length,
      activeArrangements: inScope.filter((item) => item.stage === 'ACTIVE').length,
      highRiskCount: inScope.filter((item) => input.highRiskArrangementIds.has(item.id)).length,
      overdueFindings: inScope.filter((item) => input.overdueFindingArrangementIds.has(item.id)).length,
    });
    for (const child of childrenOf.get(id) ?? []) walk(child, depth + 1);
  };
  for (const root of childrenOf.get(null) ?? []) walk(root, 0);
  // Orphan entities whose parent is missing or archived still appear.
  for (const entity of liveEntities) {
    if (!rows.some((row) => row.entityId === entity.id)) walk(entity.id, 0);
  }
  return rows;
}

export function EntityRollupCard({ rows }: { rows: readonly EntityRollupRow[] }): JSX.Element {
  return (
    <section className="card">
      <h2>Multi-entity rollup</h2>
      <p className="muted">Totals include subsidiary entities. High risk counts arrangements with HIGH or CRITICAL residual scenarios.</p>
      {rows.length === 0 ? <p className="muted">No entities recorded — create them in Settings.</p> : (
        <div className="radar-wrap" tabIndex={0}><table className="radar-table">
          <caption className="visually-hidden">Per-entity arrangement rollup</caption>
          <thead><tr><th>Entity</th><th>Own arr.</th><th>Group arr.</th><th>Active</th><th>High/critical risk</th><th>Overdue findings</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.entityId}>
                <td style={{ paddingLeft: `${0.5 + row.depth * 1.25}rem` }}>{row.name}</td>
                <td>{row.ownArrangements}</td>
                <td><strong>{row.totalArrangements}</strong></td>
                <td>{row.activeArrangements}</td>
                <td className={row.highRiskCount > 0 ? 'deadline-overdue' : ''}>{row.highRiskCount}</td>
                <td>{row.overdueFindings}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </section>
  );
}
