# Managed Third-Party Risk & Resilience Service — SERVICE_BLUEPRINT

Version: 1.0 | 2026-12-08 | Status: PROPOSED DESIGN / NOT IMPLEMENTED

Companion: `TPRM_WEB_APPLICATION_BUILD_SPEC_v1.0.md` (sections 01–13). Repository destination: `docs/SERVICE_BLUEPRINT.md`.

## 1. Service charter

- Client problem: supplier assessments become static reports; business owners inherit unresolved risks, contractual gaps, dependencies and monitoring obligations after consultants depart.
- Service proposition: turn third-party risk into a continuously governed lifecycle with evidence, accountable decisions, operational handover and exit readiness.
- Target clients: financial entities, NIS2 entities and other organisations with material supplier dependencies; applicability determined individually, not assumed.
- Scope: ICT/non-ICT arrangements, direct suppliers, relevant subcontractors, business functions, risk, contractual safeguards, monitoring, incidents and exit.
- Unit of delivery: contractual/service arrangement linked to supplier, consuming entity and business functions; do not collapse multiple arrangements into one supplier score.
- Provider delivers methodology, assessment, facilitation, quality assurance and monitoring support. Client retains policy, risk appetite, acceptance, contractual authority, incident reporting and management accountability.
- Exclusions: legal opinions, certification, independent audit assurance unless separately contracted, automatic regulatory filing, continuous technical scanning, supplier guarantees, outsourced executive accountability.
- P0/P1 application: browser-local demonstration with synthetic data; no real managed-service delivery, authenticated segregation, background monitoring or enterprise assurance claims. P2 production service requires separate approval and security architecture.

## 2. Service packages (proposed, not commercial commitments)

| Package | Deliverables | Boundary |
|---|---|---|
| Foundation | Inventory, scope matrix, policy, roles, criticality methodology, baseline gaps, onboarding plan | One-time mobilisation; no assurance of completeness without client validation |
| Assessment | Arrangement classification, due diligence, evidence review, scenarios, findings, decision pack | Client approves/rejects; supplier cooperation required |
| Managed governance | Review calendar, SLA review, evidence expiry, remediation follow-up, material-change triage, executive reporting | Human-operated cadence until production automation verified |
| Resilience extension | Dependency mapping, concentration analysis, disruption exercises, exit planning/testing | Scenario assumptions explicit; no guaranteed recovery |
| Regulatory support | Applicability mapping, control evidence, DORA register preparation where applicable | Client/legal review and official validator; no filing or compliance guarantee |

## 3. Mobilisation and onboarding checklist

| ID | Activity | Deliverable / acceptance evidence |
|---|---|---|
| ON01 | Agree scope, entities, services, exclusions, data handling and escalation contacts | Signed statement of work and scope register |
| ON02 | Identify executive sponsor, business owners, procurement, security, risk, legal, privacy and incident contacts | Approved RACI and delegated authority matrix |
| ON03 | Determine applicable regulatory regimes and review current official instruments | Scope decisions with rationale, source/version, reviewer and next review |
| ON04 | Import supplier, contract, function and arrangement inventories; reconcile procurement and finance records | Reconciliation log, duplicate resolution, unknowns and client completeness attestation |
| ON05 | Map critical functions, tolerances, RTO/RPO, data and dependencies | Business-owner-approved function inventory; unknowns remain visible |
| ON06 | Agree risk appetite, evidence standards, review intervals and escalation policy | Approved PolicyVersion; no invented default client policy |
| ON07 | Prioritise critical/important and high-exposure arrangements; identify renewals and gaps | Prioritised assessment backlog with owners/dates |
| ON08 | Agree secure evidence transfer, retention, access and exit arrangements | Data handling schedule; production security approval before real data |
| ON09 | Train client operators and run a complete synthetic lifecycle | Walkthrough, training attendance and acceptance record |
| ON10 | Obtain client approval of baseline and operating calendar | Signed mobilisation acceptance; exceptions recorded with owners |

## 4. Roles and RACI

A = accountable; R = responsible; C = consulted; I = informed. Each row has one accountable role. Client may designate equivalent roles under approved governance. Provider roles are service-design roles, not additional application permissions.

| Activity | Client sponsor/approver | Client business owner | Client risk/security | Client legal/procurement/privacy | Provider service lead | Provider analyst |
|---|---|---|---|---|---|---|
| Policy/appetite | A | C | R | C | C | I |
| Inventory and criticality | I | A/R | C | C | C | R |
| Due diligence and evidence | I | C | A | C | R | R |
| Risk recommendation | I | C | A | C | R | R |
| Risk acceptance | A | R | C | C | C | I |
| Contract approval | I | C | C | A/R | C | I |
| Monitoring delivery | I | C | C | C | A | R |
| Remediation ownership | I | A/R | C | C | C | R (tracking only) |
| Regulatory reporting decision | A | C | R | C | C | I |
| Exit execution | I | A/R | C | R | C | R (support) |
| Service quality review | C | C | C | I | A/R | R |

