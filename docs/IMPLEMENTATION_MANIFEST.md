# Implementation Manifest

Status: P0 build | Generated against `TPRM_WEB_APPLICATION_BUILD_SPEC_v1.0.md` §§01–11.

Line numbers are actual source lines at generation time. Statuses: VERIFIED = compiles under `npm run typecheck`, passes `npm run lint`, and is exercised by the listed test; PARTIAL = implemented but only partially covered by oracles; BLOCKED/NOT_IMPLEMENTED = not built, by spec deferral (P1/P2) or external blocker.

## Configuration and bootstrap

| File | Key contents (lines) | Tests | Status |
|---|---|---|---|
| `package.json` | scripts dev/build/preview/typecheck/lint/test/test:e2e; pinned dependencies | acceptance command sequence | VERIFIED |
| `tsconfig.app.json` | strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, isolatedModules, ES2022, `@/*` alias | `npm run typecheck` | VERIFIED |
| `vite.config.ts` | React plugin, alias | `npm run build` | VERIFIED |
| `vitest.config.ts` | alias, jsdom, coverage for domain/application/storage; `maxWorkers: 1`, `isolate: false`, `fileParallelism: false` (network-share worker constraint) | `npm run test` | VERIFIED — deviation: single-worker pool, see KNOWN_LIMITATIONS |
| `playwright.config.ts` | local webServer, Chromium project only | `npm run test:e2e` | PARTIAL — spec asks Chromium/Firefox/WebKit; only Chromium installed and configured |

## Domain layer (pure engines)

| File | Symbols (start lines) | Tests | Status |
|---|---|---|---|
| `src/domain/types.ts` (392 lines) | Id 1, RecordBase 13, Workspace 22, Actor 31, Entity 37, ScopeDecision 46, Supplier 57, BusinessFunction 70, LifecycleStage 82, Arrangement 84, Dependency 109, Source 122, Control 137, Assessment 152, ControlResponse 164, Evidence 176, RiskScenario 192, Finding 209, Decision 225, Contract 238, Clause 249, SLA 259, Measurement 270, Review 279, MaterialChange 289, Incident 302, Notification 315, ExitPlan 329, PolicyVersion 347, AuditEvent 360, Task 375, AssessmentSnapshot 386 | all tests via schemas | VERIFIED |
| `src/domain/schemas.ts` (551) | recordBaseSchema 41, workspaceSchema 64, actorSchema 73, entitySchema 80, scopeDecisionSchema 90, supplierSchema 102, businessFunctionSchema 116, arrangementSchema 129, dependencySchema 159, sourceSchema 173, controlSchema 189, assessmentSchema 205, controlResponseSchema 222, evidenceSchema 239, riskScenarioSchema 263, findingSchema 281, decisionSchema 298, contractSchema 316, clauseSchema 332, slaSchema 343, measurementSchema 355, reviewSchema 369, materialChangeSchema 380, incidentSchema 394, notificationSchema 408, exitPlanSchema 423, policyVersionSchema 442, auditEventSchema 465, taskSchema 480, assessmentSnapshotSchema 492, parseRecord 547 | integration/repository.test.ts | VERIFIED |
| `src/domain/tables.ts` (133) | TableMap 3, TableName 35, TABLE_NAMES 38, RELATIONS 53 | integration/repository.test.ts | VERIFIED |
| `src/domain/risk.ts` (87) | scoreRisk 20, riskBand 28, assessScenario 45, aggregateRisk 72, exceedsAppetite 83 | unit/risk.test.ts | VERIFIED |
| `src/domain/evidence.ts` (91) | effectiveEvidenceLevel 18, evaluateResponse 35, summarizeControls 79 | unit/evidence.test.ts | VERIFIED |
| `src/domain/applicability.ts` (44) | arrangementCriticality 3, resolveFrameworks 12, controlApplicability 25 | unit/applicability.test.ts | VERIFIED |
| `src/domain/lifecycle.ts` (106) | GateContext 13, allowedTransitions 28, checkTransition 51 | unit/lifecycle.test.ts | VERIFIED |
| `src/domain/dependencies.ts` (158) | detectCycles 31, reachableSuppliers 63, affectedFunctions 79, concentrationReport 101, simulateDisruption 142 | unit/dependencies.test.ts | VERIFIED |
| `src/domain/monitoring.ts` (60) | evaluateSla 5, overdue 17, nextReviewDate 22, evaluateChange 30, exitReadiness 41 | unit/monitoring.test.ts | VERIFIED |
| `src/domain/notifications.ts` (105) | addHours 37, addCalendarMonth 42, nis2Deadlines 53, gdprDeadline 65, classifyDoraIncident 82 | unit/notifications.test.ts | VERIFIED |

## Storage layer

