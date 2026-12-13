import { expect, test } from '@playwright/test';

// Layout invariants: no horizontal overflow at desktop, tablet and mobile
// widths. Branding is now final (iliadis.net attribution footer); the
// provisional-theme placeholder was removed in the branding pass.
const WIDTHS = [1440, 768, 390] as const;

test.describe('visual layout', () => {
  test('renders without horizontal overflow and shows the attribution footer', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();
    await expect(page.getByText(/Built by Dr. John ILIADIS/)).toBeVisible();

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
