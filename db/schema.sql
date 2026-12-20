-- Park Management Database Schema
-- Apply to staging: CI runs this before every E2E test run.
-- Apply to production: CI also runs this after staging E2E passes.
-- All DDL is idempotent: CREATE TABLE IF NOT EXISTS + ADD COLUMN IF NOT EXISTS.

-- ── Tables ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS spots (
  id               TEXT PRIMARY KEY,
  label            TEXT NOT NULL,
  state            TEXT NOT NULL DEFAULT 'free',
  reserved         BOOLEAN NOT NULL DEFAULT false,
  owned            BOOLEAN NOT NULL DEFAULT false,
  "monthlyRent"    INTEGER NOT NULL DEFAULT 80,
  "rentHistory"    JSONB,
  "assignedUserId" TEXT
);

-- Idempotent column additions for existing databases
ALTER TABLE spots ADD COLUMN IF NOT EXISTS owned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE spots ADD COLUMN IF NOT EXISTS "rentHistory" JSONB;

CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,
  username          TEXT UNIQUE NOT NULL,
  "authId"          UUID,
  name              TEXT,
  "lastName"        TEXT,
  "licensePlate"    TEXT,
  phone             TEXT,
  "carModel"        TEXT,
  "carColor"        TEXT,
  address           TEXT,
  role              TEXT NOT NULL,
  active            BOOLEAN NOT NULL DEFAULT true,
  "registeredAt"    DATE,
  "terminationDate" DATE,
  "assignedSpots"   JSONB,
  "pendingEdits"    JSONB,
  "passwordHash"    TEXT,
  "lastPassword"    TEXT
);

CREATE TABLE IF NOT EXISTS payments (
  id                  TEXT PRIMARY KEY,
  "spotId"            TEXT NOT NULL,
  "userId"            TEXT NOT NULL,
  month               INTEGER NOT NULL,
  year                INTEGER NOT NULL,
  type                TEXT NOT NULL,
  "paidDate"          DATE NOT NULL,
  "markedByAdminId"   TEXT NOT NULL,
  amount              NUMERIC(10,2)
);

CREATE TABLE IF NOT EXISTS invites (
  id              TEXT PRIMARY KEY,
  token           TEXT UNIQUE NOT NULL,
  "spotId"        TEXT NOT NULL,
  "expiresAt"     TIMESTAMPTZ NOT NULL,
  "usedBy"        TEXT,
  name            TEXT,
  "lastName"      TEXT,
  phone           TEXT,
  address         TEXT,
  "licensePlate"  TEXT,
  "carModel"      TEXT,
  "carColor"      TEXT
);

CREATE TABLE IF NOT EXISTS pending_registrations (
  id              TEXT PRIMARY KEY,
  token           TEXT UNIQUE NOT NULL,
  "spotId"        TEXT NOT NULL,
  name            TEXT,
  "lastName"      TEXT,
  "licensePlate"  TEXT,
  phone           TEXT,
  address         TEXT,
  "carModel"      TEXT,
  "carColor"      TEXT,
  "passwordHash"  TEXT,
  "submittedAt"   TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS incidents (
  id                  TEXT PRIMARY KEY,
  "spotId"            TEXT NOT NULL,
  "reportedByUserId"  TEXT NOT NULL,
  "observedPlate"     TEXT,
  note                TEXT,
  "imageUrl"          TEXT,
  "filePath"          TEXT,
  "reportedAt"        TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  "userId"      TEXT NOT NULL,
  "createdAt"   TIMESTAMPTZ NOT NULL,
  "lastSeenAt"  TIMESTAMPTZ NOT NULL,
  "userAgent"   TEXT,
  "ipAddress"   TEXT,
  "deviceType"  TEXT,
  "browser"     TEXT,
  "os"          TEXT,
  "revokedAt"   TIMESTAMPTZ
);

-- Idempotent column additions for existing sessions rows (none needed yet)

-- ── Helper function (avoids RLS recursion) ───────────────────────────────────

CREATE OR REPLACE FUNCTION is_admin_or_master()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM users
    WHERE users."authId"::text = auth.uid()::text
    AND users.role IN ('admin', 'master')
  )
