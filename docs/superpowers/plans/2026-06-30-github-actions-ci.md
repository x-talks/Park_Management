# GitHub Actions CI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Automate the full test suite — unit tests then E2E integration tests — on every push to main and every pull request, with failure artifacts (screenshots, traces, coverage) uploaded for easy debugging.

**Architecture:** Two-job pipeline. `unit-tests` runs first (fast, ~30s). `e2e-tests` runs second only if unit-tests passes (prevents wasting staging resources on broken code). E2E job provisions staging config, seeds staging DB, serves static files, runs Playwright, tears down staging DB — all within the job.

**Tech Stack:** GitHub Actions, Node.js 20, Playwright, Vitest, GitHub Secrets, `npx serve`

**Prerequisites:**
- Plan B (staging environment) must be complete: staging Supabase project exists, staging Worker deployed, all 6 GitHub Secrets added
- Plan C (E2E test files) must be complete: all spec files committed

---

## File Map

| File | Purpose |
|------|---------|
| `.github/workflows/ci.yml` (new) | Full CI pipeline definition |

---

## Task 1: Create `.github/workflows/ci.yml`

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create the workflows directory:**

```bash
mkdir -p .github/workflows
```

- [ ] **Step 2: Create `.github/workflows/ci.yml`:**

```yaml
# .github/workflows/ci.yml
# Runs unit tests then E2E integration tests on every push to main and every PR.

name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  unit-tests:
    name: Unit Tests
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Set up Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run unit tests with coverage
        run: npm run test:unit -- --coverage

      - name: Upload coverage report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: coverage-report
          path: coverage/
          retention-days: 7

  e2e-tests:
    name: E2E Integration Tests
    runs-on: ubuntu-latest
    needs: unit-tests          # only runs if unit-tests passes

    env:
      STAGING_SUPABASE_URL:        ${{ secrets.STAGING_SUPABASE_URL }}
      STAGING_SUPABASE_ANON_KEY:   ${{ secrets.STAGING_SUPABASE_ANON_KEY }}
      STAGING_SUPABASE_SERVICE_KEY: ${{ secrets.STAGING_SUPABASE_SERVICE_KEY }}
      STAGING_WORKER_URL:          ${{ secrets.STAGING_WORKER_URL }}
      STAGING_ADMIN_PASSWORD:      ${{ secrets.STAGING_ADMIN_PASSWORD }}
      STAGING_MASTER_PASSWORD:     ${{ secrets.STAGING_MASTER_PASSWORD }}

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Set up Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Install Playwright browsers
        run: npx playwright install --with-deps chromium

      - name: Run E2E tests
        run: npm run test:e2e
        # Global setup (playwright-global-setup.js) handles:
        #   1. node tests/fixtures/staging-config.js  — overwrites js/config.js
        #   2. node tests/fixtures/seed.js            — seeds staging DB
        #   3. npx serve . --listen 3000 &            — starts static server
        # Global teardown (playwright-global-teardown.js) handles:
        #   1. node tests/fixtures/teardown.js        — wipes staging DB
        #   2. git checkout js/config.js              — restores production config
        #   3. kills the serve process

      - name: Upload Playwright report on failure
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 7

      - name: Upload test screenshots on failure
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: test-screenshots
          path: test-results/
          retention-days: 7
```

- [ ] **Step 3: Commit the workflow:**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: add GitHub Actions pipeline for unit and E2E tests"
```

- [ ] **Step 4: Push to main and verify CI starts:**

```bash
git push
```

Then go to: `https://github.com/x-talks/Park_Management/actions`

Expected: A new workflow run appears. `unit-tests` job starts immediately.

---

## Task 2: Verify unit-tests job passes

- [ ] **Step 1: Watch the unit-tests job in GitHub Actions:**

The job runs:
```
npm ci
npm run test:unit -- --coverage
```

Expected output (in Actions logs):
```
Test Files  5 passed (5)
Tests      78 passed (78)
```

- [ ] **Step 2: Download coverage artifact:**

After the job completes, download the `coverage-report` artifact and verify it was generated.

---

## Task 3: Verify e2e-tests job passes

This requires staging environment to be set up and all 6 secrets to be configured.

- [ ] **Step 1: Verify all 6 secrets are set in GitHub:**

Go to: Settings → Secrets and variables → Actions → Repository secrets

Confirm all of these exist:
- `STAGING_SUPABASE_URL`
- `STAGING_SUPABASE_ANON_KEY`
- `STAGING_SUPABASE_SERVICE_KEY`
- `STAGING_WORKER_URL`
- `STAGING_ADMIN_PASSWORD`
- `STAGING_MASTER_PASSWORD`

- [ ] **Step 2: Watch the e2e-tests job in GitHub Actions:**

Expected sequence:
```
✓ Global setup complete: server started on :3000
[Seed output: all ✓ lines]
Running 7 test suites...
[Playwright test results]
✓ Global teardown complete
```

If E2E tests fail:
1. Download `playwright-report` artifact → open `index.html` for details
2. Download `test-screenshots` artifact for visual failure evidence

---

## Troubleshooting

### Unit tests fail in CI but pass locally

Most likely cause: the test environment differs. Check:
- `node --version` in CI vs local (should both be 20)
- Any test that relies on the current date — seed data uses relative dates (current month), so tests that check month labels need to be flexible

### E2E tests fail with "Connection refused" on port 3000

The `npx serve` process didn't start in time. Increase the `setTimeout` in `playwright-global-setup.js` from 2000ms to 4000ms.

### E2E tests fail with Supabase errors

Check that all secrets are set correctly and staging Supabase is running. The staging Worker must be deployed to the correct URL in `STAGING_WORKER_URL`.

### `git checkout js/config.js` fails in global teardown

If the job runs in a detached HEAD state, `git checkout` might fail silently. Add `--no-overlay` or use `git restore js/config.js` instead.
