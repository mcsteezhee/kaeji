import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, blob, takesOff } from '../art.js';
import { TWIRL, twirl } from '../motion.js';

// The drawing is <svg class="pb pb-MOOD">, so a part inside it must never share a mood's name: its animation would then
// also move the whole blob.
test('no part of the drawing is named after a mood', () => {
  const all = { shades: true, cape: true, crown: true };
  for (const mood of Object.keys(MOODS)) {
    const inside = blob(mood, all).replace(/^<svg[^>]*>/, '');
    for (const [, cls] of inside.matchAll(/class="([^"]+)"/g)) for (const c of cls.split(' ')) assert.ok(!(c.replace(/^pb-/, '') in MOODS), `${mood}: ${c}`);
  }
});

test('wears only what it has earned', () => {
  assert.doesNotMatch(blob('idle'), /ff5a1f|ffd23c/);
  assert.match(blob('idle', { cape: true }), /ff5a1f/);
  assert.match(blob('idle', { cape: true, crown: true }), /ffd23c/);
});

test('the sunglasses are in its hand, not gone, when it shows its eyes', () => {
  for (const mood of Object.keys(MOODS)) {
    assert.equal(blob(mood, { shades: true }).includes('pb-gl'), takesOff(mood), mood);
    assert.ok(!blob(mood).includes('pb-gl'), mood);
  }
  assert.deepEqual(Object.keys(MOODS).filter(takesOff).sort(), ['dizzy', 'sleep', 'wink']);
});

test('every frame of the twirl and of taking the sunglasses off can be drawn', () => {
  for (let ms = 0; ms <= TWIRL; ms += 20) assert.doesNotMatch(twirl(ms), /NaN|undefined/, `${ms} ms`);
  for (const mood of ['wink', 'sleep', 'dizzy']) for (let k = 0; k <= 1; k += 0.05) assert.doesNotMatch(blob(mood, { shades: true }, k), /NaN|undefined/);
  assert.doesNotMatch(twirl(0), /#ff5a1f/); // no cape yet
  assert.match(twirl(TWIRL), /#ff5a1f/);
});
