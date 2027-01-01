// Searching the starter food list, portions and the user's calorie edits. Run with `npm test`.
// The foods here are test fixtures with round numbers, not real nutrition data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZONES } from '../../data/zones.js';
import * as L from '../foods.js';

const LIST = [
  { id: 'hpb-1', name: 'Char kway teow', aka: ['CKT', 'fried flat noodles'], serving: '1 plate', g: 400, kcal: 700, p: 20, c: 80, f: 30, src: 'hpb' },
  { id: 'hpb-2', name: 'Nasi lemak, with fried chicken', aka: [], serving: '1 plate', g: 350, kcal: 800, p: 30, c: 90, f: 35, src: 'hpb' },
  { id: 'hpb-3', name: 'Kaya toast', aka: [], serving: '2 slices', g: 80, kcal: 300, p: 6, c: 40, f: 12, src: 'hpb' },
  { id: 'usda-4', name: 'Rice, white, cooked', aka: [], serving: '100 g', g: 100, kcal: 130, p: 2.7, c: 28, f: 0.3, src: 'usda' },
  { id: 'usda-5', name: 'Rice noodles, cooked', aka: [], serving: '100 g', g: 100, kcal: 110, p: 1.8, c: 24, f: 0.2, src: 'usda' },
];

test('normalises names for search', () => {
  assert.equal(L.norm('  Nasi Lemak (with Egg)!'), 'nasi lemak with egg');
  assert.equal(L.norm('Crème brûlée'), 'creme brulee');
});

test('finds foods by any word, in any order', () => {
  assert.deepEqual(L.searchFoods(LIST, 'chicken nasi').map((f) => f.id), ['hpb-2']);
  assert.deepEqual(L.searchFoods(LIST, 'kaya').map((f) => f.id), ['hpb-3']);
});

test('finds foods by another name', () => {
  assert.deepEqual(L.searchFoods(LIST, 'ckt').map((f) => f.id), ['hpb-1']);
  assert.deepEqual(L.searchFoods(LIST, 'flat noodles').map((f) => f.id), ['hpb-1']);
});

test('puts the name that starts with the search first', () => {
  const ids = L.searchFoods(LIST, 'rice').map((f) => f.id);
  assert.deepEqual(ids, ['usda-4', 'usda-5']);
});

test('every search word has to be in the same name of a food', () => {
  const list = [
    { ...LIST[0], id: 'a', name: 'Economic beehoon with chicken wing', aka: ['mixed rice'] },
    { ...LIST[0], id: 'b', name: 'Roasted chicken with rice', aka: [] },
    { ...LIST[0], id: 'c', name: 'Hainanese set', aka: ['chicken rice'] },
  ];
  assert.deepEqual(L.searchFoods(list, 'chicken rice').map((f) => f.id).sort(), ['b', 'c']);
});

test('a search word starts a word in the name, or ends one when it is longer than three letters', () => {
  const list = ['Teh O', 'Babi pongteh', 'Cheeseburger', 'Hamburger bun'].map((name, i) => ({ ...LIST[0], id: name, name, aka: [], g: i + 1 }));
  assert.deepEqual(L.searchFoods(list, 'teh').map((f) => f.id), ['Teh O']);
  assert.deepEqual(L.searchFoods(list, 'burger').map((f) => f.id).sort(), ['Cheeseburger', 'Hamburger bun']);
  assert.deepEqual(L.searchFoods(list, 'urge'), []);
  assert.deepEqual(L.searchFoods(list, 'hambur').map((f) => f.id), ['Hamburger bun']);
});

test('says more than one of a unit that takes an s', () => {
  assert.deepEqual([L.unitFor('plate', 1), L.unitFor('plate', 1.5), L.unitFor('rice bowl', 2), L.unitFor('100 g', 2), L.unitFor('plate', 0.5)], ['plate', 'plates', 'rice bowls', '100 g', 'plate']);
});

test('returns nothing for an empty search or no match', () => {
  assert.deepEqual(L.searchFoods(LIST, '   '), []);
  assert.deepEqual(L.searchFoods(LIST, 'pizza'), []);
});

test('keeps only the numbers the user changed', () => {
  assert.deepEqual(L.cleanEdit(LIST[0], { kcal: '650', p: 20, c: '', f: 'abc' }), { kcal: 650 });
  assert.equal(L.cleanEdit(LIST[0], { kcal: 700 }), null);
});

test('shows the user their own numbers on top of the list', () => {
  const edits = { 'hpb-1': { kcal: 650, f: 25 } };
  const f = L.withEdit(LIST[0], edits);
  assert.equal(f.kcal, 650); assert.equal(f.f, 25); assert.equal(f.p, 20); assert.equal(f.edited, true);
  assert.equal(L.withEdit(LIST[1], edits), LIST[1]);
  assert.equal(LIST[0].kcal, 700, 'the list itself is never changed');
});

