// What's moving on Home: which lines show, and since when. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBackup, buildBackup } from '../backup.js';
import { chooseLines, enoughDays, fatGoal, goalDays, homeSetup, lastPick, pinAll, proteinDays, scoreOf, shownOf, since, startOf, togglePin, workoutWeeks } from '../moving.js';
import { dayNo } from '../trends.js';

const T = '2027-01-02', FIRST = '2026-06-01';
const it = (id, kind, score = 0) => ({ id, kind, score }), ids = (l) => l.map((x) => x.id);
const ALL = [it('goal', 'goal', Infinity), it('w', 'body', 3), it('bf', 'body', 5), it('waist', 'body', 0.4), it('squat', 'lift', 0.9), it('bench', 'lift', 2), it('protein', 'food'), it('gym', 'gym')];

test('without pins: the goal, the largest body change and the largest lift, as far as they count', () => {
  assert.deepEqual(ids(chooseLines(ALL, [])), ['goal', 'bf', 'bench']);
  assert.deepEqual(ids(chooseLines(ALL.slice(1), [])), ['bf', 'bench'], 'no goal');
  assert.deepEqual(ids(chooseLines([it('w', 'body', 1), it('squat', 'lift', 0.9)], [])), [], 'holding steady: the normal swing itself does not count');
  assert.deepEqual(ids(chooseLines([it('w', 'body', 2)], [])), ['w'], 'only weight');
  assert.deepEqual(ids(chooseLines([it('bench', 'lift', 2), it('gym', 'gym')], [])), ['bench'], 'only gym');
  assert.deepEqual(ids(chooseLines([it('protein', 'food')], [])), ['protein'], 'only food');
  assert.deepEqual(chooseLines([], []), []);
});
test('pinned lines come first, in the order of the list, also when steady; the rest is filled up to three', () => {
  assert.deepEqual(ids(chooseLines(ALL, ['protein', 'squat'])), ['squat', 'protein', 'goal']);
  assert.deepEqual(ids(chooseLines(ALL, ['waist'])), ['waist', 'goal', 'bench'], 'no second body change');
  assert.deepEqual(ids(chooseLines(ALL, ['gym', 'protein', 'waist'])), ['waist', 'protein', 'gym']);
  assert.deepEqual(ids(chooseLines(ALL, ['w', 'bf', 'squat', 'bench'])), ['w', 'bf', 'squat', 'bench']);
  assert.equal(chooseLines(ALL, ids(ALL)).length, 8);
  assert.deepEqual(ids(chooseLines(ALL, ['gone'])), ['goal', 'bf', 'bench'], 'a pin for something that is gone');
});
test('from eight on six show, until all are asked for', () => {
  assert.deepEqual([shownOf(7, false), shownOf(8, false), shownOf(8, true)], [7, 6, 8]);
});
test('a pin goes on and off, and all of a group leave the other groups alone', () => {
  assert.deepEqual(togglePin(['a'], 'b'), ['a', 'b']); assert.deepEqual(togglePin(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(pinAll(['x', 'a'], ['a', 'b']), ['x', 'a', 'b']); assert.deepEqual(pinAll(['x', 'a', 'b'], ['a', 'b']), ['x']);
});
test('each range counts back from today, and never starts before the first entry', () => {
  const of = (range, from, first = '2020-01-01') => startOf({ range, from }, T, first);
  assert.deepEqual(['1m', '3m', '6m', '1y', 'all'].map((r) => of(r)), ['2026-12-03', '2026-10-03', '2026-07-04', '2026-01-02', '2020-01-01']);
  assert.equal(of('1y', null, FIRST), FIRST); assert.equal(of('custom', '2026-11-16'), '2026-11-16');
  assert.equal(of('custom', '2019-01-01', FIRST), FIRST, 'before the first entry'); assert.equal(of('custom', T), lastPick(T), 'at least a week ago');
});
test('a change counts from the average of the week of the date, or of the first week after it', () => {
  const p = (day, v) => ({ d: dayNo(day), v }), start = '2026-11-18'; // a Wednesday
  const a = since([p('2026-11-10', 1), p('2026-11-16', 10), p('2026-11-20', 20), p('2026-12-30', 30)], start);
  assert.deepEqual([a.v, a.late, a.pts.length], [15, false, 3]);
  const b = since([p('2026-11-27', 10), p('2026-12-30', 30)], start); assert.deepEqual([b.v, b.d, b.late], [10, dayNo('2026-11-27'), true], 'a lift that began later');
  assert.equal(since([p('2026-11-10', 1)], start), null); assert.equal(since([p('2026-11-16', 1), p('2026-11-17', 2)], start), null, 'one week is no change');
  const gap = since([p('2025-12-01', 5), p('2026-12-30', 9), p('2027-01-05', 10)], '2026-01-02'); assert.deepEqual([gap.v, gap.late], [9, true], 'a year with nothing in between');
  assert.deepEqual(since([p('2026-11-15', 1), p('2026-11-20', 3), p('2026-12-30', 9)], start, 0).v, 2, 'weeks from Sunday');
});
test('the normal swing of someone’s own weigh-ins decides what counts, and a least one for who has few', () => {
  const raw = Array.from({ length: 20 }, (_, d) => ({ d, v: 80 + (d % 2 ? 1 : -1) })), line = raw.map((p) => ({ ...p, v: 80 }));
  assert.equal(scoreOf(-2, raw, line, 0.5), 2); assert.equal(scoreOf(1, raw.slice(0, 3), line, 0.5), 2);
});
test('about three weeks are needed', () => { assert.equal(enoughDays('2026-12-14', T), false); assert.equal(enoughDays('2026-12-13', T), true); });

const weeks = (...v) => v.map((x, i) => ({ t: i * 7 * 86400000, v: x }));
test('the date of a goal, down or up, and none when it doesn’t go that way', () => {
  assert.equal(goalDays(weeks(80, 79, 78), 76), 14); assert.equal(goalDays(weeks(70, 71, 72), 73), 7);
  for (const [pts, goal] of [[weeks(80, 79), 76], [weeks(78, 79, 80), 76], [weeks(80, 80, 80), 76], [weeks(80, 79.99, 79.98), 50]]) assert.equal(goalDays(pts, goal), null);
  assert.deepEqual([fatGoal(20, 17, 14), fatGoal(20, 13, 14), fatGoal(20, 22, 14), fatGoal(15, 18, 16)], [0.5, 1, 0, 0]);
});
test('protein is the seven days before today, and only the days with some', () => {
  const on = (p) => [{ p }, { p: 10 }];
  assert.deepEqual(proteinDays({ [T]: on(5), '2027-01-01': on(90), '2026-12-28': on(110), '2026-12-20': on(900) }, T), { days: [0, 0, 120, 0, 0, 0, 100], avg: 110 });
  assert.equal(proteinDays({ [T]: on(20) }, T).avg, 30, 'the first day'); assert.equal(proteinDays({}, T).avg, null); assert.equal(proteinDays({ '2027-01-01': [{ kcal: 90 }] }, T).avg, null);
});
test('workouts a week', () => {
  const w = workoutWeeks({ '2026-12-28': [1], '2027-01-01': [1, 2], '2026-12-25': [1], '2026-10-01': [1] }, T, '2026-12-20');
  assert.deepEqual(w.weeks, [0, 0, 0, 0, 0, 1, 3]); assert.equal(w.now, 3); assert.equal(w.avg, 2);
});
test('what was saved is put right, and folding leaves the pins alone', () => {
  const fresh = { range: '3m', from: null, pins: [], fold: [] };
  for (const bad of [undefined, null, 'x', { range: 'custom' }, { range: 'custom', from: 'soon' }, { range: 'week', pins: 'w', fold: { a: 1 } }]) assert.deepEqual(homeSetup(bad), fresh);
  const h = homeSetup({ pins: ['w', 'w', 3], range: '1y' }); assert.deepEqual(h, { ...fresh, range: '1y', pins: ['w'] });
  assert.deepEqual(homeSetup({ ...h, fold: ['lift'] }).pins, ['w']);
});
test('a backup and back keeps the pins, the date and the folds', () => {
  const home = { range: 'custom', from: '2026-11-16', pins: ['body:w'], fold: ['lift'] }, file = JSON.parse(JSON.stringify(buildBackup({ profile: {}, ui: { theme: 'dark', home } }, ['profile'])));
  for (const mode of ['merge', 'replace']) { const st = { profile: {}, ui: { home: { range: '1m', pins: [] } } }; applyBackup(st, file, ['profile'], mode); assert.deepEqual(homeSetup(st.ui.home), home); }
});
