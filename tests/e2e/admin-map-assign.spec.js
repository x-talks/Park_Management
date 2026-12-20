// tests/e2e/admin-map-assign.spec.js
// Reported bug: an admin opens the parking map, assigns a free spot to a renter, and the
// renter's entry in the admin Renters tab does not show the new spot.
// This follows exactly those steps in the real UI, then checks the Renters tab AND the
// stored data, and finally releases the spot so staging stays as the seed expects.
import { test, expect } from '@playwright/test';
import { loginAs } from './helpers.js';

const ADMIN_USER = 'TEST-ADMIN';
const ADMIN_PASS = process.env.STAGING_ADMIN_PASSWORD || 'TestAdmin123!';

const SPOT_ID = 's13';        // free in the seed, not used by any other spec
const SPOT_LABEL = '13';
const RENTER = { id: 'u-renter-pw', plate: 'HD-PW-008', label: 'Pat Password · HD-PW-008' };

test.describe('Admin assigns a spot from the map', () => {
  test('assigned spot shows up in the Renters tab (and in the data)', async ({ page, request }) => {
    test.setTimeout(120_000);
    await loginAs(page, ADMIN_USER, ADMIN_PASS);
    await page.waitForURL(/admin\.html/, { timeout: 30_000 });
    const token = await page.evaluate(() => localStorage.getItem('pm_access_token'));

    try {
      // 1. Open the map and assign the free spot to the renter
      await page.goto('/parking.html');
      await expect(page.locator(`svg g[data-id="${SPOT_ID}"]`)).toBeVisible({ timeout: 20_000 });
      await page.locator(`svg g[data-id="${SPOT_ID}"]`).click();
      await expect(page.locator('#spot-sheet')).toHaveClass(/open/, { timeout: 5_000 });
      await page.locator('#sheet-content').getByRole('button', { name: 'Assign' }).click();
      await page.locator('#sheet-content').getByRole('button', { name: new RegExp(RENTER.plate) }).click();
      await expect(page.locator('#spot-sheet')).not.toHaveClass(/open/, { timeout: 10_000 });

      // 2. The data is stored: the spot points at the renter and the renter lists the spot
      const rest = (path) => request.get(`${process.env.STAGING_SUPABASE_URL}/rest/v1/${path}`, {
        headers: { apikey: process.env.STAGING_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      }).then((r) => r.json());
      await expect.poll(async () => (await rest(`spots?id=eq.${SPOT_ID}&select=assignedUserId`))[0]?.assignedUserId,
        { timeout: 15_000 }).toBe(RENTER.id);
      await expect.poll(async () => (await rest(`users?id=eq.${RENTER.id}&select=assignedSpots`))[0]?.assignedSpots,
        { timeout: 15_000 }).toContain(SPOT_ID);

      // 3. The admin Renters tab shows the spot on that renter's row
      await page.goto('/admin.html');
      const row = page.locator('#user-list table tr').filter({ hasText: RENTER.plate });
      await expect(row).toBeVisible({ timeout: 25_000 });
      await expect(row).toContainText(SPOT_LABEL);
    } finally {
      await request.post(`${process.env.STAGING_WORKER_URL}/spots/${SPOT_ID}/release`, {
        headers: { Authorization: `Bearer ${token}` }, data: {},
      });
    }
  });
});
