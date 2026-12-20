// tests/e2e/admin-form-refresh.spec.js
// The admin page refreshes its data every 30 s and whenever the browser tab regains
// focus. That used to rebuild the free-spot dropdowns and wipe the admin's selection:
// the invite form lost its required spot (the browser then silently blocked the submit)
// and the direct-create form fell back to "— optional —". Nothing is submitted here,
// so this spec does not change any data.
import { test, expect } from '@playwright/test';
import { loginAs } from './helpers.js';

const ADMIN_USER = 'TEST-ADMIN';
const ADMIN_PASS = process.env.STAGING_ADMIN_PASSWORD || 'TestAdmin123!';

test('picked spots survive the background refresh while a create form is half filled', async ({ page }) => {
  await loginAs(page, ADMIN_USER, ADMIN_PASS);
  await page.waitForURL(/admin\.html/, { timeout: 30_000 });
  await expect(page.locator('#stat-cards')).toBeVisible({ timeout: 20_000 });
  await page.locator('#tab-btn-create').click();
  await expect(page.locator('#cu-spot')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#cu-spot option')).not.toHaveCount(1, { timeout: 15_000 }); // free spots loaded

  await page.locator('#cu-spot').selectOption({ index: 1 });
  await page.locator('#dc-spot').selectOption({ index: 1 });
  const invitePick = await page.locator('#cu-spot').inputValue();
  const directPick = await page.locator('#dc-spot').inputValue();
  expect(invitePick).not.toBe('');
  expect(directPick).not.toBe('');

  // Run the same refresh the page triggers on focus, and wait until the dropdown was really rebuilt
  await page.evaluate(() => {
    window.__rebuilt = false;
    new MutationObserver(() => { window.__rebuilt = true; })
      .observe(document.getElementById('cu-spot'), { childList: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => window.__rebuilt === true, null, { timeout: 15_000 });

  await expect(page.locator('#cu-spot')).toHaveValue(invitePick);
  await expect(page.locator('#dc-spot')).toHaveValue(directPick);
});
