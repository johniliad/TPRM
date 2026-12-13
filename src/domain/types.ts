export type Id = string;
export type ISODateTime = string;
export type ISODate = string;
export type Tri = 'YES' | 'NO' | 'UNKNOWN';
export type Applicability = 'APPLICABLE' | 'NOT_APPLICABLE' | 'REVIEW_REQUIRED';
export type RiskBand = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | 'UNDETERMINED';
export type Score = 1 | 2 | 3 | 4 | 5;
export type Answer = 'MET' | 'PARTIAL' | 'NOT_MET' | 'UNKNOWN' | 'NA';
export type EvidenceLevel = 'NONE' | 'ASSERTED' | 'DOCUMENTED' | 'VALIDATED';
export type Role = 'ADMIN' | 'BUSINESS_OWNER' | 'RISK_REVIEWER' | 'SECURITY_REVIEWER' | 'LEGAL_REVIEWER' | 'APPROVER' | 'AUDITOR';
export type Framework = 'DORA' | 'NIS2' | 'NIS2_2690' | 'GR_NIS2' | 'GDPR' | 'EBA_NON_ICT' | 'NIST' | 'INTERNAL';

export interface RecordBase {
  id: Id;
  workspaceId: Id;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  revision: number;
  archivedAt: ISODateTime | null;
}

export interface Workspace {
  id: Id;
  name: string;
  mode: 'SYNTHETIC' | 'LOCAL_PRIVATE';
  createdAt: ISODateTime;
  policyVersionId: Id | null;
  schemaVersion: number;
}

export interface Actor extends RecordBase {
  displayName: string;
  roles: Role[];
  active: boolean;
}

export interface Entity extends RecordBase {
  name: string;
  parentId: Id | null;
  country: string;
  lei: string | null;
  entityType: string;
  competentAuthority: string | null;
}

export interface ScopeDecision extends RecordBase {
  entityId: Id;
  framework: Framework;
  applicability: Applicability;
  rationale: string;
  sourceIds: Id[];
  reviewerId: Id | null;
  reviewedAt: ISODateTime | null;
  nextReview: ISODate | null;
}

export interface Supplier extends RecordBase {
  legalName: string;
  tradingName: string | null;
  parentSupplierId: Id | null;
  country: string;
  identifierType: 'LEI' | 'EUID' | 'NATIONAL' | 'OTHER' | 'UNKNOWN';
  identifier: string | null;
  website: string | null;
  contactRole: string | null;
  contactEmail: string | null;
  notes: string;
}

export interface BusinessFunction extends RecordBase {
  entityId: Id;
  name: string;
  ownerId: Id;
  criticality: 'CRITICAL_IMPORTANT' | 'OTHER' | 'UNKNOWN';
  criticalityRationale: string;
  rtoHours: number | null;
  rpoHours: number | null;
  impactToleranceHours: number | null;
  lastAssessment: ISODate | null;
}

export type LifecycleStage = 'DRAFT' | 'CLASSIFY' | 'DUE_DILIGENCE' | 'REVIEW' | 'APPROVAL' | 'CONTRACTING' | 'ACTIVE' | 'SUSPENDED' | 'EXITING' | 'CLOSED';

export interface Arrangement extends RecordBase {
  entityId: Id;
  supplierId: Id;
  reference: string;
  name: string;
  serviceKind: 'ICT' | 'NON_ICT' | 'MIXED' | 'UNKNOWN';
  serviceTypeCode: string | null;
  ownerId: Id;
  functionIds: Id[];
  stage: LifecycleStage;
  startDate: ISODate | null;
  endDate: ISODate | null;
  renewalDate: ISODate | null;
  noticeDays: number | null;
  deliveryCountries: string[];
  processingCountries: string[];
  storageCountries: string[];
  personalData: Tri;
  dataClasses: string[];
  substitutability: 'EASY' | 'DIFFICULT' | 'NONE' | 'UNKNOWN';
  alternatives: string[];
  annualCostMinor: number | null;
  currency: string | null;
  accessLevel: 'NONE' | 'LIMITED' | 'PRIVILEGED' | 'UNKNOWN';
}

