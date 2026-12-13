import { db } from '@/storage/db';
import { buildAuditEvent } from '@/storage/audit';
import { CONTROL_CATALOG } from '@/regulatory/controlCatalog';
import { SOURCE_CATALOG } from '@/regulatory/sources';
import type {
  Actor,
  Arrangement,
  Assessment,
  BusinessFunction,
  Contract,
  Control,
  ControlResponse,
  Dependency,
  Entity,
  Evidence,
  ExitPlan,
  Finding,
  Id,
  Incident,
  ISODate,
  ISODateTime,
  MaterialChange,
  Measurement,
  Notification,
  PolicyVersion,
  RecordBase,
  Review,
  RiskScenario,
  ScopeDecision,
  SLA,
  Source,
  Supplier,
} from '@/domain/types';

function numericId(suffix: number): Id {
  return `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
}

const IDS = {
  actorAdmin: numericId(1),
  actorOwner: numericId(2),
  actorRisk: numericId(3),
  actorSecurity: numericId(4),
  actorLegal: numericId(5),
  actorApprover: numericId(6),
  actorAuditor: numericId(7),
  entityParent: numericId(20),
  entitySubsidiary: numericId(21),
  supplierCloud: numericId(40),
  supplierIdentity: numericId(41),
  supplierMsp: numericId(42),
  supplierPayroll: numericId(43),
  supplierHosting: numericId(44),
  supplierGroup: numericId(45),
  functionPayments: numericId(60),
  functionIdentity: numericId(61),
  functionHr: numericId(62),
  functionUnknown: numericId(63),
  arrangementCloud: numericId(80),
  arrangementIdentity: numericId(81),
  arrangementMsp: numericId(82),
  arrangementPayroll: numericId(83),
  arrangementMixed: numericId(84),
  arrangementRejected: numericId(85),
  arrangementExiting: numericId(86),
  arrangementOffice: numericId(87),
  dependencyHosting: numericId(100),
  dependencyMsp: numericId(101),
  evidenceCurrent: numericId(130),
  evidenceExpired: numericId(131),
  evidenceAsserted: numericId(132),
  evidenceContract: numericId(133),
  evidenceExitTest: numericId(134),
  evidenceSla: numericId(135),
  assessmentCloud: numericId(160),
  assessmentRejected: numericId(161),
  scenarioOutage: numericId(180),
  scenarioUnknown: numericId(181),
  findingEvidence: numericId(200),
  findingSla: numericId(201),
  decisionRejected: numericId(220),
  contractCloud: numericId(240),
  contractExiting: numericId(241),
  slaAvailability: numericId(260),
  slaRecovery: numericId(261),
  measurementBreach: numericId(280),
  reviewCloud: numericId(300),
  changeHosting: numericId(320),
  incidentHosting: numericId(340),
  notificationNis2: numericId(360),
  exitCloud: numericId(380),
  exitLegacy: numericId(381),
  policy: numericId(400),
} as const;

export function demoFixtureIds(): Readonly<Record<string, Id>> {
  return IDS;
}

function base(id: Id, workspaceId: Id, now: ISODateTime): RecordBase {
  return { id, workspaceId, createdAt: now, updatedAt: now, revision: 0, archivedAt: null };
}

function datePlus(now: ISODateTime, days: number): ISODate {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateTimePlus(now: ISODateTime, hours: number): ISODateTime {
  return new Date(new Date(now).getTime() + hours * 60 * 60 * 1000).toISOString();
}

function scopeFor(framework: ScopeDecision['framework'], entityId: Id, applicability: ScopeDecision['applicability'], rationale: string, sourceIndex: number, workspaceId: Id, now: ISODateTime, sourceIds: Id[]): ScopeDecision {
  return {
    ...base(crypto.randomUUID(), workspaceId, now),
    entityId,
    framework,
    applicability,
    rationale,
    sourceIds: [sourceIds[sourceIndex] ?? sourceIds[0] ?? numericId(999)],
    reviewerId: IDS.actorRisk,
    reviewedAt: now,
    nextReview: datePlus(now, 365),
  };
}

function catalogRows(workspaceId: Id, now: ISODateTime): { sourceRows: Source[]; controlRows: Control[] } {
  const sourceRows: Source[] = SOURCE_CATALOG.map((source) => ({
    ...base(crypto.randomUUID(), workspaceId, now),
    code: source.code,
    title: source.title,
    url: source.url,
    version: source.version,
    locator: source.locator,
    legalStatus: source.legalStatus,
    effectiveFrom: source.effectiveFrom as ISODate | null,
    effectiveUntil: null,
    retrievedAt: null,
    digest: null,
    reviewStatus: source.reviewStatus,
    reviewerId: null,
  }));
  const sourceIdByCode = new Map(sourceRows.map((source) => [source.code, source.id]));
  const controlRows: Control[] = CONTROL_CATALOG.map((control) => ({
    ...base(crypto.randomUUID(), workspaceId, now),
    code: control.code,
    framework: control.framework,
    sourceIds: control.sourceCodes.map((code) => sourceIdByCode.get(code)).filter((id): id is Id => id !== undefined),
    locators: control.locators,
    domain: control.domain,
    question: control.question,
    evidenceHint: control.evidenceHint,
    mandatory: control.mandatory,
    criticalOnly: control.criticalOnly,
    ictOnly: control.ictOnly,
    weight: control.weight,
    version: control.version,
  }));
  return { sourceRows, controlRows };
}

// Seeds only the structural records a functional workspace needs — actors for
// the simulated workflow roles plus the regulatory catalog — with no demo
// business data. Used for PRIVATE workspaces.
export async function seedSkeleton(workspaceId: Id, now: ISODateTime): Promise<void> {
  const existing = await db.actors.where('workspaceId').equals(workspaceId).count();
  if (existing > 0) return;
  const adminId = crypto.randomUUID();
  const actorRows: Actor[] = [
    { ...base(adminId, workspaceId, now), displayName: 'Local Administrator', roles: ['ADMIN'], active: true },
    { ...base(crypto.randomUUID(), workspaceId, now), displayName: 'Local Business Owner', roles: ['BUSINESS_OWNER'], active: true },
    { ...base(crypto.randomUUID(), workspaceId, now), displayName: 'Local Risk Reviewer', roles: ['RISK_REVIEWER', 'SECURITY_REVIEWER', 'LEGAL_REVIEWER'], active: true },
    { ...base(crypto.randomUUID(), workspaceId, now), displayName: 'Local Approver', roles: ['APPROVER'], active: true },
    { ...base(crypto.randomUUID(), workspaceId, now), displayName: 'Local Auditor', roles: ['AUDITOR'], active: true },
  ];
  const { sourceRows, controlRows } = catalogRows(workspaceId, now);
  await db.transaction('rw', db.tables, async () => {
    await db.actors.bulkAdd(actorRows);
    await db.sources.bulkAdd(sourceRows);
    await db.controls.bulkAdd(controlRows);
    const event = await buildAuditEvent(
      { workspaceId, actorId: adminId, now },
      'seed',
      'workspace',
      workspaceId,
      null,
      { workspaceId, synthetic: false, skeleton: true, seededAt: now },
      'Initial private workspace structure: workflow actors and regulatory catalog',
      null,
    );
    await db.auditEvents.add(event);
  });
}

export async function seedDemo(workspaceId: Id, now: ISODateTime): Promise<void> {
  const existing = await db.actors.where('workspaceId').equals(workspaceId).count();
  if (existing > 0) return;

  const _asOf = now.slice(0, 10);
  const actorRows: Actor[] = [
    { ...base(IDS.actorAdmin, workspaceId, now), displayName: 'Demo Administrator', roles: ['ADMIN'], active: true },
    { ...base(IDS.actorOwner, workspaceId, now), displayName: 'Demo Business Owner', roles: ['BUSINESS_OWNER'], active: true },
    { ...base(IDS.actorRisk, workspaceId, now), displayName: 'Demo Risk Reviewer', roles: ['RISK_REVIEWER'], active: true },
    { ...base(IDS.actorSecurity, workspaceId, now), displayName: 'Demo Security Reviewer', roles: ['SECURITY_REVIEWER'], active: true },
    { ...base(IDS.actorLegal, workspaceId, now), displayName: 'Demo Legal Reviewer', roles: ['LEGAL_REVIEWER'], active: true },
    { ...base(IDS.actorApprover, workspaceId, now), displayName: 'Demo Approver', roles: ['APPROVER'], active: true },
    { ...base(IDS.actorAuditor, workspaceId, now), displayName: 'Demo Auditor', roles: ['AUDITOR'], active: true },
  ];

  const sourceRows: Source[] = SOURCE_CATALOG.map((source, index) => ({
    ...base(numericId(1000 + index), workspaceId, now),
    code: source.code,
    title: source.title,
    url: source.url,
    version: source.version,
    locator: source.locator,
    legalStatus: source.legalStatus,
    effectiveFrom: source.effectiveFrom as ISODate | null,
    effectiveUntil: null,
    retrievedAt: null,
    digest: null,
    reviewStatus: source.reviewStatus,
    reviewerId: null,
  }));
  const sourceIdByCode = new Map(sourceRows.map((source) => [source.code, source.id]));

  const controlRows: Control[] = CONTROL_CATALOG.map((control, index) => ({
    ...base(numericId(2000 + index), workspaceId, now),
    code: control.code,
    framework: control.framework,
    sourceIds: control.sourceCodes.map((code) => sourceIdByCode.get(code)).filter((id): id is Id => id !== undefined),
    locators: control.locators,
    domain: control.domain,
    question: control.question,
    evidenceHint: control.evidenceHint,
    mandatory: control.mandatory,
    criticalOnly: control.criticalOnly,
    ictOnly: control.ictOnly,
    weight: control.weight,
    version: control.version,
  }));
  const controlIdByCode = new Map(controlRows.map((control) => [control.code, control.id]));

  const entityRows: Entity[] = [
    { ...base(IDS.entityParent, workspaceId, now), name: 'Example Financial Services', parentId: null, country: 'GR', lei: null, entityType: 'Synthetic financial entity', competentAuthority: 'Synthetic competent authority' },
    { ...base(IDS.entitySubsidiary, workspaceId, now), name: 'Example Payments Subsidiary', parentId: IDS.entityParent, country: 'IE', lei: null, entityType: 'Synthetic subsidiary', competentAuthority: null },
  ];

  const scopeRows: ScopeDecision[] = [
    scopeFor('DORA', IDS.entityParent, 'APPLICABLE', 'Synthetic scope decision for demonstration; legal verification remains required.', 0, workspaceId, now, sourceRows.map((row) => row.id)),
    scopeFor('NIS2', IDS.entityParent, 'APPLICABLE', 'Synthetic NIS2 applicability decision for demonstration.', 4, workspaceId, now, sourceRows.map((row) => row.id)),
    scopeFor('GDPR', IDS.entityParent, 'APPLICABLE', 'Synthetic processor relationship exists in the demonstration.', 8, workspaceId, now, sourceRows.map((row) => row.id)),
    scopeFor('NIST', IDS.entityParent, 'APPLICABLE', 'Voluntary methodology opted in for the synthetic demonstration.', 12, workspaceId, now, sourceRows.map((row) => row.id)),
    scopeFor('NIS2_2690', IDS.entityParent, 'REVIEW_REQUIRED', 'Entity category has not been verified against the implementing regulation.', 5, workspaceId, now, sourceRows.map((row) => row.id)),
    scopeFor('GR_NIS2', IDS.entityParent, 'REVIEW_REQUIRED', 'Greek legal review is pending.', 6, workspaceId, now, sourceRows.map((row) => row.id)),
    scopeFor('EBA_NON_ICT', IDS.entityParent, 'REVIEW_REQUIRED', 'EBA guideline transition and application date are pending verification.', 10, workspaceId, now, sourceRows.map((row) => row.id)),
  ];

  const supplierRows: Supplier[] = [
    { ...base(IDS.supplierGroup, workspaceId, now), legalName: 'Example Infrastructure Group', tradingName: null, parentSupplierId: null, country: 'NL', identifierType: 'UNKNOWN', identifier: null, website: null, contactRole: null, contactEmail: null, notes: 'Synthetic parent group used only for concentration demonstration.' },
    { ...base(IDS.supplierCloud, workspaceId, now), legalName: 'Example Cloud A', tradingName: 'Cloud A', parentSupplierId: IDS.supplierGroup, country: 'IE', identifierType: 'OTHER', identifier: 'SYN-CLOUD-A', website: 'https://example.invalid/cloud-a', contactRole: 'Service manager', contactEmail: null, notes: 'Synthetic cloud infrastructure supplier.' },
    { ...base(IDS.supplierIdentity, workspaceId, now), legalName: 'Example Identity B', tradingName: null, parentSupplierId: null, country: 'US', identifierType: 'OTHER', identifier: 'SYN-ID-B', website: 'https://example.invalid/identity-b', contactRole: 'Account team', contactEmail: null, notes: 'Synthetic identity service supplier.' },
    { ...base(IDS.supplierMsp, workspaceId, now), legalName: 'Example MSP C', tradingName: null, parentSupplierId: null, country: 'GR', identifierType: 'NATIONAL', identifier: 'SYN-MSP-C', website: null, contactRole: null, contactEmail: null, notes: 'Synthetic managed service provider.' },
    { ...base(IDS.supplierPayroll, workspaceId, now), legalName: 'Example Payroll D', tradingName: null, parentSupplierId: null, country: 'GR', identifierType: 'NATIONAL', identifier: 'SYN-PAY-D', website: null, contactRole: null, contactEmail: null, notes: 'Synthetic non-ICT payroll supplier.' },
    { ...base(IDS.supplierHosting, workspaceId, now), legalName: 'Example Shared Hosting E', tradingName: null, parentSupplierId: IDS.supplierGroup, country: 'DE', identifierType: 'UNKNOWN', identifier: null, website: null, contactRole: null, contactEmail: null, notes: 'Synthetic shared subcontractor used by multiple arrangements.' },
  ];

  const functionRows: BusinessFunction[] = [
    { ...base(IDS.functionPayments, workspaceId, now), entityId: IDS.entityParent, name: 'Payments processing', ownerId: IDS.actorOwner, criticality: 'CRITICAL_IMPORTANT', criticalityRationale: 'Synthetic disruption would affect customer payment execution within hours.', rtoHours: 4, rpoHours: 1, impactToleranceHours: 4, lastAssessment: datePlus(now, -60) },
    { ...base(IDS.functionIdentity, workspaceId, now), entityId: IDS.entityParent, name: 'Identity and access services', ownerId: IDS.actorOwner, criticality: 'CRITICAL_IMPORTANT', criticalityRationale: 'Synthetic authentication dependency for critical workforce access.', rtoHours: 2, rpoHours: 0.5, impactToleranceHours: 2, lastAssessment: datePlus(now, -90) },
    { ...base(IDS.functionHr, workspaceId, now), entityId: IDS.entityParent, name: 'HR administration', ownerId: IDS.actorOwner, criticality: 'OTHER', criticalityRationale: 'Synthetic administrative function with manual workarounds.', rtoHours: 72, rpoHours: 24, impactToleranceHours: 96, lastAssessment: null },
    { ...base(IDS.functionUnknown, workspaceId, now), entityId: IDS.entitySubsidiary, name: 'Unclassified reporting function', ownerId: IDS.actorOwner, criticality: 'UNKNOWN', criticalityRationale: 'Synthetic unknown criticality retained to demonstrate visibility of unresolved classification.', rtoHours: null, rpoHours: null, impactToleranceHours: null, lastAssessment: null },
  ];

  const arrangementRows: Arrangement[] = [
    { ...base(IDS.arrangementCloud, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierCloud, reference: 'ARR-001', name: 'Critical payment cloud hosting', serviceKind: 'ICT', serviceTypeCode: 'SYN-IaaS', ownerId: IDS.actorOwner, functionIds: [IDS.functionPayments], stage: 'ACTIVE', startDate: datePlus(now, -420), endDate: datePlus(now, 300), renewalDate: datePlus(now, 45), noticeDays: 90, deliveryCountries: ['IE', 'DE'], processingCountries: ['IE'], storageCountries: ['IE', 'DE'], personalData: 'YES', dataClasses: ['transaction metadata'], substitutability: 'DIFFICULT', alternatives: ['Example alternative cloud provider'], annualCostMinor: 24000000, currency: 'EUR', accessLevel: 'PRIVILEGED' },
    { ...base(IDS.arrangementIdentity, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierIdentity, reference: 'ARR-002', name: 'Workforce identity platform', serviceKind: 'ICT', serviceTypeCode: 'SYN-Identity', ownerId: IDS.actorOwner, functionIds: [IDS.functionIdentity], stage: 'ACTIVE', startDate: datePlus(now, -500), endDate: datePlus(now, 220), renewalDate: datePlus(now, 75), noticeDays: 120, deliveryCountries: ['US', 'IE'], processingCountries: ['US', 'IE'], storageCountries: ['IE'], personalData: 'YES', dataClasses: ['workforce identity'], substitutability: 'DIFFICULT', alternatives: [], annualCostMinor: 8000000, currency: 'EUR', accessLevel: 'PRIVILEGED' },
    { ...base(IDS.arrangementMsp, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierMsp, reference: 'ARR-003', name: 'Endpoint managed service', serviceKind: 'ICT', serviceTypeCode: 'SYN-Managed', ownerId: IDS.actorOwner, functionIds: [IDS.functionHr], stage: 'ACTIVE', startDate: datePlus(now, -200), endDate: datePlus(now, 160), renewalDate: datePlus(now, 160), noticeDays: 60, deliveryCountries: ['GR'], processingCountries: ['GR'], storageCountries: ['GR'], personalData: 'YES', dataClasses: ['employee device inventory'], substitutability: 'EASY', alternatives: ['Internal service desk'], annualCostMinor: 1200000, currency: 'EUR', accessLevel: 'LIMITED' },
    { ...base(IDS.arrangementPayroll, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierPayroll, reference: 'ARR-004', name: 'Payroll processing service', serviceKind: 'NON_ICT', serviceTypeCode: null, ownerId: IDS.actorOwner, functionIds: [IDS.functionHr], stage: 'ACTIVE', startDate: datePlus(now, -700), endDate: datePlus(now, 400), renewalDate: datePlus(now, 250), noticeDays: 90, deliveryCountries: ['GR'], processingCountries: ['GR'], storageCountries: ['GR'], personalData: 'YES', dataClasses: ['payroll'], substitutability: 'DIFFICULT', alternatives: [], annualCostMinor: 600000, currency: 'EUR', accessLevel: 'LIMITED' },
    { ...base(IDS.arrangementMixed, workspaceId, now), entityId: IDS.entitySubsidiary, supplierId: IDS.supplierMsp, reference: 'ARR-005', name: 'Mixed reporting and operations support', serviceKind: 'MIXED', serviceTypeCode: null, ownerId: IDS.actorOwner, functionIds: [IDS.functionUnknown], stage: 'CLASSIFY', startDate: null, endDate: null, renewalDate: null, noticeDays: null, deliveryCountries: ['GR'], processingCountries: ['GR'], storageCountries: ['GR'], personalData: 'UNKNOWN', dataClasses: [], substitutability: 'UNKNOWN', alternatives: [], annualCostMinor: null, currency: null, accessLevel: 'UNKNOWN' },
    { ...base(IDS.arrangementRejected, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierHosting, reference: 'ARR-006', name: 'Rejected shared hosting proposal', serviceKind: 'ICT', serviceTypeCode: 'SYN-Hosting', ownerId: IDS.actorOwner, functionIds: [IDS.functionPayments], stage: 'DRAFT', startDate: null, endDate: null, renewalDate: null, noticeDays: null, deliveryCountries: ['DE'], processingCountries: ['DE'], storageCountries: ['DE'], personalData: 'NO', dataClasses: [], substitutability: 'EASY', alternatives: ['Example Cloud A'], annualCostMinor: 300000, currency: 'EUR', accessLevel: 'LIMITED' },
    { ...base(IDS.arrangementExiting, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierHosting, reference: 'ARR-007', name: 'Legacy hosting exit', serviceKind: 'ICT', serviceTypeCode: 'SYN-Hosting', ownerId: IDS.actorOwner, functionIds: [IDS.functionPayments], stage: 'EXITING', startDate: datePlus(now, -1000), endDate: datePlus(now, 30), renewalDate: null, noticeDays: 90, deliveryCountries: ['DE'], processingCountries: ['DE'], storageCountries: ['DE'], personalData: 'NO', dataClasses: [], substitutability: 'EASY', alternatives: ['Example Cloud A'], annualCostMinor: 200000, currency: 'EUR', accessLevel: 'LIMITED' },
    { ...base(IDS.arrangementOffice, workspaceId, now), entityId: IDS.entityParent, supplierId: IDS.supplierMsp, reference: 'ARR-008', name: 'Office facilities support', serviceKind: 'NON_ICT', serviceTypeCode: null, ownerId: IDS.actorOwner, functionIds: [IDS.functionHr], stage: 'ACTIVE', startDate: datePlus(now, -180), endDate: datePlus(now, 180), renewalDate: datePlus(now, 180), noticeDays: 30, deliveryCountries: ['GR'], processingCountries: ['GR'], storageCountries: ['GR'], personalData: 'NO', dataClasses: [], substitutability: 'EASY', alternatives: ['Alternative local provider'], annualCostMinor: 100000, currency: 'EUR', accessLevel: 'NONE' },
  ];

  const dependencyRows: Dependency[] = [
    { ...base(IDS.dependencyHosting, workspaceId, now), arrangementId: IDS.arrangementCloud, fromSupplierId: IDS.supplierCloud, toSupplierId: IDS.supplierHosting, serviceDescription: 'Shared synthetic hosting capacity underpinning payment cloud service', material: 'YES', supportsCriticalFunction: 'YES', countries: ['DE'], permitted: 'YES', evidenceIds: [IDS.evidenceAsserted], lastVerified: datePlus(now, -30) },
    { ...base(IDS.dependencyMsp, workspaceId, now), arrangementId: IDS.arrangementMsp, fromSupplierId: IDS.supplierMsp, toSupplierId: IDS.supplierHosting, serviceDescription: 'Shared synthetic hosting used for MSP tooling', material: 'UNKNOWN', supportsCriticalFunction: 'UNKNOWN', countries: ['DE'], permitted: 'UNKNOWN', evidenceIds: [], lastVerified: null },
  ];

  const evidenceRows: Evidence[] = [
    { ...base(IDS.evidenceCurrent, workspaceId, now), title: 'Synthetic independent assurance report', kind: 'REPORT', issuer: 'Example Independent Assessor', level: 'VALIDATED', scope: 'Synthetic cloud security controls for the current service scope', issuedOn: datePlus(now, -120), expiresOn: datePlus(now, 245), validatedAt: dateTimePlus(now, -24 * 100), validatedBy: IDS.actorSecurity, reference: 'SYN-ASSUR-001', sha256: null, sensitivity: 'INTERNAL', notes: 'Synthetic evidence metadata only; no file is attached.', file: null },
    { ...base(IDS.evidenceExpired, workspaceId, now), title: 'Expired synthetic continuity test', kind: 'TEST', issuer: 'Example Cloud A', level: 'VALIDATED', scope: 'Synthetic continuity test now outside validity period', issuedOn: datePlus(now, -500), expiresOn: datePlus(now, -20), validatedAt: dateTimePlus(now, -24 * 480), validatedBy: IDS.actorSecurity, reference: 'SYN-TEST-EXP', sha256: null, sensitivity: 'INTERNAL', notes: 'Expired evidence must not establish effectiveness.', file: null },
    { ...base(IDS.evidenceAsserted, workspaceId, now), title: 'Supplier assertion of subcontracting chain', kind: 'ATTESTATION', issuer: 'Example Cloud A', level: 'ASSERTED', scope: 'Synthetic subcontractor chain assertion', issuedOn: datePlus(now, -40), expiresOn: datePlus(now, 325), validatedAt: null, validatedBy: null, reference: null, sha256: null, sensitivity: 'INTERNAL', notes: 'Assertion remains unvalidated.', file: null },
    { ...base(IDS.evidenceContract, workspaceId, now), title: 'Executed synthetic cloud agreement', kind: 'CONTRACT', issuer: 'Example Financial Services and Example Cloud A', level: 'VALIDATED', scope: 'Signed arrangement ARR-001 agreement', issuedOn: datePlus(now, -420), expiresOn: null, validatedAt: dateTimePlus(now, -24 * 410), validatedBy: IDS.actorLegal, reference: 'ARR-001-C', sha256: null, sensitivity: 'RESTRICTED', notes: 'Synthetic contract metadata; no contractual file stored.', file: null },
    { ...base(IDS.evidenceExitTest, workspaceId, now), title: 'Synthetic exit exercise report', kind: 'TEST', issuer: 'Example Resilience Team', level: 'VALIDATED', scope: 'Critical cloud arrangement transition exercise', issuedOn: datePlus(now, -75), expiresOn: datePlus(now, 290), validatedAt: dateTimePlus(now, -24 * 70), validatedBy: IDS.actorRisk, reference: 'SYN-EXIT-001', sha256: null, sensitivity: 'INTERNAL', notes: 'Passed tabletop transition exercise.', file: null },
    { ...base(IDS.evidenceSla, workspaceId, now), title: 'Synthetic monthly service report', kind: 'REPORT', issuer: 'Example Cloud A', level: 'DOCUMENTED', scope: 'Availability measurement for prior month', issuedOn: datePlus(now, -10), expiresOn: datePlus(now, 50), validatedAt: null, validatedBy: null, reference: 'SYN-SLA-M1', sha256: null, sensitivity: 'INTERNAL', notes: 'Shows a breach of the synthetic availability target.', file: null },
  ];

  const policyRows: PolicyVersion[] = [
    { ...base(IDS.policy, workspaceId, now), version: 'Synthetic policy v1.0', status: 'APPROVED', approvedBy: IDS.actorApprover, approvedAt: dateTimePlus(now, -24 * 100), nextReview: datePlus(now, 265), maxAcceptableScore: 9, reviewDays: { LOW: 365, MODERATE: 180, HIGH: 90, CRITICAL: 30 }, mandatoryEvidenceLevel: 'DOCUMENTED', segregationRequired: true, sourceIds: sourceRows.slice(0, 5).map((row) => row.id), riskConfig: null },
  ];

  const selectedControlCodes = ['GOV-01','GOV-02','GOV-04','INV-01','INV-05','CLS-01','CLS-05','DD-01','DD-05','DD-09','SEC-01','SEC-02','SEC-09','CTR-01','CTR-C-01','SUB-02','MON-01','EXIT-07','PRIV-01','IR-04'];
  const assessmentRows: Assessment[] = [
    { ...base(IDS.assessmentCloud, workspaceId, now), arrangementId: IDS.arrangementCloud, policyVersionId: IDS.policy, controlIds: selectedControlCodes.map((code) => controlIdByCode.get(code)).filter((id): id is Id => id !== undefined), templateVersion: VERSION_TEMPLATE, state: 'REVIEWED', assessorId: IDS.actorSecurity, reviewerId: IDS.actorRisk, submittedAt: dateTimePlus(now, -24 * 50), reviewedAt: dateTimePlus(now, -24 * 45) },
    { ...base(IDS.assessmentRejected, workspaceId, now), arrangementId: IDS.arrangementRejected, policyVersionId: IDS.policy, controlIds: selectedControlCodes.slice(0, 8).map((code) => controlIdByCode.get(code)).filter((id): id is Id => id !== undefined), templateVersion: VERSION_TEMPLATE, state: 'REVIEWED', assessorId: IDS.actorSecurity, reviewerId: IDS.actorRisk, submittedAt: dateTimePlus(now, -24 * 10), reviewedAt: dateTimePlus(now, -24 * 8) },
  ];

  function response(idOffset: number, assessmentId: Id, code: string, answer: ControlResponse['answer'], explanation: string, evidenceIds: Id[] = []): ControlResponse {
    return {
      ...base(numericId(idOffset), workspaceId, now),
      assessmentId,
      controlId: controlIdByCode.get(code) ?? numericId(9999),
      answer,
      explanation,
      evidenceIds,
      reviewerId: IDS.actorRisk,
      reviewedAt: dateTimePlus(now, -24 * 45),
      naRationale: answer === 'NA' ? explanation : null,
      naApprovedBy: answer === 'NA' ? IDS.actorRisk : null,
    };
  }

  const responseRows: ControlResponse[] = [
    response(500, IDS.assessmentCloud, 'GOV-01', 'MET', 'Synthetic approved policy is mapped to the arrangement.', [IDS.evidenceCurrent]),
    response(501, IDS.assessmentCloud, 'GOV-02', 'MET', 'Business owner is assigned.', [IDS.evidenceCurrent]),
    response(502, IDS.assessmentCloud, 'GOV-04', 'MET', 'Synthetic risk appetite threshold exists.', [IDS.evidenceCurrent]),
    response(503, IDS.assessmentCloud, 'INV-01', 'PARTIAL', 'Identifier is non-standard; legal identifier remains unresolved.', []),
    response(504, IDS.assessmentCloud, 'INV-05', 'MET', 'Payment function link approved.', [IDS.evidenceCurrent]),
    response(505, IDS.assessmentCloud, 'CLS-01', 'MET', 'Criticality rationale approved.', [IDS.evidenceCurrent]),
    response(506, IDS.assessmentCloud, 'CLS-05', 'PARTIAL', 'Alternative exists but migration constraints are not fully evidenced.', [IDS.evidenceAsserted]),
    response(507, IDS.assessmentCloud, 'DD-01', 'MET', 'Security governance evidence is current.', [IDS.evidenceCurrent]),
    response(508, IDS.assessmentCloud, 'DD-05', 'UNKNOWN', 'Assurance scope may not cover shared subcontractor.', [IDS.evidenceAsserted]),
    response(509, IDS.assessmentCloud, 'DD-09', 'UNKNOWN', 'Continuity test evidence expired.', [IDS.evidenceExpired]),
    response(510, IDS.assessmentCloud, 'SEC-01', 'MET', 'Access controls evidenced in assurance report.', [IDS.evidenceCurrent]),
    response(511, IDS.assessmentCloud, 'SEC-02', 'MET', 'MFA coverage evidenced in assurance report.', [IDS.evidenceCurrent]),
    response(512, IDS.assessmentCloud, 'SEC-09', 'UNKNOWN', 'Restore test evidence expired.', [IDS.evidenceExpired]),
    response(513, IDS.assessmentCloud, 'CTR-01', 'MET', 'Written signed agreement exists.', [IDS.evidenceContract]),
    response(514, IDS.assessmentCloud, 'CTR-C-01', 'PARTIAL', 'Availability target exists but recovery target is incomplete.', [IDS.evidenceContract]),
    response(515, IDS.assessmentCloud, 'SUB-02', 'UNKNOWN', 'Shared subcontractor chain is only asserted, not validated.', [IDS.evidenceAsserted]),
    response(516, IDS.assessmentCloud, 'MON-01', 'MET', 'Risk-based review calendar exists.', [IDS.evidenceCurrent]),
    response(517, IDS.assessmentCloud, 'EXIT-07', 'MET', 'Exit exercise passed.', [IDS.evidenceExitTest]),
    response(518, IDS.assessmentCloud, 'PRIV-01', 'MET', 'Processor guarantees reviewed.', [IDS.evidenceContract]),
    response(519, IDS.assessmentCloud, 'IR-04', 'PARTIAL', 'Human reportability workflow exists but current incident remains unclassified.', []),
    response(540, IDS.assessmentRejected, 'GOV-01', 'MET', 'Policy exists.', []),
    response(541, IDS.assessmentRejected, 'GOV-02', 'MET', 'Owner assigned.', []),
    response(542, IDS.assessmentRejected, 'GOV-04', 'MET', 'Policy threshold exists.', []),
    response(543, IDS.assessmentRejected, 'INV-01', 'NOT_MET', 'No reliable legal identifier or ownership evidence was provided.', []),
    response(544, IDS.assessmentRejected, 'INV-05', 'MET', 'Function mapping complete.', []),
    response(545, IDS.assessmentRejected, 'CLS-01', 'MET', 'Criticality classified.', []),
    response(546, IDS.assessmentRejected, 'CLS-05', 'MET', 'Alternative exists.', []),
    response(547, IDS.assessmentRejected, 'DD-01', 'NOT_MET', 'No adequate security governance evidence was provided.', []),
  ];

  const scenarioRows: RiskScenario[] = [
    { ...base(IDS.scenarioOutage, workspaceId, now), arrangementId: IDS.arrangementCloud, title: 'Shared hosting disruption affects payment cloud', cause: 'Example Shared Hosting E suffers a regional service disruption', consequence: 'Payment processing exceeds the four-hour impact tolerance and customer payments are delayed', functionIds: [IDS.functionPayments], inherentLikelihood: 4, inherentImpact: 5, residualLikelihood: 3, residualImpact: 5, residualRationale: 'Synthetic residual reduction relies on contracted redundancy, but shared hosting assurance is incomplete.', evidenceIds: [IDS.evidenceAsserted, IDS.evidenceExitTest], ownerId: IDS.actorOwner, reviewedBy: IDS.actorRisk, reviewedAt: dateTimePlus(now, -24 * 40) },
    { ...base(IDS.scenarioUnknown, workspaceId, now), arrangementId: IDS.arrangementMixed, title: 'Unclassified mixed service dependency', cause: 'Service decomposition and criticality are not yet resolved', consequence: 'Potential disruption impact cannot currently be bounded', functionIds: [IDS.functionUnknown], inherentLikelihood: null, inherentImpact: null, residualLikelihood: null, residualImpact: null, residualRationale: '', evidenceIds: [], ownerId: IDS.actorOwner, reviewedBy: null, reviewedAt: null },
  ];

  const findingRows: Finding[] = [
    { ...base(IDS.findingEvidence, workspaceId, now), arrangementId: IDS.arrangementCloud, assessmentId: IDS.assessmentCloud, controlId: controlIdByCode.get('SUB-02') ?? null, scenarioId: IDS.scenarioOutage, title: 'Validate shared subcontractor assurance scope', severity: 'HIGH', ownerId: IDS.actorOwner, dueDate: datePlus(now, -7), state: 'OPEN', action: 'Obtain validated evidence that the assurance scope covers Example Shared Hosting E and review chain visibility.', closureEvidenceIds: [], verifiedBy: null, verifiedAt: null },
    { ...base(IDS.findingSla, workspaceId, now), arrangementId: IDS.arrangementCloud, assessmentId: null, controlId: controlIdByCode.get('CTR-C-01') ?? null, scenarioId: null, title: 'Availability SLA breach corrective action', severity: 'MODERATE', ownerId: IDS.actorOwner, dueDate: datePlus(now, 10), state: 'IN_PROGRESS', action: 'Validate service report, assess business impact and agree corrective action with supplier.', closureEvidenceIds: [], verifiedBy: null, verifiedAt: null },
  ];

  const decisionRows = [
    { ...base(IDS.decisionRejected, workspaceId, now), arrangementId: IDS.arrangementRejected, assessmentId: IDS.assessmentRejected, snapshotHash: '0'.repeat(64), outcome: 'REJECT' as const, rationale: 'Synthetic rejection because mandatory security and identifier evidence was missing.', conditions: [], approverId: IDS.actorApprover, decidedAt: dateTimePlus(now, -24 * 7), expiresOn: null, supersedesId: null },
  ];

  const contractRows: Contract[] = [
    { ...base(IDS.contractCloud, workspaceId, now), arrangementId: IDS.arrangementCloud, title: 'Synthetic cloud services agreement', version: '1.0', signedOn: datePlus(now, -420), evidenceIds: [IDS.evidenceContract], state: 'SIGNED', governingLaw: 'Greece', contractReference: 'ARR-001-C' },
    { ...base(IDS.contractExiting, workspaceId, now), arrangementId: IDS.arrangementExiting, title: 'Synthetic legacy hosting agreement', version: '1.0', signedOn: datePlus(now, -1000), evidenceIds: [IDS.evidenceContract], state: 'SIGNED', governingLaw: 'Germany', contractReference: 'ARR-007-C' },
  ];

  const slaRows: SLA[] = [
    { ...base(IDS.slaAvailability, workspaceId, now), arrangementId: IDS.arrangementCloud, metric: 'Monthly service availability', unit: 'percent', comparator: 'GTE', threshold: 99.9, frequencyDays: 31, ownerId: IDS.actorOwner, contractual: true },
    { ...base(IDS.slaRecovery, workspaceId, now), arrangementId: IDS.arrangementCloud, metric: 'Restore test completion', unit: 'hours', comparator: 'LTE', threshold: 4, frequencyDays: 90, ownerId: IDS.actorOwner, contractual: true },
  ];

  const measurementRows: Measurement[] = [
    { ...base(IDS.measurementBreach, workspaceId, now), slaId: IDS.slaAvailability, value: 99.72, periodStart: dateTimePlus(now, -24 * 40), periodEnd: dateTimePlus(now, -24 * 9), evidenceIds: [IDS.evidenceSla], measuredBy: IDS.actorOwner },
  ];

  const reviewRows: Review[] = [
    { ...base(IDS.reviewCloud, workspaceId, now), arrangementId: IDS.arrangementCloud, kind: 'PERIODIC', dueDate: datePlus(now, 15), completedAt: null, ownerId: IDS.actorRisk, conclusion: '', evidenceIds: [] },
  ];

  const changeRows: MaterialChange[] = [
    { ...base(IDS.changeHosting, workspaceId, now), arrangementId: IDS.arrangementCloud, dependencyId: IDS.dependencyHosting, type: 'SUBCONTRACTOR', noticeReceivedAt: dateTimePlus(now, -24 * 3), proposedEffectiveAt: dateTimePlus(now, 24 * 20), description: 'Supplier notice proposes additional capacity through Example Shared Hosting E in a second synthetic region.', outcome: 'PENDING', reviewerId: null, decisionAt: null, evidenceIds: [IDS.evidenceAsserted] },
  ];

  const incidentRows: Incident[] = [
    { ...base(IDS.incidentHosting, workspaceId, now), arrangementIds: [IDS.arrangementCloud], title: 'Synthetic subcontractor performance degradation', detectedAt: dateTimePlus(now, -8), awarenessAt: dateTimePlus(now, -7), providerNoticeAt: dateTimePlus(now, -7.5), affectedFunctionIds: [IDS.functionPayments], businessImpact: 'Intermittent synthetic payment latency; no confirmed regulatory reportability decision.', state: 'CONTAINED', ownerId: IDS.actorOwner, evidenceIds: [IDS.evidenceSla] },
  ];

  const notificationRows: Notification[] = [
    { ...base(IDS.notificationNis2, workspaceId, now), incidentId: IDS.incidentHosting, framework: 'NIS2', kind: 'EARLY_WARNING', classification: 'PENDING', triggerAt: dateTimePlus(now, -7), deadlineAt: dateTimePlus(now, 17), submittedAt: null, authority: null, rationale: 'Reportability has not been confirmed; synthetic clock shown for workflow demonstration only.', reviewerId: null, receiptEvidenceIds: [] },
  ];

  const exitRows: ExitPlan[] = [
    { ...base(IDS.exitCloud, workspaceId, now), arrangementId: IDS.arrangementCloud, ownerId: IDS.actorOwner, triggers: ['Termination notice', 'Sustained service failure', 'Unacceptable subcontracting change'], replacementStrategy: 'Migrate payment workload to an approved alternative cloud provider or approved in-house pattern.', alternativeSupplierIds: [IDS.supplierIdentity], transitionSteps: ['Freeze change window', 'Export configuration and data', 'Provision replacement environment', 'Parallel verify', 'Cut over', 'Confirm deletion'], dataReturnPlan: 'Return configuration and transaction metadata in documented open formats within 30 days.', deletionPlan: 'Supplier certifies deletion after verification and legal retention review.', dependencyRemovalPlan: 'Remove shared hosting routes, credentials, firewall rules and subcontractor dependencies.', estimatedDurationHours: 72, testDue: datePlus(now, 290), lastTestAt: dateTimePlus(now, -24 * 75), testOutcome: 'PASS', evidenceIds: [IDS.evidenceExitTest], approvedBy: IDS.actorApprover },
    { ...base(IDS.exitLegacy, workspaceId, now), arrangementId: IDS.arrangementExiting, ownerId: IDS.actorOwner, triggers: ['Contract termination'], replacementStrategy: 'Migrate residual synthetic workloads to Example Cloud A.', alternativeSupplierIds: [IDS.supplierCloud], transitionSteps: ['Inventory residual workloads', 'Migrate data', 'Verify service removal'], dataReturnPlan: 'Return final backup archive.', deletionPlan: 'Obtain deletion certificate.', dependencyRemovalPlan: 'Remove legacy network and account dependencies.', estimatedDurationHours: 48, testDue: datePlus(now, -5), lastTestAt: null, testOutcome: 'NOT_TESTED', evidenceIds: [], approvedBy: null },
  ];

  await db.transaction('rw', db.tables, async () => {
    await db.actors.bulkAdd(actorRows);
    await db.sources.bulkAdd(sourceRows);
    await db.controls.bulkAdd(controlRows);
    await db.entities.bulkAdd(entityRows);
    await db.scopeDecisions.bulkAdd(scopeRows);
    await db.suppliers.bulkAdd(supplierRows);
    await db.functions.bulkAdd(functionRows);
    await db.arrangements.bulkAdd(arrangementRows);
    await db.dependencies.bulkAdd(dependencyRows);
    await db.evidence.bulkAdd(evidenceRows);
    await db.policies.bulkAdd(policyRows);
    await db.assessments.bulkAdd(assessmentRows);
    await db.responses.bulkAdd(responseRows);
    await db.scenarios.bulkAdd(scenarioRows);
    await db.findings.bulkAdd(findingRows);
    await db.decisions.bulkAdd(decisionRows);
    await db.contracts.bulkAdd(contractRows);
    await db.slas.bulkAdd(slaRows);
    await db.measurements.bulkAdd(measurementRows);
    await db.reviews.bulkAdd(reviewRows);
    await db.changes.bulkAdd(changeRows);
    await db.incidents.bulkAdd(incidentRows);
    await db.notifications.bulkAdd(notificationRows);
    await db.exitPlans.bulkAdd(exitRows);
    const event = await buildAuditEvent(
      { workspaceId, actorId: IDS.actorAdmin, now },
      'seed',
      'workspace',
      workspaceId,
      null,
      { workspaceId, synthetic: true, seededAt: now },
      'Initial deterministic synthetic demonstration fixture',
      null,
    );
    await db.auditEvents.add(event);
  });
}

const VERSION_TEMPLATE = 'P0-DRAFT-2026-12-08';
