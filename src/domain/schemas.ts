import { z } from 'zod';
import type * as T from './types'; // eslint-disable-line @typescript-eslint/no-unused-vars
import type { TableMap, TableName } from './tables';

export const idSchema = z.string().uuid();

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && validDate(value.slice(0, 10));
}

export const dateSchema = z.string().refine(validDate, 'Expected a real YYYY-MM-DD calendar date');
export const dateTimeSchema = z.string().refine(validDateTime, 'Expected a UTC ISO date-time');

const text = (max = 500) => z.string().trim().min(1).max(max);
const longText = () => z.string().trim().max(10_000);
const nullableText = (max = 500) => z.union([text(max), z.null()]);
const finiteNumber = z.number().finite();
const nonNegativeNumber = finiteNumber.nonnegative();
const idArray = z.array(idSchema).max(10_000);
const stringArray = z.array(text()).max(10_000);

const ISO_COUNTRIES = new Set([
  'AD','AE','AF','AG','AI','AL','AM','AO','AQ','AR','AS','AT','AU','AW','AX','AZ','BA','BB','BD','BE','BF','BG','BH','BI','BJ','BL','BM','BN','BO','BQ','BR','BS','BT','BV','BW','BY','BZ','CA','CC','CD','CF','CG','CH','CI','CK','CL','CM','CN','CO','CR','CU','CV','CW','CX','CY','CZ','DE','DJ','DK','DM','DO','DZ','EC','EE','EG','EH','ER','ES','ET','FI','FJ','FK','FM','FO','FR','GA','GB','GD','GE','GF','GG','GH','GI','GL','GM','GN','GP','GQ','GR','GS','GT','GU','GW','GY','HK','HM','HN','HR','HT','HU','ID','IE','IL','IM','IN','IO','IQ','IR','IS','IT','JE','JM','JO','JP','KE','KG','KH','KI','KM','KN','KP','KR','KW','KY','KZ','LA','LB','LC','LI','LK','LR','LS','LT','LU','LV','LY','MA','MC','MD','ME','MF','MG','MH','MK','ML','MM','MN','MO','MP','MQ','MR','MS','MT','MU','MV','MW','MX','MY','MZ','NA','NC','NE','NF','NG','NI','NL','NO','NP','NR','NU','NZ','OM','PA','PE','PF','PG','PH','PK','PL','PM','PN','PR','PS','PT','PW','PY','QA','RE','RO','RS','RU','RW','SA','SB','SC','SD','SE','SG','SH','SI','SJ','SK','SL','SM','SN','SO','SR','SS','ST','SV','SX','SY','SZ','TC','TD','TF','TG','TH','TJ','TK','TL','TM','TN','TO','TR','TT','TV','TW','TZ','UA','UG','UM','US','UY','UZ','VA','VC','VE','VG','VI','VN','VU','WF','WS','YE','YT','ZA','ZM','ZW'
]);
const ISO_CURRENCIES = new Set([
  'AED','AFN','ALL','AMD','ANG','AOA','ARS','AUD','AWG','AZN','BAM','BBD','BDT','BGN','BHD','BIF','BMD','BND','BOB','BOV','BRL','BSD','BTN','BWP','BYN','BZD','CAD','CDF','CHE','CHF','CHW','CLF','CLP','CNY','COP','COU','CRC','CUP','CVE','CZK','DJF','DKK','DOP','DZD','EGP','ERN','ETB','EUR','FJD','FKP','GBP','GEL','GHS','GIP','GMD','GNF','GTQ','GYD','HKD','HNL','HTG','HUF','IDR','ILS','INR','IQD','IRR','ISK','JMD','JOD','JPY','KES','KGS','KHR','KMF','KPW','KRW','KWD','KYD','KZT','LAK','LBP','LKR','LRD','LSL','LYD','MAD','MDL','MGA','MKD','MMK','MNT','MOP','MRU','MUR','MVR','MWK','MXN','MXV','MYR','MZN','NAD','NGN','NIO','NOK','NPR','NZD','OMR','PAB','PEN','PGK','PHP','PKR','PLN','PYG','QAR','RON','RSD','RUB','RWF','SAR','SBD','SCR','SDG','SEK','SGD','SHP','SLE','SOS','SRD','SSP','STN','SVC','SYP','SZL','THB','TJS','TMT','TND','TOP','TRY','TTD','TWD','TZS','UAH','UGX','USD','USN','UYI','UYU','UYW','UZS','VED','VES','VND','VUV','WST','XAF','XAG','XAU','XBA','XBB','XBC','XBD','XCD','XDR','XOF','XPD','XPF','XPT','XSU','XTS','XUA','XXX','YER','ZAR','ZMW','ZWL'
]);

