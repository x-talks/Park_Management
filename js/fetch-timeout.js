// js/fetch-timeout.js
// Resilient fetch: wraps fetch with an AbortController timeout and one retry on transport
// failure/timeout. Does NOT retry on HTTP error responses (4xx/5xx are returned to the
// caller as-is). Fixes indefinite hangs when the Worker is cold.
//
// While any request stays pending longer than SLOW_NOTICE_DELAY_MS a small "server is
// waking up" notice is shown, so a slow response is not mistaken for a failed action.
// Loaded before js/api.js on every page.

const SLOW_NOTICE_DELAY_MS = 2000;
const SLOW_NOTICE_TEXT = {
  en: 'The server is waking up, this can take up to 30 seconds…',
  de: 'Der Server wird gestartet, das kann bis zu 30 Sekunden dauern …',
  tr: 'Sunucu başlatılıyor, bu 30 saniyeye kadar sürebilir…',
};

let _slowPending = 0;
let _slowTimer = null;

function _showSlowNotice() {
  if (!document.body || document.getElementById('pm-slow-notice')) return;
  const el = document.createElement('div');
  el.id = 'pm-slow-notice';
  el.setAttribute('role', 'status');
  el.textContent = SLOW_NOTICE_TEXT[localStorage.getItem('pm_lang')] || SLOW_NOTICE_TEXT.en;
  document.body.appendChild(el);
}

function _slowNoticeStart() {
  _slowPending++;
  if (_slowPending === 1) _slowTimer = setTimeout(_showSlowNotice, SLOW_NOTICE_DELAY_MS);
}

function _slowNoticeStop() {
  _slowPending = Math.max(0, _slowPending - 1);
  if (_slowPending > 0) return;
  clearTimeout(_slowTimer);
  document.getElementById('pm-slow-notice')?.remove();
}

async function fetchWithTimeout(url, options = {}, { timeoutMs = 10_000, retries = 1 } = {}) {
  _slowNoticeStart();
  try {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timer);
        return res;
      } catch (e) {
        clearTimeout(timer);
        lastErr = e;
        if (attempt < retries) await new Promise(r => setTimeout(r, 500));
      }
    }
    throw new Error('Network request failed or timed out: ' + (lastErr && lastErr.message ? lastErr.message : 'unknown'));
  } finally {
    _slowNoticeStop();
  }
}
