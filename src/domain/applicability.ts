import type { Applicability, Arrangement, BusinessFunction, Control, Framework, Id, ScopeDecision } from './types';

export function arrangementCriticality(arrangement: Arrangement, functions: readonly BusinessFunction[]): 'CRITICAL_IMPORTANT' | 'OTHER' | 'UNKNOWN' {
  if (arrangement.functionIds.length === 0) return 'UNKNOWN';
  const linked = functions.filter((item) => arrangement.functionIds.includes(item.id) && !item.archivedAt);
  if (linked.length !== arrangement.functionIds.length) return 'UNKNOWN';
  if (linked.some((item) => item.criticality === 'CRITICAL_IMPORTANT')) return 'CRITICAL_IMPORTANT';
  if (linked.some((item) => item.criticality === 'UNKNOWN')) return 'UNKNOWN';
  return 'OTHER';
}

export function resolveFrameworks(scopes: readonly ScopeDecision[], entityId: Id): Record<Framework, Applicability> {
  const frameworks: Framework[] = ['DORA', 'NIS2', 'NIS2_2690', 'GR_NIS2', 'GDPR', 'EBA_NON_ICT', 'NIST', 'INTERNAL'];
  const result = Object.fromEntries(frameworks.map((framework) => [framework, 'REVIEW_REQUIRED'])) as Record<Framework, Applicability>;
  for (const framework of frameworks) {
    const candidates = scopes
      .filter((scope) => scope.entityId === entityId && scope.framework === framework && !scope.archivedAt)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const current = candidates[0];
    if (current) result[framework] = current.applicability;
  }
  return result;
}

export function controlApplicability(
  control: Control,
  arrangement: Arrangement,
  functions: readonly BusinessFunction[],
  scopes: readonly ScopeDecision[],
): Applicability {
  const frameworkApplicability = resolveFrameworks(scopes, arrangement.entityId)[control.framework];
  if (frameworkApplicability !== 'APPLICABLE') return frameworkApplicability;
  if (control.ictOnly) {
    if (arrangement.serviceKind === 'NON_ICT') return 'NOT_APPLICABLE';
    if (arrangement.serviceKind === 'UNKNOWN' || arrangement.serviceKind === 'MIXED') return 'REVIEW_REQUIRED';
  }
  if (control.criticalOnly) {
    const criticality = arrangementCriticality(arrangement, functions);
    if (criticality === 'UNKNOWN') return 'REVIEW_REQUIRED';
    if (criticality !== 'CRITICAL_IMPORTANT') return 'NOT_APPLICABLE';
  }
  if (arrangement.serviceKind === 'MIXED') return 'REVIEW_REQUIRED';
  return 'APPLICABLE';
}