const countrySchema = z.string().trim().refine((value) => ISO_COUNTRIES.has(value), 'Expected ISO 3166-1 alpha-2 country code');
const currencySchema = z.string().trim().refine((value) => ISO_CURRENCIES.has(value), 'Expected ISO 4217 currency code');
const countriesSchema = z.array(countrySchema).max(10_000);

export const recordBaseSchema = z.object({
  id: idSchema,
  workspaceId: idSchema,
  createdAt: dateTimeSchema,
  updatedAt: dateTimeSchema,
  revision: z.number().int().nonnegative(),
  archivedAt: z.union([dateTimeSchema, z.null()]),
}).strict();

const base = recordBaseSchema.shape;
const triSchema = z.enum(['YES', 'NO', 'UNKNOWN']);
const applicabilitySchema = z.enum(['APPLICABLE', 'NOT_APPLICABLE', 'REVIEW_REQUIRED']);
const riskBandSchema = z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL', 'UNDETERMINED']);
const scoreSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);
const nullableScoreSchema = z.union([scoreSchema, z.null()]);
const answerSchema = z.enum(['MET', 'PARTIAL', 'NOT_MET', 'UNKNOWN', 'NA']);
const evidenceLevelSchema = z.enum(['NONE', 'ASSERTED', 'DOCUMENTED', 'VALIDATED']);
const roleSchema = z.enum(['ADMIN', 'BUSINESS_OWNER', 'RISK_REVIEWER', 'SECURITY_REVIEWER', 'LEGAL_REVIEWER', 'APPROVER', 'AUDITOR']);
const frameworkSchema = z.enum(['DORA', 'NIS2', 'NIS2_2690', 'GR_NIS2', 'GDPR', 'EBA_NON_ICT', 'NIST', 'INTERNAL']);
const nullableDate = z.union([dateSchema, z.null()]);
const nullableDateTime = z.union([dateTimeSchema, z.null()]);
const nullableId = z.union([idSchema, z.null()]);

export const workspaceSchema = z.object({
  id: idSchema,
  name: text(),
  mode: z.enum(['SYNTHETIC', 'LOCAL_PRIVATE']),
  createdAt: dateTimeSchema,
  policyVersionId: nullableId,
  schemaVersion: z.number().int().positive(),
}).strict();

export const actorSchema = z.object({
  ...base,
  displayName: text(),
  roles: z.array(roleSchema).max(100),
  active: z.boolean(),
}).strict();

export const entitySchema = z.object({
  ...base,
  name: text(),
  parentId: nullableId,
  country: countrySchema,
  lei: z.union([z.string().trim().regex(/^[A-Z0-9]{20}$/), z.null()]),
  entityType: text(),
  competentAuthority: nullableText(),
}).strict();

export const scopeDecisionSchema = z.object({
  ...base,
  entityId: idSchema,
  framework: frameworkSchema,
  applicability: applicabilitySchema,
  rationale: text(2_000),
  sourceIds: idArray,
  reviewerId: nullableId,
  reviewedAt: nullableDateTime,
  nextReview: nullableDate,
}).strict();

export const supplierSchema = z.object({
  ...base,
  legalName: text(),
  tradingName: nullableText(),
  parentSupplierId: nullableId,
  country: countrySchema,
  identifierType: z.enum(['LEI', 'EUID', 'NATIONAL', 'OTHER', 'UNKNOWN']),
  identifier: nullableText(),
  website: z.union([z.string().trim().url().max(500), z.null()]),
  contactRole: nullableText(),
  contactEmail: z.union([z.string().trim().email().max(320), z.null()]),
  notes: longText(),
}).strict();

export const businessFunctionSchema = z.object({
  ...base,
  entityId: idSchema,
  name: text(),
  ownerId: idSchema,
  criticality: z.enum(['CRITICAL_IMPORTANT', 'OTHER', 'UNKNOWN']),
  criticalityRationale: text(2_000),
  rtoHours: z.union([nonNegativeNumber, z.null()]),
  rpoHours: z.union([nonNegativeNumber, z.null()]),
  impactToleranceHours: z.union([nonNegativeNumber, z.null()]),
  lastAssessment: nullableDate,
}).strict();

