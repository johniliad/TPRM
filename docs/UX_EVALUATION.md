# UX heuristic evaluation — TPRM application

Method: structured walkthrough of every screen against Nielsen's 10 usability
heuristics, with GOV.UK Design System, IBM Carbon and Stephen Few as reference
standards. Severity scale: **Critical** (blocks or corrupts the core workflow),
**High** (causes errors or abandonment), **Medium** (friction), **Low** (polish).

---

## The single root finding

**F0 — The application is create-only. Nothing can ever be edited. (Critical)**

There is no `updateArrangement` (or update-anything for suppliers, functions,
evidence metadata, contracts) in the application service layer or the UI. A user
who makes a typo, learns new facts, or needs to record a change must archive and
recreate the record — orphaning its audit history and breaking references.

This one defect cascades into almost everything else that feels counter-intuitive:

- The inherent risk engine depends on facts (personal data, data classes, access
  level, substitutability, cost, countries) that intake does not capture and the
  detail page cannot edit — so the crown-jewel feature is fed with hardcoded
  defaults (`countries: ['GR']`, everything `UNKNOWN`) and can never improve.
- The data-quality dashboard eloquently diagnoses gaps ("suppliers without
  identifier", "arrangements with unknown service kind") but clicking through
  lands on a list page with no path to close the gap. **Diagnosis without cure**
  is the defining interaction failure of the current UI.
- The risk panel honestly tells the user "record these facts to replace
  assumption with knowledge" — but there is literally nowhere to record them.

Everything below is downstream of, or independent of, this root cause.

---

## Findings by heuristic

### H1 — Visibility of system status

| # | Severity | Finding |
|---|----------|---------|
| 1.1 | High | **No save feedback.** Every mutation completes silently — no "saved" confirmation, no toast. Live-query updates the table, but the user receives no acknowledgment that the action persisted. |
| 1.2 | High | **Task derivation is manual.** Users must know to click "Refresh work items" for monitoring tasks to appear. Nothing tells them the queue is stale or when it was last derived. |
| 1.3 | Medium | **No progress model in assessments.** For a 100-control assessment there is no "43 of 112 answered" indicator per domain, no visual distinction of the selected row, no sense of position within the work. |
| 1.4 | Medium | Gate status reduces to a HIGH/LOW badge plus a count; the blocker list is present but not prioritized or actionable (no links to where each blocker is resolved). |
| 1.5 | Low | Sync state (last sync, failures, files pending) is invisible outside Settings. |

Positive: the lifecycle timeline on the arrangement detail is a genuinely good
status pattern — it survives into the redesign.

### H2 — Match between system and the real world

| # | Severity | Finding |
|---|----------|---------|
| 2.1 | High | **Raw enum values are the user-facing copy**: `DUE_DILIGENCE`, `CRITICAL_IMPORTANT`, `NON_ICT`, `REVIEW_REQUIRED`, `ASSERTED`. Users think in "critical", "under review", "ICT service" — not database constants. Transition buttons are literally labelled with enum names. |
| 2.2 | High | **Methodology jargon as interface copy**: "deterministic governance work items", "simulated actor", "Unknown evidence and risk are disclosed, not averaged away", "Coverage is not compliance". True and important in the docs — alienating as primary UI copy. |
| 2.3 | High | **Identifiers instead of names**: arrangement detail shows owner as a raw ID string; the dashboard shows owners as `ownerId.slice(-6)` — a 6-character fragment of a UUID as a person's identity. |
| 2.4 | Medium | Countries concatenated in one list without indicating which are delivery, processing or storage. |
| 2.5 | Medium | Evidence "Recorded / effective" column renders `ASSERTED / NONE` — two enums slashed together is not an explanation. |

### H3 — User control and freedom

| # | Severity | Finding |
|---|----------|---------|
| 3.1 | **Critical** | **No editing anywhere** — see F0. |
| 3.2 | High | **Fabricated rationales.** Completing a task writes the constant string "Complete work item from personal queue" into the audit chain; reviewing an assessment writes "Independent review completed in the synthetic workspace" — *in the non-synthetic workspace too*. The audit chain is the system's integrity backbone; filling it with boilerplate lies teaches users that rationales are ceremony, not substance, and directly contradicts the honest-record philosophy. |
| 3.3 | Medium | `window.confirm` for merge — a browser chrome dialog is the weakest possible confirmation for an irreversible-ish operation, and it cannot be styled or made accessible. |
| 3.4 | Low | Tabs are not deep-linkable — refresh loses your place in an arrangement. |

### H4 — Consistency and standards

| # | Severity | Finding |
|---|----------|---------|
| 4.1 | Medium | Create-forms sit above the content on list pages — backwards from the GOV.UK/Carbon convention (list and search first, "Add" as a primary action top-right). Users hunting for an existing record must scroll past an irrelevant form every time. |
| 4.2 | Medium | Some pages write through the service layer with meaning, others write `repo.create` directly with boilerplate rationale — the audit trail quality varies by which page happened to be used. |
| 4.3 | Low | Back navigation inconsistent: explicit "Back" buttons, `navigate(-1)`, breadcrumbs absent. |

### H5 — Error prevention

| # | Severity | Finding |
|---|----------|---------|
| 5.1 | **Critical** | **Intake silently hardcodes wrong data**: every arrangement is created with delivery/processing/storage countries = `['GR']` regardless of reality. The system manufactures factually wrong records without the user's knowledge — the opposite of the honest-UNKNOWN philosophy, which demands unknowns be *visible*. A wrong country is far worse than an honest UNKNOWN. |
| 5.2 | High | **The system creates its own data-quality gaps**: supplier intake has no identifier field (hardcodes `identifierType: UNKNOWN`), then the quality dashboard counts "suppliers without identifier". Evidence intake hardcodes scope to the string "Operator-described evidence scope" and level to ASSERTED, with no path to validate — then explains that unvalidated evidence cannot establish MET. |
| 5.3 | Medium | No cross-field date validation (end before start, notice period exceeding contract duration, expiry before issue). |
| 5.4 | Medium | Arrangement reference auto-generated as `ARR-<timestamp fragment>` — meaningless, unmemorable, and not user-correctable (because nothing is editable). |

### H6 — Recognition rather than recall

| # | Severity | Finding |
|---|----------|---------|
| 6.1 | Medium | Filter dropdowns use raw enums, forcing users to recall vocabulary rather than recognize plain-language options. |
| 6.2 | Medium | Blocked transition reasons hidden in `title` tooltips (duplicated below the buttons — the duplication is the symptom of the tooltip being inadequate). |
| 6.3 | Low | No contextual help in forms — what is "substitutability"? what counts as validation? The Help page exists but nothing connects tasks to it. |

### H7 — Flexibility and efficiency of use

| # | Severity | Finding |
|---|----------|---------|
| 7.1 | **Critical** | **The assessment-answering workflow is unusable at scale.** For each of 50–200 controls: scroll table → click row → scroll down to form → select answer from dropdown → select evidence from a dropdown containing *all evidence in the workspace* → type explanation → submit → scroll back up → find next row. No next-unanswered navigation, no keyboard flow, no inline answering, no save-and-advance, no per-domain progress. This is the single most time-consuming workflow in the app and the most hostile. |
| 7.2 | High | Evidence picker in the response form is unfiltered — every evidence record in the workspace regardless of arrangement, sorted arbitrarily. |
| 7.3 | Medium | Only one evidence item can be linked per response though the model supports many. |
| 7.4 | Low | No bulk operations anywhere (reassign owner, extend deadlines, validate multiple evidence). |

### H8 — Aesthetic and minimalist design

| # | Severity | Finding |
|---|----------|---------|
| 8.1 | High | **21 navigation items**, each with a one-line description, organized by *database table* rather than by user goal. New users face a wall of jargon nav before they have any mental model. Carbon/GOV.UK both converge on 5–8 top-level destinations. |
| 8.2 | Medium | Permanent chrome noise: the "SYNTHETIC DEMONSTRATION / LOCAL PRIVATE MODE" banner and "Provisional theme — brand verification pending" footer consume attention on every screen forever. Mode disclosure belongs in onboarding and Settings, not as a permanent banner. |
| 8.3 | Medium | Arrangement detail: 9 lowercase tabs, some nearly empty ("exit" is one line), some overloaded. The assessment tab shows a dense template preview *above* the action it previews. |
| 8.4 | Medium | Dashboard ordering not priority-driven (Few): KPI cards, then charts, then the radar — the actionable exceptions (overdue deadlines, tasks) sit below the descriptive statistics. KpiTrendCard is orphaned at the bottom outside the grid. |

### H9 — Help users recognize, diagnose and recover from errors

| # | Severity | Finding |
|---|----------|---------|
| 9.1 | Medium | Errors render as raw service-layer exception text with no recovery guidance. Blockers list what is wrong but never link to where it is fixed (and per F0, often there is no "where" at all). |

### H10 — Help and documentation

Positive: a real Help page exists, and honest-limitations documentation is
exemplary. Missing is the connective tissue — inline guidance at the point of
need.

---

## What the reference standards say this app should look like

**GOV.UK Design System** — the closest philosophical match. Its *task list
pattern* (a checklist of sections with status tags: not started / in progress /
completed) is precisely what arrangement onboarding should be, replacing the raw
stage machine as the user's mental model. Its form guidance (one thing per page
for complex flows, plain-language labels, error messages that say how to fix the
problem) applies verbatim to intake and assessment answering.

