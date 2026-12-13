import type { Arrangement, Id, LifecycleStage, MaterialChange, RecordBase, Task } from '@/domain/types';
import { arrangementCriticality, controlApplicability } from '@/domain/applicability';
import { evaluateResponse } from '@/domain/evidence';
import { assessScenario } from '@/domain/risk';
import { checkTransition, type GateContext } from '@/domain/lifecycle';
import { canonicalJson, sha256 } from '@/storage/audit';
import { GateError, ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';
import { recordBase, compareByUpdatedAt, deterministicUuid } from './helpers';

export async function createArrangement(ctx: ServiceContext, input: Omit<Arrangement, keyof RecordBase>): Promise<Arrangement> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER']);
  const record: Arrangement = {
    ...recordBase(ctx.workspaceId, ctx.now),
    ...input,
    stage: 'DRAFT',
  };
  return ctx.repo.create(ctx, 'arrangements', record, { expectedRevision: null, rationale: 'Create arrangement inventory record' });
}

export async function computeArrangementSnapshotHash(ctx: ServiceContext, arrangementId: Id): Promise<{ hash: string; canonical: string }> {
  const arrangement = await ctx.repo.get(ctx, 'arrangements', arrangementId);
  if (!arrangement) throw new ValidationError('Arrangement not found');
  const [functions, dependencies, assessments, responses, evidence, scenarios, scopes, policies, contracts, exitPlans] = await Promise.all([
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'dependencies'),
    ctx.repo.list(ctx, 'assessments'),
    ctx.repo.list(ctx, 'responses'),
    ctx.repo.list(ctx, 'evidence'),
    ctx.repo.list(ctx, 'scenarios'),
    ctx.repo.list(ctx, 'scopeDecisions'),
    ctx.repo.list(ctx, 'policies'),
    ctx.repo.list(ctx, 'contracts'),
    ctx.repo.list(ctx, 'exitPlans'),
  ]);
  const relevantAssessments = assessments.filter((item) => item.arrangementId === arrangementId);
  const relevantAssessmentIds = relevantAssessments.map((item) => item.id);
  const material = {
    arrangement,
    functions: functions.filter((item) => arrangement.functionIds.includes(item.id)),
    dependencies: dependencies.filter((item) => item.arrangementId === arrangementId),
    assessments: relevantAssessments,
    responses: responses.filter((item) => relevantAssessmentIds.includes(item.assessmentId)),
    evidenceIds: evidence.filter((item) => responses.some((response) => response.evidenceIds.includes(item.id))).map((item) => ({ id: item.id, level: item.level, scope: item.scope, issuedOn: item.issuedOn, expiresOn: item.expiresOn, validatedAt: item.validatedAt, validatedBy: item.validatedBy })),
    scenarios: scenarios.filter((item) => item.arrangementId === arrangementId),
    scopes: scopes.filter((item) => item.entityId === arrangement.entityId),
    policies,
    contracts: contracts.filter((item) => item.arrangementId === arrangementId),
    exitPlans: exitPlans.filter((item) => item.arrangementId === arrangementId),
  };
  const canonical = canonicalJson(material);
  return { hash: await sha256(canonical), canonical };
}

export async function getGateContext(ctx: ServiceContext, arrangementId: Id): Promise<GateContext> {
  const arrangement = await ctx.repo.get(ctx, 'arrangements', arrangementId);
  if (!arrangement) throw new ValidationError('Arrangement not found');
  const [functions, assessments, decisions, contracts, findings, exitPlans, policies, controls, responses, evidence, scenarios, scopes] = await Promise.all([
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'assessments'),
    ctx.repo.list(ctx, 'decisions'),
    ctx.repo.list(ctx, 'contracts'),
    ctx.repo.list(ctx, 'findings'),
    ctx.repo.list(ctx, 'exitPlans'),
    ctx.repo.list(ctx, 'policies'),
    ctx.repo.list(ctx, 'controls'),
    ctx.repo.list(ctx, 'responses'),
    ctx.repo.list(ctx, 'evidence'),
    ctx.repo.list(ctx, 'scenarios'),
    ctx.repo.list(ctx, 'scopeDecisions'),
  ]);
  const arrangementAssessments = assessments.filter((item) => item.arrangementId === arrangementId && !item.archivedAt);
  const assessment = compareByUpdatedAt(arrangementAssessments);
  const arrangementDecisions = decisions.filter((item) => item.arrangementId === arrangementId && !item.archivedAt).sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
  const decision = arrangementDecisions[0] ?? null;
  const contract = compareByUpdatedAt(contracts.filter((item) => item.arrangementId === arrangementId && !item.archivedAt));
  const exitPlan = compareByUpdatedAt(exitPlans.filter((item) => item.arrangementId === arrangementId && !item.archivedAt));
  const policy = policies.filter((item) => item.status === 'APPROVED' && !item.archivedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const linkedFunctions = functions.filter((item) => arrangement.functionIds.includes(item.id));
  const criticality = arrangementCriticality(arrangement, linkedFunctions);
  const controlBlockers: string[] = [];
  if (assessment && policy) {
    const assessmentResponses = responses.filter((item) => item.assessmentId === assessment.id);
    for (const controlId of assessment.controlIds) {
      const control = controls.find((item) => item.id === controlId);
      if (!control) {
        controlBlockers.push(`Control ${controlId} is missing from the current catalogue`);
        continue;
      }
      const applicability = controlApplicability(control, arrangement, linkedFunctions, scopes);
      if (applicability === 'REVIEW_REQUIRED' && control.mandatory) controlBlockers.push(`${control.code}: applicability requires review`);
      if (applicability !== 'APPLICABLE') continue;
      const result = evaluateResponse(control, assessmentResponses.find((item) => item.controlId === controlId), evidence, ctx.now.slice(0, 10), policy.mandatoryEvidenceLevel);
      if (result.blocker) controlBlockers.push(`${control.code}: ${result.reasons.join('; ') || 'mandatory control unresolved'}`);
    }
  }
  const riskBlockers: string[] = [];
  for (const scenario of scenarios.filter((item) => item.arrangementId === arrangementId && !item.archivedAt)) {
    const result = assessScenario(scenario, evidence, ctx.now.slice(0, 10));
    riskBlockers.push(...result.issues.map((issue) => `${scenario.title}: ${issue}`));
  }
  const snapshot = await computeArrangementSnapshotHash(ctx, arrangementId);
  return {
    arrangement,
    assessment,
    decision,
    contract,
    findings: findings.filter((item) => item.arrangementId === arrangementId && !item.archivedAt),
    exitPlan,
    criticality,
    policy,
    controlBlockers,
    riskBlockers,
    snapshotHash: snapshot.hash,
    asOf: ctx.now.slice(0, 10),
  };
}

