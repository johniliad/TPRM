import type { Id, ISODate, Measurement, RecordBase, Review, Task } from '@/domain/types';
import { computeInherentRisk, addMonths, DEFAULT_RISK_CONFIG, type RiskScaleConfig } from '@/domain/inherentRisk';
import { evaluateSla, nextReviewDate, overdue } from '@/domain/monitoring';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireCurrentPolicy, requireRole } from './context';
import { deterministicUuid, recordBase } from './helpers';

function subtractDays(date: ISODate, days: number): ISODate {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

async function makeTask(ctx: ServiceContext, fields: Omit<Task, keyof RecordBase | 'id'>): Promise<Task> {
  const id = await deterministicUuid(`${ctx.workspaceId}:${fields.dedupeKey}`);
  return { ...recordBase(ctx.workspaceId, ctx.now, id), ...fields };
}

export async function deriveTasks(ctx: ServiceContext, asOf: ISODate): Promise<Task[]> {
  const [arrangements, reviews, slas, measurements, evidence, findings, decisions, changes, exitPlans, notifications, assessments, functions, policies, riskExceptions, obligations] = await Promise.all([
    ctx.repo.list(ctx, 'arrangements'),
    ctx.repo.list(ctx, 'reviews'),
    ctx.repo.list(ctx, 'slas'),
    ctx.repo.list(ctx, 'measurements'),
    ctx.repo.list(ctx, 'evidence'),
    ctx.repo.list(ctx, 'findings'),
    ctx.repo.list(ctx, 'decisions'),
    ctx.repo.list(ctx, 'changes'),
    ctx.repo.list(ctx, 'exitPlans'),
    ctx.repo.list(ctx, 'notifications'),
    ctx.repo.list(ctx, 'assessments'),
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'policies'),
    ctx.repo.list(ctx, 'riskExceptions'),
    ctx.repo.list(ctx, 'obligations'),
  ]);
  const tasks: Task[] = [];
  const approvedPolicy = policies.filter((item) => item.status === 'APPROVED' && !item.archivedAt).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const riskConfig: RiskScaleConfig = approvedPolicy?.riskConfig ?? DEFAULT_RISK_CONFIG;
  for (const arrangement of arrangements.filter((item) => !item.archivedAt)) {
    if (arrangement.stage === 'ACTIVE' || arrangement.stage === 'SUSPENDED') {
      const linkedFunctions = functions.filter((fn) => arrangement.functionIds.includes(fn.id));
      const inherent = computeInherentRisk(arrangement, linkedFunctions, riskConfig);
      const cadenceMonths = riskConfig.reassessMonths[String(inherent.tier) as '1' | '2' | '3'];
      const reviewed = assessments
        .filter((item) => item.arrangementId === arrangement.id && item.state === 'REVIEWED' && item.reviewedAt && !item.archivedAt)
        .sort((a, b) => (b.reviewedAt ?? '').localeCompare(a.reviewedAt ?? ''))[0] ?? null;
      const baseline = reviewed?.reviewedAt?.slice(0, 10) ?? arrangement.startDate ?? arrangement.createdAt.slice(0, 10);
      const dueDate = addMonths(baseline, cadenceMonths);
      if (dueDate <= asOf || addMonths(asOf, 3) >= dueDate) {
        const tier = inherent.tier;
        tasks.push(await makeTask(ctx, {
          arrangementId: arrangement.id,
          sourceType: 'arrangement',
          sourceId: arrangement.id,
          title: `Reassess tier ${tier} arrangement (cadence ${cadenceMonths} months): ${arrangement.name}`,
          ownerId: arrangement.ownerId,
          dueDate,
          state: 'OPEN',
          dedupeKey: `arrangement:${arrangement.id}:reassess:${dueDate}`,
        }));
      }
    }
    if (arrangement.renewalDate) {
      const dueDate = subtractDays(arrangement.renewalDate, arrangement.noticeDays ?? 0);
      tasks.push(await makeTask(ctx, { arrangementId: arrangement.id, sourceType: 'arrangement', sourceId: arrangement.id, title: `Review renewal and notice deadline for ${arrangement.name}`, ownerId: arrangement.ownerId, dueDate, state: 'OPEN', dedupeKey: `arrangement:${arrangement.id}:renewal:${dueDate}` }));
    }
  }
  for (const review of reviews.filter((item) => !item.completedAt && !item.archivedAt)) {
    tasks.push(await makeTask(ctx, { arrangementId: review.arrangementId, sourceType: 'review', sourceId: review.id, title: `Complete ${review.kind.toLowerCase().replace('_', ' ')} review`, ownerId: review.ownerId, dueDate: review.dueDate, state: 'OPEN', dedupeKey: `review:${review.id}:due:${review.dueDate}` }));
  }
  for (const sla of slas.filter((item) => !item.archivedAt)) {
    const status = evaluateSla(sla, measurements, ctx.now);
    if (status.status === 'BREACH' || status.status === 'STALE' || status.status === 'UNKNOWN') {
      tasks.push(await makeTask(ctx, { arrangementId: sla.arrangementId, sourceType: 'sla', sourceId: sla.id, title: `Resolve ${status.status.toLowerCase()} SLA measurement: ${sla.metric}`, ownerId: sla.ownerId, dueDate: asOf, state: 'OPEN', dedupeKey: `sla:${sla.id}:${status.status}:${asOf}` }));
    }
  }
  for (const item of evidence.filter((entry) => !entry.archivedAt && entry.expiresOn !== null)) {
    if (item.expiresOn && item.expiresOn <= asOf) {
      tasks.push(await makeTask(ctx, { arrangementId: null, sourceType: 'evidence', sourceId: item.id, title: `Refresh or retire expired evidence: ${item.title}`, ownerId: item.validatedBy ?? ctx.actorId, dueDate: item.expiresOn, state: 'OPEN', dedupeKey: `evidence:${item.id}:expired:${item.expiresOn}` }));
    }
  }
  for (const finding of findings.filter((item) => !item.archivedAt && item.state !== 'CLOSED' && item.state !== 'ACCEPTED' && overdue(item.dueDate, asOf))) {
    tasks.push(await makeTask(ctx, { arrangementId: finding.arrangementId, sourceType: 'finding', sourceId: finding.id, title: `Escalate overdue finding: ${finding.title}`, ownerId: finding.ownerId, dueDate: finding.dueDate, state: 'OPEN', dedupeKey: `finding:${finding.id}:overdue:${finding.dueDate}` }));
  }
  for (const decision of decisions.filter((item) => !item.archivedAt && item.expiresOn !== null)) {
    if (decision.expiresOn && decision.expiresOn <= asOf) {
      tasks.push(await makeTask(ctx, { arrangementId: decision.arrangementId, sourceType: 'decision', sourceId: decision.id, title: 'Reassess expired third-party risk decision', ownerId: decision.approverId, dueDate: decision.expiresOn, state: 'OPEN', dedupeKey: `decision:${decision.id}:expired:${decision.expiresOn}` }));
    }
  }
  for (const change of changes.filter((item) => item.outcome === 'PENDING' && !item.archivedAt)) {
    const dueDate = change.proposedEffectiveAt?.slice(0, 10) ?? null;
    tasks.push(await makeTask(ctx, { arrangementId: change.arrangementId, sourceType: 'material-change', sourceId: change.id, title: 'Decide pending material supplier change', ownerId: ctx.actorId, dueDate, state: 'OPEN', dedupeKey: `material-change:${change.id}:pending:${dueDate ?? 'none'}` }));
  }
  for (const plan of exitPlans.filter((item) => !item.archivedAt && item.testDue !== null)) {
    if (plan.testDue && plan.testDue <= asOf && plan.testOutcome !== 'PASS') {
      tasks.push(await makeTask(ctx, { arrangementId: plan.arrangementId, sourceType: 'exit-plan', sourceId: plan.id, title: 'Complete overdue exit plan test', ownerId: plan.ownerId, dueDate: plan.testDue, state: 'OPEN', dedupeKey: `exit-plan:${plan.id}:test:${plan.testDue}` }));
    }
  }
  for (const notification of notifications.filter((item) => !item.archivedAt && item.classification !== 'NOT_REPORTABLE' && !item.submittedAt && item.deadlineAt !== null)) {
    const dueDate = notification.deadlineAt?.slice(0, 10) ?? null;
    tasks.push(await makeTask(ctx, { arrangementId: null, sourceType: 'notification', sourceId: notification.id, title: `Confirm external notification status: ${notification.kind}`, ownerId: notification.reviewerId ?? ctx.actorId, dueDate, state: 'OPEN', dedupeKey: `notification:${notification.id}:deadline:${dueDate}` }));
  }
  for (const exception of riskExceptions.filter((item) => !item.archivedAt && item.state === 'ACTIVE')) {
    if (exception.expiresOn <= asOf) {
      tasks.push(await makeTask(ctx, { arrangementId: exception.arrangementId, sourceType: 'risk-exception', sourceId: exception.id, title: `Expired risk acceptance requires re-decision: ${exception.title}`, ownerId: exception.approverId, dueDate: exception.expiresOn, state: 'OPEN', dedupeKey: `risk-exception:${exception.id}:expired:${exception.expiresOn}` }));
    } else {
      const warningDate = subtractDays(exception.expiresOn, 30);
      if (warningDate <= asOf) {
        tasks.push(await makeTask(ctx, { arrangementId: exception.arrangementId, sourceType: 'risk-exception', sourceId: exception.id, title: `Risk acceptance expires ${exception.expiresOn} - prepare re-decision: ${exception.title}`, ownerId: exception.approverId, dueDate: exception.expiresOn, state: 'OPEN', dedupeKey: `risk-exception:${exception.id}:expiring:${exception.expiresOn}` }));
      }
    }
  }
  for (const obligation of obligations.filter((item) => !item.archivedAt && item.state === 'OPEN' && item.dueDate !== null)) {
    if (obligation.dueDate && obligation.dueDate <= asOf) {
      tasks.push(await makeTask(ctx, { arrangementId: obligation.arrangementId, sourceType: 'obligation', sourceId: obligation.id, title: `Contract obligation due: ${obligation.title}`, ownerId: obligation.ownerId, dueDate: obligation.dueDate, state: 'OPEN', dedupeKey: `obligation:${obligation.id}:due:${obligation.dueDate}` }));
    }
  }
  return tasks;
}

