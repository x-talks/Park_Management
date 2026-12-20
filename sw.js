// sw.js — service worker for PWA installability + offline fallback
//
// Strategy: NETWORK-FIRST for the app shell (HTML/CSS/JS). When online, users
// always get the freshly deployed files; the cache is only a fallback for
// offline use. This prevents the classic "deployed but users still see the old
// version" problem caused by cache-first serving.
//
// The CACHE value below is a placeholder for local development. CI replaces it
// with the commit SHA on every deploy (.github/scripts/assemble-site.sh), so the
// `activate` handler purges stale caches without any manual bump. Keep this
// exact `const CACHE = 'pm-...';` line format: the stamping step depends on it.
const CACHE = 'pm-dev';
// Relative paths — the site is served under a GitHub Pages project subpath
// (/Park_Management/), so absolute "/index.html" would 404. Relative paths
// resolve against the SW scope, which is the subpath.
const SHELL = [
  './',
  './index.html',
  './parking.html',
  './incident.html',
  './admin.html',
  './profile.html',
  './register.html',
  './css/style.css',
  './js/config.js',
  './js/fetch-timeout.js',
  './js/api.js',
  './js/auth.js',
  './js/i18n.js',
  './js/i18n/en.js',
  './js/i18n/de.js',
  './js/i18n/tr.js',
  './js/modal.js',
  './js/toast.js',
  './js/theme.js',
  './js/icons.js',
  './js/parking.js',
  './js/admin.js',
  './logo.png',
  './icon-192.png',
  './manifest.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first for same-origin GET (app shell). Fall back to cache offline.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Skip non-GET and cross-origin (Supabase, worker, CDN) — let them hit network directly.
  if (e.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    fetch(e.request)
      .then(res => {
        // Cache a fresh copy of successful responses for offline fallback.
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
