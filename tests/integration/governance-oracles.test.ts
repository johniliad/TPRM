import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/storage/db';
import { GateError, Repository, ValidationError } from '@/storage/repository';
import { seedDemo, demoFixtureIds } from '@/demo/seed';
import { updateArrangementFacts } from '@/application/records';
import { submitRemediation, verifyRemediation } from '@/application/findings';
import { transitionArrangement } from '@/application/arrangements';
import type { ServiceContext } from '@/application/context';
import type { Actor, Id } from '@/domain/types';

/**
 * Focused supplemental governance oracles - H14-03C targeted addendum.
 *
 * These tests exist to prove specific governance guarantees with exact state
 * capture, not just aggregate coverage:
 *  1. rationale-required and invalid edit/update rejection (TPRM-005/F-03)
 *  2. remediation verification independence: disallowed actors and inadequate
 *     evidence are rejected, and a rejected verification never closes (TPRM-016)
 *  3. CLOSED arrangements cannot be reopened, and closure with unresolved
 *     handover evidence is rejected (TPRM-025)
 */

const NOW = '2026-02-01T00:00:00.000Z';
const workspaceId = crypto.randomUUID();
const repo = new Repository(db);
const fixtureIds = demoFixtureIds();

function requiredId(key: string): Id {
  const value = fixtureIds[key];
  if (!value) throw new Error(`Fixture id ${key} missing`);
  return value;
}

function serviceContext(actor: Actor): ServiceContext {
  return { workspaceId, actorId: actor.id, actor, repo, now: NOW };
}

async function actorById(key: string): Promise<Actor> {
  const actor = await db.actors.get(requiredId(key));
  if (!actor) throw new Error(`Actor fixture ${key} missing`);
  return actor;
}

describe('governance oracle: rationale discipline and invalid edit rejection (TPRM-005/F-03)', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'Governance oracle test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('rejects edits without a substantive rationale and leaves state untouched', async () => {
    const owner = await actorById('actorOwner');
    const ctx = serviceContext(owner);
    const arrangementId = requiredId('arrangementCloud');
    const before = await repo.get(ctx, 'arrangements', arrangementId);
    if (!before) throw new Error('arrangement fixture missing');

    await expect(
      updateArrangementFacts(ctx, arrangementId, { name: 'Renamed without reason' }, before.revision, ''),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      updateArrangementFacts(ctx, arrangementId, { name: 'Renamed without reason' }, before.revision, 'short'),
    ).rejects.toBeInstanceOf(ValidationError);

    const after = await repo.get(ctx, 'arrangements', arrangementId);
    expect(after?.name, 'rejected rationale must not mutate state').toBe(before.name);
    expect(after?.revision, 'rejected rationale must not advance revision').toBe(before.revision);
  });

  it('rejects logically invalid edits (end date before start date) and forbidden fields (stage)', async () => {
    const owner = await actorById('actorOwner');
    const ctx = serviceContext(owner);
    const arrangementId = requiredId('arrangementCloud');
    const before = await repo.get(ctx, 'arrangements', arrangementId);
    if (!before) throw new Error('arrangement fixture missing');

    await expect(
      updateArrangementFacts(ctx, arrangementId, { startDate: '2026-01-01', endDate: '2025-01-01' }, before.revision, 'correcting dates to an impossible ordering'),
    ).rejects.toBeInstanceOf(ValidationError);

    const forbidden = { name: 'x', stage: 'ACTIVE' } as never;
    await expect(
      updateArrangementFacts(ctx, arrangementId, forbidden, before.revision, 'attempting to bypass lifecycle governance'),
    ).rejects.toBeInstanceOf(ValidationError);

    const after = await repo.get(ctx, 'arrangements', arrangementId);
    expect(after?.revision).toBe(before.revision);
    expect(after?.stage).toBe(before.stage);
  });

  it('accepts a valid correction with a substantive rationale and writes the audit event', async () => {
    const owner = await actorById('actorOwner');
    const ctx = serviceContext(owner);
    const arrangementId = requiredId('arrangementCloud');
    const before = await repo.get(ctx, 'arrangements', arrangementId);
    if (!before) throw new Error('arrangement fixture missing');

    const rationale = 'correcting renewal date after contract amendment confirmation';
    const updated = await updateArrangementFacts(ctx, arrangementId, { renewalDate: '2027-01-15' }, before.revision, rationale);
    expect(updated.renewalDate).toBe('2027-01-15');
    expect(updated.revision).toBeGreaterThan(before.revision);

    const events = await db.auditEvents.where('workspaceId').equals(workspaceId).toArray();
    const event = events.find((candidate) => candidate.entityId === arrangementId && candidate.rationale === rationale);
    expect(event, 'rationale must be captured verbatim in the audit chain').toBeDefined();
  });
});

