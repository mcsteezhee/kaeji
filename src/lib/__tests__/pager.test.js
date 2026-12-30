import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beside, glide, turned } from '../pager.js';

test('the pages sit side by side, with nothing past the ends', () => {
  assert.deepEqual([beside('home', 1), beside('food', 1), beside('food', -1), beside('training', -1)], ['food', 'training', 'home', 'food']);
  assert.deepEqual([beside('home', -1), beside('training', 1)], [null, null]);
});

test('a swipe turns the page when it goes far or is quick, and left means next', () => {
  assert.equal(turned(-150, 900, 390), 1);
  assert.equal(turned(150, 900, 390), -1);
  assert.equal(turned(-60, 900, 390), 0); // slow and short
  assert.equal(turned(-60, 90, 390), 1); // a flick
  assert.equal(turned(-15, 10, 390), 0); // too short to be meant
});

test('the header shrinks along the way, and the new page starts right under the names', () => {
  assert.deepEqual(glide(0, 349, 68, 0.5), { h: 208.5, down: 0, top: 0 });
  assert.deepEqual(glide(100, 349, 68, 1), { h: 68, down: 32, top: 68 });
  assert.deepEqual(glide(0, 68, 349, 1), { h: 349, down: 0, top: 0 });
});

test('names stuck to the top of the screen stay there', () => {
  assert.deepEqual(glide(560, 349, 68, 0.5), { h: 349, down: 211, top: 68 });
  assert.deepEqual(glide(200, 68, 349, 1), { h: 68, down: 132, top: 349 });
});
