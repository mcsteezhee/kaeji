import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAP, glide, inside, marks, slide, snap } from '../scale.js';

const KG = [20, 400];
test('one line is 0.1 with one decimal and 0.01 with two', () => {
  for (const [dp, step] of [[1, 0.1], [2, 0.01]]) {
    assert.equal(snap(slide(78, -GAP[dp], dp, KG), dp), snap(78 + step, dp));
    assert.equal(snap(slide(78, GAP[dp] * 3, dp, KG), dp), snap(78 - 3 * step, dp));
  }
});
test('it always comes to rest on a line, also from between two', () => {
  for (const dp of [1, 2]) for (const speed of [-4, -0.7, -0.01, 0, 0.02, 1.3]) {
    const { to, ms } = glide(78.0537, speed, dp, KG);
    assert.equal(to, +to.toFixed(dp)); assert.ok(ms >= 90 && ms <= 325);
  }
  assert.equal(glide(78.05, 0, 1, KG).to, snap(78.05, 1)); // let go without a flick: the nearest line
  assert.ok(glide(78, -1, 1, KG).to > 80 && glide(78, 1, 1, KG).to < 76, 'a flick carries on the way it went');
});
test('it stops at the limits, on a line that is still allowed', () => {
  const lb = inside(20 * 2.2046226218, 400 * 2.2046226218, 1);
  assert.deepEqual(lb, [44.1, 881.8]);
  assert.equal(slide(45, 9999, 1, lb), 44.1);
  assert.equal(glide(881, -9, 1, lb).to, 881.8);
  assert.deepEqual(inside(20, 400, 2), KG);
});
test('the lines: the number is in the middle, and every tenth line has its name', () => {
  const one = marks(78, 390, 1, KG), two = marks(77.94, 390, 2, KG);
  assert.equal(one.find((m) => m.name === '78').x, 195);
  assert.deepEqual(one.filter((m) => m.name).map((m) => m.name), ['77', '78', '79']);
  assert.deepEqual(two.filter((m) => m.name).map((m) => m.name), ['77.8', '77.9', '78.0', '78.1']);
  assert.ok(marks(20, 390, 1, KG).every((m) => m.x >= 194.9), 'nothing below the lowest');
});