| File | Symbols (start lines) | Tests | Status |
|---|---|---|---|
| `src/storage/db.ts` (80) | TprmDatabase 4, db 71, initializeDatabase 73 | integration/repository.test.ts | VERIFIED |
| `src/storage/repository.ts` (255) | RequestContext 8, MutationOptions 14, ConflictError 19, ValidationError 26, GateError 33, Repository 46 (list 53, get 58, create 64, update 86, archive 116, mutate 223) | integration/repository.test.ts | VERIFIED — deviation: mutations transact over all tables so FK/dependent checks join the same transaction |
| `src/storage/audit.ts` (95) | canonicalJson 27, sha256 31, buildAuditEvent 39, verifyAuditChain 68 | unit/audit.test.ts, integration/backup.test.ts | VERIFIED |
| `src/storage/workspaces.ts` (55) | LOCAL_MODE_DISCLAIMER 7, createWorkspace 9, listWorkspaces 32, getWorkspace 37, deleteWorkspace 42 | e2e/privacy.spec.ts | VERIFIED — note: deleteWorkspace is service-level; no UI delete affordance in P0 |

## Regulatory catalog

| File | Symbols (start lines) | Tests | Status |
|---|---|---|---|
| `src/regulatory/sources.ts` (30) | SourceSeed 3, SOURCE_CATALOG 14 (S01–S15) | unit/catalog.test.ts | VERIFIED — all sources marked REVIEW_REQUIRED pending legal verification |
| `src/regulatory/controlCatalog.ts` (222) | ControlSeed 4, CONTROL_CATALOG 55 (GOV/INV/CLS/DD/SEC/CTR/CTR-C/SUB/MON/EXIT/PRIV/XFER/IR/REG/GR/EBA/METH), validateCatalog 199 | unit/catalog.test.ts | VERIFIED — GR pack PENDING-LEGAL-VERIFICATION, EBA pack DISABLED-PENDING-TRANSITION-VERIFICATION |

## Application services

| File | Symbols (start lines) | Tests | Status |
|---|---|---|---|
| `src/application/context.ts` (31) | ServiceContext 5, requireRole 10, requireIndependentReviewer 16, requireCurrentPolicy 22 | integration/decisions.test.ts | VERIFIED |
| `src/application/helpers.ts` (15) | recordBase 4, deterministicUuid 8, compareByUpdatedAt 13 | all integration tests | VERIFIED |
| `src/application/arrangements.ts` (175) | createArrangement 12, computeArrangementSnapshotHash 22, getGateContext 56, transitionArrangement 120, registerMaterialChange 128, resolveMaterialChange 149 | unit/lifecycle.test.ts, integration/decisions.test.ts | VERIFIED |
| `src/application/assessments.ts` (136) | createAssessment 9, saveResponse 44, approveNotApplicable 81, submitAssessment 95, reviewAssessment 106, snapshotAssessment 120 | integration/decisions.test.ts | VERIFIED |
| `src/application/decisions.ts` (101) | proposeDecision 24, recordDecision 38, currentDecision 84 | integration/decisions.test.ts | VERIFIED |
| `src/application/contracts.ts` (68) | buildClauseChecklist 8, reviewClause 23, signOffContract 48 | e2e via Contracts page | PARTIAL — no dedicated service-level test |
| `src/application/findings.ts` (44) | createFinding 8, submitRemediation 15, verifyRemediation 26 | e2e via Findings page | PARTIAL — no dedicated service-level test |
| `src/application/monitoring.ts` (127) | deriveTasks 19, recordMeasurement 77, completeReview 86, refreshMonitoring 111 | integration/monitoring.test.ts | VERIFIED |
| `src/application/incidents.ts` (90) | createIncident 8, confirmReportability 14, recordSubmission 60 | unit/notifications.test.ts (classification) | PARTIAL — service flow covered indirectly |
| `src/application/exit.ts` (45) | saveExitPlan 8, recordExitTest 22, approveExitPlan 34 | unit/monitoring.test.ts (readiness) | PARTIAL — service flow covered indirectly |
| `src/application/policy.ts` (35) | approvePolicy 7, recordScopeDecision 27 | integration/decisions.test.ts | VERIFIED |

## Export layer

| File | Symbols (start lines) | Tests | Status |
|---|---|---|---|
| `src/export/csv.ts` (22) | escapeCsvCell 1, toCsv 11 | unit/csv.test.ts | VERIFIED |
| `src/export/reports.ts` (152) | ReportRow 9, ExecutiveReport 18, buildExecutiveReport 34, downloadReport 112, reportHash 150 | e2e via Reports page | PARTIAL — report content not oracle-verified |
| `src/export/backup.ts` (161) | BackupEnvelope 8, exportBackup 29, validateBackup 91, importBackup 138 | integration/backup.test.ts | VERIFIED |

## UI layer

