// tests/e2e-svelte/base-path.spec.js — the Svelte app under the production base path.
// Run by playwright.svelte-base.config.js (the default svelte config ignores this file).
// Guards against links/assets/redirects that forget the /Park_Management/svelte prefix.
import { test, expect } from '@playwright/test';

const BASE = '/Park_Management/svelte';
const RENTER = { user: 'HD-AA-001', pass: 'TestPass123!' };

/** Collect page errors and failed (4xx/5xx) responses for the whole test. */
function watchProblems(page) {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  return problems;
}

async function hrefs(page, selector) {
  return page.locator(selector).evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''));
}

test('login → map → payments → report, all under the base path', async ({ page }) => {
  const problems = watchProblems(page);

  await page.goto(`${BASE}/`);
  await expect(page.locator('#username')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('bottom-nav')).toHaveCount(0);

  await page.locator('#username').fill(RENTER.user);
  await page.locator('#password').fill(RENTER.pass);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(`**${BASE}/parking`, { timeout: 30_000 });

  const nav = page.getByTestId('bottom-nav');
  await expect(nav).toBeVisible();
  const navHrefs = await hrefs(page, '[data-testid="bottom-nav"] a');
  expect(navHrefs.length).toBeGreaterThan(0);
  for (const h of navHrefs) expect(h.startsWith(`${BASE}/`), `nav href ${h}`).toBe(true);

  const logoLink = page.locator('a.logo-link');
  expect((await logoLink.getAttribute('href'))?.startsWith(`${BASE}/`)).toBe(true);
  const logo = page.locator('img.header-logo');
  expect((await logo.getAttribute('src'))?.startsWith(`${BASE}/`)).toBe(true);
  await expect.poll(() => logo.evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);

  await expect(page.getByTestId('header-section-name')).toHaveText('Map');
  await nav.locator('a', { hasText: 'Payments' }).click();
  await page.waitForURL(`**${BASE}/payments`);
  await expect(page.getByTestId('header-section-name')).toHaveText('Payments');

  await nav.locator('a', { hasText: 'Map' }).click();
  await page.waitForURL(`**${BASE}/parking`);
  await page.locator('svg g[data-id="s1"]').click();
  await page.locator('#sheet-content').getByRole('button', { name: /Report/ }).click();
  await page.waitForURL(`**${BASE}/incident?spot=s1`);

  expect(problems).toEqual([]);
});

test('register link with token shows no app chrome', async ({ page }) => {
  const problems = watchProblems(page);
  await page.goto(`${BASE}/register?token=x`);
  await expect(page.locator('.reg-card').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('bottom-nav')).toHaveCount(0);
  await expect(page.locator('img.header-logo')).toHaveCount(0);
  expect(problems).toEqual([]);
});
