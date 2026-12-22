import test from 'node:test';
import assert from 'node:assert/strict';
import { SHORTS, drawScene, stageFor, streakInfo } from '../streak.js';
import { addDays } from '../calc.js';

// 2026-12-21 is a Monday
const st = (...days) => ({ food: Object.fromEntries(days.map((d) => [`2026-12-${d}`, [{}]])), entries: {} });
const info = (s, d) => streakInfo(s, `2026-12-${d}`, 1);

test('counts days in a row from food or weight', () => {
  const s = { food: { '2026-12-21': [{}], '2026-12-22': [] }, entries: { '2026-12-22': { w: 80 }, '2026-12-23': { w: null } } };
  const r = info(s, '23');
  assert.deepEqual([r.n, r.done, r.total, r.best], [2, false, 2, 2]);
  assert.equal(info({}, '23').n, 0);
  assert.equal(info({ food: {}, entries: {} }, '23').first, null);
});

test('today is not missed until it is over', () => {
  assert.deepEqual([info(st('21', '22'), '23').n, info(st('21', '22'), '23').restUsed], [2, null]);
  assert.deepEqual([info(st('21', '22', '23'), '23').n, info(st('21', '22', '23'), '23').done], [3, true]);
});

test('one missed day a week is a rest day', () => {
  const r = info(st('21', '22', '24'), '24');
  assert.equal(r.n, 3);
  assert.deepEqual([...r.rest], ['2026-12-23']);
  assert.equal(r.restUsed, '2026-12-23');
});

test('a second missed day in the same week ends it, and the first is no longer a rest day', () => {
  const r = info(st('20', '21', '24'), '24');
  assert.deepEqual([r.n, r.best, r.rest.size, r.restUsed], [1, 2, 0, null]);
  assert.equal(info(st('21', '23', '25'), '25').n, 1);
});

test('each week has its own rest day', () => {
  const r = info(st('14', '15', '17', '18', '19', '20', '21', '23'), '23');
  assert.equal(r.n, 8); assert.equal(r.rest.size, 2); assert.equal(r.restUsed, '2026-12-22');
});

test('filling in a missed day later counts', () => {
  assert.equal(info(st('21', '24'), '24').n, 1);
  assert.equal(info(st('21', '22', '24'), '24').n, 3);
});

test('the best streak stays after it ends, and later logs are ignored', () => {
  const r = info(st('01', '02', '03', '04', '20', '31'), '21');
  assert.deepEqual([r.n, r.best, r.total], [1, 4, 5]);
});

test('years of logs are quick to go through', () => {
  const food = {}; for (let i = 0, d = '2016-01-01'; i < 3650; i++, d = addDays(d, 1)) food[d] = [{}];
  const t = performance.now(), r = streakInfo({ food, entries: {} }, '2025-12-28', 1);
  assert.equal(r.n, 3650); assert.ok(performance.now() - t < 500);
});

test('outfits arrive at 10, 30 and 100 days', () => {
  assert.deepEqual([9, 10, 29, 30, 99, 100, 400].map(stageFor), [0, 1, 1, 2, 2, 3, 3]);
});

test('scenes: the campfire first, then one campfire and two shorts in seven, never the same short twice running', () => {
  const m = {}, got = Array.from({ length: 700 }, () => drawScene(m));
  assert.equal(got[0], 'fire');
  for (let i = 0; i < 700; i += 7) {
    const week = got.slice(i, i + 7);
    assert.equal(week.filter((k) => k === 'fire').length, 1);
    assert.equal(week.filter((k) => SHORTS.includes(k)).length, 2);
  }
  const shorts = got.filter((k) => SHORTS.includes(k));
  assert.ok(shorts.every((k, i) => k !== shorts[i - 1]));
  assert.equal(new Set(shorts).size, 4);
});
