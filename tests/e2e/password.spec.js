// tests/e2e/password.spec.js
// Password change flows. Runs in the "password" project after all other specs,
// because it changes TEST-MASTER's password. Every test restores what it changed.
import { test, expect } from '@playwright/test';
import { loginAs, loginAsViaForm } from './helpers.js';

const WORKER      = process.env.STAGING_WORKER_URL;
const ADMIN_USER  = 'TEST-ADMIN';
const ADMIN_PASS  = process.env.STAGING_ADMIN_PASSWORD;
const MASTER_USER = 'TEST-MASTER';
const MASTER_PASS = process.env.STAGING_MASTER_PASSWORD;
const PW_USER     = 'HD-PW-008';
const PW_USER_ID  = 'u-renter-pw';
const PW_ORIGINAL = 'TestPass123!';

async function apiLogin(request, username, password) {
  const res = await request.post(`${WORKER}/auth/login`, { data: { username, password } });
  return { ok: res.ok(), body: res.ok() ? await res.json() : null };
}

async function apiSetPassword(request, token, userId, data) {
  return request.post(`${WORKER}/users/${userId}/password`, {
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
}

async function adminToken(request) {
  const { body } = await apiLogin(request, ADMIN_USER, ADMIN_PASS);
  return body.accessToken;
}

async function restoreRenterPassword(request) {
  const res = await apiSetPassword(request, await adminToken(request), PW_USER_ID, { password: PW_ORIGINAL });
  expect(res.ok()).toBe(true);
}

async function submitProfilePasswordForm(page, current, next) {
  await page.goto('/profile.html');
  await expect(page.locator('#password-form')).toBeVisible({ timeout: 10_000 });
  await page.locator('#pw-current').fill(current);
  await page.locator('#pw-new').fill(next);
  await page.locator('#pw-confirm').fill(next);
  await page.locator('#password-form button[type=submit]').click();
}

async function openResetPrompt(page, plate) {
  await loginAs(page, ADMIN_USER, ADMIN_PASS);
  await page.waitForURL(/admin\.html/, { timeout: 30_000 });
  const row = page.locator('#user-list table tr').filter({ hasText: plate }).first();
  await expect(row).toBeVisible({ timeout: 25_000 });
  await row.locator('button[title="Reset password"]').click();
  await expect(page.locator('#pm-modal-input')).toBeVisible({ timeout: 5_000 });
}

test.describe.configure({ mode: 'serial' });

test.describe('Password change — renter self-service', () => {
  test('renter changes own password on profile and can log in with it', async ({ page, request }) => {
    const next = 'RenterNew456!';
    try {
      await loginAsViaForm(page, PW_USER, PW_ORIGINAL);
      await submitProfilePasswordForm(page, PW_ORIGINAL, next);
      // Form resets only on success
      await expect(page.locator('#pw-current')).toHaveValue('', { timeout: 15_000 });
      expect((await apiLogin(request, PW_USER, next)).ok).toBe(true);
      expect((await apiLogin(request, PW_USER, PW_ORIGINAL)).ok).toBe(false);
    } finally {
      await restoreRenterPassword(request);
    }
  });

  test('renter cannot change another user\'s password', async ({ request }) => {
    const { body } = await apiLogin(request, PW_USER, PW_ORIGINAL);
    const res = await apiSetPassword(request, body.accessToken, 'u-renter-a', {
      password: 'Hijack123!', currentPassword: PW_ORIGINAL,
    });
    expect(res.status()).toBe(403);
  });
});

test.describe('Password change — admin reset', () => {
  test('admin resets renter password via key button; renter can log in', async ({ page, request }) => {
    const next = 'AdminSet789!';
    try {
      await openResetPrompt(page, PW_USER);
      await page.locator('#pm-modal-input').fill(next);
      await page.locator('#pm-modal-confirm').click();
      await expect.poll(async () => (await apiLogin(request, PW_USER, next)).ok, { timeout: 15_000 }).toBe(true);
    } finally {
      await restoreRenterPassword(request);
    }
  });

  test('admin reset rejects passwords shorter than 8 characters', async ({ page, request }) => {
    await openResetPrompt(page, PW_USER);
    await page.locator('#pm-modal-input').fill('short');
    await page.locator('#pm-modal-confirm').click();
    await expect(page.locator('#pm-modal-body')).toContainText(/8/, { timeout: 5_000 });
    expect((await apiLogin(request, PW_USER, PW_ORIGINAL)).ok).toBe(true);
  });

  test('admin cannot reset the master password', async ({ request }) => {
    const res = await apiSetPassword(request, await adminToken(request), 'u-master', { password: 'Takeover123!' });
    expect(res.status()).toBe(403);
  });
});

test.describe('Password change — master self-service', () => {
  test('master changes own password on profile and can log in with it', async ({ page, request }) => {
    const next = 'MasterNew456!';
    try {
      await loginAsViaForm(page, MASTER_USER, MASTER_PASS);
      await submitProfilePasswordForm(page, MASTER_PASS, next);
      await expect(page.locator('#pw-current')).toHaveValue('', { timeout: 15_000 });
      expect((await apiLogin(request, MASTER_USER, next)).ok).toBe(true);
    } finally {
      const { ok, body } = await apiLogin(request, MASTER_USER, next);
      if (ok) {
        const res = await apiSetPassword(request, body.accessToken, 'u-master', {
          password: MASTER_PASS, currentPassword: next,
        });
        expect(res.ok()).toBe(true);
      }
    }
  });
});