$$;

-- ── RLS ───────────────────────────────────────────────────────────────────────

-- ── Column sync (existing databases) ─────────────────────────────────────────
-- CREATE TABLE IF NOT EXISTS is skipped when a table already exists, so a column
-- added to a definition above never reaches an older database (this is how
-- payments.amount went missing in production). Every column therefore also gets
-- an idempotent ADD COLUMN here; tests/unit/schema.test.js enforces it.
-- Constraints stay in the CREATE TABLE; these only heal a missing column.
ALTER TABLE spots ADD COLUMN IF NOT EXISTS label TEXT;
ALTER TABLE spots ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE spots ADD COLUMN IF NOT EXISTS reserved BOOLEAN;
ALTER TABLE spots ADD COLUMN IF NOT EXISTS "monthlyRent" INTEGER;
ALTER TABLE spots ADD COLUMN IF NOT EXISTS "assignedUserId" TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "authId" UUID;
ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "lastName" TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "licensePlate" TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "carModel" TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "carColor" TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "registeredAt" DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "terminationDate" DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "assignedSpots" JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "pendingEdits" JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS "lastPassword" TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS "spotId" TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS month INTEGER;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS year INTEGER;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS type TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS "paidDate" DATE;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS "markedByAdminId" TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS amount NUMERIC(10,2);
ALTER TABLE invites ADD COLUMN IF NOT EXISTS token TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "spotId" TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMPTZ;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "usedBy" TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "lastName" TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "licensePlate" TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "carModel" TEXT;
ALTER TABLE invites ADD COLUMN IF NOT EXISTS "carColor" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS token TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "spotId" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "lastName" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "licensePlate" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "carModel" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "carColor" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
ALTER TABLE pending_registrations ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMPTZ;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS "spotId" TEXT;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS "reportedByUserId" TEXT;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS "observedPlate" TEXT;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS note TEXT;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS "filePath" TEXT;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS "reportedAt" TIMESTAMPTZ;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMPTZ;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMPTZ;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "userAgent" TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "ipAddress" TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "deviceType" TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "browser" TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "os" TEXT;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS "revokedAt" TIMESTAMPTZ;

ALTER TABLE spots ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- Remove policies this file does not define. DROP POLICY IF EXISTS below only removes
-- policies of the same name, so a permissive policy left over from an earlier version of
-- the database stays in force and can expose a table. The list must match the policies
-- below; tests/unit/rls-policies.test.js enforces it.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('spots', 'users', 'payments', 'invites', 'pending_registrations', 'incidents', 'sessions')
      AND policyname <> ALL (ARRAY[
      'Authenticated users can read spots',
      'Admins and masters can modify spots',
      'Anon users can read the spot of their invite',
      'Users can read own row',
      'Admins and masters can modify users',
      'Renters can update own pendingEdits',
      'Authenticated users can read payments',
      'Admins and masters can modify payments',
      'Authenticated users can read invites',
      'Anon users can read invites by token',
      'Admins and masters can modify invites',
      'Anon users can insert pending registrations',
      'Admins and masters can manage pending registrations',
      'Authenticated users can read incidents',
      'Authenticated users can insert incidents',
      'Admins and masters can delete incidents',
      'Admins can manage sessions'
    ])
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- spots
DROP POLICY IF EXISTS "Authenticated users can read spots" ON spots;
CREATE POLICY "Authenticated users can read spots" ON spots
  FOR SELECT TO authenticated USING (true);

-- The registration page shows the spot label and rent before login. Anon may read only the
-- spot of the invite whose token it sends in the x-invite-token header, never the whole table.
DROP POLICY IF EXISTS "Anon users can read the spot of their invite" ON spots;
CREATE POLICY "Anon users can read the spot of their invite" ON spots
  FOR SELECT TO anon
  USING (id IN (
    SELECT "spotId" FROM invites
    WHERE token = (current_setting('request.headers', true)::json ->> 'x-invite-token')
  ));

