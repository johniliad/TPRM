import { expect, test } from '@playwright/test';

test.describe('lifecycle demonstration', () => {
  test('launches the synthetic workspace and persists a new supplier across reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Launch synthetic workspace' }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();
    await expect(page.getByText('SYNTHETIC DEMONSTRATION', { exact: true })).toBeVisible();

    await page.locator('#app-nav').getByRole('link', { name: 'Suppliers' }).click();
    await expect(page.getByRole('heading', { name: 'Suppliers' })).toBeVisible();
    await page.getByLabel('Legal name').fill('E2E Traceability Supplier');
    await page.locator('#supplier-country').fill('GR');
    await page.getByRole('button', { name: 'Add supplier' }).click();
    await expect(page.getByRole('cell', { name: /E2E Traceability Supplier/ })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Suppliers' })).toBeVisible();
    await expect(page.getByRole('cell', { name: /E2E Traceability Supplier/ })).toBeVisible();
  });

  test('surfaces seeded lifecycle state across gates, monitoring and exit', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();

    await page.locator('#app-nav').getByRole('link', { name: 'Arrangements' }).click();
    await expect(page.getByRole('heading', { name: 'Arrangements' })).toBeVisible();
    await expect(page.getByText('Critical payment cloud hosting')).toBeVisible();
    await expect(page.getByText('Mixed reporting and operations support')).toBeVisible();

    await page.getByText('Critical payment cloud hosting').click();
    await expect(page).toHaveURL(/\/app\/arrangements\//);
    await expect(page.getByRole('heading', { name: 'Critical payment cloud hosting' })).toBeVisible();
    await page.locator('#app-nav').getByRole('link', { name: 'Arrangements' }).click();

    for (const [href, heading] of [
      ['/app/decisions', 'Decisions'],
      ['/app/contracts', 'Contracts'],
      ['/app/evidence', 'Evidence'],
      ['/app/dependencies', 'Dependencies'],
      ['/app/monitoring', 'Monitoring'],
      ['/app/findings', 'Findings'],
      ['/app/incidents', 'Incidents'],
      ['/app/exit', 'Exit plans'],
      ['/app/audit', 'Audit'],
    ] as const) {
      await page.locator(`#app-nav a[href="${href}"]`).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }

    await page.locator('#app-nav a[href="/app/exit"]').click();
    await expect(page.getByText('Legacy hosting exit')).toBeVisible();
  });
});
