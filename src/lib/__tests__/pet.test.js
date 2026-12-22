import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../pet.js';
import { derive } from '../calc.js';

const today = '2026-12-23', weekStart = '2026-12-21';
const ctx = (o = {}) => ({ today, meals: [], meal: 'lunch', streak: 1, news: null, weekStart, weighIns: 1, pick: 0, ...o });

test('never repeats a line until the others have been used', () => {
  const recent = [], n = B.LINES.lunch.length;
  const got = Array.from({ length: n }, () => B.pickLine('lunch', recent));
  assert.equal(new Set(got).size, n);
  assert.notEqual(B.pickLine('lunch', recent), got.at(-1));
});

test('says nothing about calories, failing or guilt', () => {
  const bad = /calorie|kcal|\bover\b|too much|fail|missed|lazy|cheat|guilt|\bbad\b|\bfat\b|skinny|thin\b/i;
  for (const l of Object.values(B.LINES).flat()) { assert.doesNotMatch(l, bad); assert.ok(l.length <= 60, l); }
});

test('counts a streak from food or weight', () => {
  const st = { food: { '2026-12-23': [{}], '2026-12-21': [{}], '2026-12-19': [{}] }, entries: { '2026-12-22': { w: 80 } } };
  assert.equal(B.streak(st, today), 3);
  assert.equal(B.streak({ food: {}, entries: {} }, today), 0);
});

test('knows which way the user wants to go', () => {
  assert.equal(B.goalDirection({ goalW: 75 }, 80), -1);
  assert.equal(B.goalDirection({ goalW: 85 }, 80), 1);
  assert.equal(B.goalDirection({ rate: -0.5 }, 80), 0); // the default rate alone says nothing
  assert.equal(B.goalDirection({ rate: 0.25, kcalGoal: 2800 }, 80), 1);
});

test('only reports the weekly average when it moved towards the goal', () => {
  const weeks = (a, b, n = 3) => [{ start: '2026-12-14', w: a, n }, { start: weekStart, w: b, n }];
  assert.equal(B.weekNews(weeks(80, 79.6), { goalW: 75 }, weekStart), 'toward');
  assert.equal(B.weekNews(weeks(80, 80.4), { goalW: 75 }, weekStart), null);
  assert.equal(B.weekNews(weeks(80, 80.4), { goalW: 85 }, weekStart), 'toward');
  assert.equal(B.weekNews(weeks(75.4, 74.9), { goalW: 75 }, weekStart), 'goal');
  assert.equal(B.weekNews(weeks(80, 79), {}, weekStart), null);
  assert.equal(B.weekNews(weeks(80, 79, 1), { goalW: 75 }, weekStart), null);
});

test('reads the weeks the app works out', () => {
  const entries = Object.fromEntries([['2026-12-15', 80], ['2026-12-17', 80.2], ['2026-12-21', 79.5], ['2026-12-22', 79.7]].map(([d, w]) => [d, { w }]));
  const p = { trackMode: 'weight', weekStart: 1, goalW: 75 };
  assert.equal(B.weekNews(derive({ profile: p, entries }).weeks, p, weekStart), 'toward');
});

test('celebrates a milestone once, then goes back to normal', () => {
  const seen = {};
  assert.deepEqual([1, 2].map(() => B.reaction('food', ctx({ streak: 7 }), seen).key), ['streak', 'lunch']);
  assert.deepEqual([1, 2].map(() => B.reaction('weight', ctx({ news: 'toward' }), seen).key), ['toward', 'weight']);
  const all = ctx({ meals: ['breakfast', 'lunch', 'dinner'] });
  assert.deepEqual([1, 2].map(() => B.reaction('food', all, seen).key), ['fullday', 'lunch']);
});

test('logging a past day gets a quiet reply', () => {
  const r = B.reaction('food', ctx({ date: '2026-12-20', streak: 7 }), {});
  assert.equal(r.key, 'backfill'); assert.ok(!r.confetti);
});

test('every reaction has lines', () => {
  for (const e of ['savedMeal', 'goalSet', 'undo', 'dark', 'light']) assert.ok(B.LINES[B.reaction(e, ctx(), {}).key]);
  for (let h = 0; h < 24; h++) assert.ok(B.LINES[B.greetingKey(h, 0)]);
  assert.equal(B.greetingKey(9, 4), 'back');
});

test('finds out whether a spot is taken', () => {
  const taken = [{ x: 10, y: 10, w: 20, h: 20 }];
  assert.equal(B.isFree({ x: 30, y: 10, w: 5, h: 5 }, taken), true);
  assert.equal(B.isFree({ x: 25, y: 25, w: 10, h: 10 }, taken), false);
});
