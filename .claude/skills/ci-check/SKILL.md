---
name: ci-check
description: >
  Check GitHub Actions CI status for the Park Management repo, report which
  runs are failing, show job-level failures and the first error lines from
  logs, then fix any identified issues.
---

# CI Check Skill

When invoked via `/ci-check`, do the following steps in order. Do NOT skip steps or ask the user to run commands themselves.

## Rules (read first)

- The repo is `x-talks/Park_Management`. The default `gh` host is the SAP one, so every `gh` call needs `GH_HOST=github.com`.
- **Never run local e2e tests while a CI run is active.** Local and CI runs seed and wipe the same staging database, so they break each other (false `Login failed for TEST-ADMIN` / `accessToken` errors). Check `gh run list` for `in_progress` or `queued` first.
- Local e2e: `bash -c 'set -a; . ./.env.test; set +a; npx playwright test --workers=2'` (CI uses 2 workers; the default 4 hits a known local race in `spots.spec.js`). Afterwards check `git diff --quiet -- js/config.js`.
- Fixes go on a branch with a PR, never straight to `main`. Merging is the user's decision.

## Step 1 — List recent runs

```bash
GH_HOST=github.com gh run list --repo x-talks/Park_Management --limit 10 --json databaseId,status,conclusion,name,headBranch,event,createdAt \
  | jq '.[] | {id,status,conclusion,name,branch:.headBranch,event,created:.createdAt}'
```

Identify runs that are `failed` or `cancelled`. Focus on the most recent run on `main` or the active branch.

## Step 2 — Show job-level status for the failing run

```bash
GH_HOST=github.com gh run view <RUN_ID> --repo x-talks/Park_Management --json jobs \
  | jq '.jobs[] | {name, conclusion, steps: [.steps[] | select(.conclusion == "failure") | {name, conclusion}]}'
```

## Step 3 — Fetch logs for failing jobs

```bash
GH_HOST=github.com gh run view <RUN_ID> --repo x-talks/Park_Management --log-failed 2>&1 | head -200
```

Parse the output to find:
- Which test file + test name failed (look for `FAIL`, `✘`, `Error:`, `expect(`)
- Which E2E spec timed out or hit an assertion error
- Any schema/seed/worker errors in pre-test steps

## Step 4 — Diagnose and fix

Identify the root cause before changing anything. A failure that appears in the first seconds of the e2e job or in `playwright-global-setup.js` is usually a staging collision, not a code bug: re-run the failed job once nothing else touches staging.

| Symptom | Root cause | Fix |
|---------|-----------|-----|
| `Could not find column 'X'` / `PGRST204` | Column missing in the DB (`CREATE TABLE IF NOT EXISTS` skips existing tables) | `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` in `db/schema.sql` (the schema test checks they stay in sync) |
| `Login failed for TEST-ADMIN` in global setup, or `Cannot read properties of null (reading 'accessToken')` | Another run (local or CI) wiped staging at the same time | Re-run the failed job: `gh run rerun <RUN_ID> --failed` |
| `expect(locator).toContainText(...)` mismatch | UI text changed, test not updated | Update the matcher in the spec |
| Element not visible after a form moved | Form moved to another tab panel | Click the correct tab first |
| `net::ERR_CONNECTION_REFUSED` or timeout | Worker cold start (15-25 s) | Warm-up step, or a Worker deploy is needed |

## Step 5 — Run unit tests locally after any fix

```bash
npm run test:unit
```

All unit tests must pass before committing.

## Step 6 — Branch, commit, PR

```bash
git checkout -b fix/<short-name>
git add <changed files>
git commit -m "fix: <what was broken and how>"
git push -u origin fix/<short-name>
GH_HOST=github.com gh pr create --repo x-talks/Park_Management --base main
```

Then watch that PR's run (the Monitor tool with a loop over `gh run view`, not repeated sleeps) and report the result to the user.

## Repo context

- Owner/repo: `x-talks/Park_Management`; default branch `main`
- CI workflow: `.github/workflows/ci.yml` (unit, then e2e on staging, then production steps and deploys on `main` only)
- E2E specs: `tests/e2e/`; Svelte: `tests/e2e-svelte/`; unit: `tests/unit/`
