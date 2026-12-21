// Builds svelte-app with the PRODUCTION base path and serves it like GitHub Pages does
// (under /Park_Management/svelte). `vite preview` cannot do this. Used by
// playwright.svelte-base.config.js; stays in the foreground until Playwright stops it.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const BASE = '/Park_Management/svelte';
const PORT = process.env.BASE_E2E_PORT ?? '4175';
const app = resolve(import.meta.dirname, '../svelte-app');

const build = spawnSync('npm', ['run', 'build'], {
  cwd: app,
  stdio: 'inherit',
  env: {
    ...process.env,
    BASE_PATH: BASE,
    VITE_SUPABASE_URL: process.env.STAGING_SUPABASE_URL ?? '',
    VITE_SUPABASE_ANON_KEY: process.env.STAGING_SUPABASE_ANON_KEY ?? '',
    VITE_WORKER_URL: process.env.STAGING_WORKER_URL ?? '',
  },
});
if (build.status !== 0) process.exit(build.status ?? 1);

const root = mkdtempSync(join(tmpdir(), 'pm-base-'));
mkdirSync(join(root, BASE), { recursive: true });
cpSync(join(app, 'build'), join(root, BASE), { recursive: true });

const server = spawn('npx', ['serve', root, '-l', PORT, '--no-clipboard'], { stdio: 'inherit' });
const stop = () => { server.kill(); rmSync(root, { recursive: true, force: true }); };
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { stop(); process.exit(0); });
server.on('exit', (code) => { rmSync(root, { recursive: true, force: true }); process.exit(code ?? 0); });