export async function recordMeasurement(ctx: ServiceContext, input: Omit<Measurement, keyof RecordBase>): Promise<Measurement> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER']);
  const measurements = await ctx.repo.list(ctx, 'measurements');
  const overlap = measurements.some((item) => item.slaId === input.slaId && !item.archivedAt && input.periodStart < item.periodEnd && input.periodEnd > item.periodStart);
  if (overlap) throw new ValidationError('Measurement period overlaps an existing measurement; create a versioned correction instead');
  const record: Measurement = { ...recordBase(ctx.workspaceId, ctx.now), ...input };
  return ctx.repo.create(ctx, 'measurements', record, { expectedRevision: null, rationale: 'Record SLA measurement with supporting evidence' });
}

export async function completeReview(ctx: ServiceContext, reviewId: Id, conclusion: string, evidenceIds: Id[]): Promise<Review> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'AUDITOR']);
  const review = await ctx.repo.get(ctx, 'reviews', reviewId);
  if (!review) throw new ValidationError('Review not found');
  const policy = await requireCurrentPolicy(ctx);
  const updated = await ctx.repo.update(ctx, 'reviews', reviewId, {
    completedAt: ctx.now,
    conclusion,
    evidenceIds,
  }, { expectedRevision: review.revision, rationale: 'Complete scheduled arrangement review' });
  const nextDue = nextReviewDate(ctx.now.slice(0, 10), policy.reviewDays.MODERATE);
  const next: Review = {
    ...recordBase(ctx.workspaceId, ctx.now),
    arrangementId: review.arrangementId,
    kind: review.kind,
    dueDate: nextDue,
    completedAt: null,
    ownerId: review.ownerId,
    conclusion: '',
    evidenceIds: [],
  };
  await ctx.repo.create(ctx, 'reviews', next, { expectedRevision: null, rationale: 'Schedule next policy-based review' });
  return updated;
}


