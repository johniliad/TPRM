# TPRM — Third-Party Risk & Resilience Management (P0 Demonstration)

A browser-local demonstration of relationship-level third-party risk and resilience management for ICT and non-ICT arrangements: inventory, applicability, evidence, decisions, contracts, dependencies, monitoring, incidents and exit readiness.

**Synthetic data only.** The app stores records in your browser (IndexedDB), performs no regulatory filing, and does not provide compliance certification or legal advice. It makes no third-party network calls; optional same-origin APIs (cloud sync, evidence file storage, digest opt-in) are contacted only when you configure and use them. Local roles are simulated and are not security boundaries.

## Status

P0 demonstration build. Notable honest limitations:

- All 15 regulatory sources are `REVIEW_REQUIRED` — no legal verification performed (Gate D open)
- DORA Register of Information is a **preparatory CSV extract** (Regulation 2024/2956 categories, per-row data-quality warnings) - NOT a validated xBRL-CSV filing package
- Incident classification requires an approved threshold pack — none bundled
- Theme is a working neutral design with iliadis.net attribution branding in chrome (header/footer, About page, disclaimers)

See [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) before drawing any conclusions from the demo.

## Quick start

Requires Node.js 20+.

```bash
npm ci
npm run dev      # http://localhost:5173 — click "Launch synthetic workspace"
```

The workspace seeds a full synthetic scenario: critical cloud arrangement with a shared subcontractor, missing/expired evidence blocking approval, a rejected conditional decision, contractual gap, SLA breach, pending material change and incident, tested and untested exit plans. Walkthrough: [`docs/DEMO_WALKTHROUGH.md`](docs/DEMO_WALKTHROUGH.md).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm run typecheck` | Strict TypeScript (`tsc -b`) |
| `npm run test` | Vitest unit + integration suite (fake-indexeddb) |
| `npm run test:e2e` | Playwright end-to-end suite (Chromium) |
| `npm run package:apache` | Build a deployable Apache/PHP package (static files + origin gate + sync API) in `deploy-package/` |
| `npm run capture:brand` | Brand reference capture — exits non-zero if unreachable; never fabricates tokens |

## Verification

Latest acceptance run (`npm ci && npm run lint && npm run typecheck && npm run test && npm run build && npm run test:e2e`):

- npm ci: 284 packages, 0 vulnerabilities
- lint / typecheck: pass
- unit + integration: **44/44 passed**
- e2e: **8/8 passed** (lifecycle, privacy, accessibility, visual — Chromium)

## Architecture

Client-only. No backend.

- `src/domain/` — pure engines: lifecycle state machine, risk scoring, evidence evaluation, applicability resolution, dependency/concentration analysis, SLA/monitoring math, incident clocks
- `src/storage/` — Dexie (IndexedDB) schema, `Repository` with workspace-scoped validation, optimistic revisions, foreign-key enforcement and atomic hash-chained audit events
- `src/application/` — service layer enforcing gates (arrangements, assessments, decisions, contracts, monitoring, incidents, exit, policy)
- `src/regulatory/` — source register (S01–S15) and control catalog, all pending legal verification
- `src/export/` — checksummed backup import/export, CSV (formula-injection safe), executive reports
- `src/pages/`, `src/components/` — React 19 UI, keyboard-accessible, axe-verified
- `src/demo/seed.ts` — deterministic synthetic fixture

## Documentation

- [`docs/DEMO_WALKTHROUGH.md`](docs/DEMO_WALKTHROUGH.md) — guided synthetic scenario
- [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md) — honest scope statement
- [`docs/THREAT_MODEL.md`](docs/THREAT_MODEL.md) — assets, trust boundaries, mitigations
- [`docs/IMPLEMENTATION_MANIFEST.md`](docs/IMPLEMENTATION_MANIFEST.md) — file/symbol/test/status map
- [`docs/REQUIREMENTS_TRACEABILITY.csv`](docs/REQUIREMENTS_TRACEABILITY.csv) — regulatory requirement traceability
- [`docs/regulatory-validation.md`](docs/regulatory-validation.md) — source verification status
- [`docs/SERVICE_BLUEPRINT.md`](docs/SERVICE_BLUEPRINT.md) — managed-service design (proposed)
- `requirements/` — authoritative build specification

## Security and privacy

No third-party requests at runtime (verified by e2e interception tests), no analytics, no credentials stored, no `dangerouslySetInnerHTML`/`eval`. Strict CSP reference policy in `public/_headers` — inert on the Apache/PHP host; the effective production headers are configured at the Cloudflare edge (see `docs/DEPLOYMENT.md` — security response headers). The browser database is **not encrypted** — do not enter confidential or personal data in the demonstration workspace.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