describe('governance oracle: remediation verification independence (TPRM-016)', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'Governance oracle test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('verification is rejected for a disallowed actor role and never closes the finding', async () => {
    const owner = await actorById('actorOwner');
    const ownerCtx = serviceContext(owner);
    const findingId = requiredId('findingSla');

    const submitted = await submitRemediation(ownerCtx, findingId, [requiredId('evidenceCurrent')], 'corrective action completed, service report validated');
    expect(submitted.state).toBe('VERIFY');

    // BUSINESS_OWNER is not among the verification roles - even the finding owner cannot self-verify.
    await expect(
      verifyRemediation(ownerCtx, findingId, true, 'verifying my own remediation'),
    ).rejects.toBeInstanceOf(ValidationError);

    const after = await repo.get(ownerCtx, 'findings', findingId);
    expect(after?.state, 'rejected verification must not close the finding').toBe('VERIFY');
    expect(after?.verifiedBy).toBeNull();
    expect(after?.verifiedAt).toBeNull();
  });

  it('verification without current adequate evidence is rejected and never closes the finding', async () => {
    const owner = await actorById('actorOwner');
    const ownerCtx = serviceContext(owner);
    const risk = await actorById('actorRisk');
    const riskCtx = serviceContext(risk);
    const findingId = requiredId('findingEvidence');

    // Submit with ONLY the expired evidence record - its effective level is NONE.
    const submitted = await submitRemediation(ownerCtx, findingId, [requiredId('evidenceExpired')], 'attempting closure on expired evidence alone');
    expect(submitted.state).toBe('VERIFY');

    await expect(
      verifyRemediation(riskCtx, findingId, true, 'independent verification attempt'),
    ).rejects.toBeInstanceOf(ValidationError);

    const after = await repo.get(ownerCtx, 'findings', findingId);
    expect(after?.state, 'verification on inadequate evidence must not close').toBe('VERIFY');
    expect(after?.verifiedBy).toBeNull();
  });

  it('a properly rejected verification returns the finding to IN_PROGRESS rather than closing it', async () => {
    const risk = await actorById('actorRisk');
    const riskCtx = serviceContext(risk);
    const findingId = requiredId('findingSla');

    // findingSla is already in VERIFY with adequate current evidence from the first test.
    const rejected = await verifyRemediation(riskCtx, findingId, false, 'evidence does not demonstrate sustained corrective action');
    expect(rejected.state).toBe('IN_PROGRESS');
    expect(rejected.verifiedBy, 'rejection must not record verifier as closer').toBeNull();
    expect(rejected.verifiedAt).toBeNull();
  });

  it('positive control: independent reviewer with adequate current evidence closes the finding', async () => {
    const owner = await actorById('actorOwner');
    const ownerCtx = serviceContext(owner);
    const risk = await actorById('actorRisk');
    const riskCtx = serviceContext(risk);
    const findingId = requiredId('findingSla');

    const resubmitted = await submitRemediation(ownerCtx, findingId, [requiredId('evidenceCurrent')], 'additional sustained evidence now attached');
    expect(resubmitted.state).toBe('VERIFY');

    const verified = await verifyRemediation(riskCtx, findingId, true, 'independent review confirms corrective action sustained');
    expect(verified.state).toBe('CLOSED');
    expect(verified.verifiedBy).toBe(risk.id);
    expect(verified.verifiedAt).toBe(NOW);
  });
});

describe('governance oracle: CLOSED arrangement irreversibility and closure handover gates (TPRM-025)', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'Governance oracle test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('closure is rejected while exit/handover evidence is unresolved, and stage is unchanged', async () => {
    const owner = await actorById('actorOwner');
    const ctx = serviceContext(owner);
    const arrangementId = requiredId('arrangementExiting');
    const before = await repo.get(ctx, 'arrangements', arrangementId);
    if (!before) throw new Error('exiting arrangement fixture missing');
    expect(before.stage).toBe('EXITING');

    // Fixture exit plan exitLegacy has evidenceIds: [] - closure must be refused.
    let error: unknown = null;
    try {
      await transitionArrangement(ctx, arrangementId, 'CLOSED', before.revision, 'attempting closure without handover evidence');
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(GateError);
    expect(String((error as Error).message), 'exact gate message must name the handover evidence requirement').toContain('Exit and handover evidence is required before closure');

    const after = await repo.get(ctx, 'arrangements', arrangementId);
    expect(after?.stage, 'rejected closure must not change stage').toBe('EXITING');
    expect(after?.revision).toBe(before.revision);
  });

  it('positive control: closure succeeds once exit evidence is complete - then reopening is impossible', async () => {
    const owner = await actorById('actorOwner');
    const ctx = serviceContext(owner);
    const arrangementId = requiredId('arrangementExiting');

    // Arrange: attach validated current evidence to the exit plan (test-arrange step).
    const exitPlan = await repo.get(ctx, 'exitPlans', requiredId('exitLegacy'));
    if (!exitPlan) throw new Error('exit plan fixture missing');
    await repo.update(ctx, 'exitPlans', exitPlan.id, { evidenceIds: [requiredId('evidenceExitTest')] }, { expectedRevision: exitPlan.revision, rationale: 'test arrangement: complete exit evidence for closure control case' });

    const before = await repo.get(ctx, 'arrangements', arrangementId);
    if (!before) throw new Error('exiting arrangement fixture missing');
    const closed = await transitionArrangement(ctx, arrangementId, 'CLOSED', before.revision, 'exit complete: evidence received, offboarding obligations discharged');
    expect(closed.stage).toBe('CLOSED');

    // Oracle: no path back. Every attempted reopening target must be rejected.
    for (const target of ['ACTIVE', 'REVIEW', 'EXITING', 'DRAFT'] as const) {
      const current = await repo.get(ctx, 'arrangements', arrangementId);
      if (!current) throw new Error('arrangement missing after closure');
      let error: unknown = null;
      try {
        await transitionArrangement(ctx, arrangementId, target, current.revision, 'attempting to reopen a closed arrangement');
      } catch (caught) {
        error = caught;
      }
      expect(error, `CLOSED -> ${target} must be rejected`).toBeInstanceOf(GateError);
      expect(String((error as Error).message)).toContain('not permitted');
    }

    const final = await repo.get(ctx, 'arrangements', arrangementId);
    expect(final?.stage, 'no reopening attempt may mutate the terminal stage').toBe('CLOSED');
    expect(final?.revision, 'no reopening attempt may advance the revision').toBe(closed.revision);
  });
});