| File | Purpose | Route | Tests | Status |
|---|---|---|---|---|
| `src/pages/Landing.tsx` (38) | Public landing, synthetic notice | `/` | e2e | VERIFIED |
| `src/pages/Dashboard.tsx` (77) | Executive overview | `/app` | e2e | VERIFIED |
| `src/pages/Suppliers.tsx` (70), `SupplierDetail.tsx` (63) | Directory + detail | `/app/suppliers[/:id]` | e2e | VERIFIED |
| `src/pages/Functions.tsx` (36) | Function inventory | `/app/functions` | e2e nav | VERIFIED |
| `src/pages/Arrangements.tsx` (70), `ArrangementDetail.tsx` (92) | Lifecycle inventory + gates | `/app/arrangements[/:id]` | e2e | VERIFIED |
| `src/pages/Risk.tsx` (68) | Scenarios/portfolio | `/app/risks` | unit/risk | VERIFIED |
| `src/pages/Assessment.tsx` (98) | Control assessment | `/app/assessments/:id` | integration | VERIFIED |
| `src/pages/Decisions.tsx` (68) | Decision queue | `/app/decisions` | integration + e2e | VERIFIED |
| `src/pages/Contracts.tsx` (55) | Clause/SLA/sign-off | `/app/contracts` | e2e nav | VERIFIED |
| `src/pages/Evidence.tsx` (48) | Evidence register | `/app/evidence` | unit + e2e | VERIFIED |
| `src/pages/Dependencies.tsx` (63) | Chains/concentration | `/app/dependencies` | unit + e2e | VERIFIED |
| `src/pages/Monitoring.tsx` (64) | SLA/review/task/change | `/app/monitoring` | integration + e2e | VERIFIED |
| `src/pages/Findings.tsx` (36) | Remediation | `/app/findings` | e2e nav | VERIFIED |
| `src/pages/Incidents.tsx` (44) | Incident clocks | `/app/incidents` | unit + e2e | VERIFIED |
| `src/pages/ExitPlans.tsx` (31) | Exit readiness | `/app/exit` | unit + e2e | VERIFIED |
| `src/pages/Regulatory.tsx` (27) | Source register + scope | `/app/regulatory` | unit/catalog | VERIFIED |
| `src/pages/Reports.tsx` (34) | Executive report/exports | `/app/reports` | e2e nav | VERIFIED |
| `src/pages/Settings.tsx` (58) | Workspace/roles/backup | `/app/settings` | e2e/privacy | VERIFIED |
| `src/pages/Audit.tsx` (27) | Audit chain verify | `/app/audit` | unit + e2e | VERIFIED |
| `src/pages/Help.tsx` (13) | Methodology/limits | `/app/help` | e2e | VERIFIED |
| `src/pages/NotFound.tsx` (6) | 404 | `*` | e2e nav | VERIFIED |
| `src/components/AppShell.tsx` (62) | Shell, workspace/actor controls, banner | — | e2e | VERIFIED |
| `src/components/ui.tsx` (202) | Button 4, RiskBadge 9, EmptyState 13, ErrorState 23, LoadingState 33, Field 37, ConfirmDialog 48, DataTable 100, SourceLink 198 | — | e2e/accessibility | VERIFIED |
| `src/components/dashboard.tsx` (78) | KpiCard 6, RiskMatrix 18, ConcentrationChart 56 | — | e2e/accessibility | VERIFIED — grid role corrected to group after axe finding |
| `src/hooks/useWorkspaceQuery.ts`, `useMutation.ts` | Query/mutation plumbing | — | all pages | VERIFIED |

## Demo fixture and tests

| File | Contents | Status |
|---|---|---|
| `src/demo/seed.ts` (377) | demoFixtureIds 96, seedDemo 128; all required fixture elements (critical ICT arrangement, shared subcontractor, missing/expired evidence, conditional decision attempt, contractual gap, SLA breach, material change, pending incident, tested/untested exit plans) | VERIFIED |
| `tests/setup.ts` (21) | fake-indexeddb, jest-dom, sync node:crypto digest shim for `crypto.subtle` (fake IndexedDB transaction lifetime) | VERIFIED — test-only shim |
| `tests/unit/*` (10 files) | risk, evidence, applicability, lifecycle, dependencies, monitoring, notifications, catalog, csv, audit | VERIFIED |
| `tests/integration/*` (4 files) | repository, decisions, monitoring, backup | VERIFIED |
| `tests/e2e/*` (4 files) | lifecycle, privacy, accessibility, visual | VERIFIED (Chromium) |

## Explicitly not implemented / blocked

| Item | Status |
|---|---|
| xBRL-CSV validated RoI submission package | NOT_IMPLEMENTED — the Reports page ships a preparatory CSV extract (Regulation 2024/2956 categories + data-quality warnings); official taxonomy mapping/validation remains the filer's responsibility |
| Approved incident threshold pack for `classifyDoraIncident` | BLOCKED — pending official RTS 2024/1772 review; app requires a pack and never self-declares reportability |
| ThreatPulse brand capture (`scripts/capture-brand.mjs`) | SUPERSEDED — capture never ran; final branding is iliadis.net attribution chrome (About page, header/footer links, disclaimers) per owner direction, visual.spec asserts attribution footer |
| P2 production mode (server, auth, tenant isolation, encryption at rest, real RBAC) | NOT_IMPLEMENTED — out of P0/P1 scope per spec §12 |
| Firefox/WebKit e2e projects | PARTIAL — only Chromium in `playwright.config.ts` projects |
| Coverage thresholds 90/80 | NOT VERIFIED — coverage provider configured but no measured run in this build; no coverage claim is made |
