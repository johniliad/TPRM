# Regulatory Source Validation

Gate D status: **OPEN — no source has completed legal verification.** Every catalogued source is `REVIEW_REQUIRED`; no compliance statement is made anywhere in the application. Generated for `TPRM_WEB_APPLICATION_BUILD_SPEC_v1.0.md` §13 Gate D.

Verification legend: UNVERIFIED = declared from spec/catalog, official text not yet reviewed; PARTIAL = text located but clause mapping unchecked; VERIFIED = reviewer confirmed version + locator (none at this time).

| Source | Instrument / page | Version in catalog | Locators used | Applicability handling | Verification | Reviewer | Unresolved gaps |
|---|---|---|---|---|---|---|---|
| S01 | DORA Regulation (EU) 2022/2554 — eur-lex.europa.eu/eli/reg/2022/2554/oj | 2022/2554 | Articles 5, 28–30 | DORA framework scope decision; controls GOV/INV/CLS/DD/CTR/CTR-C/MON/EXIT/REG | UNVERIFIED | Unassigned | Consolidated text with corrigenda; article-to-control mapping unchecked |
| S02 | Delegated Regulation (EU) 2024/1773 | 2024/1773 | Articles 3–10 | Feeds GOV/DD/MON/EXIT groups | UNVERIFIED | Unassigned | Exact critical-contract clause list unconfirmed |
| S03 | Implementing Regulation (EU) 2024/2956 | 2024/2956 | Annexes I–IV | Register-of-information scope; RoI export P1 blocked on this | UNVERIFIED | Unassigned | Template versions, field rules and official packaging not obtained |
| S04 | Delegated Regulation (EU) 2025/532 | 2025/532 | Articles 3–6 | SUB group (ictOnly) | UNVERIFIED | Unassigned | Subcontracting clause thresholds unconfirmed |
| S05 | NIS2 Directive (EU) 2022/2555 | 2022/2555 | Articles 4, 20, 21, 22, 23 | NIS2 framework scope decision; SEC/IR groups; incident clocks | UNVERIFIED | Unassigned | DORA sector-specific equivalence under art 4 needs per-scope determination |
| S06 | Implementing Regulation (EU) 2024/2690 | 2024/2690 | Annex §§5.1–5.2 | Separate `NIS2_2690` scope decision — never merged with EU NIS2 | UNVERIFIED | Unassigned | Annex 5 clause text and entity coverage unconfirmed |
| S07 | Greek NCA NIS2 portal — Law 5160/2024 | FEK A 195/27.11.2024 | Law 5160/2024 | `GR_NIS2` scope; controls non-mandatory until review | UNVERIFIED | Unassigned | Applicability thresholds, sector lists, deviation from NIS2 |
| S08 | Greek national cybersecurity framework announcement | KYA 1689/2025, FEK B 2186 | National framework announcement | `GR_NIS2` pack G02 pending | UNVERIFIED | Unassigned | Exact clause extraction and approval outstanding |
| S09 | GDPR Regulation (EU) 2016/679 | 2016/679 | Articles 5, 28, 32, 33, 44–49 | GDPR framework; PRIV/XFER/IR groups; 72h clock | UNVERIFIED | Unassigned | Clause-level processor safeguard mapping unchecked |
| S10 | EBA DORA reporting package | current package unverified | RoI technical package | REG group; P1 RoI gate | UNVERIFIED | Unassigned | Package contents, taxonomy version, validator — none obtained |
| S11 | EBA guidelines on third-party risk management | final 2026 — transition unverified | Non-ICT guidelines | `EBA_NON_ICT` pack DISABLED | UNVERIFIED | Unassigned | Application and transition dates; whether guidelines are final |
| S12 | ENISA NIS2 technical implementation guidance | current guidance unverified | Supply-chain guidance | METH group (voluntary only) | UNVERIFIED | Unassigned | Version currency |
| S13 | NIST SP 800-161r1 upd1 | Revision 1 Update 1 | C-SCRM | SEC/METH groups | UNVERIFIED | Unassigned | Locator mapping to control questions unchecked |
| S14 | NIST SP 1305 — CSF 2.0 supply chain | Final | CSF 2.0 GV.SC | SEC/METH groups | UNVERIFIED | Unassigned | Locator mapping unchecked |
| S15 | DORA incident classification RTS 2024/1772 | 2024/1772 | Incident classification thresholds | `classifyDoraIncident` requires approved pack; none bundled | UNVERIFIED | Unassigned | Threshold values, materiality criteria, reporting templates |

## Policy standing

- Mandatory controls may only cite BINDING instruments; `validateCatalog` rejects mandatory controls sourced solely from GUIDANCE — enforced in `tests/unit/catalog.test.ts`.
- The application never asserts compliance; scope decisions are recorded assertions with reviewer/date and revert to REVIEW_REQUIRED when absent.
- **Blockers to close Gate D:** legal reviewer assignment; consolidated-text verification per source; Greek clause extraction (G01–G02); EBA transition dates (E01); official RoI package + validator acquisition (D16 / S10); incident threshold pack approval (I01 / S15).
