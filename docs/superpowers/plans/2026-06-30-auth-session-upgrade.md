# Auth Session Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `sessionStorage` with `localStorage` for persistent login, add a proactive JWT refresh timer so tokens never expire mid-session, and add an inline re-auth modal so that if the refresh token itself is dead the user re-authenticates in place without losing page state.

**Architecture:** All session data moves to `localStorage` (js/auth.js + js/api.js). On login, decode the JWT `exp` field and schedule a `setTimeout` to silently refresh 60 s before expiry; on refresh, reschedule. A global `_reauth()` promise gate in `api.js` shows a modal overlay when refresh fails — callers block until the user re-auths, then the original request retries automatically. The modal is injected into the DOM once and reused.

**Tech Stack:** Vanilla JS, `localStorage`, Supabase `/auth/v1/token?grant_type=refresh_token`, CSS custom properties.

**No new files** — changes are additive to `js/auth.js`, `js/api.js`, and `css/style.css`.

---

## File Map

| File | What changes |
|------|-------------|
| `js/auth.js` | `login()` stores to `localStorage`; new `scheduleRefresh(accessToken)` exported; `logout()` clears `localStorage` |
| `js/api.js` | `_accessToken()` reads `localStorage`; `_tryRefresh()` reschedules timer after success; `_clearSession()` replaced by `_handleAuthFailure()` which shows re-auth modal; `workerRequest` blocks on modal promise instead of redirecting |
| `css/style.css` | Re-auth modal styles appended at end of file |

---

## Task 1: Migrate storage from sessionStorage to localStorage

**Files:**
- Modify: `js/auth.js`
- Modify: `js/api.js`

### Current state of js/auth.js (full file — replace entirely):

```js
// js/auth.js

async function login(username, password) {
  const { accessToken, refreshToken, user } = await workerRequest('POST', '/auth/login', {
    username: username.trim().toUpperCase(),
    password,
  });
  sessionStorage.setItem('pm_access_token', accessToken);
  if (refreshToken) sessionStorage.setItem('pm_refresh_token', refreshToken);
  sessionStorage.setItem('pm_user', JSON.stringify(user));
  return user;
}

function getSession() {
  const raw = sessionStorage.getItem('pm_user');
  return raw ? JSON.parse(raw) : null;
}

function requireAuth(minRole) {
  const order = { renter: 0, admin: 1, master: 2 };
  const user = getSession();
  if (!user || order[user.role] < order[minRole]) {
    location.href = 'index.html';
    return null;
  }
  return user;
}

function logout() {
  workerRequest('POST', '/auth/logout').catch(() => {});
  sessionStorage.removeItem('pm_access_token');
  sessionStorage.removeItem('pm_refresh_token');
  sessionStorage.removeItem('pm_user');
  location.href = 'index.html';
}
```

- [ ] **Step 1: Replace `js/auth.js` entirely with:**

```js
// js/auth.js

async function login(username, password) {
  const { accessToken, refreshToken, user } = await workerRequest('POST', '/auth/login', {
    username: username.trim().toUpperCase(),
    password,
  });
  localStorage.setItem('pm_access_token', accessToken);
  if (refreshToken) localStorage.setItem('pm_refresh_token', refreshToken);
  localStorage.setItem('pm_user', JSON.stringify(user));
  scheduleRefresh(accessToken);
  return user;
}

function getSession() {
  const raw = localStorage.getItem('pm_user');
  return raw ? JSON.parse(raw) : null;
}

function requireAuth(minRole) {
  const order = { renter: 0, admin: 1, master: 2 };
  const user = getSession();
  if (!user || order[user.role] < order[minRole]) {
    location.href = 'index.html';
    return null;
  }
  return user;
}

function logout() {
  workerRequest('POST', '/auth/logout').catch(() => {});
  _cancelRefreshTimer();
  localStorage.removeItem('pm_access_token');
  localStorage.removeItem('pm_refresh_token');
  localStorage.removeItem('pm_user');
  location.href = 'index.html';
}
```

