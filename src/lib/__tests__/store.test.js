import test from 'node:test';
import assert from 'node:assert/strict';
import { addFood, addWorkout, deleteFood, deleteWorkout, restoreFood, state } from '../store.js';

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

test('data from before training loads with empty workouts, and nothing else changes', async () => {
  const old = { v: 1, profile: { name: 'A' }, entries: { '2026-12-01': { w: 80 } }, food: {}, meals: [], foodEdits: {}, ui: {} };
  globalThis.localStorage = { getItem: () => JSON.stringify(old), setItem() {}, removeItem() {} };
  const s = await import('../store.js?old'); // a fresh copy of the module, so it loads again
  assert.deepEqual([s.state.workouts, s.state.routines, s.state.exOwn, s.state.exEdits, s.state.gyms, s.state.live], [{}, [], [], {}, [], null]);
  assert.equal(s.state.entries['2026-12-01'].w, 80);
  s.state.live = { id: 'x' }; s.eraseAll(); assert.equal(s.state.live, null);
  delete globalThis.localStorage;
});

test('a deleted workout goes back to its place', () => {
  const d = '2026-12-20', day = () => state.workouts[d]?.map((w) => w.id);
  for (const id of ['a', 'b', 'c']) addWorkout(d, { id });
  assert.equal(deleteWorkout(d, 'b'), 1); assert.deepEqual(day(), ['a', 'c']);
  addWorkout(d, { id: 'b' }, 1); addWorkout(d, { id: 'b' }); assert.deepEqual(day(), ['a', 'b', 'c']);
  for (const id of ['a', 'b', 'c']) deleteWorkout(d, id);
  assert.equal(day(), undefined);
});
