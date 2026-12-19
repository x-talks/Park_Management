# Staging Environment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up a complete staging environment — a second Supabase project + a second Cloudflare Worker deployment — so E2E tests can run against live infrastructure without touching production data.

**Architecture:** Separate Supabase project (free tier) with identical schema. Cloudflare Worker gets an `[env.staging]` environment block pointing to staging Supabase. Frontend points to staging via `tests/fixtures/staging-config.js` which overwrites `js/config.js` before the local dev server starts.

**Tech Stack:** Supabase (staging project), Cloudflare Workers (wrangler staging env), Node.js scripts for seed/teardown, GitHub Secrets for CI credentials

---

## Prerequisites (manual steps the user must do first)

These cannot be automated — they require the user to log into external services.

1. **Create a new Supabase project** at https://supabase.com/dashboard
   - Project name: `park-management-staging`
   - Note: Project URL and anon key (from Settings → API)
   - Note: Service role key (from Settings → API → service_role)
   - Copy the JWT secret (from Settings → API → JWT Settings → JWT Secret)

2. **Run the same schema migrations** on the staging project that production has:
   - Tables: `users`, `spots`, `payments`, `invites`, `pending_registrations`, `incidents`
   - RLS policies must be identical to production
   - The easiest way: export production schema from Supabase Table Editor → SQL Editor, paste into staging project

3. **Deploy a staging Cloudflare Worker** (done in Task 1 of this plan after adding `[env.staging]`)

4. **Add GitHub Secrets** after Tasks 1–3:
   - `STAGING_SUPABASE_URL` — staging project URL (e.g., `https://xxxxxxxxxxxx.supabase.co`)
   - `STAGING_SUPABASE_ANON_KEY` — staging anon key
   - `STAGING_SUPABASE_SERVICE_KEY` — staging service role key
   - `STAGING_WORKER_URL` — staging worker URL (e.g., `https://park-management-api-staging.yourname.workers.dev`)
   - `STAGING_ADMIN_PASSWORD` — password for TEST-ADMIN user (choose any)
   - `STAGING_MASTER_PASSWORD` — password for TEST-MASTER user (choose any)

---

## File Map

| File | Purpose |
|------|---------|
| `worker/park-management-api/wrangler.jsonc` | Add `[env.staging]` block |
| `tests/fixtures/staging-config.js` | Overwrites `js/config.js` with staging URLs before serving |
| `tests/fixtures/seed.js` | Creates known staging data before each E2E run |
| `tests/fixtures/teardown.js` | Wipes all staging tables after each E2E run |

---

## Task 1: Add staging environment to wrangler.jsonc

**Files:**
- Modify: `worker/park-management-api/wrangler.jsonc`

The staging Cloudflare Worker needs different SUPABASE_URL (pointing to staging Supabase). Secrets (`SUPABASE_SERVICE_KEY`, `SUPABASE_JWT_SECRET`) are added via `wrangler secret put --env staging` after deploy.

- [ ] **Step 1: Read `wrangler.jsonc`:**

Current content at `worker/park-management-api/wrangler.jsonc`:
```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "park-management-api",
  "main": "src/index.js",
  "compatibility_date": "2025-01-01",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "upload_source_maps": true,
  "vars": {
    "SUPABASE_URL": "https://fnluagvzowbcuzlblfmr.supabase.co"
  }
}
```

- [ ] **Step 2: Add the `[env.staging]` block** to `wrangler.jsonc`:

Replace the full file with:
```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "park-management-api",
  "main": "src/index.js",
  "compatibility_date": "2025-01-01",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },
  "upload_source_maps": true,
  "vars": {
    "SUPABASE_URL": "https://fnluagvzowbcuzlblfmr.supabase.co"
  },
  "env": {
    "staging": {
      "vars": {
        "SUPABASE_URL": "REPLACE_WITH_STAGING_SUPABASE_URL"
      }
    }
  }
}
```

- [ ] **Step 3: Commit `wrangler.jsonc`:**

```bash
git add worker/park-management-api/wrangler.jsonc
git commit -m "chore: add staging environment to wrangler.jsonc"
```

- [ ] **Step 4: Deploy staging worker** (user runs this after setting STAGING_SUPABASE_URL):

```bash
cd worker/park-management-api
# First update REPLACE_WITH_STAGING_SUPABASE_URL in wrangler.jsonc with real URL
wrangler deploy --env staging
wrangler secret put SUPABASE_SERVICE_KEY --env staging
# Paste staging service key when prompted
wrangler secret put SUPABASE_JWT_SECRET --env staging
# Paste staging JWT secret when prompted
```

