// Opens logged-in Chrome windows (master + renter) for manual testing.
// Usage: node scripts/open-sessions.mjs [vanilla|svelte|both] [baseUrl]
// Credentials come from .env.production (gitignored): PROD_{MASTER,RENTER}_{USER,PASSWORD}
import { readFileSync } from 'fs';
import { chromium } from 'playwright';

const W = 760, H = 520;
const app = process.argv[2] || 'vanilla';
const base = (process.argv[3] || 'https://x-talks.github.io/Park_Management').replace(/\/$/, '');

function loadEnv(path) {
  return Object.fromEntries(
    readFileSync(path, 'utf8').split('\n')
      .filter(l => /^[A-Z_]+=/.test(l))
      .map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])
  );
}

const env = loadEnv(new URL('../.env.production', import.meta.url));
const roles = [
  { role: 'master', user: env.PROD_MASTER_USER, pass: env.PROD_MASTER_PASSWORD },
  { role: 'renter', user: env.PROD_RENTER_USER, pass: env.PROD_RENTER_PASSWORD },
];
const apps = app === 'both' ? ['vanilla', 'svelte'] : [app];

const windows = apps.flatMap((a, row) => roles.map((r, col) => ({
  ...r, label: `${a} ${r.role}`, url: a === 'svelte' ? `${base}/svelte/` : `${base}/`,
  x: col * W, y: row * H,
})));

async function open({ label, url, user, pass, x, y }) {
  const browser = await chromium.launch({
    headless: false, channel: 'chrome',
    args: [`--window-position=${x},${y}`, `--window-size=${W},${H}`],
  });
  const page = await (await browser.newContext({ viewport: null })).newPage();
  await page.goto(url);
  await page.locator('#username').fill(user);
  await page.locator('#password').fill(pass);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(u => !/\/(index\.html)?$|\/svelte\/$/.test(u.pathname), { timeout: 30_000 })
    .catch(() => {});
  console.log(`${label}: ${page.url()}`);
}

await Promise.all(windows.map(open));
console.log('Close the windows or press Ctrl+C to end.');
await new Promise(() => {});
