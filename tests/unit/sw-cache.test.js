// CI stamps a unique cache name into sw.js on every deploy (assemble-site.sh).
// That step matches one exact line; this test fails early if the format drifts.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const sw = readFileSync(resolve(root, 'sw.js'), 'utf8');
const script = readFileSync(resolve(root, '.github/scripts/assemble-site.sh'), 'utf8');

describe('service worker cache stamping', () => {
  it("sw.js has exactly one `const CACHE = 'pm-...';` line", () => {
    const matches = sw.match(/^const CACHE = 'pm-[^']*';$/gm) ?? [];
    expect(matches).toHaveLength(1);
  });

  it('the assemble script stamps the same pattern from the commit SHA', () => {
    expect(script).toContain("^const CACHE = 'pm-[^']*';$");
    expect(script).toContain('GITHUB_SHA');
  });

  it('the stamp step runs before the Svelte copy and fails on a miss', () => {
    expect(script.indexOf('BUILD_ID')).toBeLessThan(script.indexOf('_site/svelte'));
    expect(script).toContain('raise SystemExit');
  });
});

describe('site assembly', () => {
  it.each(['.github', '.superpowers', '.claude'])('keeps %s out of the published site', (dir) => {
    expect(script).toContain(`--exclude='${dir}'`);
  });
});
