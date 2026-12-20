// tests/e2e/admin-delete-user.spec.js
// Deleting a renter must also remove their Supabase Auth account. Before the fix the profile
// row was deleted but the Auth account stayed, so the deleted renter kept a working login.
import { test, expect } from '@playwright/test';
import { loginAs } from './helpers.js';

const ADMIN_USER = 'TEST-ADMIN';
const ADMIN_PASS = process.env.STAGING_ADMIN_PASSWORD || 'TestAdmin123!';

const PLATE = 'ZZ-DEL-001';
const PASSWORD = 'TestDelete123!';

const base = process.env.STAGING_SUPABASE_URL;
const serviceHeaders = {
  apikey: process.env.STAGING_SUPABASE_SERVICE_KEY,
  Authorization: `Bearer ${process.env.STAGING_SUPABASE_SERVICE_KEY}`,
};

const findProfile = (request) =>
  request.get(`${base}/rest/v1/users?username=eq.${PLATE}&select=id,authId`, { headers: serviceHeaders })
    .then((r) => r.json()).then((rows) => rows[0]);

const authStatus = (request, authId) =>
  request.get(`${base}/auth/v1/admin/users/${authId}`, { headers: serviceHeaders }).then((r) => r.status());

// Removes leftovers from an earlier failed run, and cleans up after this one.
async function removeTestUser(request) {
  const profile = await findProfile(request);
  if (!profile) return;
  await request.delete(`${base}/rest/v1/users?id=eq.${profile.id}`, { headers: serviceHeaders });
  if (profile.authId) await request.delete(`${base}/auth/v1/admin/users/${profile.authId}`, { headers: serviceHeaders });
}

test.describe('Admin deletes a renter', () => {
  test('the renter\'s Auth account is removed together with the profile', async ({ page, request }) => {
    test.setTimeout(120_000);
    await removeTestUser(request);
    await loginAs(page, ADMIN_USER, ADMIN_PASS);
    await page.waitForURL(/admin\.html/, { timeout: 30_000 });
    const token = await page.evaluate(() => localStorage.getItem('pm_access_token'));
    const worker = (method, path, data) => request.fetch(`${process.env.STAGING_WORKER_URL}${path}`, {
      method, data, headers: { Authorization: `Bearer ${token}` },
    });

    try {
      const created = await worker('POST', '/users', { licensePlate: PLATE, password: PASSWORD, name: 'Delete', lastName: 'Me' });
      expect(created.ok()).toBe(true);

      const profile = await findProfile(request);
      expect(profile?.authId).toBeTruthy();
      expect(await authStatus(request, profile.authId)).toBe(200);

      const deleted = await worker('DELETE', `/users/${profile.id}`);
      expect(deleted.ok()).toBe(true);

      expect(await findProfile(request)).toBeUndefined();
      await expect.poll(() => authStatus(request, profile.authId), { timeout: 15_000 }).toBe(404);
    } finally {
      await removeTestUser(request);
    }
  });
});