**IBM Carbon** — the data-density reference: dense sortable tables with inline
actions, overflow menus, bulk selection, filterable headers. Applies to the
assessment table, evidence register and supplier directory.

**Stephen Few** — dashboard as exception monitor: the first screen should answer
"what needs my attention and why", ranked by urgency; descriptive statistics are
secondary. UNKNOWN counts as first-class exceptions, which the app already
philosophically embraces — the layout just doesn't deliver it.

---

## Workflow redesign proposal

### New information architecture (21 nav items → 6)

1. **Home** — merged attention queue: overdue items, deadlines, blocked gates,
   data-quality gaps ranked by consequence. Replaces Dashboard as landing.
2. **Arrangements** — the inventory plus the arrangement workspace.
3. **Suppliers** — directory incl. dependencies/concentration and signals
   (absorbs Dependencies).
4. **Work** — assessments in progress, findings, decisions, incidents (the doing).
5. **Assurance** — evidence register, monitoring, exit readiness, audit.
6. **Governance** — regulatory scope, policies, reports, settings.

### The arrangement workspace as a task list (the core redesign)

Replace "stages + permitted transition buttons" with a GOV.UK-style task list
per arrangement: **Intake → Classification → Due diligence → Risk assessment →
Approval → Contracting → Active monitoring → (eventually) Exit**. Each section
shows status (done / in progress / blocked + *why*, in plain language, linked to
the fix) and expands to its content. The lifecycle engine underneath is
unchanged — but the user sees a checklist, not a state machine. Stage transitions
become the *consequence* of completing sections, not buttons you press and get
rejected by.