- [ ] **Step 2: In `js/api.js`, change `_accessToken()` to read from `localStorage`:**

Find:
```js
function _accessToken() {
  return sessionStorage.getItem('pm_access_token');
}
```

Replace with:
```js
function _accessToken() {
  return localStorage.getItem('pm_access_token');
}
```

- [ ] **Step 3: In `js/api.js`, change `_tryRefresh()` to read/write `localStorage`:**

Find:
```js
  const refreshToken = sessionStorage.getItem('pm_refresh_token');
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${CONFIG.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        'apikey': CONFIG.supabaseKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data.access_token) return false;
    sessionStorage.setItem('pm_access_token', data.access_token);
    if (data.refresh_token) sessionStorage.setItem('pm_refresh_token', data.refresh_token);
    return true;
```

Replace with:
```js
  const refreshToken = localStorage.getItem('pm_refresh_token');
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${CONFIG.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        'apikey': CONFIG.supabaseKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data.access_token) return false;
    localStorage.setItem('pm_access_token', data.access_token);
    if (data.refresh_token) localStorage.setItem('pm_refresh_token', data.refresh_token);
    scheduleRefresh(data.access_token);
    return true;
```

- [ ] **Step 4: In `js/api.js`, change `_clearSession()` to clear `localStorage`:**

Find:
```js
function _clearSession() {
  sessionStorage.removeItem('pm_access_token');
  sessionStorage.removeItem('pm_refresh_token');
  sessionStorage.removeItem('pm_user');
  location.href = 'index.html';
}
```

Replace with:
```js
function _clearSession() {
  _cancelRefreshTimer();
  localStorage.removeItem('pm_access_token');
  localStorage.removeItem('pm_refresh_token');
  localStorage.removeItem('pm_user');
  location.href = 'index.html';
}
```

- [ ] **Step 5: In `js/api.js`, change `_headers()` to read from `localStorage` (it calls `_accessToken()` which is already fixed, but also check the `_checkExpired` redirect clears localStorage):**

In `_checkExpired`, replace:
```js
    _clearSession();
```
This is already calling `_clearSession()` which we fixed above — no additional change needed here.

- [ ] **Step 6: Commit**

```bash
cd /Users/D069379/My_X/Park_Management
git add js/auth.js js/api.js
git commit -m "fix: migrate session storage from sessionStorage to localStorage"
```

---

## Task 2: Proactive refresh timer

**Files:**
- Modify: `js/api.js` (add timer functions before `_tryRefresh`)

The timer decodes the JWT `exp` claim (base64url decode of the middle part), calculates milliseconds until 60 s before expiry, and calls `_tryRefresh()` at that time. On page load, if a token already exists in localStorage, schedule a refresh for it immediately.

- [ ] **Step 1: In `js/api.js`, add timer functions immediately after the `_headers()` function (after line `'Prefer': 'return=representation'` closing brace). Insert this block:**

```js
// ── Proactive refresh timer ───────────────────────────────────────────────────
let _refreshTimer = null;

function _cancelRefreshTimer() {
  if (_refreshTimer) { clearTimeout(_refreshTimer); _refreshTimer = null; }
}

function scheduleRefresh(accessToken) {
  _cancelRefreshTimer();
  try {
    const payload = JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const expiresAt = payload.exp * 1000; // ms
    const refreshAt = expiresAt - 60_000; // 60 s before expiry
    const delay = refreshAt - Date.now();
    if (delay <= 0) {
      // Already expired or about to — refresh immediately
      _tryRefresh().catch(() => {});
      return;
    }
    _refreshTimer = setTimeout(async () => {
      const ok = await _tryRefresh();
      if (!ok) {
        // Refresh token dead — show re-auth modal proactively
        _handleAuthFailure(() => {});
      }
    }, delay);
  } catch (_) {
    // Malformed token — ignore, reactive refresh will handle it
  }
}

// On page load: if a stored token exists, schedule refresh for it
(function _initRefreshOnLoad() {
  const token = localStorage.getItem('pm_access_token');
  if (token) scheduleRefresh(token);
})();
```

