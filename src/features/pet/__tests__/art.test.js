import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, blob } from '../art.js';

// The drawing is <svg class="pb pb-MOOD">, so a part inside it must never share a mood's name: its animation would then
// also move the whole blob.
test('no part of the drawing is named after a mood', () => {
  const all = { band: true, shades: true, crown: true };
  for (const mood of Object.keys(MOODS)) {
    const inside = blob(mood, all).replace(/^<svg[^>]*>/, '');
    for (const [, cls] of inside.matchAll(/class="([^"]+)"/g)) for (const c of cls.split(' ')) assert.ok(!(c.replace(/^pb-/, '') in MOODS), `${mood}: ${c}`);
  }
});

test('wears only what it has earned', () => {
  assert.doesNotMatch(blob('idle'), /ff5a1f|ffd23c/);
  assert.match(blob('idle', { band: true }), /ff5a1f/);
  assert.match(blob('idle', { band: true, crown: true }), /ffd23c/);
});
