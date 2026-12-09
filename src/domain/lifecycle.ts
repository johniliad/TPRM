import type {
  Arrangement,
  Assessment,
  Contract,
  Decision,
  ExitPlan,
  Finding,
  ISODate,
  LifecycleStage,
  PolicyVersion,
} from './types';

export interface GateContext {
  arrangement: Arrangement;
  assessment: Assessment | null;
  decision: Decision | null;
  contract: Contract | null;
  findings: readonly Finding[];
  exitPlan: ExitPlan | null;
  criticality: 'CRITICAL_IMPORTANT' | 'OTHER' | 'UNKNOWN';
  policy: PolicyVersion | null;
  controlBlockers: string[];
  riskBlockers: string[];
  snapshotHash: string;
  asOf: ISODate;
}

export function allowedTransitions(from: LifecycleStage): readonly LifecycleStage[] {
  switch (from) {
    case 'DRAFT': return ['CLASSIFY'];
    case 'CLASSIFY': return ['DUE_DILIGENCE'];
    case 'DUE_DILIGENCE': return ['REVIEW'];
    case 'REVIEW': return ['DUE_DILIGENCE', 'APPROVAL'];
    case 'APPROVAL': return ['REVIEW', 'CONTRACTING'];
    case 'CONTRACTING': return ['REVIEW', 'ACTIVE'];
    case 'ACTIVE': return ['SUSPENDED', 'EXITING'];
    case 'SUSPENDED': return ['REVIEW', 'EXITING'];
    case 'EXITING': return ['CLOSED'];
    case 'CLOSED': return [];
  }
}

function hasOpenConditions(context: GateContext): boolean {
  if (!context.decision) return false;
  return context.decision.conditions.some((conditionId) => {
    const finding = context.findings.find((item) => item.id === conditionId);
    return finding !== undefined && finding.state !== 'CLOSED' && finding.state !== 'ACCEPTED';
  });
}

export function checkTransition(target: LifecycleStage, context: GateContext): { allowed: boolean; blockers: string[]; warnings: string[] } {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const from = context.arrangement.stage;
  if (!allowedTransitions(from).includes(target)) {
    blockers.push(`Transition ${from} → ${target} is not permitted`);
  }
  if (!context.policy || context.policy.status !== 'APPROVED') {
    blockers.push('No approved current policy version');
  }
  if (target === 'CLASSIFY') {
    if (!context.arrangement.ownerId) blockers.push('Arrangement owner is required');
    if (context.arrangement.functionIds.length === 0) blockers.push('At least one linked business function is required');
  }
  if (target === 'DUE_DILIGENCE') {
    if (context.criticality === 'UNKNOWN') blockers.push('Arrangement criticality is unknown');
  }
  if (target === 'REVIEW' && from === 'DUE_DILIGENCE') {
    if (!context.assessment || (context.assessment.state !== 'SUBMITTED' && context.assessment.state !== 'REVIEWED')) {
      blockers.push('A submitted assessment is required before review');
    }
  }
  if (target === 'APPROVAL') {
    if (!context.assessment || context.assessment.state !== 'REVIEWED') blockers.push('A reviewed assessment is required before approval');
    if (context.controlBlockers.length > 0) blockers.push('Mandatory control evidence remains unresolved');
    if (context.riskBlockers.length > 0) warnings.push('Risk scenarios contain unresolved issues requiring explicit decision review');
  }
  if (target === 'CONTRACTING') {
    if (!context.decision || (context.decision.outcome !== 'APPROVE' && context.decision.outcome !== 'CONDITIONAL')) {
      blockers.push('An approving current decision is required before contracting');
    }
  }
  if (target === 'ACTIVE') {
    if (!context.contract || context.contract.state !== 'SIGNED' || !context.contract.signedOn) blockers.push('Signed contract evidence is required before activation');
    if (!context.decision || (context.decision.outcome !== 'APPROVE' && context.decision.outcome !== 'CONDITIONAL')) blockers.push('A current approving decision is required before activation');
    if (context.decision && context.decision.snapshotHash !== context.snapshotHash) blockers.push('Decision snapshot is stale; reassessment is required');
    if (context.decision?.expiresOn && context.decision.expiresOn < context.asOf) blockers.push('Decision approval has expired');
    if (context.controlBlockers.length > 0) blockers.push('Binding or mandatory control blockers cannot be waived for activation');
    if (context.riskBlockers.length > 0) blockers.push('Risk blockers remain unresolved');
    if (hasOpenConditions(context)) blockers.push('Decision conditions have not been closed or formally accepted');
    if (context.criticality === 'CRITICAL_IMPORTANT') {
      if (!context.exitPlan) blockers.push('Critical arrangements require an exit plan');
      else if (context.exitPlan.testOutcome !== 'PASS') blockers.push('Critical arrangements require a passed exit test before activation');
      else if (!context.exitPlan.approvedBy) blockers.push('Critical exit plan requires independent approval');
    }
  }
  if (target === 'CLOSED') {
    const openFindings = context.findings.filter((finding) => finding.state !== 'CLOSED' && finding.state !== 'ACCEPTED');
    if (openFindings.length > 0) blockers.push('Open remediation or handover obligations remain');
    if (!context.exitPlan || context.exitPlan.evidenceIds.length === 0) blockers.push('Exit and handover evidence is required before closure');
  }
  if ((target === 'SUSPENDED' || target === 'EXITING') && context.arrangement.stage !== 'ACTIVE' && context.arrangement.stage !== 'SUSPENDED') {
    warnings.push('Suspension or exit is unusual outside an active arrangement');
  }
  return { allowed: blockers.length === 0, blockers, warnings };
}
