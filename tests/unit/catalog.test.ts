import { describe, expect, it } from 'vitest';
import { CONTROL_CATALOG, validateCatalog } from '@/regulatory/controlCatalog';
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
});
