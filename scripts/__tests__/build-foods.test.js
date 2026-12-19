// Turning SG FoodID records into the shipped food list. Run with `npm test`.
// The record below has the shape of an SG FoodID download, with made-up round numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFood, parsePortion } from '../build-foods.mjs';

test('reads HPB serving sizes', () => {
  assert.deepEqual(parsePortion('1 plate(s) = 480g', 480), { serving: '1 plate', g: 480 });
  assert.deepEqual(parsePortion('2 piece(s) = 60g', 60), { serving: '2 pieces', g: 60 });
  assert.deepEqual(parsePortion('1 whole = 120g', 120), { serving: '1 whole', g: 120 });
  assert.deepEqual(parsePortion('1 scoop(s) (serving spoon) = 70g', 70), { serving: '1 scoop (serving spoon)', g: 70 });
  assert.deepEqual(parsePortion('1 glass (250ml) = 250ml', 250), { serving: '1 glass', g: 250, u: 'ml' });
  assert.deepEqual(parsePortion('2 glass (250ml) = 500ml', 500), { serving: '2 glasses', g: 500, u: 'ml' });
  assert.deepEqual(parsePortion('-', 250), { serving: '250 g', g: 250 });
  assert.deepEqual(parsePortion(null, null), { serving: '100 g', g: 100 });
});

test('works out one serving from per-100 g values', () => {
  const f = buildFood('F1', { name: 'Char kway teow ', portion: '1 plate(s) = 400g', w: 400, edible: 100, kcal: 200, p: 5, c: 25, f: 10 });
  assert.deepEqual(f, { id: 'hpb-F1', name: 'Char kway teow', serving: '1 plate', g: 400, kcal: 800, p: 20, c: 100, f: 40, aka: ['ckt', 'fried kway teow'] });
});

test('counts only the edible part of a serving', () => {
  const f = buildFood('F2', { name: 'Chicken wing', portion: '1 piece(s) = 100g', w: 100, edible: 50, kcal: 200, p: 20, c: 0, f: 12 });
  assert.equal(f.kcal, 100); assert.equal(f.p, 10); assert.equal(f.f, 6);
});

test('treats missing or negative nutrients as zero, and skips foods without energy', () => {
  const f = buildFood('F3', { name: 'Water', portion: '1 cup(s) = 250g', w: 250, edible: 100, kcal: 0, p: -1, c: null, f: 0 });
  assert.deepEqual([f.kcal, f.p, f.c, f.f], [0, 0, 0, 0]);
  assert.equal(buildFood('F4', { name: 'Unknown', kcal: null }), null);
});
