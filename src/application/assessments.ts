import type { Answer, Assessment, AssessmentSnapshot, ControlResponse, Id, ISODate } from '@/domain/types';
import { controlApplicability } from '@/domain/applicability';
import { computeInherentRisk, controlIncludedAtDepth, tierRequirements, DEFAULT_RISK_CONFIG } from '@/domain/inherentRisk';
import { ConflictError, ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireIndependentReviewer, requireRole, requireCurrentPolicy } from './context';
import { recordBase } from './helpers';
import { computeArrangementSnapshotHash, getGateContext } from './arrangements';

export async function createAssessment(ctx: ServiceContext, arrangementId: Id): Promise<Assessment> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER']);
  const arrangement = await ctx.repo.get(ctx, 'arrangements', arrangementId);
  if (!arrangement) throw new ValidationError('Arrangement not found');
  const [controls, functions, scopes, policy] = await Promise.all([
    ctx.repo.list(ctx, 'controls'),
    ctx.repo.list(ctx, 'functions'),
    ctx.repo.list(ctx, 'scopeDecisions'),
    requireCurrentPolicy(ctx),
  ]);
  const linkedFunctions = functions.filter((item) => arrangement.functionIds.includes(item.id));
  const riskConfig = policy.riskConfig ?? DEFAULT_RISK_CONFIG;
  const inherent = computeInherentRisk(arrangement, linkedFunctions, riskConfig);
  const requirements = tierRequirements(inherent.tier, riskConfig);
  const applicableControlIds = controls
    .filter((control) => !control.archivedAt)
    .filter((control) => {
      const applicability = controlApplicability(control, arrangement, linkedFunctions, scopes);
      return applicability === 'APPLICABLE' || applicability === 'REVIEW_REQUIRED';
    })
    .filter((control) => controlIncludedAtDepth(control, requirements.assessmentDepth))
    .map((control) => control.id)
    .sort();
  if (applicableControlIds.length === 0) throw new ValidationError('No controls are applicable; resolve scope before assessment');
  const record: Assessment = {
    ...recordBase(ctx.workspaceId, ctx.now),
    arrangementId,
    policyVersionId: policy.id,
    controlIds: applicableControlIds,
    templateVersion: `T1-2026-07-tier${inherent.tier}-${requirements.assessmentDepth.toLowerCase()}`,
    state: 'DRAFT',
    assessorId: ctx.actorId,
    reviewerId: null,
    submittedAt: null,
    reviewedAt: null,
  };
  return ctx.repo.create(ctx, 'assessments', record, { expectedRevision: null, rationale: 'Create arrangement assessment with frozen control scope' });
}

export async function saveResponse(
  ctx: ServiceContext,
  assessmentId: Id,
  controlId: Id,
  input: { answer: Answer; explanation: string; evidenceIds: Id[]; naRationale: string | null },
  expectedRevision: number | null,
): Promise<ControlResponse> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER', 'BUSINESS_OWNER']);
  const assessment = await ctx.repo.get(ctx, 'assessments', assessmentId);
  if (!assessment) throw new ValidationError('Assessment not found');
  if (assessment.state !== 'DRAFT') throw new ValidationError('Responses can only be edited while the assessment is draft');
  if (!assessment.controlIds.includes(controlId)) throw new ValidationError('Control is outside the frozen assessment scope');
  const existing = (await ctx.repo.list(ctx, 'responses')).find((item) => item.assessmentId === assessmentId && item.controlId === controlId && !item.archivedAt);
  if (!existing) {
    const record: ControlResponse = {
      ...recordBase(ctx.workspaceId, ctx.now),
      assessmentId,
      controlId,
      answer: input.answer,
      explanation: input.explanation,
      evidenceIds: input.evidenceIds,
      reviewerId: null,
      reviewedAt: null,
      naRationale: input.naRationale,
      naApprovedBy: null,
    };
    return ctx.repo.create(ctx, 'responses', record, { expectedRevision: null, rationale: 'Save assessment control response' });
  }
  if (expectedRevision !== null && expectedRevision !== existing.revision) throw new ConflictError('Response was changed by another writer');
  return ctx.repo.update(ctx, 'responses', existing.id, {
    answer: input.answer,
    explanation: input.explanation,
    evidenceIds: input.evidenceIds,
    naRationale: input.naRationale,
  }, { expectedRevision: existing.revision, rationale: 'Update assessment control response' });
}