Expected: Worker deployed at `https://park-management-api-staging.<accountname>.workers.dev`

---

## Task 2: Create `tests/fixtures/staging-config.js`

**Files:**
- Create: `tests/fixtures/staging-config.js`

This script reads staging env vars and overwrites `js/config.js` before the static server starts. It is idempotent — rewriting the same file on every run.

- [ ] **Step 1: Create the directory:**

```bash
mkdir -p tests/fixtures
```

- [ ] **Step 2: Create `tests/fixtures/staging-config.js`:**

```js
// tests/fixtures/staging-config.js
// Overwrites js/config.js with staging credentials before E2E tests run.
// Called by CI as: node tests/fixtures/staging-config.js
// Reads from environment variables set as GitHub Secrets.

import { writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '../..');

const url    = process.env.STAGING_SUPABASE_URL;
const key    = process.env.STAGING_SUPABASE_ANON_KEY;
const worker = process.env.STAGING_WORKER_URL;

if (!url || !key || !worker) {
  console.error('Missing required env vars: STAGING_SUPABASE_URL, STAGING_SUPABASE_ANON_KEY, STAGING_WORKER_URL');
  process.exit(1);
}

const content = `// js/config.js — AUTO-GENERATED by tests/fixtures/staging-config.js — DO NOT EDIT
const CONFIG = {
  supabaseUrl: '${url}',
  supabaseKey: '${key}',
  workerUrl:   '${worker}',
};
`;

writeFileSync(resolve(root, 'js/config.js'), content, 'utf8');
console.log('✓ js/config.js overwritten with staging credentials');
```

- [ ] **Step 3: Run it locally to verify it works** (using dummy values):

```bash
cd /Users/D069379/My_X/Park_Management
STAGING_SUPABASE_URL=https://test.supabase.co \
STAGING_SUPABASE_ANON_KEY=anon_test \
STAGING_WORKER_URL=https://test.workers.dev \
node tests/fixtures/staging-config.js
```

Expected:
```
✓ js/config.js overwritten with staging credentials
```

Then verify `js/config.js` was updated, then **restore it**:
```bash
git checkout js/config.js
```

- [ ] **Step 4: Commit:**

```bash
git add tests/fixtures/staging-config.js
git commit -m "feat: add staging-config.js fixture to overwrite js/config.js for E2E tests"
```

---

## Task 3: Create `tests/fixtures/seed.js`

**Files:**
- Create: `tests/fixtures/seed.js`

Seeds the staging database with a known, deterministic set of data before every E2E run. Uses the Supabase REST API directly with the service role key (bypasses RLS). Creates Supabase Auth users via the Admin API.

The seed state matches the spec exactly:
- `TEST-MASTER` (master user), `TEST-ADMIN` (admin user)
- Renter A: `HD-AA-001`, active, assigned to s1, registeredAt first of current month
- Renter B: `HD-BB-002`, active, assigned to s2, terminationDate last day of current month
- Renter C: `HD-CC-003`, inactive (deactivated), no spot
- Spots s1–s22, sA, sB: s1 assigned to A, s2 assigned to B, s3 reserved, sA owned=true, rest free
- Payment: commission paid for s1; rent paid for s1 current month; rent paid for s2 last month
- Invite VALID: spotId s4, expires 7 days from now
- Invite EXPIRED: spotId s5, expired yesterday
- Pending registration: for spot s6, username HD-DD-004

- [ ] **Step 1: Create `tests/fixtures/seed.js`:**

```js
// tests/fixtures/seed.js
// Seeds the staging Supabase database with known test data.
// Run before E2E tests: node tests/fixtures/seed.js
// Requires: STAGING_SUPABASE_URL, STAGING_SUPABASE_SERVICE_KEY env vars.

import { createClient } from '@supabase/supabase-js';

const url    = process.env.STAGING_SUPABASE_URL;
const key    = process.env.STAGING_SUPABASE_SERVICE_KEY;

if (!url || !key) {
  console.error('Missing required env vars: STAGING_SUPABASE_URL, STAGING_SUPABASE_SERVICE_KEY');
  process.exit(1);
}

const supa = createClient(url, key, { auth: { persistSession: false } });

// ── Date helpers ──────────────────────────────────────────────────────────────

const now = new Date();
const year  = now.getFullYear();
const month = now.getMonth() + 1;

function firstOfMonth() {
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

function lastOfMonth() {
  const last = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${last}`;
}

