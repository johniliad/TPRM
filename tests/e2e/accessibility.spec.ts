import { expect, test } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

const ROUTES = ['/app', '/app/suppliers', '/app/arrangements', '/app/monitoring', '/app/my-work', '/app/import', '/app/help'] as const;

test.describe('accessibility', () => {
  test('primary routes have no serious axe violations at desktop and mobile widths', async ({ page }) => {
    test.setTimeout(180_000);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ROUTES) {
        await page.goto(route);
        await page.locator('h1').first().waitFor();
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        const serious = results.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious');
        expect(serious, `${route} @ ${width}px`).toEqual([]);
      }
    }
  });

  test('supports keyboard-only navigation with skip link and labelled controls', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(page.locator('.skip-link')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    await page.locator('#app-nav').getByRole('link', { name: 'Suppliers' }).click();
    await expect(page.getByLabel('Legal name')).toBeVisible();
    await expect(page.getByLabel('Search')).toBeVisible();
    await page.getByLabel('Legal name').focus();
    await page.keyboard.type('Keyboard Supplier');
    await page.keyboard.press('Tab');
    await expect(page.locator('#supplier-country')).toBeFocused();
  });
});
