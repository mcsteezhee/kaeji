import test from 'node:test';
import assert from 'node:assert/strict';
import { addFood, deleteFood, restoreFood, state } from '../store.js';

const names = (d) => (state.food[d] || []).map((x) => x.name);

test('undoing a delete puts the food back in its place and keeps anything logged since', () => {
  const d = '2026-12-22';
  addFood(d, [{ name: 'a' }, { name: 'b' }, { name: 'c' }]);
  const before = state.food[d];
  deleteFood(d, before[1].id);
  assert.deepEqual(names(d), ['a', 'c']);
  addFood(d, [{ name: 'new' }]);
  restoreFood(d, before);
  assert.deepEqual(names(d), ['a', 'b', 'c', 'new']);
});

test('undoing also works when the day was left empty', () => {
  const d = '2026-12-23';
  addFood(d, [{ name: 'only' }]);
  const before = state.food[d];
  deleteFood(d, before[0].id);
  assert.equal(state.food[d], undefined);
  restoreFood(d, before);
  assert.deepEqual(names(d), ['only']);
});