function prevMonthYear() {
  const d = new Date(year, month - 2, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

// ── Create a Supabase Auth user and return authId ─────────────────────────────

async function createAuthUser(plate, password, role) {
  const email = plate.toLowerCase().replace(/[^a-z0-9]/g, '.') + '@park.local';
  // Delete if already exists (idempotent)
  const { data: existing } = await supa.auth.admin.listUsers();
  const found = existing?.users?.find(u => u.email === email);
  if (found) {
    await supa.auth.admin.deleteUser(found.id);
  }
  const { data, error } = await supa.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role },
  });
  if (error) throw new Error(`createAuthUser ${plate}: ${error.message}`);
  return data.user.id;
}

// ── Seed ──────────────────────────────────────────────────────────────────────

async function seed() {
  const adminPassword  = process.env.STAGING_ADMIN_PASSWORD;
  const masterPassword = process.env.STAGING_MASTER_PASSWORD;
  if (!adminPassword || !masterPassword) {
    throw new Error('Missing STAGING_ADMIN_PASSWORD or STAGING_MASTER_PASSWORD');
  }

  console.log('Seeding staging database...');

  // Create Auth users
  const masterAuthId = await createAuthUser('TEST-MASTER', masterPassword, 'master');
  const adminAuthId  = await createAuthUser('TEST-ADMIN',  adminPassword,  'admin');
  const renterAAuthId = await createAuthUser('HD-AA-001', 'TestPass123!', 'renter');
  const renterBAuthId = await createAuthUser('HD-BB-002', 'TestPass123!', 'renter');
  const renterCAuthId = await createAuthUser('HD-CC-003', 'TestPass123!', 'renter');

  // Spots: s1–s22, sA, sB
  const spotLabels = [
    ...Array.from({ length: 22 }, (_, i) => String(i + 1)),
    'A', 'B'
  ];
  const spots = spotLabels.map(label => {
    const id = label === 'A' ? 'sA' : label === 'B' ? 'sB' : `s${label}`;
    const base = { id, label, reserved: false, owned: false, monthlyRent: 80, state: 'free', assignedUserId: null };
    if (id === 's1')  return { ...base, state: 'occupied', assignedUserId: 'u-renter-a' };
    if (id === 's2')  return { ...base, state: 'occupied', assignedUserId: 'u-renter-b' };
    if (id === 's3')  return { ...base, reserved: true };
    if (id === 'sA')  return { ...base, owned: true };
    return base;
  });

  const { error: spotsErr } = await supa.from('spots').upsert(spots);
  if (spotsErr) throw new Error(`spots upsert: ${spotsErr.message}`);
  console.log('  ✓ spots');

  // Users
  const pm = prevMonthYear();
  const users = [
    {
      id: 'u-master', username: 'TEST-MASTER', authId: masterAuthId,
      name: 'Test', lastName: 'Master', role: 'master', active: true,
      licensePlate: null, phone: null, carModel: null, carColor: null,
      address: null, assignedSpots: [], pendingEdits: null,
      registeredAt: '2024-01-01', terminationDate: null, passwordHash: null, lastPassword: null,
    },
    {
      id: 'u-admin', username: 'TEST-ADMIN', authId: adminAuthId,
      name: 'Test', lastName: 'Admin', role: 'admin', active: true,
      licensePlate: null, phone: null, carModel: null, carColor: null,
      address: null, assignedSpots: [], pendingEdits: null,
      registeredAt: '2024-01-01', terminationDate: null, passwordHash: null, lastPassword: null,
    },
    {
      id: 'u-renter-a', username: 'HD-AA-001', authId: renterAAuthId,
      name: 'Alice', lastName: 'Renter', role: 'renter', active: true,
      licensePlate: 'HD-AA-001', phone: '+49-123-001', carModel: 'VW Golf', carColor: 'red',
      address: 'Teststr. 1', assignedSpots: ['s1'], pendingEdits: null,
      registeredAt: firstOfMonth(), terminationDate: null, passwordHash: null, lastPassword: null,
    },
    {
      id: 'u-renter-b', username: 'HD-BB-002', authId: renterBAuthId,
      name: 'Bob', lastName: 'Renter', role: 'renter', active: true,
      licensePlate: 'HD-BB-002', phone: '+49-123-002', carModel: 'BMW 3', carColor: 'blue',
      address: 'Teststr. 2', assignedSpots: ['s2'], pendingEdits: null,
      registeredAt: `${pm.year}-${String(pm.month).padStart(2,'0')}-15`,
      terminationDate: lastOfMonth(), passwordHash: null, lastPassword: null,
    },
    {
      id: 'u-renter-c', username: 'HD-CC-003', authId: renterCAuthId,
      name: 'Carol', lastName: 'Renter', role: 'renter', active: false,
      licensePlate: 'HD-CC-003', phone: '+49-123-003', carModel: 'Audi A3', carColor: 'black',
      address: 'Teststr. 3', assignedSpots: [], pendingEdits: null,
      registeredAt: '2025-01-01', terminationDate: null, passwordHash: null, lastPassword: null,
    },
  ];
  const { error: usersErr } = await supa.from('users').upsert(users);
  if (usersErr) throw new Error(`users upsert: ${usersErr.message}`);
  console.log('  ✓ users');

  // Payments
  const { year: pmYear, month: pmMonth } = prevMonthYear();
  const payments = [
    // Commission for s1 (one-time)
    {
      id: 'pay-s1-commission', spotId: 's1', userId: 'u-renter-a',
      month: 1, year, type: 'commission',
      paidDate: firstOfMonth(), markedByAdminId: 'u-admin',
    },
    // Rent for s1 current month
    {
      id: 'pay-s1-current', spotId: 's1', userId: 'u-renter-a',
      month, year, type: 'rent',
      paidDate: firstOfMonth(), markedByAdminId: 'u-admin',
    },
    // Rent for s2 last month
    {
      id: 'pay-s2-prev', spotId: 's2', userId: 'u-renter-b',
      month: pmMonth, year: pmYear, type: 'rent',
      paidDate: `${pmYear}-${String(pmMonth).padStart(2,'0')}-01`, markedByAdminId: 'u-admin',
    },
  ];
  const { error: payErr } = await supa.from('payments').upsert(payments);
  if (payErr) throw new Error(`payments upsert: ${payErr.message}`);
  console.log('  ✓ payments');

  // Invite VALID (for spot s4, expires 7 days from now)
  const validExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const expiredExpiry = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const usedExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const invites = [
    {
      id: 'inv-valid', token: 'VALID-TOKEN-FOR-E2E',
      spotId: 's4', expiresAt: validExpiry, usedBy: null,
      name: 'Dave', lastName: 'Invited', phone: '+49-000-004', address: 'Teststr. 4',
      licensePlate: null, carModel: null, carColor: null,
    },
    {
      id: 'inv-expired', token: 'EXPIRED-TOKEN-FOR-E2E',
      spotId: 's5', expiresAt: expiredExpiry, usedBy: null,
      name: 'Eve', lastName: 'Expired', phone: '+49-000-005', address: 'Teststr. 5',
      licensePlate: null, carModel: null, carColor: null,
    },
    {
      id: 'inv-used', token: 'USED-TOKEN-FOR-E2E',
      spotId: 's7', expiresAt: usedExpiry, usedBy: 'u-renter-a',
      name: 'Fred', lastName: 'Used', phone: '+49-000-007', address: 'Teststr. 7',
      licensePlate: null, carModel: null, carColor: null,
    },
  ];
  const { error: invErr } = await supa.from('invites').upsert(invites);
  if (invErr) throw new Error(`invites upsert: ${invErr.message}`);
  console.log('  ✓ invites');

  // Pending registration for spot s6
  const { error: prErr } = await supa.from('pending_registrations').upsert([
    {
      id: 'pr-001', token: 'VALID-TOKEN-FOR-E2E',
      spotId: 's6', name: 'Dave', lastName: 'Pending',
      phone: '+49-000-006', address: 'Teststr. 6',
      licensePlate: 'HD-DD-004', carModel: 'Toyota Yaris', carColor: 'white',
      passwordHash: 'TestPass123!',
      submittedAt: new Date().toISOString(),
    },
  ]);
  if (prErr) throw new Error(`pending_registrations upsert: ${prErr.message}`);
  console.log('  ✓ pending_registrations');

  console.log('Seed complete.');
}

