import Dexie, { type Table } from 'dexie';
import type { TableMap } from '@/domain/tables';

export class TprmDatabase extends Dexie {
  public workspaces!: Table<TableMap['workspaces'], string>;
  public actors!: Table<TableMap['actors'], string>;
  public entities!: Table<TableMap['entities'], string>;
  public scopeDecisions!: Table<TableMap['scopeDecisions'], string>;
  public suppliers!: Table<TableMap['suppliers'], string>;
  public functions!: Table<TableMap['functions'], string>;
  public arrangements!: Table<TableMap['arrangements'], string>;
  public dependencies!: Table<TableMap['dependencies'], string>;
  public sources!: Table<TableMap['sources'], string>;
  public controls!: Table<TableMap['controls'], string>;
  public assessments!: Table<TableMap['assessments'], string>;
  public responses!: Table<TableMap['responses'], string>;
  public evidence!: Table<TableMap['evidence'], string>;
  public scenarios!: Table<TableMap['scenarios'], string>;
  public findings!: Table<TableMap['findings'], string>;
  public decisions!: Table<TableMap['decisions'], string>;
  public contracts!: Table<TableMap['contracts'], string>;
  public clauses!: Table<TableMap['clauses'], string>;
  public slas!: Table<TableMap['slas'], string>;
  public measurements!: Table<TableMap['measurements'], string>;
  public reviews!: Table<TableMap['reviews'], string>;
  public changes!: Table<TableMap['changes'], string>;
  public incidents!: Table<TableMap['incidents'], string>;
  public notifications!: Table<TableMap['notifications'], string>;
  public exitPlans!: Table<TableMap['exitPlans'], string>;
  public policies!: Table<TableMap['policies'], string>;
  public auditEvents!: Table<TableMap['auditEvents'], string>;
  public tasks!: Table<TableMap['tasks'], string>;
  public snapshots!: Table<TableMap['snapshots'], string>;
  public externalSignals!: Table<TableMap['externalSignals'], string>;
  public questionnaires!: Table<TableMap['questionnaires'], string>;
  public riskExceptions!: Table<TableMap['riskExceptions'], string>;
  public obligations!: Table<TableMap['obligations'], string>;
  public kpiSnapshots!: Table<TableMap['kpiSnapshots'], string>;
  public questionnaireMappings!: Table<TableMap['questionnaireMappings'], string>;

  constructor(name = 'iliadis-tprm-v1') {
    super(name);
    this.version(1).stores({
      workspaces: 'id, createdAt, mode',
      actors: 'id, workspaceId, [workspaceId+id], active',
      entities: 'id, workspaceId, [workspaceId+id], parentId, country',
      scopeDecisions: 'id, workspaceId, [workspaceId+id], entityId, framework, nextReview',
      suppliers: 'id, workspaceId, [workspaceId+id], parentSupplierId, country, legalName',
      functions: 'id, workspaceId, [workspaceId+id], entityId, ownerId, criticality',
      arrangements: 'id, workspaceId, [workspaceId+id], entityId, supplierId, ownerId, stage, reference, renewalDate, endDate',
      dependencies: 'id, workspaceId, [workspaceId+id], arrangementId, fromSupplierId, toSupplierId, lastVerified',
      sources: 'id, workspaceId, [workspaceId+id], code, reviewStatus',
      controls: 'id, workspaceId, [workspaceId+id], code, framework, domain',
      assessments: 'id, workspaceId, [workspaceId+id], arrangementId, policyVersionId, state, assessorId',
      responses: 'id, workspaceId, [workspaceId+id], assessmentId, controlId, answer',
      evidence: 'id, workspaceId, [workspaceId+id], expiresOn, level, kind, sensitivity',
      scenarios: 'id, workspaceId, [workspaceId+id], arrangementId, ownerId',
      findings: 'id, workspaceId, [workspaceId+id], arrangementId, assessmentId, controlId, scenarioId, ownerId, dueDate, state',
      decisions: 'id, workspaceId, [workspaceId+id], arrangementId, assessmentId, approverId, decidedAt, expiresOn',
      contracts: 'id, workspaceId, [workspaceId+id], arrangementId, state, signedOn, contractReference',
      clauses: 'id, workspaceId, [workspaceId+id], contractId, controlCode, status',
      slas: 'id, workspaceId, [workspaceId+id], arrangementId, ownerId, contractual',
      measurements: 'id, workspaceId, [workspaceId+id], slaId, periodEnd, measuredBy',
      reviews: 'id, workspaceId, [workspaceId+id], arrangementId, kind, dueDate, ownerId, completedAt',
      changes: 'id, workspaceId, [workspaceId+id], arrangementId, dependencyId, outcome, proposedEffectiveAt',
      incidents: 'id, workspaceId, [workspaceId+id], state, ownerId, detectedAt',
      notifications: 'id, workspaceId, [workspaceId+id], incidentId, framework, classification, deadlineAt, submittedAt',
      exitPlans: 'id, workspaceId, [workspaceId+id], arrangementId, ownerId, testDue, testOutcome',
      policies: 'id, workspaceId, [workspaceId+id], status, nextReview',
      auditEvents: 'id, workspaceId, [workspaceId+id], [workspaceId+at], entityType, entityId, at',
      tasks: 'id, workspaceId, [workspaceId+id], arrangementId, ownerId, dueDate, state, &[workspaceId+dedupeKey]',
      snapshots: 'id, workspaceId, [workspaceId+id], assessmentId, capturedAt, hash',
    });
    this.version(2).stores({
      externalSignals: 'id, workspaceId, [workspaceId+id], supplierId, state, severity, observedAt',
      questionnaires: 'id, workspaceId, [workspaceId+id], arrangementId, supplierId, state',
    });
    this.version(3).stores({
      riskExceptions: 'id, workspaceId, [workspaceId+id], arrangementId, state, expiresOn',
      obligations: 'id, workspaceId, [workspaceId+id], arrangementId, contractId, state, dueDate',
      kpiSnapshots: 'id, workspaceId, [workspaceId+id], capturedAt',
      questionnaireMappings: 'id, workspaceId, [workspaceId+id], controlId, frameworkLabel',
    });
  }
}

export const db = new TprmDatabase('iliadis-tprm-v1');

export async function initializeDatabase(): Promise<void> {
  try {
    await db.open();
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'unknown';
    throw new Error(`Unable to open browser-local TPRM database (${reason}). Existing data was not cleared.`, { cause: error });
  }
}