export interface Dependency extends RecordBase {
  arrangementId: Id;
  fromSupplierId: Id;
  toSupplierId: Id;
  serviceDescription: string;
  material: Tri;
  supportsCriticalFunction: Tri;
  countries: string[];
  permitted: Tri;
  evidenceIds: Id[];
  lastVerified: ISODate | null;
}

export interface Source extends RecordBase {
  code: string;
  title: string;
  url: string;
  version: string;
  locator: string;
  legalStatus: 'BINDING' | 'DIRECTIVE' | 'GUIDANCE' | 'INTERNAL';
  effectiveFrom: ISODate | null;
  effectiveUntil: ISODate | null;
  retrievedAt: ISODateTime | null;
  digest: string | null;
  reviewStatus: 'REVIEW_REQUIRED' | 'APPROVED';
  reviewerId: Id | null;
}

export interface Control extends RecordBase {
  code: string;
  framework: Framework;
  sourceIds: Id[];
  locators: string[];
  domain: string;
  question: string;
  evidenceHint: string;
  mandatory: boolean;
  criticalOnly: boolean;
  ictOnly: boolean;
  weight: number;
  version: string;
}

export interface Assessment extends RecordBase {
  arrangementId: Id;
  policyVersionId: Id;
  controlIds: Id[];
  templateVersion: string;
  state: 'DRAFT' | 'SUBMITTED' | 'REVIEWED' | 'SUPERSEDED';
  assessorId: Id;
  reviewerId: Id | null;
  submittedAt: ISODateTime | null;
  reviewedAt: ISODateTime | null;
}

export interface ControlResponse extends RecordBase {
  assessmentId: Id;
  controlId: Id;
  answer: Answer;
  explanation: string;
  evidenceIds: Id[];
  reviewerId: Id | null;
  reviewedAt: ISODateTime | null;
  naRationale: string | null;
  naApprovedBy: Id | null;
}

export interface Evidence extends RecordBase {
  title: string;
  kind: 'ATTESTATION' | 'CERTIFICATE' | 'REPORT' | 'CONTRACT' | 'TEST' | 'OTHER';
  issuer: string;
  level: EvidenceLevel;
  scope: string;
  issuedOn: ISODate | null;
  expiresOn: ISODate | null;
  validatedAt: ISODateTime | null;
  validatedBy: Id | null;
  reference: string | null;
  sha256: string | null;
  sensitivity: 'PUBLIC' | 'INTERNAL' | 'RESTRICTED';
  notes: string;
  file: { fileName: string; sizeBytes: number; sha256: string; uploadedAt: ISODateTime } | null;
}

export interface RiskScenario extends RecordBase {
  arrangementId: Id;
  title: string;
  cause: string;
  consequence: string;
  functionIds: Id[];
  inherentLikelihood: Score | null;
  inherentImpact: Score | null;
  residualLikelihood: Score | null;
  residualImpact: Score | null;
  residualRationale: string;
  evidenceIds: Id[];
  ownerId: Id;
  reviewedBy: Id | null;
  reviewedAt: ISODateTime | null;
}

export interface Finding extends RecordBase {
  arrangementId: Id;
  assessmentId: Id | null;
  controlId: Id | null;
  scenarioId: Id | null;
  title: string;
  severity: RiskBand;
  ownerId: Id;
  dueDate: ISODate;
  state: 'OPEN' | 'IN_PROGRESS' | 'VERIFY' | 'CLOSED' | 'ACCEPTED';
  action: string;
  closureEvidenceIds: Id[];
  verifiedBy: Id | null;
  verifiedAt: ISODateTime | null;
}

export interface Decision extends RecordBase {
  arrangementId: Id;
  assessmentId: Id;
  snapshotHash: string;
  outcome: 'APPROVE' | 'CONDITIONAL' | 'REJECT' | 'DEFER';
  rationale: string;
  conditions: Id[];
  approverId: Id;
  decidedAt: ISODateTime;
  expiresOn: ISODate | null;
  supersedesId: Id | null;
}

