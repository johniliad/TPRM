import type * as T from './types';

export interface TableMap {
  workspaces: T.Workspace;
  actors: T.Actor;
  entities: T.Entity;
  scopeDecisions: T.ScopeDecision;
  suppliers: T.Supplier;
  functions: T.BusinessFunction;
  arrangements: T.Arrangement;
  dependencies: T.Dependency;
  sources: T.Source;
  controls: T.Control;
  assessments: T.Assessment;
  responses: T.ControlResponse;
  evidence: T.Evidence;
  scenarios: T.RiskScenario;
  findings: T.Finding;
  decisions: T.Decision;
  contracts: T.Contract;
  clauses: T.Clause;
  slas: T.SLA;
  measurements: T.Measurement;
  reviews: T.Review;
  changes: T.MaterialChange;
  incidents: T.Incident;
  notifications: T.Notification;
  exitPlans: T.ExitPlan;
  policies: T.PolicyVersion;
  auditEvents: T.AuditEvent;
  tasks: T.Task;
  snapshots: T.AssessmentSnapshot;
  externalSignals: T.ExternalSignal;
  questionnaires: T.Questionnaire;
  riskExceptions: T.RiskException;
  obligations: T.Obligation;
  kpiSnapshots: T.KpiSnapshot;
  questionnaireMappings: T.QuestionnaireMapping;
}

export type TableName = keyof TableMap;
export type ScopedTableName = Exclude<TableName, 'workspaces'>;

export const TABLE_NAMES = [
  'workspaces', 'actors', 'entities', 'scopeDecisions', 'suppliers', 'functions', 'arrangements',
  'dependencies', 'sources', 'controls', 'assessments', 'responses', 'evidence', 'scenarios',
  'findings', 'decisions', 'contracts', 'clauses', 'slas', 'measurements', 'reviews', 'changes',
  'incidents', 'notifications', 'exitPlans', 'policies', 'auditEvents', 'tasks', 'snapshots',
  'externalSignals', 'questionnaires', 'riskExceptions', 'obligations', 'kpiSnapshots', 'questionnaireMappings',
] as const satisfies readonly TableName[];

export interface ForeignKeyRelation {
  table: ScopedTableName;
  field: string;
  target: TableName;
  array?: boolean;
  nullable?: boolean;
}

