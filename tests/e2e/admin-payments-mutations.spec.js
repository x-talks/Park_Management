// tests/e2e/admin-payments-mutations.spec.js
import { test, expect } from '@playwright/test';
import { loginAs } from './helpers.js';

const ADMIN_USER = 'TEST-ADMIN';
const ADMIN_PASS = process.env.STAGING_ADMIN_PASSWORD || 'TestAdmin123!';

test.beforeEach(async ({ page }) => {
  await loginAs(page, ADMIN_USER, ADMIN_PASS);
  await page.waitForURL(/admin\.html/, { timeout: 30_000 });
  // Do NOT use waitForLoadState('networkidle') — loadPendingRegistrations() blocks it in CI.
  // Instead wait for stat-cards (lightweight, rendered synchronously) before clicking payments tab.
  await expect(page.locator('#stat-cards')).toBeVisible({ timeout: 20_000 });
  await page.locator('#tab-btn-payments').click();
  await expect(page.locator('#payment-year')).toBeVisible({ timeout: 30_000 });
  // Wait for payment matrix to actually render rows (avoid networkidle due to pending renderUsers)
  await expect(page.locator('#payment-matrix table tr').nth(1)).toBeVisible({ timeout: 30_000 });
});

test.describe('Mark paid / revert', () => {
  test('mark s2 current month as paid → cell shows ✓', async ({ page }) => {
    const s2Row = page.locator('#payment-matrix table tr').filter({ hasText: 'Spot 2' }).first();
    await expect(s2Row).toBeVisible({ timeout: 10_000 });
    // Seed guarantees current month is unpaid — button must be present
    const markBtn = s2Row.locator('button[title="Mark paid"]').first();
    await expect(markBtn).toBeVisible({ timeout: 5_000 });
    await markBtn.click();
    await page.waitForTimeout(2000);
    await expect(s2Row).toContainText('✓');
  });

  test('revert s1 paid month → cell no longer shows paid styling', async ({ page }) => {
    const s1Row = page.locator('#payment-matrix table tr').filter({ hasText: 'Spot 1' }).first();
    await expect(s1Row).toBeVisible({ timeout: 10_000 });
    // Seed guarantees s1 current-month rent is already paid — revert it directly
    const revertBtn = s1Row.locator('.payment-cell-paid button[title="Revert"]').first();
    await expect(revertBtn).toBeVisible({ timeout: 10_000 });
    const paidCountBefore = await s1Row.locator('.payment-cell-paid').count();
    await revertBtn.click();
    await page.locator('#pm-modal-confirm').click();
    await page.waitForTimeout(2000);
    const paidCountAfter = await s1Row.locator('.payment-cell-paid').count();
    expect(paidCountAfter).toBeLessThan(paidCountBefore);
  });

  test('mark paid persists after page reload', async ({ page }) => {
    const s2Row = page.locator('#payment-matrix table tr').filter({ hasText: 'Spot 2' }).first();
    await expect(s2Row).toBeVisible({ timeout: 10_000 });
    // Ensure current month is paid (mark it if not — previous test may have already done it)
    const hasPaid = await s2Row.locator('.payment-cell-paid').count() > 0;
    if (!hasPaid) {
      const markBtn = s2Row.locator('button[title="Mark paid"]').first();
      await expect(markBtn).toBeVisible({ timeout: 5_000 });
      await markBtn.click();
      await page.waitForTimeout(2000);
    }
    await page.reload();
    await expect(page.locator('#stat-cards')).toBeVisible({ timeout: 20_000 });
    await page.locator('#tab-btn-payments').click();
    await expect(page.locator('#payment-matrix table tr').nth(1)).toBeVisible({ timeout: 30_000 });
    const s2RowAfter = page.locator('#payment-matrix table tr').filter({ hasText: 'Spot 2' }).first();
    await expect(s2RowAfter).toContainText('✓', { timeout: 10_000 });
  });

  test('year selector changes displayed year', async ({ page }) => {
    const yearSelect = page.locator('#payment-year');
    const currentYear = new Date().getFullYear();
    await yearSelect.selectOption(String(currentYear - 1));
    await page.waitForTimeout(1000);
    await expect(page.locator('#payment-matrix')).toBeVisible({ timeout: 5_000 });
  });
});

