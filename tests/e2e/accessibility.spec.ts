import { expect, test } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

const ROUTES = ['/app', '/app/suppliers', '/app/arrangements', '/app/monitoring', '/app/my-work', '/app/import', '/app/help', '/app/risks'] as const;

function luminance(rgb: string): number {
  const match = rgb.match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!match) return 0;
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(Number(match[1])) + 0.7152 * channel(Number(match[2])) + 0.0722 * channel(Number(match[3]));
}

export function contrastRatio(fgRgb: string, bgRgb: string): number {
  const l1 = luminance(fgRgb);
  const l2 = luminance(bgRgb);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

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

  test('risk severity badges meet WCAG AA normal-text contrast in both color schemes', async ({ page }) => {
    // Regression oracle for H14-03C finding F-01: the original tokens (#ef8354 high,
    // #e85d75 critical) measure 2.28-2.93:1 on light surfaces and MUST fail this test.
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/app/risks');
      await page.locator('h1').first().waitFor();
      const measurements = await page.evaluate(() => {
        const effectiveBackground = (el: Element): string => {
          let node: Element | null = el;
          while (node) {
            const bg = getComputedStyle(node).backgroundColor;
            if (bg && !/rgba?\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/.test(bg) && bg !== 'transparent') return bg;
            node = node.parentElement;
          }
          return getComputedStyle(document.body).backgroundColor;
        };
        const badges = [...document.querySelectorAll('.risk-badge')].slice(0, 12);
        return badges.map((badge) => ({
          text: (badge.textContent ?? '').trim(),
          color: getComputedStyle(badge).color,
          background: effectiveBackground(badge),
        }));
      });
      // The fixture must actually render badges on this page, otherwise the oracle is vacuous.
      expect(measurements.length, `${scheme}: no risk badges rendered - oracle would be vacuous`).toBeGreaterThan(0);
      for (const m of measurements) {
        const ratio = contrastRatio(m.color, m.background);
        expect(ratio, `${scheme}: badge "${m.text}" ${m.color} on ${m.background}`).toBeGreaterThanOrEqual(4.5);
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
