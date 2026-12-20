// tests/e2e/admin-payments.spec.js
import { test, expect } from '@playwright/test';
import { loginAs } from './helpers.js';

const ADMIN_USER = 'TEST-ADMIN';
const ADMIN_PASS = process.env.STAGING_ADMIN_PASSWORD || 'TestAdmin123!';

test.beforeEach(async ({ page }) => {
  await loginAs(page, ADMIN_USER, ADMIN_PASS);
  await page.waitForURL(/admin\.html/, { timeout: 30_000 });
  // Do NOT use waitForLoadState('networkidle') — loadPendingRegistrations() blocks it in CI.
  await expect(page.locator('#stat-cards')).toBeVisible({ timeout: 20_000 });
  // Click payments tab: id=tab-btn-payments
  await page.locator('#tab-btn-payments').click();
  await expect(page.locator('#payment-year')).toBeVisible({ timeout: 30_000 });
});

test.describe('Payments table', () => {
  test('3 rows — one per assigned spot (s1, s2, s6)', async ({ page }) => {
    // Payments rendered in #payment-matrix — at least 3 occupied spots: s1, s2, s6
    // (a pending reg approval in admin-mutations may add a 4th spot)
    const rows = page.locator('#payment-matrix table tr');
    await expect(rows.nth(1)).toBeVisible({ timeout: 10_000 });
    const count = await rows.count();
    expect(count).toBeGreaterThanOrEqual(4); // 1 header + at least 3 data rows
    // Verify the 3 seeded spots are present (use exact cell text to avoid "Spot 1" matching "Spot 10")
    await expect(page.locator('#payment-matrix td').filter({ hasText: /^Spot 1$/ })).toHaveCount(1);
    await expect(page.locator('#payment-matrix td').filter({ hasText: /^Spot 2$/ })).toHaveCount(1);
    await expect(page.locator('#payment-matrix td').filter({ hasText: /^Spot 6$/ })).toHaveCount(1);
  });

  test('s1 row has a paid indicator (✓)', async ({ page }) => {
    const s1Row = page.locator('#payment-matrix table tr').filter({ hasText: 'Spot 1' }).first();
    await expect(s1Row).toContainText('✓');
  });

  test('renter cell shows name, last name and license plate', async ({ page }) => {
    // Seeded renters: s1 = Alice Renter (HD-AA-001), s2 = Bob Renter (HD-BB-002)
    const s1Row = page.locator('#payment-matrix table tr').filter({ has: page.locator('td', { hasText: /^Spot 1$/ }) });
    await expect(s1Row.locator('td').nth(1)).toContainText('Alice Renter · HD-AA-001');
    const s2Row = page.locator('#payment-matrix table tr').filter({ has: page.locator('td', { hasText: /^Spot 2$/ }) });
    await expect(s2Row.locator('td').nth(1)).toContainText('Bob Renter · HD-BB-002');
  });

  test('year selector is visible', async ({ page }) => {
    // Year selector id=payment-year
    await expect(page.locator('#payment-year')).toBeVisible({ timeout: 5_000 });
  });
});

test.describe('CSV export', () => {
  test('CSV export triggers a file download', async ({ page }) => {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10_000 }),
      page.locator('#csv-export-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.csv$/i);
  });
});
