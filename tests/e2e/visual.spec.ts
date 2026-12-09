import { expect, test } from '@playwright/test';

// Brand capture (ThreatPulse reference) was inaccessible during the build, so
// the theme is PROVISIONAL. The brand gate stays BLOCKED until approved tokens
// land; this spec records layout invariants and marks the gate state instead of
// asserting an unverified visual match.
const WIDTHS = [1440, 768, 390] as const;

test.describe('visual layout', () => {
  test('renders without horizontal overflow and flags provisional branding', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();
    await expect(page.getByText(/Provisional theme/)).toBeVisible();

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/app');
      await page.locator('h1').first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/visual/dashboard-${width}.png`, fullPage: true });
    }
  });
});