### Guided intake wizard

One thing per page: who (entity, supplier — create inline if missing) → what
(service kind, function) → access and data (the inherent-risk facts, with plain-
language explanations and honest UNKNOWN as an explicit choice, never a silent
default) → review screen showing the computed tier *and why* → create. Countries
are asked, never assumed.

### Edit-in-place with real rationales

Every record becomes editable inline or via edit screens. Every significant
mutation *prompts* for the rationale in the user's own words (with the prompt
explaining why it matters), ending fabricated boilerplate in the audit chain.

### Assessment answering redesigned

Carbon-style dense table, inline answer controls in the row, evidence picker
filtered to the arrangement with inline "add evidence", save-and-advance
keyboard flow, per-domain progress bars, "next unanswered" navigation. Target:
answering 100 controls measured in minutes per domain sitting, not hours.

### Copy rewrite

A label-mapping layer: enums stay in the domain, but all user-facing copy passes
through plain-language renderers (`DUE_DILIGENCE` → "Due diligence",
`CRITICAL_IMPORTANT` → "Critical or important", owner IDs → display names
everywhere). Methodology statements move to Help; UI copy says what things are
and what to do next.

## Implementation phasing (suggested)

- **Phase 1 — unblock data entry**: `updateArrangement`/supplier/function/evidence
  edit services + edit UI, guided intake wizard, real rationale prompts, remove
  hardcoded countries/scope. *(The highest-value phase: without it every other
  feature starves.)*
