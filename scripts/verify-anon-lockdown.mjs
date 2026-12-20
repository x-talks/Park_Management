// Fails (exit 1) if the public anon key can read any row of a private table.
// CI runs it against production right after the schema is applied.
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_ANON_KEY=... node scripts/verify-anon-lockdown.mjs
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_ANON_KEY are required');
  process.exit(2);
}

const TABLES = ['users', 'payments', 'spots', 'invites', 'incidents', 'sessions', 'pending_registrations'];
const leaks = [];

for (const table of TABLES) {
  const res = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  const rows = res.ok ? await res.json() : []; // 401/403 = not readable, which is what we want
  console.log(`${table.padEnd(24)} HTTP ${res.status}  readable rows: ${rows.length > 0 ? 'YES' : 'none'}`);
  if (rows.length > 0) leaks.push(table);
}

if (leaks.length) {
  console.error(`\nPublicly readable without login: ${leaks.join(', ')}`);
  process.exit(1);
}
console.log('\nOK: the public key cannot read any private table.');