test('scales a portion and remembers which food it came from', () => {
  assert.deepEqual(L.portion(LIST[0], 1.5), { name: 'Char kway teow', g: 600, kcal: 1050, p: 30, c: 120, f: 45, fid: 'hpb-1' });
  assert.deepEqual(L.portion(LIST[3], 2.5), { name: 'Rice, white, cooked', g: 250, kcal: 325, p: 6.8, c: 70, f: 0.8, fid: 'usda-4' });
});

// A 192 g slice, so small weights are a tiny part of one serving.
const SLICE = { id: 'x-1', name: 'Slice', serving: '1 slice', g: 192, kcal: 783, p: 11.1, c: 85.4, f: 43.4 };

test('logs the exact weight typed, however small', () => {
  const at = (g) => { const it = L.portion(SLICE, L.servingsFor(SLICE, g)); return [it.g, it.kcal]; };
  assert.deepEqual([5, 10, 50, 100].map(at), [[5, 20], [10, 41], [50, 204], [100, 408]]);
  assert.equal(L.portion(SLICE, 0.25).kcal, 196);
});

test('scales the weight and macros to a calorie total', () => {
  assert.deepEqual(L.portion(SLICE, L.servingsForKcal(SLICE, 50)), { name: 'Slice', g: 12.3, kcal: 50, p: 0.7, c: 5.5, f: 2.8, fid: 'x-1' });
  assert.equal(L.portion(SLICE, L.servingsForKcal(SLICE, 119.5), 2).kcal, 119.5); // 500 kJ
  assert.equal(L.servingsForKcal({ ...SLICE, kcal: 0 }, 50), null);
  assert.equal(L.servingsForKcal(SLICE, ''), null);
});

test('an amount that is missing or not a number logs nothing', () => {
  for (const n of [0, -1, NaN, null, undefined]) assert.equal(L.portion(SLICE, n).kcal, 0);
});

test('steps by half servings from any amount', () => {
  assert.deepEqual([0, 0.052, 0.5, 1, 1.3, 19.5, 20].map((n) => L.stepServings(n, 1)), [1, 0.5, 1, 2, 2, 20, 20]);
  assert.deepEqual([0.25, 0.5, 0.8, 1, 1.3, 2, 25].map((n) => L.stepServings(n, -1)), [0.25, 0.5, 0.5, 0.5, 1, 1, 24]);
});

test('finds the servings behind a saved item, unless it was changed by hand', () => {
  for (const n of [0.052, 0.5, 1, 2.5]) assert.ok(Math.abs(L.servingsOf(SLICE, L.portion(SLICE, n)) - n) < 0.001);
  const noWeight = { ...SLICE, g: null };
  assert.ok(Math.abs(L.servingsOf(noWeight, L.portion(noWeight, 2)) - 2) < 0.01);
  const it = L.portion(SLICE, 1);
  assert.equal(L.servingsOf(SLICE, { ...it, kcal: 700 }), null);
  assert.equal(L.servingsOf(SLICE, { ...it, p: 20 }), null);
  assert.equal(L.servingsOf(SLICE, { ...it, name: 'My slice' }), null);
});

test('lists recent foods from the list, an AI or typed in, each once and newest first', () => {
  const log = {
    '2026-12-20': [{ name: 'Nasi lemak', g: 400, kcal: 640, p: 20, c: 80, f: 26, src: 'ai' }, { name: 'Kopi', g: null, kcal: 90, src: 'manual' }],
    '2026-12-21': [{ name: 'Slice', g: 96, kcal: 392, fid: 'x-1' }, { name: 'nasi lemak', g: 300, kcal: 480, p: 15, c: 60, f: 20, src: 'ai' }],
  };
  const r = L.recentFoods(log, (id) => (id === 'x-1' ? SLICE : null));
  assert.deepEqual(r.map((f) => [f.name, f.serving, f.kcal]), [['nasi lemak', '300 g', 480], ['Slice', '1 slice', 783], ['Kopi', '1 portion', 90]]);
  assert.equal(L.portion(r[0], L.servingsFor(r[0], 150)).kcal, 240);
  assert.equal(L.recentFoods(log, () => null, 1).length, 1);
  assert.deepEqual(L.recentFoods(undefined, () => null), []);
});

test('works out servings from a weight', () => {
  assert.equal(L.servingsFor(LIST[0], 200), 0.5);
  assert.equal(L.servingsFor(LIST[0], ''), null);
});

test('foods from the database: rows that make no sense are left out', () => {
  const good = { id: 'off-123', name: 'Crisps', aka: [], brand: null, serving: '1 packet', g: 60, u: null, kcal: 310, p: 4, c: 36, f: 17 };
  assert.deepEqual(L.fromServer([good, null, { ...good, kcal: null }, { ...good, name: '' }, { ...good, id: '"><b>' }, { ...good, p: -1 }]), [{ id: 'off-123', name: 'Crisps', serving: '1 packet', g: 60, kcal: 310, p: 4, c: 36, f: 17 }]);
  assert.equal(L.fromServer([{ ...good, u: 'ml' }])[0].u, 'ml');
  assert.deepEqual(L.fromServer([{ ...good, aka: ['chips', ''] }])[0].aka, ['chips']);
  assert.deepEqual(L.fromServer({ message: 'error' }), []);
});