- Supplier: supplies evidence, notices, contractual performance data and remediation; accountable for its own contractual obligations, not client risk acceptance.
- Independent client audit: reviews governance and evidence without acting as assessment maker or risk approver.
- Map to existing application roles ADMIN, BUSINESS_OWNER, RISK_REVIEWER, SECURITY_REVIEWER, LEGAL_REVIEWER, APPROVER, AUDITOR; do not create new RBAC roles without technical change review.
- Enforce maker/checker and decision expiry under approved policy. Local actors are simulated identities only.

## 5. End-to-end service blueprint

| Stage | Client-facing interaction | Provider backstage work | Application records / route | Gate / output |
|---|---|---|---|---|
| Discover | Inventory workshop | Reconcile sources and duplicates | Supplier, Entity, BusinessFunction, Arrangement; /app/suppliers, /app/functions, /app/arrangements | Owner and scope known |
| Classify | Business impact workshop | Criticality, data and dependency analysis | ScopeDecision, Dependency; arrangement detail | Classification rationale; unknowns escalated |
| Assess | Supplier evidence request and interview | Control applicability, evidence validation, scenarios | Assessment, ControlResponse, Evidence, RiskScenario; /app/assessments/:id | Submitted assessment, missing evidence visible |
| Review | Findings discussion | Independent review, challenge residual risk | Finding, Assessment; /app/findings, /app/risks | Reviewed snapshot and blockers |
| Decide | Executive decision meeting | Prepare options, conditions and recommendation | Decision; /app/decisions | Client approve/conditional/reject/defer |
| Contract | Legal/procurement negotiation | Map findings to clauses and SLAs | Contract, Clause, SLA; /app/contracts | Signed evidence and activation gate |
| Operate | Periodic service review | Review measurements, changes, expiry and actions | Review, Measurement, Task, MaterialChange; /app/monitoring | Updated action/decision register |
| Respond | Incident coordination | Impact analysis, evidence and reporting support | Incident, Notification; /app/incidents | Client-confirmed reportability and receipts |
| Exit | Transition exercise or termination | Test alternatives, return/deletion and dependency removal | ExitPlan; /app/exit | Client-approved handover and closure evidence |

Lifecycle state transitions must follow build specification §05, including suspension, review loops and terminal CLOSED. Service stages are descriptive; they do not override the domain state machine.

## 6. Assessment methodology and quality gates

- [ ] Determine applicable controls from approved scope and arrangement criticality; unresolved applicability = REVIEW_REQUIRED.
- [ ] Assess governance, security, continuity, incident handling, privacy, subcontracting, contractual safeguards, financial/operational capability and exit as relevant.
- [ ] Request evidence with explicit scope, issuer, dates and control references; collect metadata only in P0.
- [ ] Distinguish supplier assertion, documentation and validated evidence; expired/out-of-scope evidence cannot establish control effectiveness.
- [ ] Record MET/PARTIAL/NOT_MET/UNKNOWN/NA; NA requires rationale and approval; mandatory unknowns remain blockers.
- [ ] Define cause, event and business consequence for each material scenario; identify affected functions and owner.
- [ ] Score inherent and residual likelihood × impact using the build specification's 1–5 scales; unknown inputs yield unknown risk; no automatic reduction from questionnaire completion.
- [ ] Compare residual risk with approved appetite; show highest material exposures separately; do not average away critical risk.
- [ ] Review concentration by common supplier/group and indirect dependencies; unknown chain visibility is a gap, not absence of concentration.
- [ ] Create findings with action, owner, due date, severity and closure evidence requirements.
- [ ] Independent reviewer challenges evidence, scenario rationale and exceptions; record snapshot and review history.
- [ ] Deliver executive decision pack: options, business consequences, residual risk, confidence, blockers, proposed conditions and next review.
- [ ] Client approver records decision and rationale; conditions only for waivable policy items, never missing binding obligations; stale decisions require reassessment.
- [ ] Activate only through existing lifecycle gates; signed contract, current decision, required exit test and assigned conditions.

## 7. Operating cadence and escalation

Proposed service defaults for negotiation; not statutory deadlines. Approved PolicyVersion and contractual terms control actual cadence. Regulatory deadlines take precedence.

