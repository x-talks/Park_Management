// playwright.svelte-base.config.js — Svelte app served under the PRODUCTION base path
// (/Park_Management/svelte). The default svelte config builds with an empty base, so only
// this one catches base-path regressions. Seed staging first: node tests/fixtures/seed.js
import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.BASE_E2E_PORT ?? '4175';

export default defineConfig({
  testDir: './tests/e2e-svelte',
  testMatch: 'base-path.spec.js',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report-svelte-base', open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'node scripts/serve-svelte-base.mjs',
    url: `http://localhost:${PORT}/Park_Management/svelte/`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