const food = (id, name, kcal, g = 100) => ({ id, name, kcal, g, serving: `${g} g` });
const ids = (l) => l.map((f) => f.id);
test('matches from the database go below the phone\'s own, each food once', () => {
  assert.deepEqual(ids(L.addMatches([food('hpb-a', 'A', 1), food('hpb-b', 'B', 1)], [food('hpb-b', 'B', 1), food('usda-c', 'C', 1)])), ['hpb-a', 'hpb-b', 'usda-c']);
});

test('foods from every table: best match first, and the person\'s own part of the world on a near tie', () => {
  const phone = [food('hpb-1', 'Milk, full cream', 64)], online = [food('usda-1', 'Milk, whole', 61), food('cofid-1', 'Milk, whole, average', 90), food('usda-2', 'Milk', 52), food('usda-3', 'Malk', 50)];
  assert.deepEqual(ids(L.mixMatches(phone, online, 'milk', null)), ['usda-2', 'usda-1', 'hpb-1', 'cofid-1', 'usda-3']);
  assert.deepEqual(ids(L.mixMatches(phone, online, 'milk', 'cofid')), ['usda-2', 'cofid-1', 'usda-1', 'hpb-1', 'usda-3']);
  assert.equal(L.mixMatches(phone, online, 'milk', null, 2).length, 2);
});

test('a repeat is hidden only when its calories nearly match, and the nearer one stays', () => {
  const online = [food('usda-1', 'Baked beans', 105), food('cofid-1', 'Baked beans', 190, 200), food('afcd-1', 'Baked beans', 150)];
  assert.deepEqual(ids(L.mixMatches([], online, 'baked beans', 'cofid')), ['cofid-1', 'afcd-1']);
  assert.deepEqual(ids(L.mixMatches([food('hpb-1', 'Kopi', 90), food('hpb-2', 'Kopi', 90)], [], 'kopi', null)), ['hpb-1', 'hpb-2']); // one table may list both
});

test('the country of a time zone, also under its older name', () => {
  const at = (z) => L.countryOf(z, ZONES);
  assert.deepEqual(['Asia/Singapore', 'Europe/London', 'America/New_York', 'Asia/Calcutta', 'Asia/Kolkata', 'Asia/Saigon', 'Atlantic/Reykjavik', 'America/Puerto_Rico'].map(at), ['SG', 'GB', 'US', 'IN', 'IN', 'VN', 'IS', 'US']);
  assert.deepEqual(['UTC', 'Etc/GMT+8', '', undefined].map(at), [null, null, null, null]);
});

test('packaged products go below basic foods, unless their brand was typed', () => {
  const pack = (id, name, brand) => ({ ...food(`off-${id}`, name, 400), brand }), basics = [food('usda-1', 'Yogurt, Greek', 97), food('usda-2', 'Yogurt', 61)];
  const packs = [pack(1, 'Fage Greek Yogurt', 'Fage'), pack(2, 'Chobani Greek Yogurt', 'Chobani')];
  assert.deepEqual(ids(L.withPacks(basics, packs, 'greek yogurt')), ['usda-1', 'usda-2', 'off-1', 'off-2']);
  assert.deepEqual(ids(L.withPacks(basics, packs, 'chobani yog')), ['off-2', 'usda-1', 'usda-2', 'off-1']);
  const many = Array.from({ length: 40 }, (_, i) => food(`usda-${i}`, `Milk ${i}`, i)), lots = Array.from({ length: 20 }, (_, i) => pack(i, `Milk pack ${i}`, 'Dairy'));
  assert.equal(L.withPacks(many, [pack(1, 'Milka Alpine', 'Milka')], 'milk')[0].id, 'usda-0'); // milk is no brand
  const both = L.withPacks(many, lots, 'milk');
  assert.deepEqual([both.length, both.filter(L.isPack).length, L.withPacks(many, [], 'milk').length], [40, 12, 40]);
});

test('the time zone says which table is nearest, and foods from elsewhere say where from', () => {
  assert.deepEqual(['Asia/Singapore', 'Europe/London', 'Europe/Dublin', 'Australia/Perth', 'Pacific/Auckland', 'America/New_York', 'America/Toronto', 'America/Lima', 'Asia/Tokyo', undefined].map((z) => L.homeSource(z)),
    ['hpb', 'cofid', 'cofid', 'afcd', 'afcd', 'usda', 'usda', null, null, null]);
  assert.deepEqual([L.fromWhere({ id: 'usda-1' }, 'hpb'), L.fromWhere({ id: 'hpb-1' }, 'hpb'), L.fromWhere({ id: 'hpb-1' }, null), L.fromWhere({ id: 'log:x' }, 'hpb')], ['US', '', 'Singapore', '']);
  assert.deepEqual([L.asideOf({ id: 'cofid-1', serving: '100 g' }, 'hpb'), L.asideOf({ id: 'cofid-1', serving: '100 g' }, 'cofid'), L.asideOf({ id: 'usda-1', serving: '1 cup' }, 'usda')], ['UK · 100 g', '100 g', '']);
});