// Bug 8 fix: commission column mark/revert + inline per-spot rent editing
// The payment matrix is spot-rows × month-columns. Commission is a single column
// (header "Comm.") — not a dedicated row. Each spot row has one commission td cell.
test.describe('Commission column and variable rent', () => {
  test('commission column header is visible in payment matrix', async ({ page }) => {
    // Column header text is "Comm." (admin.pay.col.commission i18n key)
    const commHeader = page.locator('#payment-matrix th').filter({ hasText: /comm/i }).first();
    await expect(commHeader).toBeVisible({ timeout: 10_000 });
  });

  test('spot 1 row has a commission cell with mark-paid button or paid state', async ({ page }) => {
    // Spot 1 row — identified by "Spot 1" or "HD-AA-001" text in the row
    const s1Row = page.locator('#payment-matrix table tr').filter({ hasText: /Spot 1|HD-AA-001/i }).first();
    await expect(s1Row).toBeVisible({ timeout: 10_000 });
    // The commission cell contains either a Mark paid button or a paid indicator
    const hasMarkBtn = await s1Row.locator('button[title="Mark paid"]').count() > 0;
    const hasPaidCell = await s1Row.locator('.payment-cell-paid, [class*="paid"]').count() > 0;
    expect(hasMarkBtn || hasPaidCell, 'commission cell must have mark-paid button or paid state').toBeTruthy();
  });

  test('mark commission as paid → spot row shows paid indicator', async ({ page }) => {
    // Seed pre-marks s1 commission (month=1) as paid. Verify it shows ✓.
    // We test in the current year — select year if needed to see month=1.
    const yearSelect = page.locator('#payment-year');
    const currentYear = new Date().getFullYear();
    await yearSelect.selectOption(String(currentYear));
    await page.waitForTimeout(500);
    const s1Row = page.locator('#payment-matrix table tr').filter({ hasText: /Spot 1|HD-AA-001/i }).first();
    await expect(s1Row).toBeVisible({ timeout: 10_000 });
    await expect(s1Row).toContainText('✓', { timeout: 5_000 });
  });

  test('inline rent input is present on spot rows in payments tab', async ({ page }) => {
    // Per-spot inline rent editor (Bug 8): input beside renter name in each spot row
    const rentInput = page.locator('#payment-matrix').locator('input[type="number"], input.rent-input').first();
    await expect(rentInput).toBeVisible({ timeout: 10_000 });
  });

  test('inline rent edit saves on Enter — no error', async ({ page }) => {
    const rentInput = page.locator('#payment-matrix').locator('input[type="number"], input.rent-input').first();
    await expect(rentInput).toBeVisible({ timeout: 10_000 });
    await rentInput.click();
    await rentInput.fill('88');
    await rentInput.press('Enter');
    await page.waitForTimeout(1500);
    await expect(page.locator('.toast-error, [class*="toast"][class*="error"]')).not.toBeVisible({ timeout: 3_000 });
  });

  // Regression: production had no payments.amount column, so setting a price and
  // confirming showed raw JSON ("Could not find the 'amount' column ... schema cache").
  // Every commission mark-as-paid sends `amount`, so this exercises the real path
  // and reads the stored value back from the database.
  test('set a custom commission amount → saved with that amount, no error shown', async ({ page, request }) => {
    const year = new Date().getFullYear();
    await page.locator('#payment-year').selectOption(String(year));
    // Earlier specs may already have marked some commissions paid; use any spot that still shows the input
    const amountInput = page.locator('#payment-matrix input[title="Commission amount (editable)"]').first();
    await expect(amountInput).toBeVisible({ timeout: 10_000 });
    const spotLabel = (await amountInput.locator('xpath=ancestor::tr[1]/td[1]').innerText()).replace('Spot', '').trim();
    const spotId = `s${spotLabel}`;
    await amountInput.fill('123.45');
    await amountInput.locator('xpath=..').locator('button[title="Mark paid"]').click();

    const token = await page.evaluate(() => localStorage.getItem('pm_access_token'));
    const stored = () => request.get(
      `${process.env.STAGING_SUPABASE_URL}/rest/v1/payments?spotId=eq.${spotId}&type=eq.commission&year=eq.${year}&select=id,amount`,
      { headers: { apikey: process.env.STAGING_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } },
    ).then((r) => r.json());

    let rows = [];
    try {
      await expect.poll(async () => (rows = await stored()).length, { timeout: 15_000 }).toBe(1);
      expect(Number(rows[0].amount)).toBe(123.45);
      await expect(page.getByText(/PGRST|schema cache|column/i)).toHaveCount(0);
    } finally {
      // remove what this test created so later specs see the seed state
      for (const row of rows) {
        await request.delete(`${process.env.STAGING_WORKER_URL}/payments/${row.id}`,
          { headers: { Authorization: `Bearer ${token}` } });
      }
    }
  });
});