export async function transitionArrangement(ctx: ServiceContext, arrangementId: Id, target: LifecycleStage, expectedRevision: number, rationale: string): Promise<Arrangement> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER']);
  const gateContext = await getGateContext(ctx, arrangementId);
  const result = checkTransition(target, gateContext);
  if (!result.allowed) throw new GateError(result.blockers);
  const updated = await ctx.repo.update(ctx, 'arrangements', arrangementId, { stage: target }, { expectedRevision, rationale });
  if (target === 'EXITING') {
    const checklist = [
      ['data-return', 'Obtain written confirmation of data return from the supplier'],
      ['data-destruction', 'Obtain data destruction certificate or written attestation from the supplier'],
      ['access-revocation', 'Confirm revocation of all supplier access: accounts, VPN, API keys, physical badges'],
      ['dependency-removal', 'Verify removal of nth-party dependencies recorded for this arrangement'],
      ['final-review', 'Complete final review: lessons learned, recurring issues, records retention decision'],
    ] as const;
    const existingTasks = await ctx.repo.list(ctx, 'tasks');
    for (const [key, title] of checklist) {
      const dedupeKey = `offboard:${arrangementId}:${key}`;
      if (existingTasks.some((task) => task.dedupeKey === dedupeKey && !task.archivedAt)) continue;
      const task: Task = {
        ...recordBase(ctx.workspaceId, ctx.now, await deterministicUuid(`${ctx.workspaceId}:${dedupeKey}`)),
        arrangementId,
        sourceType: 'offboarding',
        sourceId: arrangementId,
        title: `[Offboarding] ${title}`,
        ownerId: gateContext.arrangement.ownerId,
        dueDate: null,
        state: 'OPEN',
        dedupeKey,
      };
      await ctx.repo.create(ctx, 'tasks', task, { expectedRevision: null, rationale: 'Generate offboarding checklist item on exit transition' });
    }
  }
  return updated;
}

export async function registerMaterialChange(ctx: ServiceContext, input: Omit<MaterialChange, keyof RecordBase>): Promise<MaterialChange> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER']);
  const record: MaterialChange = { ...recordBase(ctx.workspaceId, ctx.now), ...input, outcome: 'PENDING', reviewerId: null, decisionAt: null };
  const created = await ctx.repo.create(ctx, 'changes', record, { expectedRevision: null, rationale: 'Register material supplier change notice' });
  const dueDate = input.proposedEffectiveAt?.slice(0, 10) ?? null;
  const dedupeKey = `material-change:${created.id}:review:${dueDate ?? 'no-date'}`;
  const task: Task = {
    ...recordBase(ctx.workspaceId, ctx.now, await deterministicUuid(dedupeKey)),
    arrangementId: input.arrangementId,
    sourceType: 'material-change',
    sourceId: created.id,
    title: 'Review pending material change before approval or objection deadline',
    ownerId: ctx.actorId,
    dueDate,
    state: 'OPEN',
    dedupeKey,
  };
  await ctx.repo.create(ctx, 'tasks', task, { expectedRevision: null, rationale: 'Create material change review task' });
  return created;
}

export async function resolveMaterialChange(ctx: ServiceContext, changeId: Id, outcome: 'APPROVED' | 'OBJECTED' | 'REJECTED', rationale: string, evidenceIds: Id[]): Promise<MaterialChange> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const existing = await ctx.repo.get(ctx, 'changes', changeId);
  if (!existing) throw new ValidationError('Material change not found');
  const updated = await ctx.repo.update(ctx, 'changes', changeId, {
    outcome,
    reviewerId: ctx.actorId,
    decisionAt: ctx.now,
    evidenceIds: [...new Set([...existing.evidenceIds, ...evidenceIds])],
  }, { expectedRevision: existing.revision, rationale });
  if (outcome === 'OBJECTED' || outcome === 'REJECTED') {
    const dedupeKey = `material-change:${changeId}:escalate:${ctx.now.slice(0, 10)}`;
    const task: Task = {
      ...recordBase(ctx.workspaceId, ctx.now, await deterministicUuid(dedupeKey)),
      arrangementId: existing.arrangementId,
      sourceType: 'material-change',
      sourceId: changeId,
      title: `Escalate ${outcome.toLowerCase()} supplier change and assess contractual or exit response`,
      ownerId: ctx.actorId,
      dueDate: null,
      state: 'OPEN',
      dedupeKey,
    };
    await ctx.repo.create(ctx, 'tasks', task, { expectedRevision: null, rationale: 'Create escalation work item for objected material change' });
  }
  return updated;
}