DROP POLICY IF EXISTS "Admins and masters can modify spots" ON spots;
CREATE POLICY "Admins and masters can modify spots" ON spots
  FOR ALL TO authenticated
  USING (is_admin_or_master());

-- users
DROP POLICY IF EXISTS "Users can read own row" ON users;
CREATE POLICY "Users can read own row" ON users
  FOR SELECT TO authenticated
  USING (
    "authId"::text = auth.uid()::text
    OR is_admin_or_master()
  );

DROP POLICY IF EXISTS "Admins and masters can modify users" ON users;
CREATE POLICY "Admins and masters can modify users" ON users
  FOR ALL TO authenticated
  USING (is_admin_or_master());

DROP POLICY IF EXISTS "Renters can update own pendingEdits" ON users;
CREATE POLICY "Renters can update own pendingEdits" ON users
  FOR UPDATE TO authenticated
  USING ("authId"::text = auth.uid()::text);

-- payments
DROP POLICY IF EXISTS "Authenticated users can read payments" ON payments;
CREATE POLICY "Authenticated users can read payments" ON payments
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins and masters can modify payments" ON payments;
CREATE POLICY "Admins and masters can modify payments" ON payments
  FOR ALL TO authenticated
  USING (is_admin_or_master());

-- invites
DROP POLICY IF EXISTS "Authenticated users can read invites" ON invites;
CREATE POLICY "Authenticated users can read invites" ON invites
  FOR SELECT TO authenticated USING (true);

-- Anon may read only the invite whose token it sends in the x-invite-token header
-- (both registration pages do). USING (true) let anyone list every invite and token.
DROP POLICY IF EXISTS "Anon users can read invites by token" ON invites;
CREATE POLICY "Anon users can read invites by token" ON invites
  FOR SELECT TO anon
  USING (token = (current_setting('request.headers', true)::json ->> 'x-invite-token'));

DROP POLICY IF EXISTS "Admins and masters can modify invites" ON invites;
CREATE POLICY "Admins and masters can modify invites" ON invites
  FOR ALL TO authenticated
  USING (is_admin_or_master());

-- pending_registrations
DROP POLICY IF EXISTS "Anon users can insert pending registrations" ON pending_registrations;
CREATE POLICY "Anon users can insert pending registrations" ON pending_registrations
  FOR INSERT TO anon WITH CHECK (true);

DROP POLICY IF EXISTS "Admins and masters can manage pending registrations" ON pending_registrations;
CREATE POLICY "Admins and masters can manage pending registrations" ON pending_registrations
  FOR ALL TO authenticated
  USING (is_admin_or_master());

-- incidents
DROP POLICY IF EXISTS "Authenticated users can read incidents" ON incidents;
CREATE POLICY "Authenticated users can read incidents" ON incidents
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert incidents" ON incidents;
CREATE POLICY "Authenticated users can insert incidents" ON incidents
  FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Admins and masters can delete incidents" ON incidents;
CREATE POLICY "Admins and masters can delete incidents" ON incidents
  FOR DELETE TO authenticated
  USING (is_admin_or_master());

-- sessions
DROP POLICY IF EXISTS "Admins can manage sessions" ON sessions;
CREATE POLICY "Admins can manage sessions" ON sessions
  FOR ALL TO authenticated USING (is_admin_or_master());

-- ── Storage ───────────────────────────────────────────────────────────────────

-- Create incidents bucket if it doesn't exist (idempotent)
INSERT INTO storage.buckets (id, name, public)
VALUES ('incidents', 'incidents', true)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload to incidents bucket
DROP POLICY IF EXISTS "Authenticated users can upload incident images" ON storage.objects;
CREATE POLICY "Authenticated users can upload incident images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'incidents');

-- Allow public read of incident images
DROP POLICY IF EXISTS "Public can read incident images" ON storage.objects;
CREATE POLICY "Public can read incident images" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'incidents');
