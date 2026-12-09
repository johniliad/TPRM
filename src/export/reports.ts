import type { Id, ISODate } from '@/domain/types';
import { assessScenario, aggregateRisk } from '@/domain/risk';
import { concentrationReport } from '@/domain/dependencies';
import { evaluateSla, exitReadiness, overdue } from '@/domain/monitoring';
import type { ServiceContext } from '@/application/context';
import { toCsv } from './csv';
import { canonicalJson, sha256 } from '@/storage/audit';

export interface ReportRow {
  id: Id;
  label: string;
  status: string;
  owner: string | null;
  detail: string;
  evidenceIds: Id[];
}

export interface ExecutiveReport {
  generatedAt: string;
  asOf: ISODate;
  entityIds: Id[];
  methodologyVersion: string;
  summary: Record<string, number | null>;
  decisionQueue: ReportRow[];
  riskRows: ReportRow[];
  concentrationRows: ReportRow[];
  overdueRows: ReportRow[];
  exitRows: ReportRow[];
  limitations: string[];
  sourceRefs: string[];
  synthetic: boolean;
}

export async function buildExecutiveReport(ctx: ServiceContext, entityIds: Id[], asOf: ISODate): Promise<ExecutiveReport> {
  const [arrangements, suppliers, functions, scenarios, evidence, findings, decisions, exitPlans, slas, measurements, actors, policies, sources] = await Promise.all([
    ctx.repo.list(ctx, 'arrangements'),
    ctx.repo.list(ctx, 'suppliers'),
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'scenarios'),
    ctx.repo.list(ctx, 'evidence'),
    ctx.repo.list(ctx, 'findings'),
    ctx.repo.list(ctx, 'decisions'),
    ctx.repo.list(ctx, 'exitPlans'),
    ctx.repo.list(ctx, 'slas'),
    ctx.repo.list(ctx, 'measurements'),
    ctx.repo.list(ctx, 'actors'),
    ctx.repo.list(ctx, 'policies'),
    ctx.repo.list(ctx, 'sources'),
  ]);
  const scopedArrangements = arrangements.filter((item) => entityIds.includes(item.entityId) && !item.archivedAt);
  const scopedIds = new Set(scopedArrangements.map((item) => item.id));
  const ownerName = (id: Id | null) => actors.find((actor) => actor.id === id)?.displayName ?? null;
  const scenarioResults = scenarios.filter((item) => scopedIds.has(item.arrangementId) && !item.archivedAt).map((item) => assessScenario(item, evidence, asOf));
  const currentPolicy = policies.filter((item) => item.status === 'APPROVED' && !item.archivedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const portfolio = currentPolicy ? aggregateRisk(scenarioResults, currentPolicy) : { worstScore: null, band: 'UNDETERMINED' as const, unknownCount: scenarioResults.length, aboveAppetiteCount: 0 };
  const scopedFindings = findings.filter((item) => scopedIds.has(item.arrangementId) && !item.archivedAt && item.state !== 'CLOSED' && item.state !== 'ACCEPTED');
  const concentration = concentrationReport(scopedArrangements, suppliers, functions, await ctx.repo.list(ctx, 'dependencies'));
  const slaRows = slas.filter((item) => scopedIds.has(item.arrangementId) && !item.archivedAt).map((sla) => evaluateSla(sla, measurements, ctx.now));
  const exitRows = exitPlans.filter((item) => scopedIds.has(item.arrangementId) && !item.archivedAt);
  return {
    generatedAt: ctx.now,
    asOf,
    entityIds,
    methodologyVersion: currentPolicy?.version ?? 'NO_APPROVED_POLICY',
    summary: {
      activeArrangements: scopedArrangements.filter((item) => item.stage === 'ACTIVE').length,
      criticalFunctions: functions.filter((item) => entityIds.includes(item.entityId) && item.criticality === 'CRITICAL_IMPORTANT' && !item.archivedAt).length,
      openFindings: scopedFindings.length,
      overdueFindings: scopedFindings.filter((item) => overdue(item.dueDate, asOf)).length,
      worstResidualScore: portfolio.worstScore,
      unknownRiskScenarios: portfolio.unknownCount,
      aboveAppetiteScenarios: portfolio.aboveAppetiteCount,
      breachedSlas: slaRows.filter((row) => row.status === 'BREACH').length,
      unknownSlas: slaRows.filter((row) => row.status === 'UNKNOWN' || row.status === 'STALE').length,
    },
    decisionQueue: decisions.filter((item) => scopedIds.has(item.arrangementId) && !item.archivedAt).map((item) => ({
      id: item.id,
      label: arrangements.find((arrangement) => arrangement.id === item.arrangementId)?.name ?? item.arrangementId,
      status: item.expiresOn && item.expiresOn < asOf ? 'EXPIRED' : item.outcome,
      owner: ownerName(item.approverId),
      detail: item.rationale,
      evidenceIds: [],
    })),
    riskRows: scenarios.filter((item) => scopedIds.has(item.arrangementId) && !item.archivedAt).map((scenario) => {
      const result = scenarioResults.find((item) => item.scenarioId === scenario.id);
      return { id: scenario.id, label: scenario.title, status: result?.residualBand ?? 'UNDETERMINED', owner: ownerName(scenario.ownerId), detail: scenario.consequence, evidenceIds: scenario.evidenceIds };
    }),
    concentrationRows: concentration.map((row) => ({
      id: row.supplierId,
      label: suppliers.find((supplier) => supplier.id === row.supplierId)?.legalName ?? row.supplierId,
      status: row.incomplete ? 'INCOMPLETE' : 'KNOWN',
      owner: null,
      detail: `${row.directArrangementCount} direct, ${row.indirectArrangementCount} indirect, ${row.criticalFunctionIds.length} critical functions`,
      evidenceIds: [],
    })),
    overdueRows: scopedFindings.filter((item) => overdue(item.dueDate, asOf)).map((item) => ({ id: item.id, label: item.title, status: item.state, owner: ownerName(item.ownerId), detail: item.action, evidenceIds: item.closureEvidenceIds })),
    exitRows: exitRows.map((plan) => {
      const readiness = exitReadiness(plan, asOf);
      return { id: plan.id, label: arrangements.find((item) => item.id === plan.arrangementId)?.name ?? plan.arrangementId, status: readiness.status, owner: ownerName(plan.ownerId), detail: readiness.gaps.join('; ') || 'Ready', evidenceIds: plan.evidenceIds };
    }),
    limitations: [
      'Browser-local synthetic demonstration; no server-side identity, segregation or assurance claim.',
      'Legal sources are retained for review and are not a certification or legal opinion.',
      'Unknown, stale or missing evidence is disclosed separately and never counted as met.',
      'No automatic regulatory filing or external enrichment is performed.',
    ],
    sourceRefs: sources.map((source) => `${source.code}: ${source.locator}`),
    synthetic: true,
  };
}