| Activity | Proposed cadence | Trigger / output |
|---|---|---|
| Critical/high exposure review | 30/90 days respectively | Review evidence, risks, actions, dependencies and changes |
| Moderate/low exposure review | 180/365 days respectively | Risk-based reassessment; critical function status may require shorter interval |
| Open action and expiry triage | Weekly | Owner reminders, overdue escalation, evidence refresh |
| SLA measurement review | Contractual period; monthly governance summary | MET/BREACH/UNKNOWN/STALE with source evidence |
| Executive service review | Quarterly | Decisions required, concentration, appetite, overdue actions, exit readiness |
| Policy and scope review | At least annually where required; additionally on material change | Versioned approval and impact assessment |
| Exit exercise | Risk-based schedule agreed with client; before activation where required | Test outcome, tolerance gaps and retest plan |
| Material change / incident | Event-driven | Immediate triage upon receipt; contractual and applicable legal clocks |

Escalation proposal: critical exposure or suspected reportable incident → notify designated client incident/risk contact without undue delay; high-risk overdue action → service lead and business owner; unresolved ownership → sponsor; missed statutory deadline → client legal/compliance and incident authority. Agree actual response targets, hours of coverage, deputies and communication channels in SOW. Do not promise 24/7 coverage or automated notifications in P0/P1.

## 8. Contract and SLA governance

- Maintain versioned contract and clause references, signed evidence, renewal/notice dates, service locations, data return/access/recovery, subcontracting conditions, audit rights, incident assistance and termination rights as applicable.
- Separate supplier contractual SLAs from provider managed-service targets.
- For every SLA record metric, unit, threshold, comparator, frequency, owner, measurement period and evidence.
- Missing measurement = UNKNOWN; stale measurement = STALE; never count either as met.
- Breach workflow: validate evidence → assess business impact → notify owner → corrective action → contractual escalation if appropriate → verify recovery → record closure.
- Material subcontracting changes: capture notice, proposed effective date, affected functions, risk review, objection/approval and evidence; no implied approval by silence in application.

## 9. Regulatory service crosswalk

Use source IDs and requirement IDs from build specification §§01–02. This blueprint inherits its source register, not a fresh legal opinion. Verify consolidated texts and effective dates before client use.

