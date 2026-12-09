import type { Decision, Id, ISODate } from '@/domain/types';
import { assessScenario } from '@/domain/risk';
import { ConflictError, ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireCurrentPolicy, requireIndependentReviewer, requireRole } from './context';
import { recordBase } from './helpers';
import { computeArrangementSnapshotHash, getGateContext } from './arrangements';
import { snapshotAssessment } from './assessments';

async function riskAboveAppetite(ctx: ServiceContext, arrangementId: Id): Promise<boolean> {
  const [scenarios, evidence, policy] = await Promise.all([
    ctx.repo.list(ctx, 'scenarios'),
    ctx.repo.list(ctx, 'evidence'),
    requireCurrentPolicy(ctx),
  ]);
  return scenarios
    .filter((scenario) => scenario.arrangementId === arrangementId && !scenario.archivedAt)
    .some((scenario) => {
      const result = assessScenario(scenario, evidence, ctx.now.slice(0, 10));
      return result.residualScore === null || result.residualScore > policy.maxAcceptableScore;
    });
}

export async function proposeDecision(ctx: ServiceContext, assessmentId: Id): Promise<{ snapshotHash: string; blockers: string[]; waivable: string[]; aboveAppetite: boolean }> {
  requireRole(ctx, ['ADMIN', 'APPROVER', 'RISK_REVIEWER']);
  const assessment = await ctx.repo.get(ctx, 'assessments', assessmentId);
  if (!assessment) throw new ValidationError('Assessment not found');
  const snapshot = await snapshotAssessment(ctx, assessmentId, ctx.now.slice(0, 10));
  const gate = await getGateContext(ctx, assessment.arrangementId);
  return {
    snapshotHash: snapshot.hash,
    blockers: snapshot.blockers,
    waivable: gate.controlBlockers.filter((blocker) => blocker.startsWith('METH-') || blocker.includes('non-mandatory policy')),
    aboveAppetite: await riskAboveAppetite(ctx, assessment.arrangementId),
  };
}

export async function recordDecision(
  ctx: ServiceContext,
  input: { assessmentId: Id; outcome: Decision['outcome']; rationale: string; conditionIds: Id[]; expiresOn: ISODate | null; expectedSnapshotHash: string },
): Promise<Decision> {
  requireRole(ctx, ['ADMIN', 'APPROVER']);
  const assessment = await ctx.repo.get(ctx, 'assessments', input.assessmentId);
  if (!assessment) throw new ValidationError('Assessment not found');
  if (assessment.state !== 'REVIEWED') throw new ValidationError('Decision requires a reviewed assessment');
  const policy = await requireCurrentPolicy(ctx);
  requireIndependentReviewer(ctx, assessment.assessorId, policy.segregationRequired);
  const currentSnapshot = await computeArrangementSnapshotHash(ctx, assessment.arrangementId);
  if (currentSnapshot.hash !== input.expectedSnapshotHash) throw new ConflictError('Assessment snapshot is stale; refresh the decision proposal');
  const gate = await getGateContext(ctx, assessment.arrangementId);
  const statutoryBlockers = [...gate.controlBlockers, ...gate.riskBlockers];
  if ((input.outcome === 'APPROVE' || input.outcome === 'CONDITIONAL') && statutoryBlockers.length > 0) {
    throw new ValidationError(`Cannot approve while mandatory or legal blockers remain unresolved: ${statutoryBlockers[0]}`);
  }
  const findings = await ctx.repo.list(ctx, 'findings');
  for (const conditionId of input.conditionIds) {
    const finding = findings.find((item) => item.id === conditionId && item.arrangementId === assessment.arrangementId && !item.archivedAt);
    if (!finding) throw new ValidationError('Decision condition must reference a finding on the same arrangement');
  }
  if (input.outcome === 'CONDITIONAL' && input.conditionIds.length === 0) throw new ValidationError('Conditional approval requires explicit waivable policy conditions');
  const aboveAppetite = await riskAboveAppetite(ctx, assessment.arrangementId);
  if ((input.outcome === 'APPROVE' || input.outcome === 'CONDITIONAL') && aboveAppetite && !input.expiresOn) {
    throw new ValidationError('Above-appetite approval requires explicit authorised expiry');
  }
  const existing = (await ctx.repo.list(ctx, 'decisions'))
    .filter((decision) => decision.arrangementId === assessment.arrangementId && !decision.archivedAt)
    .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt))[0] ?? null;
  const record: Decision = {
    ...recordBase(ctx.workspaceId, ctx.now),
    arrangementId: assessment.arrangementId,
    assessmentId: input.assessmentId,
    snapshotHash: input.expectedSnapshotHash,
    outcome: input.outcome,
    rationale: input.rationale,
    conditions: input.conditionIds,
    approverId: ctx.actorId,
    decidedAt: ctx.now,
    expiresOn: input.expiresOn,
    supersedesId: existing?.id ?? null,
  };
  return ctx.repo.create(ctx, 'decisions', record, { expectedRevision: null, rationale: input.outcome === 'REJECT' ? 'Record rejection decision' : 'Record risk decision' });
}

export async function currentDecision(ctx: ServiceContext, arrangementId: Id): Promise<{ decision: Decision | null; valid: boolean; reasons: string[] }> {
  const decisions = (await ctx.repo.list(ctx, 'decisions'))
    .filter((decision) => decision.arrangementId === arrangementId && !decision.archivedAt)
    .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
  const decision = decisions[0] ?? null;
  if (!decision) return { decision: null, valid: false, reasons: ['No decision recorded'] };
  const reasons: string[] = [];
  if (decision.expiresOn && decision.expiresOn < ctx.now.slice(0, 10)) reasons.push('Decision has expired');
  const snapshot = await computeArrangementSnapshotHash(ctx, arrangementId);
  if (snapshot.hash !== decision.snapshotHash) reasons.push('Material inputs changed after the decision snapshot');
  const findings = await ctx.repo.list(ctx, 'findings');
  for (const conditionId of decision.conditions) {
    const condition = findings.find((item) => item.id === conditionId);
    if (!condition) reasons.push('A decision condition is missing');
    else if (condition.state !== 'CLOSED' && condition.state !== 'ACCEPTED' && condition.dueDate < ctx.now.slice(0, 10)) reasons.push(`Decision condition "${condition.title}" is overdue`);
  }
  return { decision, valid: reasons.length === 0, reasons };
}