export interface Contract extends RecordBase {
  arrangementId: Id;
  title: string;
  version: string;
  signedOn: ISODate | null;
  evidenceIds: Id[];
  state: 'DRAFT' | 'SIGNED' | 'SUPERSEDED';
  governingLaw: string | null;
  contractReference: string;
}

export interface Clause extends RecordBase {
  contractId: Id;
  controlCode: string;
  status: Answer;
  excerptReference: string;
  evidenceIds: Id[];
  reviewerId: Id | null;
  rationale: string;
}

export interface SLA extends RecordBase {
  arrangementId: Id;
  metric: string;
  unit: string;
  comparator: 'GTE' | 'LTE';
  threshold: number;
  frequencyDays: number;
  ownerId: Id;
  contractual: boolean;
}

export interface Measurement extends RecordBase {
  slaId: Id;
  value: number;
  periodStart: ISODateTime;
  periodEnd: ISODateTime;
  evidenceIds: Id[];
  measuredBy: Id;
}

export interface Review extends RecordBase {
  arrangementId: Id;
  kind: 'PERIODIC' | 'AUDIT' | 'MATERIAL_CHANGE' | 'RENEWAL' | 'SUBCONTRACTING';
  dueDate: ISODate;
  completedAt: ISODateTime | null;
  ownerId: Id;
  conclusion: string;
  evidenceIds: Id[];
}

export interface MaterialChange extends RecordBase {
  arrangementId: Id;
  dependencyId: Id | null;
  type: 'SUBCONTRACTOR' | 'LOCATION' | 'SERVICE' | 'OWNERSHIP' | 'SECURITY' | 'OTHER';
  noticeReceivedAt: ISODateTime;
  proposedEffectiveAt: ISODateTime | null;
  description: string;
  outcome: 'PENDING' | 'APPROVED' | 'OBJECTED' | 'REJECTED';
  reviewerId: Id | null;
  decisionAt: ISODateTime | null;
  evidenceIds: Id[];
}

export interface Incident extends RecordBase {
  arrangementIds: Id[];
  title: string;
  detectedAt: ISODateTime;
  awarenessAt: ISODateTime | null;
  providerNoticeAt: ISODateTime | null;
  affectedFunctionIds: Id[];
  businessImpact: string;
  state: 'OPEN' | 'CONTAINED' | 'RECOVERED' | 'CLOSED';
  ownerId: Id;
  evidenceIds: Id[];
}

export interface Notification extends RecordBase {
  incidentId: Id;
  framework: Framework;
  kind: 'EARLY_WARNING' | 'INITIAL' | 'INTERMEDIATE' | 'FINAL' | 'PROCESSOR_NOTICE';
  classification: 'PENDING' | 'REPORTABLE' | 'NOT_REPORTABLE';
  triggerAt: ISODateTime | null;
  deadlineAt: ISODateTime | null;
  submittedAt: ISODateTime | null;
  authority: string | null;
  rationale: string;
  reviewerId: Id | null;
  receiptEvidenceIds: Id[];
}

export interface ExitPlan extends RecordBase {
  arrangementId: Id;
  ownerId: Id;
  triggers: string[];
  replacementStrategy: string;
  alternativeSupplierIds: Id[];
  transitionSteps: string[];
  dataReturnPlan: string;
  deletionPlan: string;
  dependencyRemovalPlan: string;
  estimatedDurationHours: number | null;
  testDue: ISODate | null;
  lastTestAt: ISODateTime | null;
  testOutcome: 'NOT_TESTED' | 'PASS' | 'PARTIAL' | 'FAIL';
  evidenceIds: Id[];
  approvedBy: Id | null;
}

export interface PolicyVersion extends RecordBase {
  version: string;
  status: 'DRAFT' | 'APPROVED' | 'RETIRED';
  approvedBy: Id | null;
  approvedAt: ISODateTime | null;
  nextReview: ISODate | null;
  maxAcceptableScore: number;
  reviewDays: Record<'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL', number>;
  mandatoryEvidenceLevel: EvidenceLevel;
  segregationRequired: boolean;
  sourceIds: Id[];
  riskConfig: RiskScaleConfigData | null;
}