export async function approveNotApplicable(ctx: ServiceContext, responseId: Id, rationale: string): Promise<ControlResponse> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER']);
  const response = await ctx.repo.get(ctx, 'responses', responseId);
  if (!response) throw new ValidationError('Response not found');
  if (response.answer !== 'NA') throw new ValidationError('Only NA responses require NA approval');
  requireIndependentReviewer(ctx, response.updatedAt ? response.assessmentId : response.assessmentId, false);
  return ctx.repo.update(ctx, 'responses', responseId, {
    reviewerId: ctx.actorId,
    reviewedAt: ctx.now,
    naApprovedBy: ctx.actorId,
    naRationale: rationale,
  }, { expectedRevision: response.revision, rationale: 'Independently approve not-applicable response' });
}

export async function submitAssessment(ctx: ServiceContext, assessmentId: Id): Promise<Assessment> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER', 'SECURITY_REVIEWER', 'BUSINESS_OWNER']);
  const assessment = await ctx.repo.get(ctx, 'assessments', assessmentId);
  if (!assessment) throw new ValidationError('Assessment not found');
  if (assessment.state !== 'DRAFT') throw new ValidationError('Only draft assessments can be submitted');
  return ctx.repo.update(ctx, 'assessments', assessmentId, {
    state: 'SUBMITTED',
    submittedAt: ctx.now,
  }, { expectedRevision: assessment.revision, rationale: 'Submit assessment for independent review; unanswered controls remain visible as unknown' });
}

export async function reviewAssessment(ctx: ServiceContext, assessmentId: Id, rationale: string): Promise<Assessment> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER']);
  const assessment = await ctx.repo.get(ctx, 'assessments', assessmentId);
  if (!assessment) throw new ValidationError('Assessment not found');
  if (assessment.state !== 'SUBMITTED') throw new ValidationError('Only submitted assessments can be reviewed');
  const policy = await requireCurrentPolicy(ctx);
  requireIndependentReviewer(ctx, assessment.assessorId, policy.segregationRequired);
  return ctx.repo.update(ctx, 'assessments', assessmentId, {
    state: 'REVIEWED',
    reviewerId: ctx.actorId,
    reviewedAt: ctx.now,
  }, { expectedRevision: assessment.revision, rationale });
}

export async function snapshotAssessment(ctx: ServiceContext, assessmentId: Id, asOf: ISODate): Promise<{ hash: string; canonical: string; blockers: string[] }> {
  const assessment = await ctx.repo.get(ctx, 'assessments', assessmentId);
  if (!assessment) throw new ValidationError('Assessment not found');
  const snapshotMaterial = await computeArrangementSnapshotHash(ctx, assessment.arrangementId);
  const gate = await getGateContext(ctx, assessment.arrangementId);
  const blockers = [...gate.controlBlockers, ...gate.riskBlockers].map((item) => item.slice(0, 1_900));
  const record: AssessmentSnapshot = {
    ...recordBase(ctx.workspaceId, ctx.now),
    assessmentId,
    hash: snapshotMaterial.hash,
    canonical: snapshotMaterial.canonical,
    capturedAt: ctx.now,
    blockers,
  };
  await ctx.repo.create(ctx, 'snapshots', record, { expectedRevision: null, rationale: `Capture immutable assessment snapshot as of ${asOf}` });
  return { hash: snapshotMaterial.hash, canonical: snapshotMaterial.canonical, blockers };
}
