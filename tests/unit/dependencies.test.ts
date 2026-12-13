import { describe, expect, it } from 'vitest';
import { affectedFunctions, detectCycles, reachableSuppliers, simulateDisruption } from '@/domain/dependencies';
import type { Arrangement, BusinessFunction, Dependency } from '@/domain/types';

const base = { workspaceId: 'w', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', revision: 0, archivedAt: null };
const edge = (id: string, fromSupplierId: string, toSupplierId: string): Dependency => ({ ...base, id, arrangementId: 'a', fromSupplierId, toSupplierId, serviceDescription: '', material: 'YES', supportsCriticalFunction: 'YES', countries: [], permitted: 'YES', evidenceIds: [], lastVerified: null });
const fn = (id: string, impactToleranceHours: number | null): BusinessFunction => ({ ...base, id, entityId: 'e', name: id, ownerId: 'o', criticality: 'CRITICAL_IMPORTANT', criticalityRationale: '', rtoHours: null, rpoHours: null, impactToleranceHours, lastAssessment: null });
const arr = (id: string, supplierId: string, functionIds: string[]): Arrangement => ({ ...base, id, entityId: 'e', supplierId, reference: id, name: id, serviceKind: 'ICT', serviceTypeCode: null, ownerId: 'o', functionIds, stage: 'ACTIVE', startDate: null, endDate: null, renewalDate: null, noticeDays: null, deliveryCountries: [], processingCountries: [], storageCountries: [], personalData: 'NO', dataClasses: [], substitutability: 'UNKNOWN', alternatives: [], annualCostMinor: null, currency: null, accessLevel: 'UNKNOWN' });

describe('dependency graph', () => {
  it('detects cycles and computes transitive reachability', () => {
    const edges = [edge('1', 'A', 'B'), edge('2', 'B', 'C'), edge('3', 'C', 'A'), edge('4', 'D', 'E')];
    expect(detectCycles(edges)).toEqual([['A', 'B', 'C', 'A']]);
    expect([...reachableSuppliers('A', edges)].sort()).toEqual(['B', 'C']);
  });

  it('propagates disruption through downstream suppliers', () => {
    const edges = [edge('1', 'cloud', 'hosting')];
    const arrangements = [arr('a1', 'cloud', ['payments']), arr('a2', 'hosting', ['identity'])];
    expect(affectedFunctions('cloud', arrangements, edges).sort()).toEqual(['identity', 'payments']);
    const result = simulateDisruption('cloud', 8, arrangements, edges, [fn('payments', 4), fn('identity', null)]);
    expect(result.toleranceExceededIds).toEqual(['payments']);
    expect(result.unknownToleranceIds).toEqual(['identity']);
    expect(() => simulateDisruption('cloud', -1, arrangements, edges, [])).toThrow(RangeError);
  });
});
