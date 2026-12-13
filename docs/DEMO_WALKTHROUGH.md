# Demo Walkthrough — Synthetic TPRM Lifecycle

This walkthrough uses only the built-in synthetic fixture (`src/demo/seed.ts`). Every record is fictional; nothing here is client data, a compliance certification, or legal advice. Steps map to the seeded scenario; the app blocks shortcut paths on purpose — do not bypass gates to finish the demo.

## Scenario

**Example Financial Services** (synthetic parent entity, with subsidiary **Example Payments Subsidiary**) consumes services from five fictional suppliers, two of which share the same parent group and one shared hosting subcontractor. The showcase arrangement is **ARR-001 "Critical payment cloud hosting"** with **Example Cloud A**, supporting the critical **Payments processing** function (RTO 4h / impact tolerance 4h).

## 1. Launch and orientation

1. Open `/` and choose **Launch synthetic workspace**.
2. The banner marks the workspace **SYNTHETIC DEMONSTRATION**; the header's actor selector simulates local roles (Demo Administrator, Business Owner, Risk/Security/Legal Reviewer, Approver, Auditor). These are simulated identities, not real access control.
3. The **Dashboard** opens with the **Needs attention** exception queue — overdue items first, then urgent deadlines, then data-quality gaps, each linking to where it is resolved. Portfolio KPIs, the inherent/residual risk matrices and concentration sit below the queue — note the shared-supplier exposure.

## 2. Inventory and classification

1. **Suppliers** — the directory lists Example Cloud A, Identity B, MSP C, Payroll D and Shared Hosting E (with group parent). Add a supplier to see directory persistence.
2. **Functions** — Payments (critical), Identity (critical), HR (other) and an explicitly **unknown** subsidiary function; unknown criticality is deliberately visible, not hidden.
3. **Arrangements** — eight records across stages: ACTIVE (ARR-001..004, 008), CLASSIFY (ARR-005 mixed reporting with the unknown function), DRAFT (ARR-006 rejected proposal), EXITING (ARR-007 legacy hosting).

## 3. Applicability and regulatory scope

- **Regulatory** shows the source register (S01–S15), all marked review-pending, and the scope decision matrix per framework (DORA, NIS2, NIS2_2690, GR_NIS2, GDPR, EBA_NON_ICT, NIST, INTERNAL). Greek (G01–G02) and EBA (E01) packs are present but flagged not legally verified — they never drive mandatory gates.

## 4. Assessment and the evidence gate

1. Open the assessment on ARR-001: control responses are scored against effective evidence level.
2. Seeded evidence includes a **current validated** report, an **expired** report (counts as NONE), and a **supplier-asserted** item (never validates a control alone). Missing mandatory evidence keeps `proposeDecision` blockers non-empty — the conditional approval attempt in the fixture was rejected for exactly this reason.
3. A response marked NOT APPLICABLE without reviewer approval stays UNKNOWN.

## 5. Risk and decision

1. **Risks** shows the high-residual scenario on the critical arrangement plus an unknown-scored scenario; residual risk is never auto-derived from questionnaire progress.
2. **Decisions** shows the fixture's attempted conditional decision, the real decision record bound to a material snapshot, and the queue. Above-appetite residual risk and non-waivable blockers cannot be approved — the UI surfaces the same blockers the service enforces.

## 6. Contractual safeguards

- **Contracts** lists clause-by-clause review (CTR/CTR-C), the seeded **contractual gap** on the exiting arrangement, and sign-off state. Signed contracts are immutable; a superseding version is required to change them.

## 7. Dependencies and concentration

- **Dependencies** renders the direct chain and the shared subcontractor Example Shared Hosting E underpinning two arrangements; concentration counts unique affected functions, and unknown chain links are gaps — not proof of low concentration.

## 8. Monitoring operation

1. **Monitoring** → **Refresh work items** runs deterministic task derivation: the breached SLA measurement, the overdue finding, the upcoming renewal (ARR-001, ~45 days), the pending subcontracting material change and the pending incident all produce open tasks. Refresh is manual — a closed browser does not monitor.
2. Recording a measurement or completing a review updates the same queue; nothing resolves silently.

## 9. Incidents

- **Incidents** shows the pending-classification incident with separate supplier-notice and entity-awareness clocks (NIS2 24/72h, GDPR 72h). Reportability requires a human to confirm it — no automatic filing ever occurs.

## 10. Findings and remediation

- **Findings** shows the overdue remediation with owner and due date. Submitting remediation requires evidence; verification is a separate reviewer act. Accepted risk ≠ verified closure.

## 11. Exit readiness

- **Exit plans** shows ARR-007 "Legacy hosting exit" (tested) alongside an untested plan. Readiness aggregates alternative availability, data return/deletion terms and tolerance gaps; a FAILED test stays a gap.

## 12. Audit and export

1. **Audit** shows the append-only event chain and runs `verifyAuditChain` — tamper-evident, not tamper-proof.
2. **Reports** builds the executive report (JSON/CSV/print) with methodology version, limitations and source references — explicitly synthetic.
3. **Settings** exports a checksummed JSON backup and imports it only after typing the `REPLACE <workspaceId>` confirmation; invalid files are rejected without partial writes.

## What this demo does not show

Real supplier data, legal verification of source texts, validated xBRL RoI packaging, background monitoring, or authenticated multi-user control. Cloud sync, evidence file storage and digest APIs involve network transmission to the operator's own server when configured — never to third parties. See `KNOWN_LIMITATIONS.md`.
