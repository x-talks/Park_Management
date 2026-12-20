// Row-level security is the only thing standing between the public anon key (it is in the
// site's JavaScript) and the data. These checks keep db/schema.sql from drifting back to
// a state where a table is readable without logging in.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const sql = readFileSync(resolve(root, 'db/schema.sql'), 'utf8');

const PUBLIC_TABLES = ['spots', 'users', 'payments', 'invites', 'pending_registrations', 'incidents', 'sessions'];
const NEVER_ANON = ['users', 'payments', 'incidents', 'sessions'];

const policies = [...sql.matchAll(/CREATE POLICY "([^"]+)" ON ([\w.]+)([\s\S]*?);/g)]
  .map((m) => ({ name: m[1], table: m[2], body: m[3] }))
  .filter((p) => PUBLIC_TABLES.includes(p.table));

describe('db/schema.sql policies', () => {
  it('finds the policies it is meant to check', () => {
    expect(policies.length).toBe(17);
  });

  it('every policy names its role (an omitted TO clause means PUBLIC, including anon)', () => {
    for (const p of policies) expect(p.body, p.name).toMatch(/\bTO (authenticated|anon)\b/);
  });

  it.each(NEVER_ANON)('%s is never readable or writable by anon', (table) => {
    for (const p of policies.filter((x) => x.table === table)) {
      expect(p.body, p.name).not.toMatch(/\bTO anon\b/);
    }
  });

  it('anon can read an invite only by the token it sends in a header', () => {
    const anon = policies.find((p) => p.name === 'Anon users can read invites by token');
    expect(anon.body).toMatch(/x-invite-token/);
    expect(anon.body).not.toMatch(/USING \(true\)/i);
  });

  it('anon can read a spot only through the invite token it presents', () => {
    const anon = policies.filter((p) => p.table === 'spots' && /\bTO anon\b/.test(p.body));
    expect(anon.map((p) => p.name)).toEqual(['Anon users can read the spot of their invite']);
    expect(anon[0].body).toMatch(/x-invite-token/);
    expect(anon[0].body).not.toMatch(/USING \(true\)/i);
  });

  it('the cleanup list matches the policies this file defines (nothing else survives a deploy)', () => {
    const block = sql.match(/DO \$\$[\s\S]*?ARRAY\[([\s\S]*?)\]\)/)?.[1] ?? '';
    const listed = [...block.matchAll(/'((?:[^']|'')+)'/g)].map((m) => m[1].replace(/''/g, "'")).sort();
    expect(listed).toEqual(policies.map((p) => p.name).sort());
  });

  it('the cleanup covers every public table', () => {
    const tables = sql.match(/tablename IN \(([^)]*)\)/)?.[1] ?? '';
    for (const t of PUBLIC_TABLES) expect(tables).toContain(`'${t}'`);
  });
});

describe('invite readers send the token header the policy requires', () => {
  it('vanilla js/invite.js (invite and its spot)', () => {
    const src = readFileSync(resolve(root, 'js/invite.js'), 'utf8');
    expect(src.match(/'x-invite-token':\s*token/g)).toHaveLength(2);
  });
  it('register.html reads the spot through readInviteSpot, not an open spots read', () => {
    const html = readFileSync(resolve(root, 'register.html'), 'utf8');
    expect(html).toContain('readInviteSpot(token, invite.spotId)');
    expect(html).not.toMatch(/readFile\('data\/spots\.json'\)/);
    expect(html, 'a leftover use of the removed `spots` variable breaks the Done step').not.toMatch(/\bspots\.find\(/);
  });
  it('Svelte getInviteByToken', () => {
    expect(readFileSync(resolve(root, 'svelte-app/src/lib/api/supabase.ts'), 'utf8')).toMatch(/'x-invite-token':\s*token/);
  });
});
