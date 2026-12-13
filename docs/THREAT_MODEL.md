# Threat Model — TPRM P0 Browser-Local Application

Scope: the P0 static client-only build. A future hosted/production mode (P2) is a different trust model and is out of scope here.

## 1. Assets

- Workspace records: suppliers, arrangements, assessments, evidence metadata, decisions, contracts, incidents, exit plans.
- Audit event chain (integrity record of local mutations).
- Workspace backups (full plaintext JSON exports) and executive reports.
- Local simulated identity context (selected actor role — not a credential).

Not stored: credentials, secrets, personal supplier contact data (fixture is synthetic; policy is "do not enter real PII in the public demo").

## 2. Trust boundaries

| Boundary | Description |
|---|---|
| Browser ↔ OS/device | IndexedDB is accessible to anyone with the browser profile. The app does not encrypt it and says so in the UI. |
| App ↔ IndexedDB | All reads pass Zod schemas (`parseRecord`); writes go through `Repository` transactions with FK/scope validation and atomic audit events. |
| App ↔ imported files | `importBackup` validates envelope format, schema, 20MB cap, checksum, workspace/FK integrity and prototype pollution before touching the database. |
| App ↔ network | None at runtime. `connect-src 'self'` (deployed headers) plus e2e interception tests verify no third-party requests. |
| App ↔ rendered content | React text rendering only; `dangerouslySetInnerHTML` is not used; external links are host-allowlisted (`SourceLink`) with `rel="noopener noreferrer"`. |

## 3. Threats and mitigations

| Threat | Vector | Mitigation | Residual risk |
|---|---|---|---|
| Data theft from device | Physical/profile access, browser sync | Banner + disclaimer warn not to store confidential data; synthetic fixture contains no PII | **High for real data** — inherent to unencrypted browser storage; documented, not solvable in P0 |
| Malicious backup import | Crafted JSON: oversized, wrong checksum, prototype pollution (`__proto__`), cross-workspace IDs, immutable-record tampering | `validateBackup` schema/size/checksum/scope checks; atomic transactional import; typed `REPLACE <id>` confirmation; collision rejection preserves audit chain | Low — checks tested in `integration/backup.test.ts`; a hostile file cannot execute code |
| XSS via imported/user strings | Names, notes rendered back | React escaping everywhere; no `dangerouslySetInnerHTML`; no `eval` | Low — verified pattern-wide; no injection sink added |
| CSV formula injection | Exported cells opened in spreadsheets | `escapeCsvCell` prefixes `'` for leading `= + - @` and control chars in HUMAN mode; OFFICIAL mode throws rather than silently modify | Low — tested in `unit/csv.test.ts` |
| Cross-workspace contamination | FK pointing at another workspace's records | `validateForeignKeys` enforces same-workspace targets; all queries scope by `workspaceId`; tested in `integration/repository.test.ts` and `e2e/privacy.spec.ts` | Low |
| Audit tampering | Editing/deleting events in IndexedDB | SHA-256 hash chain with `previousHash` links; `verifyAuditChain` detects edits and reordering | Medium — chain is tamper-evident only; wholesale deletion is undetectable locally (documented) |
| Stale-write clobbering | Two writers/tabs updating a record | Optimistic `expectedRevision` check → `ConflictError`; single-transaction atomic write + audit | Medium — no cross-tab lock; last-committer race window remains |
| Dependency supply chain | Compromised npm packages | Pinned versions via lockfile; `npm ci` reproduction; `npm audit` clean at install (284 packages, 0 vulnerabilities); no runtime CDN | Medium — audit is point-in-time; rerun before release |
| Compromised browser/extension | Malicious extension reads IndexedDB | Out of app control; UI warns about sensitive data | High — documented |
| Malformed input | Bad enums, dates, missing fields | Zod schemas on every read and write boundary; `ValidationError` surfaces to UI | Low |
| DoS via huge data | Oversized import or table scan | 20MB import cap; paginated tables (25/50/100) | Low |
| Deployment attacks (if hosted) | Mixed content, clickjacking, MIME sniffing | `public/_headers`: strict CSP (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), nosniff, Referrer-Policy no-referrer, Permissions-Policy, SPA fallback; HSTS at HTTPS host | Requires real deployment verification — headers tested in config only |

## 4. What this model does NOT cover

Server-side compromise of the optional Apache/MySQL sync backend is bounded but real: the server stores opaque workspace envelopes (ciphertext when the operator enables end-to-end sync encryption with a passphrase, plaintext JSON otherwise), evidence blobs content-addressed by SHA-256, and digest opt-in payloads. Access is gated by Cloudflare Access JWT verification (RS256 against Cloudflare published keys) plus an origin secret header. Database read access without those controls still exposes unencrypted envelopes — hence the documented recommendation to enable passphrase encryption for real data. Not covered: insider threats with device access (simulated roles only), regulatory-mandated controls, compromise of the Cloudflare account itself. If real records are ever loaded, the dominant residual risk remains unencrypted local browser storage plus any unencrypted-at-rest sync envelopes — the passphrase feature mitigates the latter; a P2 encrypted/hosted design must exist before the former is acceptable.