export const arrangementSchema = z.object({
  ...base,
  entityId: idSchema,
  supplierId: idSchema,
  reference: text(),
  name: text(),
  serviceKind: z.enum(['ICT', 'NON_ICT', 'MIXED', 'UNKNOWN']),
  serviceTypeCode: nullableText(),
  ownerId: idSchema,
  functionIds: idArray,
  stage: z.enum(['DRAFT', 'CLASSIFY', 'DUE_DILIGENCE', 'REVIEW', 'APPROVAL', 'CONTRACTING', 'ACTIVE', 'SUSPENDED', 'EXITING', 'CLOSED']),
  startDate: nullableDate,
  endDate: nullableDate,
  renewalDate: nullableDate,
  noticeDays: z.union([z.number().int().nonnegative(), z.null()]),
  deliveryCountries: countriesSchema,
  processingCountries: countriesSchema,
  storageCountries: countriesSchema,
  personalData: triSchema,
  dataClasses: stringArray,
  substitutability: z.enum(['EASY', 'DIFFICULT', 'NONE', 'UNKNOWN']),
  alternatives: stringArray,
  annualCostMinor: z.union([nonNegativeNumber, z.null()]),
  currency: z.union([currencySchema, z.null()]),
  accessLevel: z.enum(['NONE', 'LIMITED', 'PRIVILEGED', 'UNKNOWN']).default('UNKNOWN'),
}).strict().superRefine((value, ctx) => {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be on or after start date' });
  }
});

export const dependencySchema = z.object({
  ...base,
  arrangementId: idSchema,
  fromSupplierId: idSchema,
  toSupplierId: idSchema,
  serviceDescription: text(2_000),
  material: triSchema,
  supportsCriticalFunction: triSchema,
  countries: countriesSchema,
  permitted: triSchema,
  evidenceIds: idArray,
  lastVerified: nullableDate,
}).strict();

export const sourceSchema = z.object({
  ...base,
  code: text(40),
  title: text(500),
  url: z.string().trim().url().max(1_000),
  version: text(),
  locator: text(500),
  legalStatus: z.enum(['BINDING', 'DIRECTIVE', 'GUIDANCE', 'INTERNAL']),
  effectiveFrom: nullableDate,
  effectiveUntil: nullableDate,
  retrievedAt: nullableDateTime,
  digest: nullableText(256),
  reviewStatus: z.enum(['REVIEW_REQUIRED', 'APPROVED']),
  reviewerId: nullableId,
}).strict();

export const controlSchema = z.object({
  ...base,
  code: text(80),
  framework: frameworkSchema,
  sourceIds: idArray,
  locators: z.array(text(200)).max(100),
  domain: text(),
  question: text(2_000),
  evidenceHint: text(2_000),
  mandatory: z.boolean(),
  criticalOnly: z.boolean(),
  ictOnly: z.boolean(),
  weight: finiteNumber.positive(),
  version: text(),
}).strict();

export const assessmentSchema = z.object({
  ...base,
  arrangementId: idSchema,
  policyVersionId: idSchema,
  controlIds: idArray,
  templateVersion: text(),
  state: z.enum(['DRAFT', 'SUBMITTED', 'REVIEWED', 'SUPERSEDED']),
  assessorId: idSchema,
  reviewerId: nullableId,
  submittedAt: nullableDateTime,
  reviewedAt: nullableDateTime,
}).strict().superRefine((value, ctx) => {
  if (value.submittedAt && value.reviewedAt && value.reviewedAt < value.submittedAt) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['reviewedAt'], message: 'Review cannot precede submission' });
  }
});

export const controlResponseSchema = z.object({
  ...base,
  assessmentId: idSchema,
  controlId: idSchema,
  answer: answerSchema,
  explanation: longText(),
  evidenceIds: idArray,
  reviewerId: nullableId,
  reviewedAt: nullableDateTime,
  naRationale: z.union([text(2_000), z.null()]),
  naApprovedBy: nullableId,
}).strict().superRefine((value, ctx) => {
  if (value.answer === 'NA' && !value.naRationale) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['naRationale'], message: 'NA requires a rationale' });
  }
});

