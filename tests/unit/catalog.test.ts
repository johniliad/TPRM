import { describe, expect, it } from 'vitest';
import { CONTROL_CATALOG, MECHANISM_COVERAGE, validateCatalog } from '@/regulatory/controlCatalog';
import { SOURCE_CATALOG } from '@/regulatory/sources';

describe('regulatory catalog', () => {
  it('contains unique controls and all declared sources', () => {
    expect(validateCatalog(CONTROL_CATALOG, SOURCE_CATALOG)).toEqual([]);
    expect(new Set(CONTROL_CATALOG.map((control) => control.code)).size).toBe(CONTROL_CATALOG.length);
    expect(new Set(SOURCE_CATALOG.map((source) => source.code)).size).toBe(15);
  });

  it('requires source locators and official URLs for source-derived controls', () => {
    for (const control of CONTROL_CATALOG) {
      expect(control.sourceCodes.length).toBeGreaterThan(0);
      expect(control.locators.length).toBeGreaterThan(0);
    }
    for (const source of SOURCE_CATALOG) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.reviewStatus).toBe('REVIEW_REQUIRED');
    }
  });

  it('keeps pending Greek and EBA packages unverified and non-mandatory', () => {
    const pending = CONTROL_CATALOG.filter((control) => ['GR_NIS2', 'EBA_NON_ICT'].includes(control.framework));
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((control) => !control.mandatory && control.version.includes('PENDING') || control.version.includes('DISABLED'))).toBe(true);
  });

  it('never duplicates a requirement locator within one control', () => {
    for (const control of CONTROL_CATALOG) {
      expect(new Set(control.locators).size, `${control.code} duplicates a locator`).toBe(control.locators.length);
    }
  });

  it('gates the N06 supply-chain-policy group to NIS2_2690 scope as non-mandatory pending verification', () => {
    const scp = CONTROL_CATALOG.filter((control) => control.code.startsWith('SCP-'));
    expect(scp.length).toBeGreaterThan(0);
    for (const control of scp) {
      expect(control.framework).toBe('NIS2_2690');
      expect(control.mandatory).toBe(false);
      expect(control.version).toBe('PENDING-LEGAL-VERIFICATION');
      expect(control.locators).toEqual(['N06']);
      expect(control.sourceCodes).toEqual(['S06']);
      expect(control.weight).toBe(1);
    }
  });

  it('annotates N04 as mechanism coverage via signals, not control questions', () => {
    expect(CONTROL_CATALOG.some((control) => control.locators.includes('N04'))).toBe(false);
    const annotation = MECHANISM_COVERAGE.find((item) => item.locator === 'N04');
    expect(annotation).toBeDefined();
    expect(annotation?.mechanism).toBe('signals');
    expect(annotation?.sourceCodes).toContain('S05');
  });
});