- **Phase 2 — assessment workflow**: inline answering, filtered evidence picker,
  progress and save-and-advance.
- **Phase 3 — task-list arrangement workspace** + navigation consolidation.
- **Phase 4 — Home attention queue** (Few), copy rewrite, chrome cleanup.


---

## Implementation progress log

### Phase 1 (in progress)

Done:
- `src/application/records.ts` — update services for arrangements, suppliers,
  functions, evidence + evidence validation as a governed act. All require an
  operator-supplied rationale of substance (min 10 chars, verbatim in audit
  chain); cross-field date validation included; stage/identity fields protected.
- `src/components/ArrangementFactsEditor.tsx` — full facts editor on the
  arrangement detail overview tab: all inherent-risk inputs editable with
  plain-language labels and UNKNOWN as explicit honest choice.
- Removed the silent `['GR']` country hardcoding at arrangement creation -
  drafts now start with honestly-empty country facts, corrected in the editor.
- Owner display on arrangement detail now resolves to actor display names.

Remaining in Phase 1 (next session):
- ~~Replace fabricated constant rationales~~ DONE: RationalePrompt component
  wired into MyWork complete/cancel, Assessment review + NA approval, and
  arrangement lifecycle transitions. Audit chain now carries operator words.
- Supplier edit UI (identifier — closes the manufactured data-quality gap) —
  service exists in records.ts, UI missing.
- Evidence edit + validate UI — services exist, UI missing.
- Guided intake wizard (one-thing-per-page, tier reveal).


### Phase 2 (complete, verified)
- Progress model (x-of-y + clickable per-domain badges filtering the table),
  auto-advance to next unanswered after save, jump-to-next-unanswered button.
- Evidence picker: optgroup arrangement-linked-first, alphabetical, expiry shown.
- Verification: serial e2e green (workers: 1 pinned - parallel flakes on UNC share).

### Phase 3 (in progress)
Done:
- Plain-language label layer (src/components/labels.ts) - applied to arrangement
  workspace: timeline stages, transition verbs, blocker text.
- ArrangementTaskList on overview tab: GOV.UK-pattern readiness checklist,
  rows link to the tab where work happens.
- Deep-linkable arrangement tabs (?tab=...) - refresh keeps position.
- Navigation grouped into 6 goal sections (Home/Arrangements/Suppliers/Work/
  Assurance/Governance), description microcopy removed.

Remaining in Phase 3:
- Merge near-empty tabs: 'exit' tab content should fold into another tab and
  the tasklist 'exit' row link updated accordingly.
- Optional refinement: collapsible nav groups.
- Full serial e2e verification round, then Phase 4 (Home attention queue,
  copy-layer spread to all screens, chrome cleanup).


### Post-program hardening (items 6-8 + docs, complete)
- Item 6: end-to-end sync encryption (src/sync/crypto.ts, AES-GCM-256/PBKDF2),
  passphrase UI in SyncPanel, 4 unit tests. KNOWN_LIMITATIONS updated.
- Item 7: inline-in-row assessment answering with needs-explanation honesty
  guard; collapsible nav groups (controlled, default-open, e2e-verified).
- Item 8: RiskConfigEditor in policy flow - draft-editable, approval-frozen,
  rationale-required; validation (tier1>tier2, non-zero weights).
- Item 5: push conflict detection (newer server copy warns before overwrite).
- Documentation sweep: README, DEPLOYMENT, IMPLEMENTATION_MANIFEST,
  KNOWN_LIMITATIONS reconciled with implementation reality.