export const evidenceSchema = z.object({
  ...base,
  title: text(),
  kind: z.enum(['ATTESTATION', 'CERTIFICATE', 'REPORT', 'CONTRACT', 'TEST', 'OTHER']),
  issuer: text(),
  level: evidenceLevelSchema,
  scope: text(2_000),
  issuedOn: nullableDate,
  expiresOn: nullableDate,
  validatedAt: nullableDateTime,
  validatedBy: nullableId,
  reference: nullableText(),
  sha256: z.union([z.string().regex(/^[a-f0-9]{64}$/), z.null()]),
  sensitivity: z.enum(['PUBLIC', 'INTERNAL', 'RESTRICTED']),
  notes: longText(),
  file: z.object({
    fileName: text(),
    sizeBytes: nonNegativeNumber,
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    uploadedAt: dateTimeSchema,
  }).strict().nullable().default(null),
}).strict().superRefine((value, ctx) => {
  if (value.issuedOn && value.expiresOn && value.expiresOn < value.issuedOn) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expiresOn'], message: 'Expiry cannot precede issue date' });
  }
  if (value.level === 'VALIDATED' && (!value.validatedAt || !value.validatedBy)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['validatedBy'], message: 'Validated evidence requires reviewer and validation date' });
  }
});

export const riskScenarioSchema = z.object({
  ...base,
  arrangementId: idSchema,
  title: text(),
  cause: text(2_000),
  consequence: text(2_000),
  functionIds: idArray,
  inherentLikelihood: nullableScoreSchema,
  inherentImpact: nullableScoreSchema,
  residualLikelihood: nullableScoreSchema,
  residualImpact: nullableScoreSchema,
  residualRationale: longText(),
  evidenceIds: idArray,
  ownerId: idSchema,
  reviewedBy: nullableId,
  reviewedAt: nullableDateTime,
}).strict();

export const findingSchema = z.object({
  ...base,
  arrangementId: idSchema,
  assessmentId: nullableId,
  controlId: nullableId,
  scenarioId: nullableId,
  title: text(),
  severity: riskBandSchema,
  ownerId: idSchema,
  dueDate: dateSchema,
  state: z.enum(['OPEN', 'IN_PROGRESS', 'VERIFY', 'CLOSED', 'ACCEPTED']),
  action: text(2_000),
  closureEvidenceIds: idArray,
  verifiedBy: nullableId,
  verifiedAt: nullableDateTime,
}).strict();

export const decisionSchema = z.object({
  ...base,
  arrangementId: idSchema,
  assessmentId: idSchema,
  snapshotHash: z.string().regex(/^[a-f0-9]{64}$/),
  outcome: z.enum(['APPROVE', 'CONDITIONAL', 'REJECT', 'DEFER']),
  rationale: text(5_000),
  conditions: idArray,
  approverId: idSchema,
  decidedAt: dateTimeSchema,
  expiresOn: nullableDate,
  supersedesId: nullableId,
}).strict().superRefine((value, ctx) => {
  if (value.outcome === 'CONDITIONAL' && (value.conditions.length === 0 || !value.expiresOn)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['conditions'], message: 'Conditional decisions require conditions and expiry' });
  }
});

export const contractSchema = z.object({
  ...base,
  arrangementId: idSchema,
  title: text(),
  version: text(),
  signedOn: nullableDate,
  evidenceIds: idArray,
  state: z.enum(['DRAFT', 'SIGNED', 'SUPERSEDED']),
  governingLaw: nullableText(),
  contractReference: text(),
}).strict().superRefine((value, ctx) => {
  if ((value.state === 'SIGNED' || value.signedOn) && value.evidenceIds.length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['evidenceIds'], message: 'Signed contract requires signed evidence' });
  }
});

export const clauseSchema = z.object({
  ...base,
  contractId: idSchema,
  controlCode: text(80),
  status: answerSchema,
  excerptReference: text(2_000),
  evidenceIds: idArray,
  reviewerId: nullableId,
  rationale: longText(),
}).strict();

export const slaSchema = z.object({
  ...base,
  arrangementId: idSchema,
  metric: text(),
  unit: text(80),
  comparator: z.enum(['GTE', 'LTE']),
  threshold: finiteNumber,
  frequencyDays: z.number().int().positive(),
  ownerId: idSchema,
  contractual: z.boolean(),
}).strict();

