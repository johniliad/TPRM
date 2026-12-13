import type { Arrangement, BusinessFunction, Evidence, Supplier } from '@/domain/types';
import { ValidationError } from '@/storage/repository';
import type { ServiceContext } from './context';
import { requireRole } from './context';

/**
 * General-purpose record correction/update services.
 *
 * Rationale discipline: every update carries an operator-supplied rationale in
 * the operator's own words. Boilerplate rationales would hollow out the audit
 * chain - the UI is expected to prompt for a real reason, and these services
 * reject trivially empty ones.
 */

function requireRationale(rationale: string): void {
  if (rationale.trim().length < 10) {
    throw new ValidationError('A specific rationale of at least 10 characters is required - record why this correction is being made, in your own words.');
  }
}

/** Arrangement facts are editable in every stage; stage itself is NOT editable here (lifecycle transitions only). */
export type ArrangementFactsPatch = Partial<Pick<Arrangement,
  'name' | 'reference' | 'serviceKind' | 'serviceTypeCode' | 'ownerId' | 'functionIds'
  | 'startDate' | 'endDate' | 'renewalDate' | 'noticeDays'
  | 'deliveryCountries' | 'processingCountries' | 'storageCountries'
  | 'personalData' | 'dataClasses' | 'substitutability' | 'alternatives'
  | 'annualCostMinor' | 'currency' | 'accessLevel'
>>;

export async function updateArrangementFacts(
  ctx: ServiceContext,
  arrangementId: string,
  patch: ArrangementFactsPatch,
  expectedRevision: number,
  rationale: string,
): Promise<Arrangement> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER']);
  requireRationale(rationale);
  const existing = await ctx.repo.get(ctx, 'arrangements', arrangementId);
  if (!existing) throw new ValidationError('Arrangement not found');
  if (existing.archivedAt) throw new ValidationError('Archived arrangements cannot be edited - restore or recreate instead');
  const forbidden = patch as Record<string, unknown>;
  for (const key of ['stage', 'id', 'workspaceId', 'entityId', 'supplierId']) {
    if (key in forbidden) throw new ValidationError(`${key} cannot be changed through facts editing`);
  }
  if (patch.endDate && patch.startDate && patch.endDate < patch.startDate) {
    throw new ValidationError('End date cannot be before start date');
  }
  if (patch.renewalDate && patch.startDate && patch.renewalDate < patch.startDate) {
    throw new ValidationError('Renewal date cannot be before start date');
  }
  return ctx.repo.update(ctx, 'arrangements', arrangementId, patch, { expectedRevision, rationale });
}

export type SupplierPatch = Partial<Pick<Supplier,
  'legalName' | 'tradingName' | 'country' | 'identifierType' | 'identifier'
  | 'website' | 'contactRole' | 'contactEmail' | 'notes'
>>;

export async function updateSupplier(
  ctx: ServiceContext,
  supplierId: string,
  patch: SupplierPatch,
  expectedRevision: number,
  rationale: string,
): Promise<Supplier> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER']);
  requireRationale(rationale);
  const existing = await ctx.repo.get(ctx, 'suppliers', supplierId);
  if (!existing) throw new ValidationError('Supplier not found');
  if (existing.archivedAt) throw new ValidationError('Archived suppliers cannot be edited');
  return ctx.repo.update(ctx, 'suppliers', supplierId, patch, { expectedRevision, rationale });
}

export type FunctionPatch = Partial<Pick<BusinessFunction,
  'name' | 'ownerId' | 'criticality' | 'criticalityRationale' | 'rtoHours' | 'impactToleranceHours'
>>;

export async function updateFunction(
  ctx: ServiceContext,
  functionId: string,
  patch: FunctionPatch,
  expectedRevision: number,
  rationale: string,
): Promise<BusinessFunction> {
  requireRole(ctx, ['ADMIN', 'BUSINESS_OWNER']);
  requireRationale(rationale);
  const existing = await ctx.repo.get(ctx, 'functions', functionId);
  if (!existing) throw new ValidationError('Function not found');
  if (existing.archivedAt) throw new ValidationError('Archived functions cannot be edited');
  return ctx.repo.update(ctx, 'functions', functionId, patch, { expectedRevision, rationale });
}

export type EvidencePatch = Partial<Pick<Evidence,
  'title' | 'kind' | 'issuer' | 'level' | 'scope' | 'issuedOn' | 'expiresOn' | 'reference' | 'sensitivity' | 'notes'
>>;

export async function updateEvidenceMetadata(
  ctx: ServiceContext,
  evidenceId: string,
  patch: EvidencePatch,
  expectedRevision: number,
  rationale: string,
): Promise<Evidence> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER']);
  requireRationale(rationale);
  const existing = await ctx.repo.get(ctx, 'evidence', evidenceId);
  if (!existing) throw new ValidationError('Evidence not found');
  if (existing.archivedAt) throw new ValidationError('Archived evidence cannot be edited');
  if (patch.issuedOn && patch.expiresOn && patch.expiresOn < patch.issuedOn) {
    throw new ValidationError('Expiry cannot be before issue date');
  }
  return ctx.repo.update(ctx, 'evidence', evidenceId, patch, { expectedRevision, rationale });
}

/**
 * Evidence validation is a distinct governed act: a reviewer confirms the evidence
 * is what it claims to be. Validation is identity-checked - self-validation is
 * recorded but visible as such (single-operator reality), never hidden.
 */
export async function validateEvidence(
  ctx: ServiceContext,
  evidenceId: string,
  expectedRevision: number,
  rationale: string,
): Promise<Evidence> {
  requireRole(ctx, ['ADMIN', 'RISK_REVIEWER']);
  requireRationale(rationale);
  const existing = await ctx.repo.get(ctx, 'evidence', evidenceId);
  if (!existing) throw new ValidationError('Evidence not found');
  if (existing.archivedAt) throw new ValidationError('Archived evidence cannot be validated');
  return ctx.repo.update(ctx, 'evidence', evidenceId, {
    validatedAt: ctx.now,
    validatedBy: ctx.actorId,
  }, { expectedRevision, rationale });
}
