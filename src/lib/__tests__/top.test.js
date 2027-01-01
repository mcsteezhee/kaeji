// The number at the top of Today. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { derive } from '../calc.js';
import { SETTLE, against, count, goalStart, gymWeek, moves, pickTop, settle, topData, weightGoal } from '../top.js';

const today = '2026-12-31', none = { bf: null, weight: false, food: false, gym: false };

test('Automatic: body fat, then weight, food, gym, and nothing before the first log', () => {
  assert.equal(pickTop(null, none, today), null);
  assert.equal(pickTop(null, { ...none, gym: true }, today), 'gym');
  assert.equal(pickTop(null, { ...none, gym: true, food: true }, today), 'food');
  assert.equal(pickTop(null, { ...none, food: true, weight: true }, today), 'weight');
  assert.equal(pickTop(null, { bf: today, weight: true, food: true, gym: true }, today), 'bf');
});

test('a body fat of more than 8 weeks ago makes room for the weight, unless it was chosen or is all there is', () => {
  const has = (bf) => ({ ...none, bf, weight: true });
  assert.equal(pickTop(null, has('2026-11-05'), today), 'bf', '56 days');
  assert.equal(pickTop(null, has('2026-11-04'), today), 'weight', '57 days');
  assert.equal(pickTop('bf', has('2026-01-01'), today), 'bf');
  assert.equal(pickTop(null, { ...none, bf: '2026-01-01' }, today), 'bf');
});

test('a choice wins, and what has nothing to show or is unknown falls back to Automatic', () => {
  const all = { bf: today, weight: true, food: true, gym: true };
  assert.equal(pickTop('food', all, today), 'food');
  assert.equal(pickTop('food', { ...all, food: false }, today), 'bf');
  assert.equal(pickTop('toString', all, today), 'bf');
});

test('what there is to show comes from the logs, a calorie goal and a routine that can be started', () => {
  const st = { profile: { trackMode: 'full', sex: 'male', height: 175, weekStart: 1 }, entries: { '2026-12-30': { w: 78, neck: 38, waist: 85 } }, food: { a: [] }, workouts: {}, routines: [{ exs: [] }] };
  assert.deepEqual(topData(st, derive(st)), { bf: '2026-12-30', weight: true, food: false, gym: false });
  Object.assign(st.profile, { trackMode: 'weight', kcalGoal: 2000 }); st.routines[0].exs.push({});
  assert.deepEqual(topData(st, derive(st)), { bf: null, weight: true, food: true, gym: true });
});

test('the way to a goal weight, losing and gaining', () => {
  assert.deepEqual(weightGoal(80, 78, 76), { toGo: 2, reached: false, prog: 0.5 });
  assert.deepEqual(weightGoal(70, 71, 74), { toGo: -3, reached: false, prog: 0.25 });
  assert.equal(weightGoal(80, 81, 76).prog, 0, 'the wrong way is an empty bar');
  assert.deepEqual([weightGoal(80, 75, 76), weightGoal(70, 75, 74), weightGoal(76, 77, 76)].map((g) => [g.reached, g.prog]), [[true, 1], [true, 1], [true, 1]]);
});

test('a goal weight counts from the day it is set, and keeps its start when it only moves', () => {
  const from = (o) => goalStart({ first: 82, start: null, cur: 78, old: null, ...o });
  assert.equal(from({ cur: 75, goal: 78 }), 75, 'lost, now gaining');
  assert.deepEqual(weightGoal(75, 75, 78), { toGo: -3, reached: false, prog: 0 });
  assert.equal(from({ first: 70, cur: 80, goal: 76 }), 80, 'gained, now losing');
  assert.equal(from({ start: 82, old: 75, goal: 74 }), 82, 'further');
  assert.equal(from({ start: 82, old: 75, goal: 76 }), 82, 'easier');
  assert.equal(from({ start: 82, old: 75, goal: 80 }), 78, 'the other direction');
  assert.equal(from({ start: 82, old: 78, goal: 75 }), 78, 'the old one was reached');
  assert.equal(from({ start: 82, old: 75, goal: 75 }), 82, 'the same one again');
  assert.equal(from({ old: 75, goal: 74 }), null, 'one from before there was a start goes on from the first week');
  assert.equal(from({ cur: 75, old: 78, goal: 77 }), 75, 'unless it was called reached too early');
  assert.equal(from({ cur: 75.02, goal: 75 }), null, 'staying where you are is not a new start');
  assert.equal(from({ first: undefined, cur: undefined, goal: 75 }), null, 'before the first weigh-in');
});

test('the workouts of a week, by day, with two on one day', () => {
  const w = gymWeek({ '2026-12-28': [{}], '2026-12-30': [{}, {}], '2026-12-27': [{}], '2026-12-20': [{}] }, today, 1);
  assert.deepEqual(w, { days: [true, false, true, false, false, false, false], n: 3, last: 1 });
  assert.equal(gymWeek(undefined, today, 1).n, 0);
});

test('a change says last week only when it was', () => {
  const wk = (start) => ({ start });
  assert.equal(against(wk('2026-12-28'), wk('2026-12-21'), today, 1), 'week');
  assert.equal(against(wk('2026-12-28'), wk('2026-12-07'), today, 1), '2026-12-07');
  assert.equal(against(wk('2026-12-21'), wk('2026-12-14'), today, 1), '2026-12-14');
});

test('the number moves only after logging', () => {
  const at = (more) => ({ top: 'weight', v: 78, logs: { bf: 0, weight: 5, food: 2, gym: 0 }, set: 'a', day: today, ...more });
  const logs = (more) => ({ logs: { ...at().logs, ...more } });
  assert.equal(moves(null, at()), false, 'the app was opened');
  assert.equal(moves(at(), at()), false);
  assert.equal(moves(at(), at({ v: 77.9, ...logs({ weight: 6 }) })), true);
  assert.equal(moves(at(), at({ v: 77.9 })), true, 'today’s was changed');
  assert.equal(moves(at(), at({ v: 77.9, ...logs({ weight: 4 }) })), false, 'one was deleted');
  assert.equal(moves(at(), at({ v: 77.9, set: 'b' })), false, 'another setting');
  assert.equal(moves(at(), at({ v: 0, day: '2027-01-01' })), false, 'a new day');
  assert.equal(moves(at(), at({ top: 'food', v: 900 })), false, 'chosen in Settings');
  assert.equal(moves(at(), at({ top: 'bf', v: 17, ...logs({ bf: 1 }) })), true, 'the first body fat');
  assert.equal(moves(at(), at({ top: null })), false);
});

test('the movement ends on the number', () => {
  assert.equal(settle(17, 1.2, 0), 18.2);
  assert.ok(settle(17, 1.2, 0.6) < 17);
  assert.equal(settle(17, 1.2, SETTLE), 17);
  assert.deepEqual([count(420, 1020, 0), count(420, 1020, 5)], [420, 1020]);
});
