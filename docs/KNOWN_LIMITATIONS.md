# Known Limitations — TPRM P0 Demonstration

Honest scope statement. Nothing in this list is waived quietly; each item is either surfaced in the UI, blocked in code, or deferred per the build specification.

## Platform and data

- **Browser-local first.** All records live in IndexedDB (`iliadis-tprm-v1`) in the current browser profile. Clearing site data deletes the workspace. The database is **not encrypted** — anyone with device/profile access can read it. The workspace banner and Settings page state this explicitly. Optional same-origin cloud sync copies the workspace envelope to the operator's own server (see the sync limitation below).
- **No multi-user controls.** Actors and roles (ADMIN…AUDITOR) are simulated via a header selector. Role gates in services are demonstration enforcement only; they are not security boundaries against the device owner.
- **No background processing.** Monitoring refresh is manual; the app cannot detect SLA breaches, review due dates or incident clocks while closed. No service worker caches records.
- **No third-party network egress.** The app makes no third-party requests at runtime (verified in `tests/e2e/privacy.spec.ts`). External source links open only on user click. Same-origin API calls (sync push/pull, evidence file upload/download, digest opt-in) occur only when the optional Apache/MySQL backend is deployed and the operator uses those features — they are first-party calls to the operator's own host, not third-party egress.
- **Single-writer assumption.** Optimistic revision conflicts are detected per record, but there is no cross-tab locking — two tabs can race.
- **Storage quota.** Large imports are rejected by the 20MB backup policy, but browser quota exhaustion mid-operation is not separately handled beyond transaction rollback.

## Regulatory and legal

- **All 15 sources are `REVIEW_REQUIRED`.** No source text was verified against official consolidated versions during the build. Control questions are draft interpretations (`P0-DRAFT-2026-12-08`), not approved legal mappings. See `docs/regulatory-validation.md` and `docs/REQUIREMENTS_TRACEABILITY.csv`.
- **Greek NIS2 pack (G01–G02) is non-mandatory** pending legal review of Law 5160/2024 and KYA 1689/2025.
- **EBA non-ICT pack (E01) is disabled** pending application/transition-date verification.
- **DORA incident classification has no built-in thresholds.** `classifyDoraIncident` requires an approved threshold pack; the demo never self-declares reportability and never files anything.
- **Register of Information is a preparatory extract, not a filing package.** The Reports page produces CSV extracts along Regulation 2024/2956 data categories with per-row data-quality warnings (A4). It is NOT a validated xBRL-CSV submission package - mapping into the official taxonomy and authority-specific validation remain the filer's responsibility.
- **Scope decisions are user assertions.** `resolveFrameworks` defaults everything to REVIEW_REQUIRED; a human must record applicability per framework.

## Functional

- **Evidence files are metadata-first with optional server-stored attachments.** Files upload to the sync server content-addressed by SHA-256 with integrity-verified download (B7). No malware scanning; files are stored as opaque blobs, never executable. Without the sync API, records remain metadata-only.
- **Supplier incident clocks are manual.** `createIncident`/`recordSubmission` rely on user-entered times.
- **Workspace deletion is irreversible.** Create/delete UI exists in Settings with typed confirmation. Deleting a workspace destroys all its local records - export a backup first.
- **Audit chain is tamper-evident, not tamper-proof.** Hash chaining detects modification of stored events but cannot prevent deletion of the whole store.
- **Reports are generated artifacts,** not certified compliance statements; PII fields (contact details, notes) are minimised in board output but the demo fixture contains no real personal data anyway.

## Build and verification

- **Vitest runs single-worker, non-isolated** (`maxWorkers: 1`, `isolate: false`) because the workspace lives on a network share where worker startup times out and per-file workers cost ~20s. Integration test files reset the database in `beforeAll`; run order matters within a file by design.
- **`crypto.subtle.digest` is shimmed in tests** (`tests/setup.ts`) to synchronous `node:crypto` — fake-indexeddb commits transactions across real WebCrypto threadpool awaits (`PrematureCommitError`). The production path still uses WebCrypto.
- **Only Chromium e2e.** Playwright config declares one project; Firefox/WebKit are not installed in this environment.
- **No measured coverage claim.** The coverage provider is configured; no 90/80 threshold run was captured in this build.
- **Bundle is a single ~538kB chunk** (recharts + router). Acceptable for a local demo; code-splitting is a future optimisation, not a defect.
- **Theme is functional, not brand-verified.** `src/styles/tokens.css` uses a working neutral theme with iliadis.net attribution branding in chrome (header/footer). `visual.spec.ts` asserts layout invariants only.