export const measurementSchema = z.object({
  ...base,
  slaId: idSchema,
  value: finiteNumber,
  periodStart: dateTimeSchema,
  periodEnd: dateTimeSchema,
  evidenceIds: idArray,
  measuredBy: idSchema,
}).strict().superRefine((value, ctx) => {
  if (value.periodEnd <= value.periodStart) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['periodEnd'], message: 'Measurement end must be after start' });
  }
});

export const reviewSchema = z.object({
  ...base,
  arrangementId: idSchema,
  kind: z.enum(['PERIODIC', 'AUDIT', 'MATERIAL_CHANGE', 'RENEWAL', 'SUBCONTRACTING']),
  dueDate: dateSchema,
  completedAt: nullableDateTime,
  ownerId: idSchema,
  conclusion: longText(),
  evidenceIds: idArray,
}).strict();

export const materialChangeSchema = z.object({
  ...base,
  arrangementId: idSchema,
  dependencyId: nullableId,
  type: z.enum(['SUBCONTRACTOR', 'LOCATION', 'SERVICE', 'OWNERSHIP', 'SECURITY', 'OTHER']),
  noticeReceivedAt: dateTimeSchema,
  proposedEffectiveAt: nullableDateTime,
  description: text(5_000),
  outcome: z.enum(['PENDING', 'APPROVED', 'OBJECTED', 'REJECTED']),
  reviewerId: nullableId,
  decisionAt: nullableDateTime,
  evidenceIds: idArray,
}).strict();

export const incidentSchema = z.object({
  ...base,
  arrangementIds: idArray,
  title: text(),
  detectedAt: dateTimeSchema,
  awarenessAt: nullableDateTime,
  providerNoticeAt: nullableDateTime,
  affectedFunctionIds: idArray,
  businessImpact: text(5_000),
  state: z.enum(['OPEN', 'CONTAINED', 'RECOVERED', 'CLOSED']),
  ownerId: idSchema,
  evidenceIds: idArray,
}).strict();

export const notificationSchema = z.object({
  ...base,
  incidentId: idSchema,
  framework: frameworkSchema,
  kind: z.enum(['EARLY_WARNING', 'INITIAL', 'INTERMEDIATE', 'FINAL', 'PROCESSOR_NOTICE']),
  classification: z.enum(['PENDING', 'REPORTABLE', 'NOT_REPORTABLE']),
  triggerAt: nullableDateTime,
  deadlineAt: nullableDateTime,
  submittedAt: nullableDateTime,
  authority: nullableText(),
  rationale: longText(),
  reviewerId: nullableId,
  receiptEvidenceIds: idArray,
}).strict();

export const exitPlanSchema = z.object({
  ...base,
  arrangementId: idSchema,
  ownerId: idSchema,
  triggers: stringArray,
  replacementStrategy: text(5_000),
  alternativeSupplierIds: idArray,
  transitionSteps: stringArray,
  dataReturnPlan: text(5_000),
  deletionPlan: text(5_000),
  dependencyRemovalPlan: text(5_000),
  estimatedDurationHours: z.union([nonNegativeNumber, z.null()]),
  testDue: nullableDate,
  lastTestAt: nullableDateTime,
  testOutcome: z.enum(['NOT_TESTED', 'PASS', 'PARTIAL', 'FAIL']),
  evidenceIds: idArray,
  approvedBy: nullableId,
}).strict();