seed().catch(err => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
```

- [ ] **Step 2: Install `@supabase/supabase-js` as a devDependency** (needed by seed and teardown):

```bash
cd /Users/D069379/My_X/Park_Management
npm install --save-dev @supabase/supabase-js
```

- [ ] **Step 3: Commit:**

```bash
git add tests/fixtures/seed.js package.json package-lock.json
git commit -m "feat: add E2E seed script for staging database"
```

---

## Task 4: Create `tests/fixtures/teardown.js`

**Files:**
- Create: `tests/fixtures/teardown.js`

Wipes all staging tables after each E2E run. Deletes in dependency order (payments, incidents, pending_registrations, invites → spots, users). Also deletes Supabase Auth users.

- [ ] **Step 1: Create `tests/fixtures/teardown.js`:**

```js
// tests/fixtures/teardown.js
// Wipes all staging tables after E2E tests.
// Run after E2E tests: node tests/fixtures/teardown.js
// Requires: STAGING_SUPABASE_URL, STAGING_SUPABASE_SERVICE_KEY env vars.

import { createClient } from '@supabase/supabase-js';

const url = process.env.STAGING_SUPABASE_URL;
const key = process.env.STAGING_SUPABASE_SERVICE_KEY;

if (!url || !key) {
  console.error('Missing required env vars: STAGING_SUPABASE_URL, STAGING_SUPABASE_SERVICE_KEY');
  process.exit(1);
}

const supa = createClient(url, key, { auth: { persistSession: false } });

async function teardown() {
  console.log('Tearing down staging database...');

  // Delete in dependency order (child tables first)
  for (const table of ['payments', 'incidents', 'pending_registrations', 'invites', 'spots', 'users']) {
    // Supabase REST: delete all rows where id is not null (matches all rows)
    const res = await fetch(`${url}/rest/v1/${table}?id=not.is.null`, {
      method: 'DELETE',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) {
      const text = await res.text();
      console.warn(`  ! ${table}: ${text}`);
    } else {
      console.log(`  ✓ ${table} cleared`);
    }
  }

  // Delete all Auth users
  const { data, error } = await supa.auth.admin.listUsers();
  if (error) {
    console.warn('  ! could not list auth users:', error.message);
  } else {
    for (const user of data.users) {
      await supa.auth.admin.deleteUser(user.id);
    }
    console.log(`  ✓ auth users deleted (${data.users.length})`);
  }

  console.log('Teardown complete.');
}

teardown().catch(err => {
  console.error('Teardown failed:', err.message);
  process.exit(1);
});
```

- [ ] **Step 2: Run both scripts locally to verify** (requires real staging credentials in env):

```bash
# Only run if you have real staging credentials:
# STAGING_SUPABASE_URL=... STAGING_SUPABASE_SERVICE_KEY=... node tests/fixtures/teardown.js
```

- [ ] **Step 3: Commit:**

```bash
git add tests/fixtures/teardown.js
git commit -m "feat: add E2E teardown script to wipe staging database"
```

---

## Task 5: Verify end-to-end locally

This task verifies the full setup works locally before CI uses it.

- [ ] **Step 1: Export staging credentials to shell:**

```bash
export STAGING_SUPABASE_URL="https://YOUR_STAGING_PROJECT.supabase.co"
export STAGING_SUPABASE_ANON_KEY="YOUR_STAGING_ANON_KEY"
export STAGING_SUPABASE_SERVICE_KEY="YOUR_STAGING_SERVICE_KEY"
export STAGING_WORKER_URL="https://park-management-api-staging.YOUR_ACCOUNT.workers.dev"
export STAGING_ADMIN_PASSWORD="TestAdmin123!"
export STAGING_MASTER_PASSWORD="TestMaster123!"
```

- [ ] **Step 2: Run staging-config.js to overwrite js/config.js:**

```bash
node tests/fixtures/staging-config.js
```

Expected: `✓ js/config.js overwritten with staging credentials`

- [ ] **Step 3: Run seed.js:**

```bash
node tests/fixtures/seed.js
```

Expected: All ✓ lines, "Seed complete."

- [ ] **Step 4: Start the local server and verify login works:**

```bash
npx serve . --listen 3000 &
```

Open `http://localhost:3000` → login with `TEST-ADMIN` and `$STAGING_ADMIN_PASSWORD` → should reach admin panel.

- [ ] **Step 5: Run teardown.js:**

```bash
node tests/fixtures/teardown.js
```

Expected: All ✓ lines, "Teardown complete."

- [ ] **Step 6: Restore production js/config.js:**

```bash
git checkout js/config.js
```

- [ ] **Step 7: Push all changes:**

```bash
git push
```
