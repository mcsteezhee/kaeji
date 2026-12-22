import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, bed, blob, takesOff } from '../art.js';
import { TWIRL, swing, twirl } from '../motion.js';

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
  assert.deepEqual(Object.keys(MOODS).filter(takesOff).sort(), ['dizzy', 'doze', 'wink']);
});

test('every frame of the twirl and of taking the sunglasses off can be drawn', () => {
  for (let ms = 0; ms <= TWIRL; ms += 20) assert.doesNotMatch(twirl(ms), /NaN|undefined/, `${ms} ms`);
  for (const mood of ['wink', 'doze', 'dizzy']) for (let k = 0; k <= 1; k += 0.05) assert.doesNotMatch(blob(mood, { shades: true }, k), /NaN|undefined/);
  assert.doesNotMatch(twirl(0), /#ff5a1f/); // no cape yet
  assert.match(twirl(TWIRL), /#ff5a1f/);
});

test('the hand lets go of the sunglasses to sleep or be dizzy, and holds them to wink', () => {
  const arms = (mood) => blob(mood, { shades: true }).match(/pb-arms"><path d="([^"]+)"/)[1].split('M').length - 1;
  assert.deepEqual(['doze', 'dizzy', 'wink'].map(arms), [2, 2, 1]); // the other arm is the one holding them
});

test('the cape trails behind, flies up in a fall, and hangs still again', () => {
  const c = { lean: 0, flare: 0, vl: 0, vf: 0, phase: 0 }, run = (vx, vy, s) => { for (let t = 0; t < s; t += 0.016) swing(c, vx, vy, false, 0.016); return { ...c }; };
  assert.ok(run(2, 0, 1).lean < -8); // moving right, so it hangs to the left
  assert.ok(run(-2, 0, 1).lean > 8);
  run(0, 0, 2); assert.ok(run(0, 1.5, 0.3).flare > 0.15);
  const rest = run(0, 0, 2); assert.ok(Math.abs(rest.lean) < 0.1 && Math.abs(rest.flare) < 0.01);
  for (const dt of [0, 0.5, 5]) { swing(c, 40, -40, true, dt); assert.ok(Math.abs(c.lean) < 40 && Math.abs(c.flare) < 1); }
});

test('goes to bed: every frame can be drawn, and it keeps what it has earned', () => {
  const all = { shades: true, cape: true, crown: true };
  for (let k = 0; k <= 1; k += 0.05) for (const wear of [{}, all]) assert.doesNotMatch(bed(k, wear), /NaN|undefined/);
  assert.doesNotMatch(bed(0), /#6f8cff/); // no blanket while it stands
  assert.match(bed(1), /#6f8cff/);
  assert.match(bed(1, all), /#ff5a1f/); // the cape is its blanket
  assert.doesNotMatch(bed(1, all), /#6f8cff/);
});
