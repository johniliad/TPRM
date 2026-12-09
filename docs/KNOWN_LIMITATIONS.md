# Known Limitations — TPRM P0 Demonstration

Honest scope statement. Nothing in this list is waived quietly; each item is either surfaced in the UI, blocked in code, or deferred per the build specification.

## Platform and data

- **Browser-local only.** All records live in IndexedDB (`iliadis-tprm-v1`) in the current browser profile. Clearing site data deletes the workspace. The database is **not encrypted** — anyone with device/profile access can read it. The workspace banner and Settings page state this explicitly.
- **No multi-user controls.** Actors and roles (ADMIN…AUDITOR) are simulated via a header selector. Role gates in services are demonstration enforcement only; they are not security boundaries against the device owner.
- **No background processing.** Monitoring refresh is manual; the app cannot detect SLA breaches, review due dates or incident clocks while closed. No service worker caches records.
- **No network egress.** The app makes no third-party requests at runtime (verified in `tests/e2e/privacy.spec.ts`). External source links open only on user click.
- **Single-writer assumption.** Optimistic revision conflicts are detected per record, but there is no cross-tab locking — two tabs can race.
- **Storage quota.** Large imports are rejected by the 20MB backup policy, but browser quota exhaustion mid-operation is not separately handled beyond transaction rollback.

## Regulatory and legal

- **All 15 sources are `REVIEW_REQUIRED`.** No source text was verified against official consolidated versions during the build. Control questions are draft interpretations (`P0-DRAFT-2026-12-08`), not approved legal mappings. See `docs/regulatory-validation.md` and `docs/REQUIREMENTS_TRACEABILITY.csv`.
- **Greek NIS2 pack (G01–G02) is non-mandatory** pending legal review of Law 5160/2024 and KYA 1689/2025.
- **EBA non-ICT pack (E01) is disabled** pending application/transition-date verification.
- **DORA incident classification has no built-in thresholds.** `classifyDoraIncident` requires an approved threshold pack; the demo never self-declares reportability and never files anything.
- **Register of Information (RoI) is not implemented (P1).** No schema pack, validation, draft or official export exists; `/app/roi` is hidden. No filing-ready claim is made.
- **Scope decisions are user assertions.** `resolveFrameworks` defaults everything to REVIEW_REQUIRED; a human must record applicability per framework.

## Functional

- **Evidence is metadata-only.** No file attachments, hash verification of evidence contents, or malware scanning in P0.
- **Supplier incident clocks are manual.** `createIncident`/`recordSubmission` rely on user-entered times.
- **No workspace create/delete UI.** `createWorkspace`/`deleteWorkspace` exist as services; P0 surfaces only the seeded synthetic workspace plus REPLACE-import. Delete confirmation is typed (`DELETE <name>`) but only exercised through import-replace UI.
- **Audit chain is tamper-evident, not tamper-proof.** Hash chaining detects modification of stored events but cannot prevent deletion of the whole store.
- **Reports are generated artifacts,** not certified compliance statements; PII fields (contact details, notes) are minimised in board output but the demo fixture contains no real personal data anyway.

## Build and verification

- **Vitest runs single-worker, non-isolated** (`maxWorkers: 1`, `isolate: false`) because the workspace lives on a network share where worker startup times out and per-file workers cost ~20s. Integration test files reset the database in `beforeAll`; run order matters within a file by design.
- **`crypto.subtle.digest` is shimmed in tests** (`tests/setup.ts`) to synchronous `node:crypto` — fake-indexeddb commits transactions across real WebCrypto threadpool awaits (`PrematureCommitError`). The production path still uses WebCrypto.
- **Only Chromium e2e.** Playwright config declares one project; Firefox/WebKit are not installed in this environment.
- **No measured coverage claim.** The coverage provider is configured; no 90/80 threshold run was captured in this build.
- **Bundle is a single ~538kB chunk** (recharts + router). Acceptable for a local demo; code-splitting is a future optimisation, not a defect.
- **Brand gate BLOCKED.** The ThreatPulse reference site was unreachable, so `src/styles/tokens.css` is provisional and the footer labels it; `visual.spec.ts` asserts layout invariants only — no unverified visual match is claimed.

## Explicitly out of scope (P2, not secretly present)

Authenticated multi-user server, tenant isolation, SSO/MFA, server-side RBAC, encrypted storage, signed uploads, immutable server audit, scheduled backups, retention/legal hold, EU hosting/DPA, monitoring/alerting, penetration test, DR, and integrations with QuickRisk/BRIG/BoardSim/CIRN/ThreatPulse.
