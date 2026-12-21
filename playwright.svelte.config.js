// playwright.svelte.config.js — Svelte app E2E against staging (same seed as tests/e2e).
// Builds svelte-app with staging VITE_* env and serves it via `vite preview`.
// Seed staging first: node tests/fixtures/seed.js (CI does this right before).
import { defineConfig, devices } from '@playwright/test';

const stagingEnv = {
  VITE_SUPABASE_URL:      process.env.STAGING_SUPABASE_URL ?? '',
  VITE_SUPABASE_ANON_KEY: process.env.STAGING_SUPABASE_ANON_KEY ?? '',
  VITE_WORKER_URL:        process.env.STAGING_WORKER_URL ?? '',
};

export default defineConfig({
  testDir: './tests/e2e-svelte',
  testIgnore: 'base-path.spec.js', // runs via playwright.svelte-base.config.js
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report-svelte', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    cwd: './svelte-app',
    url: 'http://localhost:4173',
    env: stagingEnv,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