export const policyVersionSchema = z.object({
  ...base,
  version: text(),
  status: z.enum(['DRAFT', 'APPROVED', 'RETIRED']),
  approvedBy: nullableId,
  approvedAt: nullableDateTime,
  nextReview: nullableDate,
  maxAcceptableScore: finiteNumber.positive().max(25),
  reviewDays: z.object({
    LOW: z.number().int().positive(),
    MODERATE: z.number().int().positive(),
    HIGH: z.number().int().positive(),
    CRITICAL: z.number().int().positive(),
  }).strict(),
  mandatoryEvidenceLevel: evidenceLevelSchema,
  segregationRequired: z.boolean(),
  sourceIds: idArray,
  riskConfig: z.object({
    weights: z.object({
      functionCriticality: finiteNumber.positive(),
      personalData: finiteNumber.positive(),
      dataClasses: finiteNumber.positive(),
      accessLevel: finiteNumber.positive(),
      substitutability: finiteNumber.positive(),
      geography: finiteNumber.positive(),
      costConcentration: finiteNumber.positive(),
    }).strict(),
    tierThresholds: z.object({
      tier1: finiteNumber.positive().max(100),
      tier2: finiteNumber.positive().max(100),
    }).strict(),
    reassessMonths: z.object({
      '1': z.number().int().positive(),
      '2': z.number().int().positive(),
      '3': z.number().int().positive(),
    }).strict(),
    remediationDays: z.object({
      '1': z.object({ CRITICAL: z.number().int().positive(), HIGH: z.number().int().positive(), MEDIUM: z.number().int().positive(), LOW: z.number().int().positive() }).strict(),
      '2': z.object({ CRITICAL: z.number().int().positive(), HIGH: z.number().int().positive(), MEDIUM: z.number().int().positive(), LOW: z.number().int().positive() }).strict(),
      '3': z.object({ CRITICAL: z.number().int().positive(), HIGH: z.number().int().positive(), MEDIUM: z.number().int().positive(), LOW: z.number().int().positive() }).strict(),
    }).strict(),
  }).strict().nullable().default(null),
}).strict().superRefine((value, ctx) => {
  if (value.status === 'APPROVED' && (!value.approvedBy || !value.approvedAt)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['approvedBy'], message: 'Approved policy requires approver and approval time' });
  }
});

