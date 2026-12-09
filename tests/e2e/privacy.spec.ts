import { expect, test } from '@playwright/test';

test.describe('privacy and local-only operation', () => {
  test('makes no third-party network requests while using the workspace', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if ((url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
        external.push(request.url());
      }
    });
    await page.goto('/');
    await page.getByRole('link', { name: 'Launch synthetic workspace' }).click();
    await expect(page.getByRole('heading', { name: 'Executive dashboard' })).toBeVisible();
    for (const href of ['/app/suppliers', '/app/monitoring', '/app/reports', '/app/help']) {
      await page.locator(`#app-nav a[href="${href}"]`).click();
    }
    expect(external).toEqual([]);
  });

  test('shows the synthetic banner and stores records scoped to the active workspace', async ({ page }) => {
    await page.goto('/app');
    await expect(page.getByText('SYNTHETIC DEMONSTRATION', { exact: true })).toBeVisible();
    await expect(page.getByText(/Browser storage is not encrypted/)).toBeVisible();

    const scoped = await page.evaluate(async () => {
      const request = indexedDB.open('iliadis-tprm-v1');
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const readAll = (name: string) => new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const tx = database.transaction(name);
        const getAll = tx.objectStore(name).getAll();
        getAll.onsuccess = () => resolve(getAll.result as Record<string, unknown>[]);
        getAll.onerror = () => reject(getAll.error);
      });
      const [workspaces, suppliers, arrangements] = await Promise.all([readAll('workspaces'), readAll('suppliers'), readAll('arrangements')]);
      const ids = new Set(workspaces.map((workspace) => workspace.id));
      return [...suppliers, ...arrangements].every((record) => ids.has(record.workspaceId));
    });
    expect(scoped).toBe(true);
  });

  test('rejects an invalid backup import and requires typed confirmation for replace', async ({ page }) => {
    await page.goto('/app/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(page.locator('#replace-confirmation')).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('this is not a backup envelope'),
    });
    await expect(page.locator('.danger-notice')).toBeVisible();
    await expect(page.locator('input[type="file"]')).toBeAttached();
  });
});
