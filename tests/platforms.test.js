// iOS comes first: Android-only code stays in src/app/android.js and does nothing anywhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (f) => readFileSync(join(root, f), 'utf8');

test('Android-only code stays in src/app/android.js', () => {
  // settings.js names the device in feedback emails, which changes nothing in the app
  const allowed = ['app/android.js', 'features/settings/settings.js'];
  const found = readdirSync(join(root, 'src'), { recursive: true })
    .filter((f) => /\.(js|css)$/.test(f) && !f.includes('__tests__') && !f.startsWith('data/') && !allowed.includes(f))
    .filter((f) => /['"/]android['"/]/i.test(read(`src/${f}`).replace("import { initAndroid } from './app/android.js';", '')));
  assert.deepEqual(found, [], `move the Android part of these to src/app/android.js: ${found.join(', ')}`);
});

test('the Android code stops before doing anything on iOS and the web', () => {
  const body = read('src/app/android.js').match(/export function initAndroid\([^\n]*\n([^\n]*)/)[1].trim();
  assert.equal(body, "if (cap?.getPlatform?.() !== 'android') return;", 'the platform check must stay the first line of initAndroid');
});