export function downloadReport(report: ExecutiveReport, format: 'JSON' | 'CSV' | 'PRINT'): void {
  if (format === 'JSON') {
    const blob = new Blob([canonicalJson(report)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tprm-executive-report-${report.asOf}.json`;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }
  if (format === 'CSV') {
    const rows = [
      ...report.riskRows.map((row) => ['RISK', row.label, row.status, row.owner, row.detail] as const),
      ...report.overdueRows.map((row) => ['OVERDUE', row.label, row.status, row.owner, row.detail] as const),
      ...report.exitRows.map((row) => ['EXIT', row.label, row.status, row.owner, row.detail] as const),
    ];
    const blob = new Blob([toCsv(['Section', 'Label', 'Status', 'Owner', 'Detail'], rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tprm-executive-report-${report.asOf}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    return;
  }
  const printWindow = window.open('', '_blank', 'noopener,noreferrer');
  if (!printWindow) throw new Error('Unable to open print view');
  printWindow.document.title = `TPRM report ${report.asOf}`;
  const heading = printWindow.document.createElement('h1');
  heading.textContent = 'TPRM executive report';
  const pre = printWindow.document.createElement('pre');
  pre.textContent = JSON.stringify(report, null, 2);
  printWindow.document.body.append(heading, pre);
  printWindow.document.close();
  printWindow.print();
}

export async function reportHash(report: ExecutiveReport): Promise<string> {
  return sha256(canonicalJson(report));
}