## Explicitly out of scope (P2, not secretly present)

Authenticated multi-user server, tenant isolation, SSO/MFA, server-side RBAC, encrypted storage, signed uploads, immutable server audit, scheduled backups, retention/legal hold, EU hosting/DPA, monitoring/alerting, penetration test, DR, and integrations with QuickRisk/BRIG/BoardSim/CIRN/ThreatPulse.

## Sync architecture limitations (added 2026-12-10)

- The thin sync backend stores opaque workspace snapshots — it is **not**
  multi-user collaboration. Two devices editing concurrently overwrite each
  other (last write wins) - but pushes now DETECT a newer server copy and
  require explicit confirmation before overwriting changes made elsewhere;
  pulling is always an explicit user action.
- Sync payloads are **optionally encrypted end-to-end** (AES-GCM-256, key
  derived from a user passphrase via PBKDF2 in the browser, implemented in
  src/sync/crypto.ts). With a passphrase set, the server stores ciphertext it
  cannot read. WITHOUT a passphrase, server copies remain readable by anyone
  with database read access — TLS protects transport only. The passphrase is
  never stored persistently and is unrecoverable if lost.
- Cloudflare Access JWT verification depends on outbound HTTPS from PHP to
  fetch Cloudflare's public certs; hosts blocking outbound traffic cannot
  validate tokens (verification fails closed — no access).


## v2 feature boundaries (added 2026-07)

- **Inherent risk scoring** is a transparent weighted model derived from recorded arrangement facts. Weights are governance-configurable through the policy risk configuration (editor UI pending; currently settable at policy creation). UNKNOWN inputs deliberately score non-zero; the model is explainable but remains a heuristic, not a measurement.
- **DORA register extract** is a preparatory CSV extract organised along Implementing Regulation (EU) 2024/2956 data categories. It is NOT a validated xBRL-CSV submission package - mapping into the EBA taxonomy or authority templates and validation against EBA rules remains a manual step before submission.
- **External signals** are operator-recorded facts. The application does not perform automated scanning, ratings collection or adverse-media monitoring.
- **Supplier questionnaires** derive questions from the internal control catalogue. Third-party questionnaire formats (SIG, CAIQ) are copyrighted and are not reproduced; the CSV round-trip is a transport format, not SIG/CAIQ compatibility. Imported answers are supplier assertions and require assessor verification.
- **Reporting extract publishing** is opt-in and privacy-bounded, but once published the extract is server-readable - a deliberate trade-off enabling integrations and digests.
- **Deadline digests** depend on host `mail()` deliverability and a cron job the operator must configure; they are best-effort notifications, never the system of record.
- **Evidence files** are stored unencrypted at rest in MySQL (TLS in transit). Content is integrity-verified by hash but confidential documents should be treated as exposed to anyone with database access.


## v3 feature boundaries (added 2026-07, second tranche)

- **Risk exceptions** anchor acceptance to a finding or scenario with mandatory future expiry; expiry generates re-decision tasks but does not itself change any finding state - the human re-decision is the control.
- **Contract obligations** are operator-maintained records; the application does not parse contract documents to extract them automatically.
- **KPI snapshots** capture at most weekly on dashboard visits; they are trend indicators over long periods, not real-time telemetry. Meaningful trends require weeks of real usage.
- **Evidence file ZIP export** uses the STORE method (no compression) - valid ZIP, typically larger than compressed alternatives; evidence formats are usually already compressed.
- **Questionnaire crosswalk** stores only user-supplied external identifiers mapped to internal controls. Coverage depends entirely on the user's own mapping maintenance; unmapped rows reject the import rather than being silently dropped.
