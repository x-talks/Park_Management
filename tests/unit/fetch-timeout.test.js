// js/fetch-timeout.js shows a "server is waking up" notice only while a request is slow.
// Loads the real file (not a copy) into the jsdom window.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(__dirname, '../../js/fetch-timeout.js'), 'utf8');
const notice = () => document.getElementById('pm-slow-notice');

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
  localStorage.clear();
  (0, eval)(source); // defines the global fetchWithTimeout
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

// A fetch that answers after `ms`
const slowFetch = (ms, status = 200) => vi.fn(() => new Promise(r => setTimeout(() => r({ status }), ms)));

describe('slow request notice', () => {
  it('stays hidden for a fast request', async () => {
    vi.stubGlobal('fetch', slowFetch(500));
    const p = fetchWithTimeout('/x');
    await vi.advanceTimersByTimeAsync(600);
    await p;
    expect(notice()).toBeNull();
  });

  it('appears after 2 s and disappears when the response arrives', async () => {
    vi.stubGlobal('fetch', slowFetch(5000));
    const p = fetchWithTimeout('/x');
    await vi.advanceTimersByTimeAsync(1900);
    expect(notice()).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(notice()?.textContent).toMatch(/waking up/);
    await vi.advanceTimersByTimeAsync(3000);
    await p;
    expect(notice()).toBeNull();
  });

  it('uses the stored language', async () => {
    localStorage.setItem('pm_lang', 'de');
    vi.stubGlobal('fetch', slowFetch(5000));
    const p = fetchWithTimeout('/x');
    await vi.advanceTimersByTimeAsync(2100);
    expect(notice()?.textContent).toMatch(/Server wird gestartet/);
    await vi.advanceTimersByTimeAsync(3000);
    await p;
  });

  it('is removed even when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise((_, rej) => setTimeout(() => rej(new Error('boom')), 3000))));
    const p = fetchWithTimeout('/x', {}, { retries: 0 }).catch(e => e);
    await vi.advanceTimersByTimeAsync(2100);
    expect(notice()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1000);
    expect((await p).message).toMatch(/Network request failed/);
    expect(notice()).toBeNull();
  });

  it('shows one notice for overlapping requests and keeps it until the last one ends', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockImplementationOnce(() => new Promise(r => setTimeout(() => r({ status: 200 }), 3000)))
      .mockImplementationOnce(() => new Promise(r => setTimeout(() => r({ status: 200 }), 6000))));
    const a = fetchWithTimeout('/a');
    const b = fetchWithTimeout('/b');
    await vi.advanceTimersByTimeAsync(2100);
    expect(document.querySelectorAll('#pm-slow-notice')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1500); // a done, b still pending
    await a;
    expect(notice()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    await b;
    expect(notice()).toBeNull();
  });
});
