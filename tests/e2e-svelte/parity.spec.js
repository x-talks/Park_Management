// tests/e2e-svelte/parity.spec.js — Svelte app features ported from the vanilla app.
// Runs against staging via playwright.svelte.config.js. Uses the tests/fixtures/seed.js data.
import { test, expect } from '@playwright/test';

const WORKER = process.env.STAGING_WORKER_URL;
const ADMIN = { user: 'TEST-ADMIN', pass: process.env.STAGING_ADMIN_PASSWORD };
const RENTER = { user: 'HD-AA-001', pass: 'TestPass123!' };

async function login(page, { user, pass }, landing) {
  await page.goto('/');
  await page.locator('#username').fill(user);
  await page.locator('#password').fill(pass);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(landing, { timeout: 30_000 });
}

async function setReserved(request, spotId, reserved) {
  const res = await request.post(`${WORKER}/auth/login`, { data: { username: ADMIN.user, password: ADMIN.pass } });
  const { accessToken } = await res.json();
  await request.patch(`${WORKER}/spots/${spotId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { reserved },
  });
}

test.describe('renter', () => {
  test.beforeEach(async ({ page }) => login(page, RENTER, /\/parking/));

  test('bottom nav has Payments (no Admin) and header shows section name', async ({ page }) => {
    const nav = page.getByTestId('bottom-nav');
    await expect(nav).toContainText('Payments');
    await expect(nav).not.toContainText('Admin');
    await expect(page.getByTestId('header-section-name')).toHaveText('Map');
    await expect(page.getByTestId('map-address')).toHaveAttribute('href', /maps\.google\.com/);
  });

  test('own spot sheet: ★ Yours, payment status, link to payments page', async ({ page }) => {
    await page.locator('svg g[data-id="s1"]').click();
    const sheet = page.locator('#sheet-content');
    await expect(sheet).toContainText('★ Yours');
    await expect(sheet).not.toContainText('Occupied');
    await expect(page.getByTestId('sheet-pay-status')).toBeVisible();
    await sheet.getByRole('link', { name: /Payments/ }).click();
    await page.waitForURL(/\/payments/);
    await expect(page.locator('#my-payments-section')).toBeVisible({ timeout: 15_000 });
  });

  test('hamburger menu switches language', async ({ page }) => {
    await page.getByTestId('hamburger-btn').click();
    await page.locator('[data-lang="de"]').click();
    await expect(page.getByTestId('header-section-name')).toHaveText('Karte');
  });

  test('logout from hamburger menu returns to login', async ({ page }) => {
    await page.getByTestId('hamburger-btn').click();
    await page.getByTestId('logout-btn').click();
    await expect(page.locator('#username')).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('admin', () => {
  test.beforeEach(async ({ page }) => login(page, ADMIN, /\/admin/));

  test('five admin tabs like vanilla; sessions tab lists own session', async ({ page }) => {
    for (const id of ['renters', 'spots', 'payments', 'create', 'sessions']) {
      await expect(page.locator(`#tab-btn-${id}`)).toBeVisible();
    }
    await page.locator('#tab-btn-sessions').click();
    await expect(page.locator('#sessions-list')).toContainText('TEST-ADMIN', { timeout: 15_000 });
    await page.locator('#tab-btn-create').click();
    await expect(page.locator('#direct-create-section')).toBeVisible();
  });

  test('spot edit mode: set s12 to Extern, then unreserve', async ({ page, request }) => {
    try {
      await page.locator('#tab-btn-spots').click();
      const row = page.locator('#spot-list tr[data-spot="s12"]');
      await row.getByTitle('Edit').click();
      await page.locator('#edit-assign-s12').selectOption('__extern__');
      await row.getByTitle('Save').click();
      await expect(row).toContainText('Reserved', { timeout: 15_000 });
      await row.getByTitle('Unreserve').click();
      await expect(row).toContainText('Free', { timeout: 15_000 });
    } finally {
      await setReserved(request, 's12', false);
    }
  });
});
