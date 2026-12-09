import type { Source } from '@/domain/types';

export interface SourceSeed {
  code: string;
  title: string;
  url: string;
  version: string;
  locator: string;
  legalStatus: Source['legalStatus'];
  effectiveFrom: string | null;
  reviewStatus: Source['reviewStatus'];
}

export const SOURCE_CATALOG: readonly SourceSeed[] = [
  { code: 'S01', title: 'DORA Regulation (EU) 2022/2554', url: 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj', version: '2022/2554', locator: 'Articles 5, 28–30', legalStatus: 'BINDING', effectiveFrom: '2025-01-17', reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S02', title: 'Delegated Regulation (EU) 2024/1773', url: 'https://eur-lex.europa.eu/eli/reg_del/2024/1773/oj', version: '2024/1773', locator: 'Articles 3–10', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S03', title: 'Implementing Regulation (EU) 2024/2956', url: 'https://eur-lex.europa.eu/eli/reg_impl/2024/2956/oj', version: '2024/2956', locator: 'Annexes I–IV', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S04', title: 'Delegated Regulation (EU) 2025/532', url: 'https://eur-lex.europa.eu/eli/reg_del/2025/532/oj', version: '2025/532', locator: 'Articles 3–6', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S05', title: 'NIS2 Directive (EU) 2022/2555', url: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj', version: '2022/2555', locator: 'Articles 4, 20, 21, 22, 23', legalStatus: 'DIRECTIVE', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S06', title: 'Implementing Regulation (EU) 2024/2690', url: 'https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj', version: '2024/2690', locator: 'Annex §§5.1–5.2', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S07', title: 'Greek NCA NIS2 portal — Law 5160/2024', url: 'https://cyber.gov.gr/odigia-nis2/', version: 'FEK A 195/27.11.2024', locator: 'Law 5160/2024', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S08', title: 'Greek national cybersecurity framework announcement', url: 'https://cyber.gov.gr/thespisi-ethnikoy-plaisioy-apaitiseon-kyvernoasfaleias-gia-vasikes-kai-simantikes-ontotites/', version: 'KYA 1689/2025, FEK B 2186', locator: 'National framework announcement', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S09', title: 'GDPR Regulation (EU) 2016/679', url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj', version: '2016/679', locator: 'Articles 5, 28, 32, 33, 44–49', legalStatus: 'BINDING', effectiveFrom: '2018-05-25', reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S10', title: 'EBA DORA reporting package', url: 'https://www.eba.europa.eu/activities/direct-supervision-and-oversight/digital-operational-resilience-act/preparation-dora-application', version: 'current package unverified', locator: 'Register of information technical package', legalStatus: 'GUIDANCE', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S11', title: 'EBA guidelines on third-party risk management', url: 'https://www.eba.europa.eu/activities/single-rulebook/regulatory-activities/internal-governance/guidelines-third-party-risk-management', version: 'final 2026 — transition unverified', locator: 'Non-ICT third-party risk guidelines', legalStatus: 'GUIDANCE', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S12', title: 'ENISA NIS2 technical implementation guidance', url: 'https://www.enisa.europa.eu/publications/nis2-technical-implementation-guidance', version: 'current guidance unverified', locator: 'Supply-chain security guidance', legalStatus: 'GUIDANCE', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S13', title: 'NIST SP 800-161r1 upd1', url: 'https://csrc.nist.gov/pubs/sp/800/161/r1/upd1/final', version: 'Revision 1 Update 1', locator: 'Cybersecurity supply chain risk management', legalStatus: 'GUIDANCE', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S14', title: 'NIST SP 1305 — CSF 2.0 supply chain', url: 'https://csrc.nist.gov/pubs/sp/1305/final', version: 'Final', locator: 'CSF 2.0 GV.SC', legalStatus: 'GUIDANCE', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
  { code: 'S15', title: 'DORA incident classification RTS 2024/1772', url: 'https://eur-lex.europa.eu/eli/reg_del/2024/1772/oj', version: '2024/1772', locator: 'Incident classification thresholds', legalStatus: 'BINDING', effectiveFrom: null, reviewStatus: 'REVIEW_REQUIRED' },
];
