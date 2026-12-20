// tests/e2e/slow-notice.spec.js
// A slow server must not look like a failed action: while the login request is pending for
// more than 2 s the page shows a "server is waking up" notice, and removes it afterwards.
// The Worker answer is simulated (delayed 3.5 s), so no real login happens and no data changes.
import { test, expect } from '@playwright/test';

test.describe('Slow server notice', () => {
  test('login shows the notice while waiting and hides it after the answer', async ({ page }) => {
    await page.route('**/auth/login', async (route) => {
      await new Promise((r) => setTimeout(r, 3_500));
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Invalid credentials', code: 'invalid_credentials' }),
      });
    });

    await page.goto('/');
    await page.locator('#username').fill('NOBODY-000');
    await page.locator('#password').fill('not-a-real-password');
    await page.locator('button[type="submit"]').click();

    const notice = page.locator('#pm-slow-notice');
    await expect(notice).toBeVisible({ timeout: 3_000 });
    await expect(notice).toContainText(/waking up|wird gestartet|başlatılıyor/);

    // the (simulated) answer arrives: notice goes away, the readable login error shows
    await expect(notice).toBeHidden({ timeout: 8_000 });
    await expect(page.locator('body')).toContainText(/Invalid credentials|Ungültige Anmeldedaten|Geçersiz/);
  });
});
