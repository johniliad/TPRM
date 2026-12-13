# TPRM project notes for agents

## Environment quirks (network share)
- Project lives on a UNC share mapped to `T:` — always run npm/vite from `T:\LLM Apps\TPRM`, never the UNC path (cmd.exe cannot use UNC cwd).
- Vite dev server CANNOT detect file changes over the UNC share: `vite.config.ts` sets `server.watch.usePolling: true`. If e2e tests mysteriously fail on already-fixed code, a stale dev server on port 5173 is the cause — Playwright config has `reuseExistingServer: true`. Kill the listener on port 5173 before rerunning e2e.
- Vitest requires `pool: 'forks'`, `maxWorkers: 1`, `isolate: false` over the share (~33s); multi-worker startup times out. `tests/setup.ts` has a test-only sync `crypto.subtle.digest` shim (fake-indexeddb PrematureCommitError workaround) — production uses real WebCrypto.

## Dev-server dual-React crash ("Cannot read properties of null (reading useContext)")
- Cause: vite's dep scanner does not follow lazy imports; mid-session dep discovery re-optimizes the dep bundle under a new hash and the browser ends up with two React instances. Prevented by `optimizeDeps.include` in vite.config.ts — do not remove entries; ADD any new runtime dependency there when introduced.
- If it ever recurs: stop dev server, delete `node_modules/.vite`, restart, hard-refresh the browser.

## CRITICAL: file editing encoding
- PowerShell 5.1 `Set-Content`/`Add-Content` WITHOUT `-Encoding UTF8` writes ANSI (cp1252): any non-ASCII character (em-dashes, middots, ellipses) becomes a single invalid byte and breaks the vite build with "stream did not contain valid UTF-8". TypeScript/eslint tolerate it silently, so the build is the first victim.
- When editing files via PowerShell, either use only ASCII in injected content, or write with `[System.IO.File]::WriteAllText($path, $text, [System.Text.UTF8Encoding]::new($false))`, or use the dedicated edit tool.
- PowerShell `` `n `` inside SINGLE-quoted strings is literal text, not a newline — it has corrupted .gitignore and package.json before. Double-check structured file edits afterward.

## Verification
`npm run typecheck`, `npm run lint` (max-warnings 0), `npm run test` (59 tests), `npm run build`, `npm run test:e2e` (8 tests, chromium only). All must pass.

## Conventions
- Strict TS: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` — no non-null assertions (lint-enforced); restructure with guards/destructuring instead.
- All mutations go through the service layer in `src/application/` with a documented rationale (hash-chained audit events). Never write to `ctx.repo` tables directly from pages without rationale.
- UNKNOWN is a first-class honest value everywhere — never hide unknowns behind defaults; surface them as data-quality gaps.
- `useWorkspaceQuery` is live-query based (dexie-react-hooks) — no manual reload needed after mutations.
- Accessibility is e2e-enforced (axe, wcag2a/aa, serious+critical): watch color contrast in BOTH themes — do not use `opacity` on text (breaks effective contrast) and do not reference undefined CSS tokens (check `src/styles/tokens.css` first).
- Playwright: `workers: 1` is pinned in the config - parallel e2e workers flake badly on the UNC network share (vite dev-server chunk-fetch failures, rotating pass/fail), passing tests fail spuriously in parallel but pass individually. Full serial run is slow (~4min) but trustworthy.