- [ ] **Step 2: Verify `scheduleRefresh` is called from `_tryRefresh` (already added in Task 1 Step 3) and from `login()` (already added in Task 1 Step 1).**

- [ ] **Step 3: Commit**

```bash
cd /Users/D069379/My_X/Park_Management
git add js/api.js
git commit -m "feat: proactive JWT refresh timer — refreshes 60s before expiry"
```

---

## Task 3: Inline re-auth modal CSS

**Files:**
- Modify: `css/style.css` (append at end of file)

- [ ] **Step 1: Append the following block to the end of `css/style.css`:**

```css
/* ── Re-auth modal ───────────────────────────────────────────────────────────── */
#reauth-overlay {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  align-items: center;
  justify-content: center;
}

#reauth-overlay.active {
  display: flex;
}

#reauth-card {
  background: var(--bg-card);
  border: 1px solid rgba(255, 255, 255, 0.10);
  border-radius: var(--radius);
  padding: 2rem;
  width: min(380px, 90vw);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

#reauth-card h2 {
  font-size: 1.1rem;
  font-weight: 700;
  margin: 0;
  color: var(--text-primary);
}

#reauth-card p {
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin: 0;
}

#reauth-card .form-group {
  margin: 0;
}

#reauth-error {
  font-size: 0.82rem;
  color: var(--red);
  display: none;
}

#reauth-submit {
  width: 100%;
}
```

- [ ] **Step 2: Commit**

```bash
cd /Users/D069379/My_X/Park_Management
git add css/style.css
git commit -m "feat: add re-auth modal overlay CSS"
```

---

## Task 4: Inline re-auth modal JS + wire into workerRequest

**Files:**
- Modify: `js/api.js`

The modal HTML is injected once into `<body>` on first use. When `workerRequest` or the timer detects the refresh token is dead, `_handleAuthFailure(retryFn)` is called — it shows the modal and returns a Promise that resolves when the user successfully re-authenticates. After success, `retryFn()` is called to retry the original operation.

- [ ] **Step 1: In `js/api.js`, replace `_clearSession()` (the version from Task 1 that redirects) with a new `_handleAuthFailure` function AND update `workerRequest` to use it. Find and replace this entire block:**

Find:
```js
function _clearSession() {
  _cancelRefreshTimer();
  localStorage.removeItem('pm_access_token');
  localStorage.removeItem('pm_refresh_token');
  localStorage.removeItem('pm_user');
  location.href = 'index.html';
}
```

Replace with:
```js
function _clearSession() {
  _cancelRefreshTimer();
  localStorage.removeItem('pm_access_token');
  localStorage.removeItem('pm_refresh_token');
  localStorage.removeItem('pm_user');
}

// Re-auth modal: shown when refresh token is dead.
// Returns a Promise that resolves after the user successfully re-authenticates.
let _reauthPromise = null;

function _handleAuthFailure() {
  // If already showing, return the same promise (don't stack modals)
  if (_reauthPromise) return _reauthPromise;

  _clearSession();

  // Inject modal HTML once
  if (!document.getElementById('reauth-overlay')) {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="reauth-overlay">
        <div id="reauth-card">
          <h2>Session expired</h2>
          <p>Your session has expired. Please enter your password to continue.</p>
          <div class="form-group">
            <label>Password</label>
            <input id="reauth-password" type="password" autocomplete="current-password" placeholder="Your password"/>
          </div>
          <span id="reauth-error"></span>
          <button id="reauth-submit">Sign in again</button>
        </div>
      </div>
    `);
  }

  const overlay  = document.getElementById('reauth-overlay');
  const pwInput  = document.getElementById('reauth-password');
  const errEl    = document.getElementById('reauth-error');
  const submitBtn = document.getElementById('reauth-submit');

  overlay.classList.add('active');
  pwInput.value = '';
  errEl.style.display = 'none';
  submitBtn.disabled = false;
  setTimeout(() => pwInput.focus(), 50);

  _reauthPromise = new Promise(resolve => {
    async function attempt() {
      const password = pwInput.value;
      if (!password) return;
      submitBtn.disabled = true;
      errEl.style.display = 'none';
      try {
        // Get the username from the stored user (before we cleared session)
        // We read from localStorage first; if gone, fall back to reading the
        // pm_user that was stored before _clearSession wiped it — so we keep
        // a local copy before clearing.
        const user = await workerRequest('POST', '/auth/login', {
          username: _pendingUsername,
          password,
        });
        overlay.classList.remove('active');
        _reauthPromise = null;
        resolve();
      } catch (e) {
        errEl.textContent = e.message || 'Incorrect password';
        errEl.style.display = 'block';
        submitBtn.disabled = false;
      }
    }

    submitBtn.onclick = attempt;
    pwInput.onkeydown = e => { if (e.key === 'Enter') attempt(); };
  });

  return _reauthPromise;
}
```

The implementation above has a flaw: `_pendingUsername` isn't defined. We need to capture the username before clearing the session. Fix the approach — save the username before `_clearSession()` wipes localStorage.

**Full corrected replacement for `_clearSession` + `_handleAuthFailure`:**

Find the block you just wrote and replace it with this corrected version:

```js
function _clearSession() {
  _cancelRefreshTimer();
  localStorage.removeItem('pm_access_token');
  localStorage.removeItem('pm_refresh_token');
  localStorage.removeItem('pm_user');
}

