// The shipped food list: every food must be usable, and ids must never repeat (users' edits are keyed by id).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CREDIT, FOODS } from '../src/data/foods.js';
import { FOOD_DATE, SOURCES } from '../src/data/sources.js';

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

// HPB's licence asks for this notice: what the data is, when it was fetched, its terms, no warranty and no endorsement.
test('Sources has the notice SG FoodID asks for, with the date of the list that ships', () => {
  const [, , from, links] = SOURCES[0][1][0];
  assert.match(from, new RegExp(`SG FoodID\\) accessed on ${FOOD_DATE} from Health Promotion Board`)); assert.match(from, /“as-is”/); assert.match(from, /No warranty/); assert.match(from, /not endorsed by/);
  assert.equal(new Date(`${FOOD_DATE} UTC`).toISOString().slice(0, 10), CREDIT.accessed);
  assert.deepEqual(links.map(([, url]) => url), ['https://pphtpc.hpb.gov.sg/web/sgfoodid', 'https://go.gov.sg/termsofuse-hpbsgfoodid']);
});
test('every source says what it is for and where it is from, and its links are safe', () => {
  for (const [name, use, from, links] of SOURCES.flatMap(([, list]) => list)) { assert.ok(name && use && from, name); for (const [l, url] of links) assert.ok(l && url.startsWith('https://'), url); }
});