export interface RiskScaleConfigData {
  weights: {
    functionCriticality: number;
    personalData: number;
    dataClasses: number;
    accessLevel: number;
    substitutability: number;
    geography: number;
    costConcentration: number;
  };
  tierThresholds: { tier1: number; tier2: number };
  reassessMonths: Record<'1' | '2' | '3', number>;
  remediationDays: Record<'1' | '2' | '3', Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', number>>;
}

export interface ExternalSignal extends RecordBase {
  supplierId: Id;
  arrangementId: Id | null;
  observedAt: ISODate;
  source: string;
  category: 'BREACH_NEWS' | 'SANCTIONS' | 'RATING_CHANGE' | 'ADVERSE_MEDIA' | 'OUTAGE' | 'FINANCIAL' | 'OTHER';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  state: 'NEW' | 'TRIAGED' | 'FINDING_RAISED' | 'DISMISSED';
  title: string;
  details: string;
  findingId: Id | null;
  triagedBy: Id | null;
  triagedAt: ISODateTime | null;
}

export interface QuestionnaireItem {
  key: string;
  controlId: Id | null;
  question: string;
  evidenceHint: string;
  answer: 'MET' | 'PARTIAL' | 'NOT_MET' | 'UNKNOWN' | 'NA' | null;
  comment: string;
}

export interface RiskException extends RecordBase {
  arrangementId: Id;
  findingId: Id | null;
  scenarioId: Id | null;
  title: string;
  rationale: string;
  compensatingControls: string;
  approverId: Id;
  approvedAt: ISODateTime;
  expiresOn: ISODate;
  state: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

export interface Obligation extends RecordBase {
  arrangementId: Id;
  contractId: Id | null;
  kind: 'NOTICE_DEADLINE' | 'AUDIT_RIGHT' | 'DATA_LOCATION' | 'EXIT_ASSISTANCE' | 'SUBCONTRACTING_CONSENT' | 'TERMINATION' | 'OTHER';
  title: string;
  description: string;
  dueDate: ISODate | null;
  ownerId: Id;
  state: 'OPEN' | 'FULFILLED' | 'BREACHED' | 'WAIVED';
  evidenceIds: Id[];
}

export interface KpiSnapshot extends RecordBase {
  capturedAt: ISODateTime;
  metrics: {
    openFindingsCritical: number;
    openFindingsHigh: number;
    openFindingsOther: number;
    overdueTasks: number;
    evidenceEffective: number;
    evidenceIneffective: number;
    unknownCriticalityFunctions: number;
    arrangementsActive: number;
    arrangementsTotal: number;
  };
}

export interface QuestionnaireMapping extends RecordBase {
  frameworkLabel: string;
  externalId: string;
  controlId: Id;
  note: string;
}

export interface Questionnaire extends RecordBase {
  arrangementId: Id;
  supplierId: Id;
  title: string;
  state: 'DRAFT' | 'ISSUED' | 'RETURNED' | 'IMPORTED';
  items: QuestionnaireItem[];
  issuedAt: ISODateTime | null;
  returnedAt: ISODateTime | null;
  assessmentId: Id | null;
}

export interface AuditEvent {
  id: Id;
  workspaceId: Id;
  actorId: Id;
  at: ISODateTime;
  action: string;
  entityType: string;
  entityId: Id;
  beforeHash: string | null;
  afterHash: string | null;
  rationale: string;
  previousHash: string | null;
  hash: string;
}

export interface Task extends RecordBase {
  arrangementId: Id | null;
  sourceType: string;
  sourceId: Id;
  title: string;
  ownerId: Id;
  dueDate: ISODate | null;
  state: 'OPEN' | 'DONE' | 'CANCELLED';
  dedupeKey: string;
}

export interface AssessmentSnapshot extends RecordBase {
  assessmentId: Id;
  hash: string;
  canonical: string;
  capturedAt: ISODateTime;
  blockers: string[];
}