export async function completeTask(ctx: ServiceContext, taskId: Id, rationale: string): Promise<Task> {
  const task = await ctx.repo.get(ctx, 'tasks', taskId);
  if (!task) throw new ValidationError('Task not found');
  if (task.state !== 'OPEN') throw new ValidationError('Only open tasks can be completed');
  return ctx.repo.update(ctx, 'tasks', taskId, { state: 'DONE' }, { expectedRevision: task.revision, rationale });
}

export async function cancelTask(ctx: ServiceContext, taskId: Id, rationale: string): Promise<Task> {
  const task = await ctx.repo.get(ctx, 'tasks', taskId);
  if (!task) throw new ValidationError('Task not found');
  if (task.state !== 'OPEN') throw new ValidationError('Only open tasks can be cancelled');
  return ctx.repo.update(ctx, 'tasks', taskId, { state: 'CANCELLED' }, { expectedRevision: task.revision, rationale });
}

export async function refreshMonitoring(ctx: ServiceContext): Promise<{ created: number; existing: number; overdue: number }> {
  const asOf = ctx.now.slice(0, 10);
  const [derived, existingTasks] = await Promise.all([deriveTasks(ctx, asOf), ctx.repo.list(ctx, 'tasks')]);
  const existingKeys = new Set(existingTasks.filter((task) => !task.archivedAt).map((task) => task.dedupeKey));
  let created = 0;
  let existing = 0;
  for (const task of derived) {
    if (existingKeys.has(task.dedupeKey)) {
      existing += 1;
      continue;
    }
    await ctx.repo.create(ctx, 'tasks', task, { expectedRevision: null, rationale: 'Refresh deterministic monitoring work item' });
    created += 1;
  }
  const overdueCount = derived.filter((task) => task.dueDate !== null && overdue(task.dueDate, asOf)).length;
  return { created, existing, overdue: overdueCount };
}