| Regime / primary source | Service deliverable | Trace IDs |
|---|---|---|
| [DORA 2022/2554](https://eur-lex.europa.eu/eli/reg/2022/2554/oj), arts 5, 28–30 | Governance, all ICT arrangements register, precontract due diligence, concentration, contracts, monitoring, exit | D01–D10 |
| [2024/1773](https://eur-lex.europa.eu/eli/reg_del/2024/1773/oj) | Critical/important ICT contractual lifecycle policy and review | D11–D15 |
| [2024/2956](https://eur-lex.europa.eu/eli/reg_impl/2024/2956/oj) | Versioned register of information, data-quality review, official validation | D16 |
| [2025/532](https://eur-lex.europa.eu/eli/reg_del/2025/532/oj) | Relevant subcontracting assessment, change oversight and termination | D17–D19 |
| [NIS2 2022/2555](https://eur-lex.europa.eu/eli/dir/2022/2555/oj), arts 4, 20–23 | Management oversight, direct supplier security, applicable incident workflow | N01–N05 |
| [2024/2690](https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj), annex 5 | Supply-chain policy, monitoring and supplier directory for specified entities | N06–N08 |
| [Greek NCA](https://cyber.gov.gr/odigia-nis2/), Law 5160/2024 and KYA 1689/2025 | National applicability and control mapping; exact clauses pending verification | G01–G02 |
| [GDPR 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj), arts 5, 28, 32, 33, 44–49 | Processor/subprocessor, security, breach and transfer safeguards | P01–P04 |
| [EBA third-party risk guidelines](https://www.eba.europa.eu/activities/single-rulebook/regulatory-activities/internal-governance/guidelines-third-party-risk-management) | Non-ICT risk methodology; verify application/transition dates | E01 |
| [NIST SP 800-161](https://csrc.nist.gov/pubs/sp/800/161/r1/upd1/final), [SP 1305](https://csrc.nist.gov/pubs/sp/1305/final) | Voluntary supply-chain methodology | M01 |
| [DORA incident classification 2024/1772](https://eur-lex.europa.eu/eli/reg_del/2024/1772/oj) | Human-confirmed incident classification support | I01 |

- DORA sector-specific equivalence under NIS2 art 4 requires scope-specific determination; no blanket exemption.
- Distinguish client critical functions from designated critical ICT third-party providers.
- Official RoI package and incident threshold validation are P1 gates; no filing-ready claim until verified.
- Client retains regulatory reporting responsibility. Separate awareness/classification clocks per regime; do not treat every supplier incident as reportable.

## 10. Outcome measurement dictionary

Definitions only; no measured results or contractual targets. Every metric includes entity scope, as-of date, numerator, denominator, unknown count and evidence provenance. Zero denominator = N/A, not 100%. Establish baseline during onboarding; agree targets with client.

| Metric | Definition | Evidence / interpretation |
|---|---|---|
| Inventory reconciliation coverage | Matched in-scope arrangements / independently reconciled in-scope arrangements | Procurement/finance baseline; incomplete denominator disclosed |
| Criticality coverage | Arrangements with approved known criticality / in-scope arrangements | Function and classification records |
| Current assessment coverage | Arrangements with reviewed, current assessment / arrangements due for assessment | Approved review cadence |
| Evidence confidence coverage | Applicable controls with current validated evidence / applicable controls requiring evidence | Unknown applicability separately counted |
| Appetite breach exposure | Count of active arrangements with material residual scenario above appetite | Unknown-risk arrangements separately reported |
| Decision timeliness | Decisions made by agreed due date / decisions due in period | Due dates from agreed work items; no inferred dates |
| Overdue remediation | Open findings past due / open findings with due date | Missing dates separately flagged |
| Verified remediation rate | Findings verified closed in period / findings submitted for verification in period (same cohort) | Closure evidence; accepted risk not closure |
| SLA adherence | MET measurements / expected measurement periods | Missing/stale periods separately disclosed and not counted as met |
| Concentration exposure | Unique affected critical functions per supplier/group / in-scope critical functions | Graph deduplication; unknown dependencies visible |
| Exit readiness | Critical arrangements with READY exit plan / critical arrangements requiring plan | Approved test evidence and current status |
| Handover completeness | Accepted handover items / agreed handover items | Client sign-off; open exceptions separate |

Avoid claiming that improved coverage proves reduced losses, compliance or actual resilience. Report outcome evidence separately from activity counts.

## 11. Handover and offboarding

- [ ] Deliver current inventory, dependency map, approved policy/scope, assessments, evidence index, scenarios, decisions, findings, contracts/clauses, SLA history, reviews, incidents, exit plans and audit export.
- [ ] Provide machine-readable versioned export and human-readable executive summary; validate import/restore on synthetic fixture.
- [ ] Include data dictionary, source register, known limitations, open exceptions, upcoming deadlines, accountable owners and operating instructions.
- [ ] Train client successor; demonstrate ability to refresh monitoring, review evidence, make decisions and export without provider assistance.
- [ ] Reconcile outstanding actions and regulatory reporting tasks; transfer ownership explicitly.
- [ ] Agree access revocation, data return/deletion, retention/legal hold and deletion confirmation; do not delete legally retained evidence without authority.
- [ ] Obtain client acceptance or document rejected/partial handover and remediation dates. No closure merely because contract ended.

## 12. Coding-agent execution and acceptance

- [ ] Place this document at `docs/SERVICE_BLUEPRINT.md`; retain proposed status and version history.
- [ ] Treat technical build spec as authoritative for code signatures, schema, lifecycle and test targets; this document defines service intent, not competing implementation contracts.
- [ ] Map ON01–ON10 and lifecycle outputs to existing records/routes; identify unsupported service steps in `docs/KNOWN_LIMITATIONS.md` rather than invent functionality.
- [ ] Map regulatory IDs to `docs/REQUIREMENTS_TRACEABILITY.csv`; record actual symbols/tests in `docs/IMPLEMENTATION_MANIFEST.md`.
- [ ] Demonstrate a fictional critical ICT arrangement with shared subcontractor, missing evidence, conditional decision attempt, contractual gap, SLA breach, material change and exit exercise.
- [ ] Verify missing mandatory evidence blocks approval/activation as specified; demonstrate rejection/defer and later reviewed remediation; do not bypass gates to complete demo.
- [ ] Demonstrate provider-to-client handover through report and backup exports; verify data completeness and restore; show open actions and unknowns.
- [ ] Demonstrate that provider recommendation cannot substitute for client decision; local role simulation explicitly labelled.
- [ ] Demonstrate monitoring refresh on demand, not background service; distinguish proposed cadence from implemented scheduler.
- [ ] Record PASS/PARTIAL/BLOCKED/NOT_IMPLEMENTED with actual test evidence; do not report synthetic exercise as customer outcome.
- [ ] Update blueprint after implementation to distinguish designed, implemented, verified and future capabilities; retain original baseline.

## 13. HUNT evidence boundary

- Candidate evidence category: Phase 17 service / offering creation; CLIENT PAIN → INSIGHT → SERVICE / METHODOLOGY → IMPLEMENTATION → ADOPTION / OPERATION → OUTCOME.
- Current evidence: proposed methodology and engineering specification only. Implementation, adoption and outcomes not established.
- This is a product/service design artifact, not a fourth HUNT master document. Keep in application repository; future HUNT evidence reference requires explicit approval and verification.
- Preserve Technology & Cybersecurity Executive identity and existing H14-03A → H14-03B → H14-04 sequence. No canonical website or LinkedIn change authorised.
- No canonical HUNT documents changed. PROJECT-INSTRUCTIONS: NO CHANGE REQUIRED.