export const auditEventSchema = z.object({
  id: idSchema,
  workspaceId: idSchema,
  actorId: idSchema,
  at: dateTimeSchema,
  action: text(),
  entityType: text(),
  entityId: idSchema,
  beforeHash: z.union([z.string().regex(/^[a-f0-9]{64}$/), z.null()]),
  afterHash: z.union([z.string().regex(/^[a-f0-9]{64}$/), z.null()]),
  rationale: longText(),
  previousHash: z.union([z.string().regex(/^[a-f0-9]{64}$/), z.null()]),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const taskSchema = z.object({
  ...base,
  arrangementId: nullableId,
  sourceType: text(),
  sourceId: idSchema,
  title: text(),
  ownerId: idSchema,
  dueDate: nullableDate,
  state: z.enum(['OPEN', 'DONE', 'CANCELLED']),
  dedupeKey: text(1_000),
}).strict();

export const assessmentSnapshotSchema = z.object({
  ...base,
  assessmentId: idSchema,
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  canonical: z.string().max(2_000_000),
  capturedAt: dateTimeSchema,
  blockers: z.array(text(2_000)).max(10_000),
}).strict();

export const externalSignalSchema = z.object({
  ...base,
  supplierId: idSchema,
  arrangementId: nullableId,
  observedAt: dateSchema,
  source: text(),
  category: z.enum(['BREACH_NEWS', 'SANCTIONS', 'RATING_CHANGE', 'ADVERSE_MEDIA', 'OUTAGE', 'FINANCIAL', 'OTHER']),
  severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO']),
  state: z.enum(['NEW', 'TRIAGED', 'FINDING_RAISED', 'DISMISSED']),
  title: text(),
  details: longText(),
  findingId: nullableId,
  triagedBy: nullableId,
  triagedAt: nullableDateTime,
}).strict();

export const questionnaireItemSchema = z.object({
  key: text(100),
  controlId: nullableId,
  question: text(2_000),
  evidenceHint: z.string().trim().max(2_000),
  answer: z.union([answerSchema, z.null()]),
  comment: z.string().trim().max(2_000),
}).strict();

export const questionnaireSchema = z.object({
  ...base,
  arrangementId: idSchema,
  supplierId: idSchema,
  title: text(),
  state: z.enum(['DRAFT', 'ISSUED', 'RETURNED', 'IMPORTED']),
  items: z.array(questionnaireItemSchema).max(2_000),
  issuedAt: nullableDateTime,
  returnedAt: nullableDateTime,
  assessmentId: nullableId,
}).strict();

export const riskExceptionSchema = z.object({
  ...base,
  arrangementId: idSchema,
  findingId: nullableId,
  scenarioId: nullableId,
  title: text(),
  rationale: text(2_000),
  compensatingControls: z.string().trim().max(2_000),
  approverId: idSchema,
  approvedAt: dateTimeSchema,
  expiresOn: dateSchema,
  state: z.enum(['ACTIVE', 'EXPIRED', 'REVOKED']),
}).strict();

export const obligationSchema = z.object({
  ...base,
  arrangementId: idSchema,
  contractId: nullableId,
  kind: z.enum(['NOTICE_DEADLINE', 'AUDIT_RIGHT', 'DATA_LOCATION', 'EXIT_ASSISTANCE', 'SUBCONTRACTING_CONSENT', 'TERMINATION', 'OTHER']),
  title: text(),
  description: z.string().trim().max(2_000),
  dueDate: nullableDate,
  ownerId: idSchema,
  state: z.enum(['OPEN', 'FULFILLED', 'BREACHED', 'WAIVED']),
  evidenceIds: idArray,
}).strict();

export const kpiSnapshotSchema = z.object({
  ...base,
  capturedAt: dateTimeSchema,
  metrics: z.object({
    openFindingsCritical: z.number().int().nonnegative(),
    openFindingsHigh: z.number().int().nonnegative(),
    openFindingsOther: z.number().int().nonnegative(),
    overdueTasks: z.number().int().nonnegative(),
    evidenceEffective: z.number().int().nonnegative(),
    evidenceIneffective: z.number().int().nonnegative(),
    unknownCriticalityFunctions: z.number().int().nonnegative(),
    arrangementsActive: z.number().int().nonnegative(),
    arrangementsTotal: z.number().int().nonnegative(),
  }).strict(),
}).strict();

export const questionnaireMappingSchema = z.object({
  ...base,
  frameworkLabel: text(100),
  externalId: text(100),
  controlId: idSchema,
  note: z.string().trim().max(500),
}).strict();

const schemaMap = {
  workspaces: workspaceSchema,
  actors: actorSchema,
  entities: entitySchema,
  scopeDecisions: scopeDecisionSchema,
  suppliers: supplierSchema,
  functions: businessFunctionSchema,
  arrangements: arrangementSchema,
  dependencies: dependencySchema,
  sources: sourceSchema,
  controls: controlSchema,
  assessments: assessmentSchema,
  responses: controlResponseSchema,
  evidence: evidenceSchema,
  scenarios: riskScenarioSchema,
  findings: findingSchema,
  decisions: decisionSchema,
  contracts: contractSchema,
  clauses: clauseSchema,
  slas: slaSchema,
  measurements: measurementSchema,
  reviews: reviewSchema,
  changes: materialChangeSchema,
  incidents: incidentSchema,
  notifications: notificationSchema,
  exitPlans: exitPlanSchema,
  policies: policyVersionSchema,
  auditEvents: auditEventSchema,
  tasks: taskSchema,
  snapshots: assessmentSnapshotSchema,
  externalSignals: externalSignalSchema,
  questionnaires: questionnaireSchema,
  riskExceptions: riskExceptionSchema,
  obligations: obligationSchema,
  kpiSnapshots: kpiSnapshotSchema,
  questionnaireMappings: questionnaireMappingSchema,
} satisfies Record<TableName, z.ZodTypeAny>;

type SchemaOutput<K extends TableName> = z.output<(typeof schemaMap)[K]>;
type SchemaAgreement = {
  [K in TableName]: SchemaOutput<K> extends TableMap[K] ? (TableMap[K] extends SchemaOutput<K> ? true : never) : never;
};
const agreement: SchemaAgreement = {
  workspaces: true, actors: true, entities: true, scopeDecisions: true, suppliers: true,
  functions: true, arrangements: true, dependencies: true, sources: true, controls: true,
  assessments: true, responses: true, evidence: true, scenarios: true, findings: true,
  decisions: true, contracts: true, clauses: true, slas: true, measurements: true,
  reviews: true, changes: true, incidents: true, notifications: true, exitPlans: true,
  policies: true, auditEvents: true, tasks: true, snapshots: true,
  externalSignals: true, questionnaires: true,
  riskExceptions: true, obligations: true, kpiSnapshots: true, questionnaireMappings: true,
};
void agreement;

export function parseRecord<K extends TableName>(table: K, input: unknown): TableMap[K] {
  const schema = schemaMap[table];
  if (!schema) throw new Error(`Unknown table ${String(table)}`);
  return schema.parse(input) as TableMap[K];
}
