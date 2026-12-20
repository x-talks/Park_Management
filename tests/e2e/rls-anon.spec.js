// tests/e2e/rls-anon.spec.js
// What a stranger can do with only the public anon key (it ships in the site's JavaScript).
// Read-only: nothing is created, changed or deleted.
import { test, expect } from '@playwright/test';

const BASE = process.env.STAGING_SUPABASE_URL;
const KEY = process.env.STAGING_SUPABASE_ANON_KEY;
const anonHeaders = (extra = {}) => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, ...extra });

async function rowsFor(request, path, extra) {
  const res = await request.get(`${BASE}/rest/v1/${path}`, { headers: anonHeaders(extra) });
  return res.ok() ? res.json() : []; // 401/403 means nothing is readable, which is also fine
}

test.describe('anonymous visitor (public key only)', () => {
  for (const table of ['users', 'payments', 'spots', 'incidents', 'sessions', 'pending_registrations']) {
    test(`cannot read any row of ${table}`, async ({ request }) => {
      expect(await rowsFor(request, `${table}?select=id`)).toEqual([]);
    });
  }

  test('cannot list invites', async ({ request }) => {
    expect(await rowsFor(request, 'invites?select=id,token')).toEqual([]);
  });

  test('can read exactly the invite whose token it presents', async ({ request }) => {
    const token = 'VALID-TOKEN-FOR-E2E';
    const rows = await rowsFor(request, `invites?token=eq.${token}&select=token,spotId`, { 'x-invite-token': token });
    expect(rows).toHaveLength(1);
    expect(rows[0].token).toBe(token);
  });

  test('presenting one token does not reveal other invites', async ({ request }) => {
    const mine = 'VALID-TOKEN-FOR-E2E';
    expect(await rowsFor(request, 'invites?select=token', { 'x-invite-token': mine })).toHaveLength(1);
    expect(await rowsFor(request, 'invites?token=eq.EXPIRED-TOKEN-FOR-E2E&select=token', { 'x-invite-token': mine })).toEqual([]);
  });

  test('can read only the spot of the invite it presents', async ({ request }) => {
    const token = 'VALID-TOKEN-FOR-E2E'; // seeded for spot s4
    const rows = await rowsFor(request, 'spots?select=id,label', { 'x-invite-token': token });
    expect(rows.map((r) => r.id)).toEqual(['s4']);
  });

  test('an invite lookup without the header finds nothing', async ({ request }) => {
    expect(await rowsFor(request, 'invites?token=eq.VALID-TOKEN-FOR-E2E&select=token')).toEqual([]);
  });
});