describe('governance oracle: N06 SCP controls - explicit gating and zero gate impact (F-10c)', () => {
  beforeAll(async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    await db.workspaces.add({ id: workspaceId, name: 'SCP oracle test', mode: 'SYNTHETIC', createdAt: NOW, policyVersionId: null, schemaVersion: 1 });
    await seedDemo(workspaceId, NOW);
  });

  it('seeds SCP controls gated to the NIS2_2690 framework as non-mandatory pending verification', async () => {
    const controls = await db.controls.toArray();
    const scp = controls.filter((control) => control.code.startsWith('SCP-'));
    expect(scp.length).toBe(9);
    for (const control of scp) {
      expect(control.framework).toBe('NIS2_2690');
      expect(control.mandatory).toBe(false);
      expect(control.version).toBe('PENDING-LEGAL-VERIFICATION');
      expect(control.locators).toEqual(['N06']);
    }
  });

  it('resolves applicability from the NIS2_2690 scope decision, independent of generic NIS2', async () => {
    const { controlApplicability } = await import('@/domain/applicability');
    const controls = await db.controls.toArray();
    const scp = controls.find((control) => control.code === 'SCP-01');
    if (!scp) throw new Error('SCP-01 missing');
    const arrangement = await repo.get(serviceContext(await actorById('actorOwner')), 'arrangements', requiredId('arrangementCloud'));
    if (!arrangement) throw new Error('arrangement fixture missing');
    const scopes = await db.scopeDecisions.toArray();
    const functions = await db.functions.toArray();

    // Fixture: generic NIS2 is APPLICABLE for this entity, NIS2_2690 is REVIEW_REQUIRED.
    const nis2Generic = controls.find((control) => control.framework === 'NIS2');
    if (!nis2Generic) throw new Error('generic NIS2 control missing');
    expect(controlApplicability(nis2Generic, arrangement, functions, scopes)).toBe('APPLICABLE');
    expect(
      controlApplicability(scp, arrangement, functions, scopes),
      'SCP must not inherit generic NIS2 applicability',
    ).toBe('REVIEW_REQUIRED');

    // Explicit NOT_APPLICABLE scope decision excludes the controls entirely.
    const negated = scopes.map((scope) => scope.framework === 'NIS2_2690' ? { ...scope, applicability: 'NOT_APPLICABLE' as const } : scope);
    expect(controlApplicability(scp, arrangement, functions, negated)).toBe('NOT_APPLICABLE');

    // Approved APPLICABLE decision admits them for an ICT arrangement.
    const approved = scopes.map((scope) => scope.framework === 'NIS2_2690' ? { ...scope, applicability: 'APPLICABLE' as const } : scope);
    expect(controlApplicability(scp, arrangement, functions, approved)).toBe('APPLICABLE');
  });

  it('never creates lifecycle gate blockers and never blocks as a response', async () => {
    const { evaluateResponse } = await import('@/domain/evidence');
    const owner = await actorById('actorOwner');
    const ctx = serviceContext(owner);
    const controls = await db.controls.toArray();
    const scp = controls.filter((control) => control.code.startsWith('SCP-'));
    for (const control of scp) {
      const result = evaluateResponse(control, undefined, [], NOW.slice(0, 10), 'ASSERTED');
      expect(result.status).toBe('UNKNOWN');
      expect(result.blocker, `${control.code} must never block`).toBe(false);
    }
    const { getGateContext } = await import('@/application/arrangements');
    for (const key of ['arrangementCloud', 'arrangementExiting']) {
      const arrangementId = fixtureIds[key];
      if (!arrangementId) continue;
      const gate = await getGateContext(ctx, arrangementId);
      expect(
        gate.controlBlockers.filter((blocker) => blocker.startsWith('SCP-')),
        `no SCP blocker may appear for ${key}`,
      ).toEqual([]);
    }
  });
});
