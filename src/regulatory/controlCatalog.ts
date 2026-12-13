import type { Control, Framework } from '@/domain/types';
import type { SourceSeed } from './sources';

export interface ControlSeed {
  code: string;
  framework: Framework;
  sourceCodes: string[];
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

const VERSION = 'P0-DRAFT-2026-12-08';

type Row = readonly [suffix: string, question: string, evidenceHint: string];

interface GroupOptions {
  criticalOnly?: boolean;
  ictOnly?: boolean;
  mandatory?: boolean;
  version?: string;
}

function group(
  prefix: string,
  framework: Framework,
  domain: string,
  sourceCodes: readonly string[],
  locators: readonly string[],
  rows: readonly Row[],
  options: GroupOptions = {},
): ControlSeed[] {
  return rows.map(([suffix, question, evidenceHint]) => ({
    code: `${prefix}-${suffix}`,
    framework,
    sourceCodes: [...sourceCodes],
    locators: [...locators],
    domain,
    question,
    evidenceHint,
    mandatory: options.mandatory ?? true,
    criticalOnly: options.criticalOnly ?? false,
    ictOnly: options.ictOnly ?? false,
    weight: 1,
    version: options.version ?? VERSION,
  }));
}

export const CONTROL_CATALOG: readonly ControlSeed[] = [
  ...group('GOV', 'DORA', 'Governance', ['S01', 'S02', 'S05'], ['D01', 'D09', 'D11', 'N01'], [
    ['01', 'Is the third-party ICT risk policy approved by the appropriate management body?', 'Approved policy version, approval minutes and review history'],
    ['02', 'Is an accountable business owner assigned to each arrangement?', 'RACI or ownership register naming the accountable owner'],
    ['03', 'Is independent risk or security review performed before approval?', 'Review record showing reviewer, date, scope and conclusion'],
    ['04', 'Is a documented risk appetite or maximum residual risk threshold approved?', 'Approved policy threshold and escalation requirements'],
    ['05', 'Is the policy reviewed at least annually and after material change?', 'Version history, next review date and impact assessment'],
  ]),
  ...group('INV', 'DORA', 'Inventory', ['S01', 'S05', 'S06'], ['D02', 'D10', 'N08'], [
    ['01', 'Is the supplier legal identifier recorded or explicitly marked unknown?', 'Register extract with LEI, EUID, national identifier or unknown rationale'],
    ['02', 'Is the supplier parent or group relationship recorded?', 'Group hierarchy evidence or documented unknown'],
    ['03', 'Is a unique contractual reference recorded for the arrangement?', 'Contract or procurement reference'],
    ['04', 'Is the ICT service type classified using the approved taxonomy or marked unknown?', 'Service type code and mapping rationale'],
    ['05', 'Is the arrangement linked to the consuming entity and business functions?', 'Entity/function links approved by the business owner'],
  ]),
  ...group('CLS', 'DORA', 'Classification', ['S01'], ['D03', 'D06'], [
    ['01', 'Is business-function criticality documented with rationale?', 'Criticality decision, impact analysis and approver'],
    ['02', 'Are personal and sensitive data classes identified?', 'Data classification or processing inventory'],
    ['03', 'Are continuity tolerances including RTO/RPO documented?', 'Business impact analysis or resilience requirements'],
    ['04', 'Are delivery, processing and storage countries recorded?', 'Contract, supplier statement or data-flow inventory'],
    ['05', 'Is substitutability assessed and are alternatives documented?', 'Substitutability analysis and alternative supplier or insourcing options'],
    ['06', 'Is the service classification as ICT, non-ICT or mixed approved?', 'Service decomposition and classification rationale'],
  ]),
  ...group('DD', 'DORA', 'Due diligence', ['S01', 'S02', 'S05'], ['D03', 'D12', 'D13', 'N02'], [
    ['01', 'Has supplier security governance been assessed before contract approval?', 'Precontract security assessment and supporting evidence'],
    ['02', 'Has supplier financial viability been reviewed?', 'Financial statements, rating, or documented financial review'],
    ['03', 'Has technical capability to deliver the service been verified?', 'Capability assessment, references, service descriptions or test results'],
    ['04', 'Have conflicts of interest been identified and assessed?', 'Conflict declaration and review decision'],
    ['05', 'Is the scope of assurance evidence mapped to the service consumed?', 'Evidence scope comparison covering service, locations and period'],
    ['06', 'Have relevant prior incidents and vulnerabilities been considered?', 'Incident history, supplier disclosures or independent review notes'],
    ['07', 'Is the supplier vulnerability-management process assessed?', 'Vulnerability policy, remediation SLAs and evidence'],
    ['08', 'Are secure development practices assessed where software is supplied?', 'Secure SDLC evidence, change control or independent assessment'],
    ['09', 'Are business continuity arrangements and tests reviewed?', 'Continuity plans, test reports and remediation actions'],
    ['10', 'Can the supplier cooperate with supervisory or authority requests?', 'Contract commitment or documented supplier confirmation'],
  ]),
  ...group('SEC', 'NIS2', 'Security controls', ['S05', 'S13', 'S14'], ['N03', 'M01'], [
    ['01', 'Are user access rights least-privileged and periodically reviewed?', 'Access control policy, review records or IAM report'],
    ['02', 'Is multi-factor authentication required for relevant remote or privileged access?', 'IAM configuration standard or independent attestation'],
    ['03', 'Are privileged accounts separately controlled and monitored?', 'PAM evidence, privileged account inventory and logs'],
    ['04', 'Are data confidentiality and integrity protected by appropriate cryptography?', 'Encryption standard, key management and implementation evidence'],
    ['05', 'Are security patches and vulnerable components remediated within risk-based deadlines?', 'Patch or vulnerability management reports'],
    ['06', 'Are security events logged with protected retention?', 'Logging standard, SIEM coverage or log retention evidence'],
    ['07', 'Are detection and response capabilities operational?', 'Incident detection test, monitoring report or response exercise'],
    ['08', 'Is an incident response process maintained and tested?', 'Response plan, exercise evidence and lessons learned'],
    ['09', 'Are backups protected, restorable and periodically tested?', 'Backup policy and restore test evidence'],
    ['10', 'Are secure development and change controls applied?', 'SDLC standard, code review, testing and release evidence'],
    ['11', 'Are personnel security awareness and role-specific training completed?', 'Training completion and curriculum evidence'],
    ['12', 'Is control effectiveness independently tested or assessed?', 'Audit, penetration test or control test report within scope'],
  ]),
  ...group('CTR', 'DORA', 'Contractual safeguards', ['S01'], ['D07'], [
    ['01', 'Is there a written agreement covering the service arrangement?', 'Signed agreement or final executed version'],
    ['02', 'Are service descriptions and service levels clearly specified?', 'Contract service schedule and measurable description'],
    ['03', 'Are permitted subcontracting portions and conditions specified?', 'Subcontracting clause and approved chain'],
    ['04', 'Are service delivery, processing and data-storage locations specified?', 'Location schedule or data-flow annex'],
    ['05', 'Is advance notice required for changes to material locations?', 'Contractual notice clause'],
    ['06', 'Are confidentiality, integrity and availability safeguards contractually required?', 'Security schedule or confidentiality clauses'],
    ['07', 'Are data access, recovery and return obligations specified?', 'Data access/recovery/return clauses'],
    ['08', 'Are incident assistance responsibilities and cost allocation specified?', 'Incident assistance clause and rate/cost terms'],
    ['09', 'Is cooperation with competent authorities contractually required?', 'Authority cooperation clause'],
    ['10', 'Are termination rights and termination events specified?', 'Termination clause'],
    ['11', 'Is the contractual notice period recorded and sufficient for transition?', 'Notice clause and continuity analysis'],
    ['12', 'Are participation in training or awareness arrangements specified where relevant?', 'Training participation clause or documented rationale'],
  ]),
  ...group('CTR-C', 'DORA', 'Critical contractual safeguards', ['S01'], ['D08'], [
    ['01', 'Are complete and measurable service-level targets defined for critical services?', 'Critical SLA schedule with metrics and thresholds'],
    ['02', 'Does the supplier commit to notice of material developments affecting service delivery?', 'Material change notification clause'],
    ['03', 'Are contingency plans and contingency testing required?', 'Contingency clauses and test evidence'],
    ['04', 'Are specific ICT security measures contractually required?', 'Security requirements annex'],
    ['05', 'Is TLPT cooperation addressed where applicable?', 'TLPT cooperation clause or documented applicability decision'],
    ['06', 'Are audit, access and inspection rights secured?', 'Audit/access/inspection clause'],
    ['07', 'Is a transition period after termination contractually supported?', 'Exit/transition assistance clause'],
  ], { criticalOnly: true, ictOnly: true }),
  ...group('SUB', 'DORA', 'Subcontracting', ['S04'], ['D17', 'D18', 'D19'], [
    ['01', 'Are service portions permitted for subcontracting identified?', 'Subcontracting schedule or contract mapping'],
    ['02', 'Is the full known subcontracting chain recorded?', 'Supplier declaration and dependency map'],
    ['03', 'Is it known whether subcontractors underpin critical or important functions?', 'Materiality and critical-function mapping'],
    ['04', 'Are subcontractor countries and geographic risks assessed?', 'Location inventory and risk assessment'],
    ['05', 'Is subcontractor capability and risk assessed before use?', 'Due diligence or supplier capability evidence'],
    ['06', 'Are material obligations flowed down to subcontractors?', 'Contract flow-down evidence'],
    ['07', 'Is advance notice, review and objection or approval required for material chain changes?', 'Change notice clause and workflow evidence'],
    ['08', 'Are termination triggers for prohibited or unacceptable subcontracting documented?', 'Termination clause and escalation procedure'],
  ], { ictOnly: true }),
  ...group('MON', 'DORA', 'Monitoring', ['S01', 'S02', 'S05', 'S06'], ['D04', 'D14', 'N07'], [
    ['01', 'Is the arrangement reviewed at a risk-based frequency?', 'Approved review calendar and completed review evidence'],
    ['02', 'Are SLA measurements supported by current evidence?', 'Measurement records and source reports'],
    ['03', 'Is an audit or assurance schedule proportionate to risk maintained?', 'Audit/assurance plan'],
    ['04', 'Do auditors or reviewers have appropriate skills and independence?', 'Reviewer qualifications and independence statement'],
    ['05', 'Does every finding have an accountable owner and due date?', 'Finding register with owner and due date'],
    ['06', 'Are reassessment triggers defined for incidents, changes and expiry?', 'Trigger procedure and review examples'],
  ]),
  ...group('EXIT', 'DORA', 'Exit and termination', ['S01', 'S02'], ['D05', 'D15'], [
    ['01', 'Are termination grounds documented and understood?', 'Termination clause and operational trigger register'],
    ['02', 'Are alternative suppliers or insourcing options assessed?', 'Alternative analysis and substitutability rationale'],
    ['03', 'Is a documented transition plan maintained?', 'Approved exit/transition plan'],
    ['04', 'Does the plan preserve continuity of affected business functions?', 'Function impact mapping and continuity analysis'],
    ['05', 'Is data return specified in a usable form?', 'Data return format, schedule and responsibility'],
    ['06', 'Is deletion verification required after return?', 'Deletion evidence or certificate requirement'],
    ['07', 'Is the exit or transition plan tested at a risk-based frequency?', 'Exercise report, outcome, gaps and retest plan'],
  ], { criticalOnly: true }),
  ...group('PRIV', 'GDPR', 'Processor safeguards', ['S09'], ['P01', 'P02'], [
    ['01', 'Does the processor provide sufficient guarantees for appropriate measures?', 'Due diligence and processor assurance evidence'],
    ['02', 'Is processing governed by documented instructions and a data processing agreement?', 'Signed DPA and instructions'],
    ['03', 'Are confidentiality commitments in place for persons processing data?', 'Confidentiality clause or undertaking'],
    ['04', 'Are appropriate technical and organisational security measures required?', 'Security controls in DPA or annex'],
    ['05', 'Is subprocessor authorisation, objection and flow-down controlled?', 'Subprocessor clause and current list'],
    ['06', 'Will the processor assist with data subject rights and breach obligations?', 'Assistance clause and operating procedure'],
    ['07', 'Are audit and inspection rights available to the controller?', 'Audit clause and evidence of use or waiver rationale'],
    ['08', 'Are return or deletion obligations defined at the end of service?', 'Return/delete clause and completion evidence'],
  ]),
  ...group('XFER', 'GDPR', 'International transfers', ['S09'], ['P04'], [
    ['01', 'Are transfer countries and recipients identified?', 'Data-flow map and recipient inventory'],
    ['02', 'Is an approved transfer safeguard or derogation documented?', 'SCCs, adequacy reference or legal review'],
    ['03', 'Is a transfer impact assessment completed where required?', 'Transfer assessment and supplementary measures'],
  ]),
  ...group('IR', 'NIS2', 'Incident readiness', ['S05', 'S09', 'S15'], ['N05', 'P03', 'I01'], [
    ['01', 'Is a supplier incident contact recorded and current?', 'Incident contact record and verification date'],
    ['02', 'Is timely supplier incident notice contractually or operationally committed?', 'Notice commitment and test evidence'],
    ['03', 'Is joint incident coordination rehearsed for material services?', 'Coordination exercise or incident playbook'],
    ['04', 'Is entity reportability determined separately by a responsible human reviewer?', 'Reportability decision, rationale and clock evidence'],
  ]),
  // N06 coverage — Implementing Regulation (EU) 2024/2690 Annex point 5.1 (supply chain security policy).
  // Framework NIS2_2690 gates these controls to entities with an approved scope decision confirming they are
  // subject to the implementing regulation — they do not enter assessments merely because generic NIS2 applies.
  // Non-mandatory and PENDING-LEGAL-VERIFICATION: questions are derived verbatim from Annex 5.1.1–5.1.5 but the
  // source retains reviewStatus REVIEW_REQUIRED, so no control here may create a lifecycle gate blocker.
  ...group('SCP', 'NIS2_2690', 'Supply chain security policy', ['S06'], ['N06'], [
    ['01', 'Is a supply chain security policy governing relations with direct suppliers and service providers established, implemented and applied?', 'Approved supply chain security policy with implementation evidence (Annex 5.1.1)'],
    ['02', 'Does the policy identify the entity\'s role in the supply chain, and is that role communicated to direct suppliers and service providers?', 'Policy role statement and communication records to suppliers (Annex 5.1.1)'],
    ['03', 'Do supplier selection and contracting criteria cover cybersecurity practices, including secure development procedures?', 'Documented selection criteria referencing practices and secure development (Annex 5.1.2(a))'],
    ['04', 'Do the criteria address the ability of suppliers to meet the cybersecurity specifications set by the entity?', 'Selection criteria and specification-conformance requirements (Annex 5.1.2(b))'],
    ['05', 'Do the criteria address the overall quality and resilience of ICT products and services, including embedded cybersecurity risk-management measures?', 'Criteria covering quality, resilience and product classification level (Annex 5.1.2(c))'],
    ['06', 'Do the criteria address diversification of supply sources and limitation of vendor lock-in, where applicable?', 'Diversification criteria or documented applicability rationale (Annex 5.1.2(d))'],
    ['07', 'Are the results of the coordinated security risk assessments of critical supply chains (Directive Art. 22(1)) taken into account in the policy, where applicable?', 'Recorded consideration of published coordinated assessments, or documented unavailability (Annex 5.1.3)'],
    ['08', 'Do contracts with direct suppliers include security specifications based on the policy and the entity risk assessment?', 'Contract security specification clauses mapped to policy and risk assessment (Annex 5.1.4)'],
    ['09', 'Are the selection criteria and coordinated-assessment results applied in the selection of new suppliers and in procurement processes?', 'Procurement procedure and completed selection examples (Annex 5.1.5)'],
  ], { mandatory: false, ictOnly: true, version: 'PENDING-LEGAL-VERIFICATION' }),
  ...group('REG', 'DORA', 'Register of information', ['S01', 'S03', 'S10'], ['D02', 'D16'], [
    ['01', 'Are all ICT contractual arrangements included in the register scope?', 'Reconciled inventory including noncritical arrangements'],
    ['02', 'Is register data quality checked against the versioned official template?', 'Validation report using approved schema pack'],
    ['03', 'Is authority submission separately evidenced where the client decides to submit?', 'Submission receipt or manual confirmation; no automatic filing'],
  ], { ictOnly: true }),
  ...group('GR', 'GR_NIS2', 'Greek national requirements', ['S07', 'S08'], ['G01', 'G02'], [
    ['01', 'Has Greek NIS2 applicability and entity classification been legally reviewed?', 'Scope decision citing Law 5160/2024 and reviewer'],
    ['02', 'Has the exact Greek national control mapping been approved before use?', 'Approved clause extraction and reviewer sign-off'],
  ], { mandatory: false, version: 'PENDING-LEGAL-VERIFICATION' }),
  ...group('EBA', 'EBA_NON_ICT', 'Non-ICT third-party risk', ['S11'], ['E01'], [
    ['01', 'Is the non-ICT arrangement within approved guideline scope?', 'Scope assessment and transition-date verification'],
    ['02', 'Is non-ICT arrangement criticality documented?', 'Criticality rationale and owner approval'],
    ['03', 'Is precontract due diligence completed for non-ICT services?', 'Due diligence evidence'],
    ['04', 'Is ongoing non-ICT monitoring risk-based and evidenced?', 'Monitoring cadence and review records'],
    ['05', 'Is non-ICT exit planning proportionate and tested where required?', 'Exit plan and exercise evidence'],
  ], { mandatory: false, version: 'DISABLED-PENDING-TRANSITION-VERIFICATION' }),
  ...group('METH', 'NIST', 'Voluntary methodology', ['S12', 'S13', 'S14'], ['M01'], [
    ['01', 'Are fourth parties and material indirect dependencies visible?', 'Dependency map with unknowns explicitly marked'],
    ['02', 'Are concentration disruption simulations performed and reviewed?', 'Scenario output, assumptions and management review'],
    ['03', 'Are lessons learned incorporated after incidents or exercises?', 'Post-incident review and control updates'],
    ['04', 'Are service outcome measurements defined without overstating causality?', 'Metric definition, numerator, denominator and evidence provenance'],
  ], { mandatory: false }),
];

export function validateCatalog(catalog: readonly ControlSeed[], sources: readonly SourceSeed[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  const sourceCodes = new Set(sources.map((source) => source.code));
  const voluntarySources = new Set(sources.filter((source) => source.legalStatus === 'GUIDANCE').map((source) => source.code));
  for (const control of catalog) {
    if (seen.has(control.code)) errors.push(`Duplicate control code ${control.code}`);
    seen.add(control.code);
    if (!control.question.trim()) errors.push(`${control.code} has an empty question`);
    if (!control.evidenceHint.trim()) errors.push(`${control.code} has an empty evidence hint`);
    if (!Number.isFinite(control.weight) || control.weight <= 0) errors.push(`${control.code} has invalid weight`);
    if (control.sourceCodes.length === 0) errors.push(`${control.code} has no source`);
    if (control.locators.length === 0) errors.push(`${control.code} has no requirement locator`);
    for (const sourceCode of control.sourceCodes) {
      if (!sourceCodes.has(sourceCode)) errors.push(`${control.code} references unknown source ${sourceCode}`);
    }
    if (control.mandatory && control.framework !== 'INTERNAL' && control.sourceCodes.every((sourceCode) => voluntarySources.has(sourceCode))) {
      errors.push(`${control.code} is mandatory but is sourced only from voluntary guidance`);
    }
  }
  return errors;
}

export type ControlCatalogEntry = ControlSeed & Pick<Control, never>;

/**
 * Requirement locators covered by application mechanisms rather than control questions.
 *
 * N04 — NIS2 Directive Art. 22 coordinated supply-chain security assessments — is an EU-level
 * process carried out by the Cooperation Group, Commission and ENISA, not an entity-level
 * yes/no control obligation. The entity-level hook is Implementing Regulation 2024/2690
 * Annex 5.1.3 ("take into account the results ... where applicable", covered by SCP-07) and
 * the build specification's acceptance mechanism for N04 is a "manual source-backed risk input".
 * That pathway exists: operators record published coordinated-assessment findings as sourced
 * signals (SignalsPanel / signals service) linked to affected suppliers and arrangements.
 * This annotation is the traceability record of that design decision — it is not a compliance claim.
 */
export interface MechanismCoverage {
  locator: string;
  sourceCodes: string[];
  mechanism: string;
  note: string;
}

export const MECHANISM_COVERAGE: readonly MechanismCoverage[] = [
  {
    locator: 'N04',
    sourceCodes: ['S05'],
    mechanism: 'signals',
    note: 'Manual source-backed risk input: record published EU coordinated supply-chain assessment findings as signals with their source, linked to affected suppliers/arrangements; see SCP-07 for the Annex 5.1.3 policy consideration duty.',
  },
];
