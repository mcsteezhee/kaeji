// The service worker must cache every file the app loads, or the installed app breaks offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  if (f === '__tests__') return [];
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const cached = new Set([...sw.matchAll(/'(\/[^']*)'/g)].map((m) => m[1]));

test('every app file is in the offline cache', () => {
  const files = [...walk(join(root, 'src')), ...walk(join(root, 'assets'))]
    .filter((f) => /\.(js|css|woff2|svg|png)$/.test(f))
    .map((f) => '/' + relative(root, f));
  const missing = files.filter((f) => !cached.has(f));
  assert.deepEqual(missing, [], `add these to ASSETS in sw.js: ${missing.join(', ')}`);
});

test('the cache version matches the app version', () => {
  const v = sw.match(/kaeji-v([\d.]+)/)[1];
  const app = readFileSync(join(root, 'src/app/state.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
  assert.equal(v, app, 'bump VERSION in sw.js and APP_VERSION in src/app/state.js together');
});

test('every stylesheet and the entry script are linked from index.html', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const f of readdirSync(join(root, 'src/styles'))) assert.ok(html.includes(`/src/styles/${f}`), `${f} is not linked`);
  assert.ok(html.includes('/src/main.js'));
});