// Re-auth modal: shown when refresh token is dead.
// Returns a Promise that resolves after the user successfully re-authenticates.
let _reauthPromise = null;

function _handleAuthFailure() {
  if (_reauthPromise) return _reauthPromise;

  // Capture username before clearing session
  let username = null;
  try {
    const raw = localStorage.getItem('pm_user');
    if (raw) {
      const u = JSON.parse(raw);
      username = u.licensePlate || u.username || null;
    }
  } catch (_) {}

  _clearSession();

  // Inject modal HTML once
  if (!document.getElementById('reauth-overlay')) {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="reauth-overlay">
        <div id="reauth-card">
          <h2>Session expired</h2>
          <p>Your session has expired. Please enter your password to continue.</p>
          <div class="form-group">
            <label>Password</label>
            <input id="reauth-password" type="password" autocomplete="current-password" placeholder="Your password"/>
          </div>
          <span id="reauth-error"></span>
          <button id="reauth-submit">Sign in again</button>
        </div>
      </div>
    `);
  }

  const overlay   = document.getElementById('reauth-overlay');
  const pwInput   = document.getElementById('reauth-password');
  const errEl     = document.getElementById('reauth-error');
  const submitBtn = document.getElementById('reauth-submit');

  overlay.classList.add('active');
  pwInput.value = '';
  errEl.style.display = 'none';
  submitBtn.disabled = false;
  setTimeout(() => pwInput.focus(), 50);

  _reauthPromise = new Promise(resolve => {
    async function attempt() {
      const password = pwInput.value;
      if (!password) return;
      submitBtn.disabled = true;
      errEl.style.display = 'none';
      try {
        const { accessToken, refreshToken, user } = await fetch(
          `${CONFIG.workerUrl}/auth/login`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: username ? username.trim().toUpperCase() : '', password }),
          }
        ).then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(new Error(d.error || 'Login failed'))));

        localStorage.setItem('pm_access_token', accessToken);
        if (refreshToken) localStorage.setItem('pm_refresh_token', refreshToken);
        localStorage.setItem('pm_user', JSON.stringify(user));
        scheduleRefresh(accessToken);

        overlay.classList.remove('active');
        _reauthPromise = null;
        resolve();
      } catch (e) {
        errEl.textContent = e.message || 'Incorrect password';
        errEl.style.display = 'block';
        submitBtn.disabled = false;
      }
    }

    submitBtn.onclick = attempt;
    pwInput.onkeydown = e => { if (e.key === 'Enter') attempt(); };
  });

  return _reauthPromise;
}
```

- [ ] **Step 2: Update `workerRequest` to call `_handleAuthFailure` and retry instead of just throwing. Find:**

```js
  // Token expired — try refresh once, then retry
  if (res.status === 401) {
    const refreshed = await _tryRefresh();
    if (!refreshed) { _clearSession(); throw new Error('Session expired'); }
    res = await _doRequest();
    if (res.status === 401) { _clearSession(); throw new Error('Session expired'); }
  }
```

Replace with:
```js
  // Token expired — try silent refresh first, then re-auth modal as fallback
  if (res.status === 401) {
    const refreshed = await _tryRefresh();
    if (!refreshed) {
      await _handleAuthFailure();
      // User re-authenticated — retry the original request with the new token
      res = await _doRequest();
      if (res.status === 401) { _clearSession(); location.href = 'index.html'; throw new Error('Session expired'); }
    } else {
      res = await _doRequest();
      if (res.status === 401) {
        await _handleAuthFailure();
        res = await _doRequest();
        if (res.status === 401) { _clearSession(); location.href = 'index.html'; throw new Error('Session expired'); }
      }
    }
  }
```

- [ ] **Step 3: Update `_checkExpired` to use `_handleAuthFailure` too. Since `_checkExpired` is called from direct Supabase REST calls (not workerRequest), and those use the anon key by default, a 401 there is unusual. Keep it simple — just redirect for those:**

The current `_checkExpired` already calls `_clearSession()` + redirect. Leave it as a redirect (direct Supabase calls use anon key so 401 there means RLS blocked, not token expiry — redirect is correct). No change needed here.

- [ ] **Step 4: Also update the timer's failure path to call `_handleAuthFailure` (it already does in Task 2 Step 1 — verify the timer calls `_handleAuthFailure(() => {})`).**

In Task 2, the timer calls:
```js
_handleAuthFailure(() => {});
```

Update it to just:
```js
_handleAuthFailure();
```
(The signature changed — no callback arg needed, it returns a Promise now.)

Find in `js/api.js`:
```js
        _handleAuthFailure(() => {});
```
Replace with:
```js
        _handleAuthFailure();
```

- [ ] **Step 5: Self-review — read the full api.js and verify:**
  - `_accessToken()` reads from `localStorage`
  - `_tryRefresh()` reads/writes `localStorage` and calls `scheduleRefresh()`
  - `scheduleRefresh()` is defined before `_tryRefresh()` (or at least hoisted — JS functions are hoisted but `let _refreshTimer` must be before use)
  - `_handleAuthFailure()` captures username before `_clearSession()`
  - `workerRequest` awaits `_handleAuthFailure()` and retries
  - No remaining `sessionStorage` references in `api.js`

- [ ] **Step 6: Commit**

```bash
cd /Users/D069379/My_X/Park_Management
git add js/api.js
git commit -m "feat: inline re-auth modal when refresh token is dead"
```

---

## Task 5: i18n strings for re-auth modal + on-load schedule

**Files:**
- Modify: `js/i18n/en.js`, `js/i18n/de.js`, `js/i18n/tr.js`
- Modify: `js/api.js` (use i18n strings in modal HTML — but since api.js loads before i18n.js, use data-i18n attributes and call applyPage() after inject, OR hardcode strings in all 3 languages)

**Decision:** The re-auth modal is injected by `api.js` which loads before `i18n.js`. The simplest correct approach: hardcode the modal text directly in each language inside `_handleAuthFailure` — detect the current language from `localStorage.getItem('pm_lang')` and pick the right strings. No dependency on i18n.js.

- [ ] **Step 1: In `js/api.js`, update `_handleAuthFailure` to use localized strings. Find the `insertAdjacentHTML` call and replace the hardcoded English strings with a dynamic version:**

Find:
```js
    document.body.insertAdjacentHTML('beforeend', `
      <div id="reauth-overlay">
        <div id="reauth-card">
          <h2>Session expired</h2>
          <p>Your session has expired. Please enter your password to continue.</p>
          <div class="form-group">
            <label>Password</label>
            <input id="reauth-password" type="password" autocomplete="current-password" placeholder="Your password"/>
          </div>
          <span id="reauth-error"></span>
          <button id="reauth-submit">Sign in again</button>
        </div>
      </div>
    `);
```

Replace with:
```js
    const _lang = localStorage.getItem('pm_lang') || 'en';
    const _ra = {
      en: { title: 'Session expired', body: 'Your session has expired. Please enter your password to continue.', label: 'Password', placeholder: 'Your password', btn: 'Sign in again' },
      de: { title: 'Sitzung abgelaufen', body: 'Deine Sitzung ist abgelaufen. Bitte gib dein Passwort ein, um fortzufahren.', label: 'Passwort', placeholder: 'Dein Passwort', btn: 'Erneut anmelden' },
      tr: { title: 'Oturum süresi doldu', body: 'Oturumunuz sona erdi. Devam etmek için şifrenizi girin.', label: 'Şifre', placeholder: 'Şifreniz', btn: 'Tekrar giriş yap' },
    }[_lang] || { title: 'Session expired', body: 'Your session has expired. Please enter your password to continue.', label: 'Password', placeholder: 'Your password', btn: 'Sign in again' };
    document.body.insertAdjacentHTML('beforeend', `
      <div id="reauth-overlay">
        <div id="reauth-card">
          <h2>${_ra.title}</h2>
          <p>${_ra.body}</p>
          <div class="form-group">
            <label>${_ra.label}</label>
            <input id="reauth-password" type="password" autocomplete="current-password" placeholder="${_ra.placeholder}"/>
          </div>
          <span id="reauth-error"></span>
          <button id="reauth-submit">${_ra.btn}</button>
        </div>
      </div>
    `);
```

- [ ] **Step 2: Commit**

```bash
cd /Users/D069379/My_X/Park_Management
git add js/api.js
git commit -m "feat: localize re-auth modal (EN/DE/TR)"
```

---

## Task 6: On-load restore session + verify no sessionStorage references remain

**Files:**
- Modify: `js/api.js` (verify `_initRefreshOnLoad` runs correctly)
- Verify: `index.html` (auto-redirect if session exists in localStorage)
- Verify: `parking.html`, `admin.html`, `incident.html` (requireAuth reads from localStorage via getSession)

- [ ] **Step 1: Verify `index.html` line 60 calls `getSession()` which reads from `localStorage` (after Task 1 changes `getSession()` was updated). Open `js/auth.js` and confirm `getSession` reads `localStorage`.**

- [ ] **Step 2: Search for any remaining `sessionStorage` references across all JS files:**

```bash
grep -rn "sessionStorage" /Users/D069379/My_X/Park_Management/js/ --include="*.js"
```

Expected: zero results. If any found, replace with `localStorage`.

- [ ] **Step 3: Also check HTML files for any inline sessionStorage use:**

```bash
grep -rn "sessionStorage" /Users/D069379/My_X/Park_Management/*.html
```

Expected: zero results.

- [ ] **Step 4: Commit if any fixes were needed, otherwise skip commit.**

---

## Task 7: End-to-end verify + push

- [ ] **Step 1: Run a final grep to confirm no sessionStorage anywhere:**

```bash
grep -rn "sessionStorage" /Users/D069379/My_X/Park_Management/js/ /Users/D069379/My_X/Park_Management/*.html
```

- [ ] **Step 2: Open `http://localhost` (or GitHub Pages URL) in browser, open DevTools → Application → Local Storage. Log in. Verify:**
  - `pm_access_token`, `pm_refresh_token`, `pm_user` all present in `localStorage`
  - Nothing in `sessionStorage`

- [ ] **Step 3: Verify the `_initRefreshOnLoad` IIFE runs on page load by checking that `scheduleRefresh` is called when a token is already in localStorage (can verify by adding a temporary `console.log` in `scheduleRefresh` and reloading).**

- [ ] **Step 4: Push**

```bash
cd /Users/D069379/My_X/Park_Management
git push
```
