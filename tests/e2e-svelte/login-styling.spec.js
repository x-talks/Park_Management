// tests/e2e-svelte/login-styling.spec.js
// The card classes sit on <Card.Root class="login-card"> — an element rendered inside
// another component — so Svelte's scoped CSS used to drop those rules as "unused".
// This checks the rules really reach the browser, including the Dark Glass theme.
// No backend or login needed: only the login and register pages are opened.
import { test, expect } from '@playwright/test';

const PAGES = [
  { name: 'login',    path: '/',         card: '.login-card', maxWidth: '380px' },
  { name: 'register', path: '/register', card: '.reg-card',   maxWidth: '480px' },
];

for (const { name, path, card, maxWidth } of PAGES) {
  test.describe(`${name} page styling`, () => {
    test('card keeps its max-width in the default theme', async ({ page }) => {
      await page.goto(path);
      const el = page.locator(card).first();
      await expect(el).toBeVisible({ timeout: 15_000 });
      await expect(el).toHaveCSS('max-width', maxWidth);
    });

    test('Dark Glass theme gives the page a gradient and the card a glass blur', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(card).first()).toBeVisible({ timeout: 15_000 });
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark-glass'));

      await expect(page.locator('.login-wrap').first()).toHaveCSS('background-image', /gradient/);
      await expect(page.locator(card).first()).toHaveCSS('backdrop-filter', /blur\(24px\)/);
    });
  });
}
