import { describe, expect, it } from 'vitest';
import { allowedTransitions, checkTransition, type GateContext } from '@/domain/lifecycle';
import type { Arrangement } from '@/domain/types';

const base = { workspaceId: 'w', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', revision: 0, archivedAt: null };
const arrangement: Arrangement = { ...base, id: 'a1', entityId: 'e', supplierId: 's', reference: 'A-1', name: 'Service', serviceKind: 'ICT', serviceTypeCode: null, ownerId: 'owner', functionIds: ['fn'], stage: 'DRAFT', startDate: null, endDate: null, renewalDate: null, noticeDays: null, deliveryCountries: [], processingCountries: [], storageCountries: [], personalData: 'NO', dataClasses: [], substitutability: 'UNKNOWN', alternatives: [], annualCostMinor: null, currency: null, accessLevel: 'UNKNOWN' };
const ctx = (overrides: Partial<GateContext> = {}): GateContext => ({ arrangement, assessment: null, decision: null, contract: null, findings: [], exitPlan: null, criticality: 'OTHER', policy: { status: 'APPROVED' } as GateContext['policy'], controlBlockers: [], riskBlockers: [], snapshotHash: 'h', asOf: '2026-02-01', ...overrides });

describe('lifecycle gates', () => {
  it('allows only the declared stage graph', () => {
    expect(allowedTransitions('DRAFT')).toEqual(['CLASSIFY']);
    expect(allowedTransitions('CLOSED')).toEqual([]);
    expect(checkTransition('ACTIVE', ctx()).blockers[0]).toContain('not permitted');
  });

  it('requires owner and linked function before classification', () => {
    const result = checkTransition('CLASSIFY', ctx({ arrangement: { ...arrangement, ownerId: '', functionIds: [] } }));
    expect(result.allowed).toBe(false);
    expect(result.blockers).toContain('Arrangement owner is required');
    expect(result.blockers).toContain('At least one linked business function is required');
  });

  it('requires a reviewed assessment before approval', () => {
    const result = checkTransition('APPROVAL', ctx({ arrangement: { ...arrangement, stage: 'REVIEW' }, assessment: { state: 'SUBMITTED' } as GateContext['assessment'] }));
    expect(result.blockers).toContain('A reviewed assessment is required before approval');
  });
});
