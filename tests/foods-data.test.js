// The shipped food list: every food must be usable, and ids must never repeat (users' edits are keyed by id).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CREDIT, FOODS } from '../src/data/foods.js';

test('every food has a unique id, a name, a serving and sane numbers', () => {
  const ids = new Set();
  for (const f of FOODS) {
    assert.ok(/^hpb-[A-Z0-9]+$/.test(f.id), `bad id ${f.id}`);
    assert.ok(!ids.has(f.id), `duplicate id ${f.id}`); ids.add(f.id);
    assert.ok(f.name && typeof f.name === 'string', `${f.id} has no name`);
    assert.ok(f.serving && f.g > 0, `${f.id} has no serving`);
    for (const k of ['kcal', 'p', 'c', 'f']) assert.ok(Number.isFinite(f[k]) && f[k] >= 0, `${f.id} ${k} is ${f[k]}`);
    assert.ok(f.kcal < 5000, `${f.id} has ${f.kcal} kcal in one serving`);
  }
});

test('the food list carries the SG FoodID attribution', () => {
  assert.match(CREDIT.html, /Singapore Food Insights Database \(SG FoodID\) accessed on \d+ \w+ \d{4}/);
  assert.match(CREDIT.html, /https:\/\/pphtpc\.hpb\.gov\.sg\/web\/sgfoodid/);
});