export const RELATIONS: readonly ForeignKeyRelation[] = [
  { table: 'entities', field: 'parentId', target: 'entities', nullable: true },
  { table: 'scopeDecisions', field: 'entityId', target: 'entities' },
  { table: 'scopeDecisions', field: 'sourceIds', target: 'sources', array: true },
  { table: 'scopeDecisions', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'suppliers', field: 'parentSupplierId', target: 'suppliers', nullable: true },
  { table: 'functions', field: 'entityId', target: 'entities' },
  { table: 'functions', field: 'ownerId', target: 'actors' },
  { table: 'arrangements', field: 'entityId', target: 'entities' },
  { table: 'arrangements', field: 'supplierId', target: 'suppliers' },
  { table: 'arrangements', field: 'ownerId', target: 'actors' },
  { table: 'arrangements', field: 'functionIds', target: 'functions', array: true },
  { table: 'dependencies', field: 'arrangementId', target: 'arrangements' },
  { table: 'dependencies', field: 'fromSupplierId', target: 'suppliers' },
  { table: 'dependencies', field: 'toSupplierId', target: 'suppliers' },
  { table: 'dependencies', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'sources', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'controls', field: 'sourceIds', target: 'sources', array: true },
  { table: 'assessments', field: 'arrangementId', target: 'arrangements' },
  { table: 'assessments', field: 'policyVersionId', target: 'policies' },
  { table: 'assessments', field: 'controlIds', target: 'controls', array: true },
  { table: 'assessments', field: 'assessorId', target: 'actors' },
  { table: 'assessments', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'responses', field: 'assessmentId', target: 'assessments' },
  { table: 'responses', field: 'controlId', target: 'controls' },
  { table: 'responses', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'responses', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'responses', field: 'naApprovedBy', target: 'actors', nullable: true },
  { table: 'evidence', field: 'validatedBy', target: 'actors', nullable: true },
  { table: 'scenarios', field: 'arrangementId', target: 'arrangements' },
  { table: 'scenarios', field: 'functionIds', target: 'functions', array: true },
  { table: 'scenarios', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'scenarios', field: 'ownerId', target: 'actors' },
  { table: 'scenarios', field: 'reviewedBy', target: 'actors', nullable: true },
  { table: 'findings', field: 'arrangementId', target: 'arrangements' },
  { table: 'findings', field: 'assessmentId', target: 'assessments', nullable: true },
  { table: 'findings', field: 'controlId', target: 'controls', nullable: true },
  { table: 'findings', field: 'scenarioId', target: 'scenarios', nullable: true },
  { table: 'findings', field: 'ownerId', target: 'actors' },
  { table: 'findings', field: 'closureEvidenceIds', target: 'evidence', array: true },
  { table: 'findings', field: 'verifiedBy', target: 'actors', nullable: true },
  { table: 'decisions', field: 'arrangementId', target: 'arrangements' },
  { table: 'decisions', field: 'assessmentId', target: 'assessments' },
  { table: 'decisions', field: 'conditions', target: 'findings', array: true },
  { table: 'decisions', field: 'approverId', target: 'actors' },
  { table: 'decisions', field: 'supersedesId', target: 'decisions', nullable: true },
  { table: 'contracts', field: 'arrangementId', target: 'arrangements' },
  { table: 'contracts', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'clauses', field: 'contractId', target: 'contracts' },
  { table: 'clauses', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'clauses', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'slas', field: 'arrangementId', target: 'arrangements' },
  { table: 'slas', field: 'ownerId', target: 'actors' },
  { table: 'measurements', field: 'slaId', target: 'slas' },
  { table: 'measurements', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'measurements', field: 'measuredBy', target: 'actors' },
  { table: 'reviews', field: 'arrangementId', target: 'arrangements' },
  { table: 'reviews', field: 'ownerId', target: 'actors' },
  { table: 'reviews', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'changes', field: 'arrangementId', target: 'arrangements' },
  { table: 'changes', field: 'dependencyId', target: 'dependencies', nullable: true },
  { table: 'changes', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'changes', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'incidents', field: 'arrangementIds', target: 'arrangements', array: true },
  { table: 'incidents', field: 'affectedFunctionIds', target: 'functions', array: true },
  { table: 'incidents', field: 'ownerId', target: 'actors' },
  { table: 'incidents', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'notifications', field: 'incidentId', target: 'incidents' },
  { table: 'notifications', field: 'reviewerId', target: 'actors', nullable: true },
  { table: 'notifications', field: 'receiptEvidenceIds', target: 'evidence', array: true },
  { table: 'exitPlans', field: 'arrangementId', target: 'arrangements' },
  { table: 'exitPlans', field: 'ownerId', target: 'actors' },
  { table: 'exitPlans', field: 'alternativeSupplierIds', target: 'suppliers', array: true },
  { table: 'exitPlans', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'exitPlans', field: 'approvedBy', target: 'actors', nullable: true },
  { table: 'policies', field: 'approvedBy', target: 'actors', nullable: true },
  { table: 'policies', field: 'sourceIds', target: 'sources', array: true },
  { table: 'tasks', field: 'arrangementId', target: 'arrangements', nullable: true },
  { table: 'tasks', field: 'ownerId', target: 'actors' },
  { table: 'snapshots', field: 'assessmentId', target: 'assessments' },
  { table: 'externalSignals', field: 'supplierId', target: 'suppliers' },
  { table: 'externalSignals', field: 'arrangementId', target: 'arrangements', nullable: true },
  { table: 'externalSignals', field: 'findingId', target: 'findings', nullable: true },
  { table: 'externalSignals', field: 'triagedBy', target: 'actors', nullable: true },
  { table: 'questionnaires', field: 'arrangementId', target: 'arrangements' },
  { table: 'questionnaires', field: 'supplierId', target: 'suppliers' },
  { table: 'questionnaires', field: 'assessmentId', target: 'assessments', nullable: true },
  { table: 'riskExceptions', field: 'arrangementId', target: 'arrangements' },
  { table: 'riskExceptions', field: 'findingId', target: 'findings', nullable: true },
  { table: 'riskExceptions', field: 'scenarioId', target: 'scenarios', nullable: true },
  { table: 'riskExceptions', field: 'approverId', target: 'actors' },
  { table: 'obligations', field: 'arrangementId', target: 'arrangements' },
  { table: 'obligations', field: 'contractId', target: 'contracts', nullable: true },
  { table: 'obligations', field: 'ownerId', target: 'actors' },
  { table: 'obligations', field: 'evidenceIds', target: 'evidence', array: true },
  { table: 'questionnaireMappings', field: 'controlId', target: 'controls' },
];
