// Guards the vanilla-app hardening: one shared CSP on every page, and every
// icon the pages ask for must exist in js/icons.js (a missing one renders blank).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const read = (f) => readFileSync(resolve(root, f), 'utf8');

const PAGES = [
  'index.html', 'admin.html', 'parking.html', 'payments.html',
  'profile.html', 'incident.html', 'invite.html', 'register.html',
];

const cspOf = (html) => html.match(/Content-Security-Policy"\s+content="([^"]*)"/)?.[1];

describe('Content-Security-Policy', () => {
  const reference = cspOf(read('index.html'));

  it('index.html defines a policy', () => {
    expect(reference).toBeTruthy();
  });

  it.each(PAGES)('%s carries the same policy as index.html', (page) => {
    expect(cspOf(read(page))).toBe(reference);
  });

  it('allows the backend hosts the app really calls (prod and staging)', () => {
    const config = read('js/config.js');
    const hosts = config.match(/https:\/\/[a-z0-9.-]+/g) ?? [];
    expect(hosts.length).toBeGreaterThan(0);
    const connect = reference.match(/connect-src ([^;]*)/)[1].split(' ');
    for (const host of hosts) {
      const allowed = connect.some((src) =>
        src === host || (src.startsWith('https://*.') && host.endsWith(src.slice('https://*'.length))));
      expect(allowed, `${host} must be allowed by connect-src`).toBe(true);
    }
  });

  it('blocks plugins and external base URIs', () => {
    expect(reference).toContain("object-src 'none'");
    expect(reference).toContain("base-uri 'self'");
  });
});

describe('icons.js covers every icon the pages use', () => {
  const defined = new Set([
    ...read('js/icons.js').matchAll(/^\s*'([a-z0-9-]+)':/gm),
    ...read('js/icons.js').matchAll(/^ICONS\['([a-z0-9-]+)'\]\s*=/gm),
  ].map((m) => m[1]));

  const admin = read('admin.html');
  const used = new Set([
    // literal <i data-lucide="x"> in every page
    ...PAGES.flatMap((p) => [...read(p).matchAll(/data-lucide="([a-z0-9-]+)"/g)].map((m) => m[1])),
    // emoji -> icon table used by iconBtn()
    ...[...(admin.match(/ICON_MAP = \{([\s\S]*?)\};/)?.[1] ?? '').matchAll(/:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]),
    // dashboard stat cards: icon: 'users'
    ...[...admin.matchAll(/icon:\s*'([a-z][a-z0-9-]+)'/g)].map((m) => m[1]),
  ]);

  it('finds the icons it is meant to check', () => {
    expect(defined.size).toBeGreaterThan(10);
    expect(used.size).toBeGreaterThan(10);
  });

  it.each([...used].sort())('"%s" is defined', (name) => {
    expect(defined.has(name)).toBe(true);
  });
});
