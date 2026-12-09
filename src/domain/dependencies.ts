import type { Arrangement, BusinessFunction, Dependency, Id, Supplier } from './types';

export interface ConcentrationRow {
  supplierId: Id;
  groupId: Id | null;
  directArrangementCount: number;
  indirectArrangementCount: number;
  criticalFunctionIds: Id[];
  criticalFunctionShare: number | null;
  incomplete: boolean;
}

export interface DisruptionResult {
  affectedFunctionIds: Id[];
  toleranceExceededIds: Id[];
  unknownToleranceIds: Id[];
  incomplete: boolean;
}

function adjacency(edges: readonly Dependency[]): Map<Id, Id[]> {
  const result = new Map<Id, Id[]>();
  for (const edge of edges) {
    if (edge.archivedAt) continue;
    const existing = result.get(edge.fromSupplierId) ?? [];
    if (!existing.includes(edge.toSupplierId)) existing.push(edge.toSupplierId);
    result.set(edge.fromSupplierId, existing);
  }
  return result;
}

export function detectCycles(edges: readonly Dependency[]): Id[][] {
  const graph = adjacency(edges);
  const visiting = new Set<Id>();
  const visited = new Set<Id>();
  const stack: Id[] = [];
  const cycles: Id[][] = [];
  const seen = new Set<string>();

  function visit(node: Id): void {
    if (visited.has(node)) return;
    if (visiting.has(node)) {
      const start = stack.indexOf(node);
      const cycle = [...stack.slice(start), node];
      const key = cycle.join('→');
      if (!seen.has(key)) {
        seen.add(key);
        cycles.push(cycle);
      }
      return;
    }
    visiting.add(node);
    stack.push(node);
    for (const next of graph.get(node) ?? []) visit(next);
    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  for (const node of [...graph.keys()].sort()) visit(node);
  return cycles;
}

export function reachableSuppliers(root: Id, edges: readonly Dependency[]): Set<Id> {
  const graph = adjacency(edges);
  const result = new Set<Id>();
  const queue = [...(graph.get(root) ?? [])];
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node || result.has(node)) continue;
    result.add(node);
    for (const next of graph.get(node) ?? []) {
      if (!result.has(next)) queue.push(next);
    }
  }
  result.delete(root);
  return result;
}

export function affectedFunctions(supplierId: Id, arrangements: readonly Arrangement[], edges: readonly Dependency[]): Id[] {
  const supplierIds = new Set<Id>([supplierId, ...reachableSuppliers(supplierId, edges)]);
  const ids = new Set<Id>();
  for (const arrangement of arrangements) {
    if (arrangement.archivedAt || !supplierIds.has(arrangement.supplierId)) continue;
    for (const functionId of arrangement.functionIds) ids.add(functionId);
  }
  return [...ids].sort();
}

function resolveGroup(supplier: Supplier, suppliers: readonly Supplier[]): { groupId: Id | null; incomplete: boolean } {
  let current: Supplier | undefined = supplier;
  const seen = new Set<Id>();
  while (current?.parentSupplierId) {
    if (seen.has(current.id)) return { groupId: current.parentSupplierId, incomplete: true };
    seen.add(current.id);
    current = suppliers.find((item) => item.id === current?.parentSupplierId);
    if (!current) return { groupId: supplier.parentSupplierId, incomplete: true };
  }
  return { groupId: current?.id ?? null, incomplete: false };
}

export function concentrationReport(
  arrangements: readonly Arrangement[],
  suppliers: readonly Supplier[],
  functions: readonly BusinessFunction[],
  edges: readonly Dependency[],
): ConcentrationRow[] {
  const liveArrangements = arrangements.filter((arrangement) => !arrangement.archivedAt);
  const criticalIdsInScope = new Set(functions.filter((item) => item.criticality === 'CRITICAL_IMPORTANT' && !item.archivedAt).map((item) => item.id));
  const rows = new Map<Id, ConcentrationRow>();
  for (const arrangement of liveArrangements) {
    const supplier = suppliers.find((item) => item.id === arrangement.supplierId);
    if (!supplier) continue;
    const group = resolveGroup(supplier, suppliers);
    const key = arrangement.supplierId;
    const existing = rows.get(key) ?? {
      supplierId: key,
      groupId: group.groupId,
      directArrangementCount: 0,
      indirectArrangementCount: 0,
      criticalFunctionIds: [],
      criticalFunctionShare: null,
      incomplete: group.incomplete,
    };
    existing.directArrangementCount += 1;
    const directCritical = arrangement.functionIds.filter((id) => criticalIdsInScope.has(id));
    existing.criticalFunctionIds = [...new Set([...existing.criticalFunctionIds, ...directCritical])].sort();
    const indirectlyAffected = affectedFunctions(arrangement.supplierId, liveArrangements, edges).filter((id) => criticalIdsInScope.has(id));
    existing.criticalFunctionIds = [...new Set([...existing.criticalFunctionIds, ...indirectlyAffected])].sort();
    existing.indirectArrangementCount += reachableSuppliers(arrangement.supplierId, edges).size;
    if (edges.some((edge) => edge.fromSupplierId === arrangement.supplierId && (edge.material === 'UNKNOWN' || edge.supportsCriticalFunction === 'UNKNOWN'))) {
      existing.incomplete = true;
    }
    rows.set(key, existing);
  }
  return [...rows.values()].map((row) => ({
    ...row,
    criticalFunctionIds: [...row.criticalFunctionIds].sort(),
    criticalFunctionShare: criticalIdsInScope.size === 0 ? null : row.criticalFunctionIds.length / criticalIdsInScope.size,
  })).sort((a, b) => b.criticalFunctionIds.length - a.criticalFunctionIds.length || a.supplierId.localeCompare(b.supplierId));
}

export function simulateDisruption(
  supplierId: Id,
  outageHours: number,
  arrangements: readonly Arrangement[],
  edges: readonly Dependency[],
  functions: readonly BusinessFunction[],
): DisruptionResult {
  if (!Number.isFinite(outageHours) || outageHours < 0) throw new RangeError('Outage hours must be a finite nonnegative number');
  const affectedIds = affectedFunctions(supplierId, arrangements, edges);
  const affected = functions.filter((item) => affectedIds.includes(item.id));
  return {
    affectedFunctionIds: affectedIds,
    toleranceExceededIds: affected.filter((item) => item.impactToleranceHours !== null && outageHours > item.impactToleranceHours).map((item) => item.id).sort(),
    unknownToleranceIds: affected.filter((item) => item.impactToleranceHours === null).map((item) => item.id).sort(),
    incomplete: edges.some((edge) => edge.fromSupplierId === supplierId && (edge.material === 'UNKNOWN' || edge.supportsCriticalFunction === 'UNKNOWN')),
  };
}
