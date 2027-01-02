import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../trends.js';
import { addDays, derive } from '../calc.js';

const at = (list) => list.map(([d, v, s]) => ({ d, v, ...(s && { s }) }));
const vals = (pts) => pts.map((p) => +p.v.toFixed(2));
const bench = 'ex-0025', pulldown = 'ex-0198', press = 'ex-0577', assisted = 'ex-0017';
const st = (days, more = {}) => ({ profile: { units: 'metric' }, entries: {}, food: {}, workouts: Object.fromEntries(Object.entries(days).map(([d, exs]) => [d, [{ id: d, gym: exs.gym, unit: 'kg', exs: exs.list || exs }]])), exOwn: [], exEdits: {}, ...more });

test('days are numbers and back', () => { assert.equal(T.keyOf(T.dayNo('2026-03-29') + 1), '2026-03-30'); });

test('the 7-day average leaves out what is older, and never mixes two ways of measuring', () => {
  assert.deepEqual(vals(T.weekAverage(at([[1, 10], [3, 20], [8, 30], [9, 40]]))), [10, 15, 25, 30]); // day 1 is 7 days before day 8
  assert.deepEqual(vals(T.weekAverage(at([[1, 20, 'tape'], [2, 16, 'device'], [3, 18, 'device']]))), [20, 16, 17]);
});
test('a lift in an overlay is the average of three workouts', () => { assert.deepEqual(vals(T.lastThree(at([[1, 10], [2, 20], [3, 30], [4, 40]]))), [10, 15, 20, 30]); });
test('that average starts again after a break, so a drop shows at once', () => {
  assert.deepEqual(vals(T.lastThree([{ d: 1, v: 80 }, { d: 2, v: 90 }, { d: 99, v: 60, cut: 'break' }, { d: 100, v: 70 }, { d: 101, v: 80 }, { d: 102, v: 90 }])), [80, 85, 60, 65, 70, 80]);
});
test('a lift goes by the estimate, the heaviest set or the total', () => {
  const s = st({ '2026-01-01': [{ ex: bench, sets: [{ w: 80, r: 10 }, { w: 90, r: 2 }, { w: 60, r: 20 }] }] }), by = (k) => T.liftsOf(s, '2026-01-02', [], k)[0].pts[0];
  assert.deepEqual([by('max').v, by('top').v, by('all').v], [106.5, 90, 2180]); assert.deepEqual([by('top').set.n, by('all').sets, by('max').sets], [2, 3, undefined]);
  s.workouts['2026-01-01'].push({ id: 'b', unit: 'kg', exs: [{ ex: bench, sets: [{ w: 50, r: 10 }] }] }); assert.deepEqual([by('all').v, by('all').sets, by('top').v], [2680, 4, 90]); // twice in a day
});
test('the dates of one exercise: the last three months, or all of it, or the cycle', () => {
  const t = '2026-12-31', d = (...l) => l.map(T.dayNo), at = (days, picked, c) => { const s = T.liftSpan(d(...days), t, picked, c); return [s.range, T.keyOf(s.from), T.keyOf(s.to)]; };
  const year = ['2026-01-05', '2026-06-01', '2026-11-20', '2026-12-28'], c = { start: '2026-11-01', end: '2026-11-30' };
  assert.deepEqual(at(year), ['3m', '2026-10-01', t]); assert.deepEqual(at(year, 'all'), ['all', '2026-01-05', t]); assert.deepEqual(at(year, '1m'), ['1m', '2026-12-01', t]);
  assert.deepEqual(at(['2026-01-05', '2026-02-01', '2026-12-28']), ['all', '2026-01-05', t]); // one in three months is no line
  assert.deepEqual(at(['2026-12-20', '2026-12-28']), ['3m', '2026-12-20', t]); assert.deepEqual(at(['2026-12-30', t]), ['3m', '2026-12-25', t]); // never less than a week
  assert.deepEqual(at(year, null, c)[0], '3m'); assert.deepEqual(at(['2026-11-02', ...year.slice(2)], null, c), ['cycle', '2026-11-02', '2026-11-30']); assert.deepEqual(at(year, 'cycle', c), ['cycle', '2026-11-01', '2026-11-30']);
});
test('two workouts on a day are one point, and a break is marked', () => {
  const l = T.liftLine([['2026-01-01', 1], ['2026-01-01', 2], ['2026-01-08', 3], ['2026-01-15', 3], ['2026-06-01', 4]].map(([date, w]) => ({ date, sets: [{ w }] })), (sets) => sets.reduce((n, s) => n + s.w, 0));
  assert.deepEqual(l.map((p) => [p.v, p.list.length, p.cut]), [[3, 2, undefined], [3, 1, undefined], [3, 1, undefined], [4, 1, 'break']]);
});
test('about a point a week, always with the first and the last', () => {
  const p = T.weekly(at(Array.from({ length: 31 }, (_, i) => [i, i]))).map((x) => x.d);
  assert.deepEqual(p, [0, 7, 14, 21, 30]); assert.equal(T.weekly(at([[1, 1]])).length, 1);
});
test('a break is four weeks, longer for who measures seldom', () => {
  const cuts = (list) => T.marked(at(list)).map((p) => p.cut || '');
  assert.deepEqual(cuts([[0, 1], [7, 1], [14, 1], [21, 1], [49, 1], [78, 1]]), ['', '', '', '', '', 'break']); // 28 days is not one yet, 29 is
  assert.deepEqual(cuts([[0, 1], [30, 1], [60, 1], [90, 1]]), ['', '', '', '']); // once a month
  assert.deepEqual(cuts([[0, 20, 'tape'], [7, 16, 'device']]), ['', 'way']);
});
test('change since the first, and the usual swing', () => {
  assert.deepEqual(vals(T.asChange(at([[0, 80], [1, 84], [2, 76]]))), [0, 5, -5]);
  const line = at(Array.from({ length: 10 }, (_, i) => [i, 70])), raw = line.map((p, i) => ({ d: p.d, v: 70 + i / 10 }));
  assert.equal(+T.usualSwing(raw, line).toFixed(2), 0.8); assert.equal(T.usualSwing(raw.slice(1), line), null);
});
test('a lift that grew far more than the others stands apart', () => {
  assert.deepEqual(T.dwarfing([5, 8, 60]), [2]); assert.deepEqual(T.dwarfing([5, 30, 60]), []); assert.deepEqual(T.dwarfing([5, 60]), []);
});
test('a weight that is far off is noticed, and only then', () => {
  const e = { '2026-01-01': { w: 75 }, '2026-01-20': { w: 74.5 }, '2026-01-21': { neck: 38 } };
  assert.deepEqual(T.bigJump(e, '2026-01-22', 174.5), { date: '2026-01-20', w: 74.5 });
  assert.equal(T.bigJump(e, '2026-01-22', 72), null); assert.equal(T.bigJump(e, '2026-06-01', 60), null); assert.equal(T.bigJump({}, '2026-01-22', 60), null);
  assert.equal(T.bigJump({ '2026-01-22': { w: 174.5 } }, '2026-01-22', 74.5), null); // correcting the day itself
});

test('the estimate for one rep comes from sets of 12 or less, unless a lift is always done with more', () => {
  const day = (...sets) => [{ ex: bench, sets: sets.map(([w, r]) => ({ w, r })) }];
  const [l] = T.liftsOf(st({ '2026-01-01': day([60, 20], [80, 6]), '2026-01-04': day([60, 30]), '2026-01-08': day([82.5, 6]) }), '2026-01-10');
  assert.deepEqual(l.pts.map((p) => p.v), [96, 99]); assert.equal(l.kind, 'kg'); assert.equal(l.unit, 'kg');
  assert.equal(T.liftsOf(st({ '2026-01-01': day([10, 20]), '2026-01-04': day([10, 21]) }), '2026-01-10')[0].pts.length, 2);
});
test('machines are apart in each gym, free weights are not', () => {
  const ex = (e, w) => ({ ex: e, sets: [{ w, r: 5 }] }), two = { gyms: [{ id: 'a', name: 'City' }, { id: 'b', name: 'Home' }] };
  const l = T.liftsOf(st({ '2026-01-01': { gym: 'a', list: [ex(pulldown, 50), ex(bench, 80)] }, '2026-01-02': { gym: 'b', list: [ex(pulldown, 70), ex(bench, 82)] } }, two), '2026-01-03');
  assert.deepEqual(l.map((x) => [x.key, x.place, x.pts.length]), [[bench, '', 2], [`${pulldown}@a`, 'City', 1], [`${pulldown}@b`, 'Home', 1]]);
});
test('a machine in two gyms can be one line, which still knows where each day was', () => {
  const ex = (w, r = 5) => ({ ex: pulldown, sets: [{ w, r }] }), two = { gyms: [{ id: 'a', name: 'City' }, { id: 'b', name: 'Home' }], machines: [] };
  const s = st({ '2026-01-01': { gym: 'a', list: [ex(50)] }, '2026-01-02': { gym: 'b', list: [ex(55)] }, '2026-01-03': { gym: 'a', list: [ex(60)] } }, two);
  const [l, more] = T.liftsOf(s, '2026-01-04', [pulldown]); assert.equal(more, undefined);
  assert.deepEqual([l.key, l.place, l.gyms, l.pts.map((p) => p.where)], [pulldown, '', ['City', 'Home'], ['City', 'Home', 'City']]);
  const apart = T.liftsOf(s, '2026-01-04'); assert.deepEqual(apart.map((x) => [x.place, x.gyms.length, x.pts[0].where]), [['City', 2, undefined], ['Home', 2, undefined]]);
  assert.deepEqual(T.liftsOf(st({ '2026-01-01': [ex(50)] }), '2026-01-04', [pulldown])[0].gyms, []); // one gym: nothing to join
});
test('two machines with a name in one gym say which, and joined they are one', () => {
  const ex = (machine, w) => ({ ex: press, machine, sets: [{ w, r: 5 }] }), m = { gyms: [], machines: [{ id: 'm1', name: 'Old', of: press, gym: null }, { id: 'm2', name: 'New', of: press, gym: null }] };
  const s = st({ '2026-01-01': [ex('m1', 50)], '2026-01-02': [ex('m2', 70)] }, m);
  assert.deepEqual(T.liftsOf(s, '2026-01-03').map((l) => [l.place, l.gyms.length]).sort(), [['New', 0], ['Old', 0]]);
});
test('a day keeps the set it goes by, as it was typed', () => {
  const day = (unit, ...sets) => ({ ex: bench, unit, sets: sets.map(([w, r]) => ({ w, r })) });
  const [l] = T.liftsOf(st({ '2026-01-01': [day('lb', [77.1107, 6], [80, 1])], '2026-01-04': [day('kg', [80, 5], [80, 6])] }), '2026-01-10');
  assert.equal(l.unit, 'kg'); assert.deepEqual(l.pts.map((p) => p.set), [{ w: 77.1107, n: 6, unit: 'lb' }, { w: 80, n: 6, unit: 'kg' }]);
});
test('lifts by routine: in the order of the Routines list, in two when they are in two, and the rest', () => {
  const s = { routines: [{ id: 'a', name: 'Push', exs: [{ ex: 'x' }, { ex: 'y' }] }, { id: 'b', name: ' ', exs: [{ ex: 'y' }, { ex: 'never' }] }, { id: 'c', name: 'Empty', exs: [] }], workouts: { '2026-01-01': [{ routine: 'a' }], '2026-01-02': [{ routine: 'b' }] } };
  assert.deepEqual(T.routineTabs(s, ['x', 'y', 'z']), [{ id: 'a', name: 'Push', ids: ['x', 'y'] }, { id: 'b', name: 'Untitled', ids: ['y'] }, { id: T.OTHER, name: 'Other', ids: ['z'] }]);
  assert.deepEqual(T.routineTabs({ workouts: {} }, ['x']), []); assert.equal(T.routineTabs(s, ['x', 'y']).length, 2);
});
test('long names lose their middle, and a search goes by words', () => {
  assert.deepEqual(['Legs', 'Pull and posterior chain (for workout A)', 'Pull and posterior chain (for workout B)'].map((n) => T.shortName(n)), ['Legs', 'Pull and… (for workout A)', 'Pull and… (for workout B)']);
  for (const n of ['x'.repeat(60), `a ${'x'.repeat(58)}`, 'Push day, heavy bench and shoulders']) assert.ok(T.shortName(n).length <= 34, T.shortName(n));
  const l = [{ name: 'Lat pulldown', place: 'City gym' }, { name: 'Lat pulldown', place: 'Work' }, { name: 'Bench press' }], n = (q) => T.findLifts(l, q).length;
  assert.deepEqual([n(''), n('PULL'), n('pulldown'), n('lat'), n('lat city'), n('press bench'), n('zz')], [3, 2, 2, 2, 1, 1, 0]);
});
test('levels, reps, holds and assisted machines', () => {
  const l = (e) => T.liftsOf(st({ '2026-01-01': [e], '2026-01-02': [e] }), '2026-01-03')[0];
  const lv = l({ ex: press, unit: 'none', sets: [{ w: 5, r: 10 }, { w: 6, r: 8 }] });
  assert.deepEqual([lv.kind, lv.unit, lv.pts[0].v, lv.pts[0].reps], ['level', null, 6, 8]);
  assert.deepEqual([l({ ex: 'ex-0652', sets: [{ r: 9 }, { r: 7 }] }).kind, l({ ex: 'ex-0652', sets: [{ r: 9 }, { r: 7 }] }).pts[0].v], ['reps', 9]);
  assert.equal(l({ ex: 'ex-0464', sets: [{ t: 45 }] }).kind, 'secs'); assert.equal(l({ ex: assisted, sets: [{ w: 30, r: 8 }] }), undefined, 'without a weight, what was lifted is not known');
});
test('an assisted lift goes by your weight minus the help', () => {
  const day = (w, r = 8) => [{ ex: assisted, sets: [{ w: w + 5, r }, { w, r }] }], s = { ...st({ '2026-01-01': day(35), '2026-01-08': day(20), '2026-06-01': day(10) }), entries: { '2026-01-02': { w: 77.12 }, '2026-01-09': { w: 76 } } };
  const on = (by, x = s) => T.liftsOf(x, '2026-06-02', [], by)[0]; assert.deepEqual(on('top').pts.map((p) => [T.keyOf(p.d), p.v]), [['2026-01-01', 42.1], ['2026-01-08', 56]]); // the last has no weight within a month
  assert.ok(on('top').net); assert.equal(on('all').pts[1].v, (56 + 51) * 8); assert.equal(on('max').pts[1].v, 71);
  const only = (ex) => T.liftsOf({ ...s, workouts: { '2026-01-01': [{ id: 'a', unit: 'kg', exs: [{ ex, name: ex, sets: [{ w: 20, r: 8 }] }] }] } }, '2026-01-03').length;
  assert.deepEqual(['ex-0572', 'ex-0970', 'ex-3235', 'ex-0841'].map(only), [1, 0, 0, 1]); // a machine, a band, a cable, and a weighted pull-up as before
  assert.equal(T.withoutHelp(77.1107, 20, 'lb'), 125.91); assert.equal(T.withoutHelp(60, 80, 'kg'), 0);
});
test('an exercise that was deleted keeps its line, and no workouts is no lifts', () => {
  assert.equal(T.liftsOf(st({ '2026-01-01': [{ ex: 'own-gone', name: 'My press', sets: [{ w: 40, r: 5 }] }] }), '2026-01-03')[0].name, 'My press');
  assert.deepEqual(T.liftsOf({ profile: {}, entries: {} }, '2026-01-03'), []);
});
test('bests and weekly sets', () => {
  const p = at([[1, 100], [5, 110], [9, 110], [12, 105]]);
  assert.deepEqual([T.bestOf(p, 20).d, T.bestOf(p, 20).beat, T.bestOf(p, 3).beat, T.bestOf(p, 0)], [5, true, false, null]);
  const s = st({ '2026-01-01': [{ ex: bench, sets: [{ w: 80, r: 5 }, { w: 80, r: 5 }] }] }), w = Object.fromEntries(T.weeklySets(s, T.dayNo('2026-01-01'), T.dayNo('2026-01-14')));
  assert.equal(w.Chest, 1); assert.equal(w.Arms, 0.5);
  assert.deepEqual(T.weeklySets(s, T.dayNo('2026-01-01'), T.dayNo('2026-01-14'), false), [['Chest', 1]]); assert.deepEqual(T.weeklySets(s, T.dayNo('2026-01-02'), T.dayNo('2026-01-14')), []);
});
test('an excluded workout is on no line, and still counts for the weekly sets', () => {
  const day = (w) => [{ ex: bench, sets: [{ w, r: 5 }] }], s = st({ '2026-01-01': day(80), '2026-01-08': day(50), '2026-01-15': day(82.5) }); s.workouts['2026-01-08'][0].out = true;
  assert.deepEqual(T.liftsOf(s, '2026-01-16', [], 'top')[0].pts.map((p) => p.v), [80, 82.5]); assert.equal(T.weeklySets(s, T.dayNo('2026-01-08'), T.dayNo('2026-01-14'))[0][1], 1);
  const mid = s.workouts['2026-01-08'][0], whole = T.liftsOf(s, '2026-01-16'); delete mid.out; mid.exs[0].out = true; assert.deepEqual(T.liftsOf(s, '2026-01-16'), whole); // the same when only that exercise is
  for (const [w] of Object.values(s.workouts)) w.out = true; assert.deepEqual(T.liftsOf(s, '2026-01-16'), []);
});

const weigh = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays('2026-01-05', i), f(i)]));
test('what the change was made of adds up, and compares one way of measuring', () => {
  const p = { sex: 'male', height: 175, trackMode: 'device', weekStart: 1, weightBasis: 'week' }, d = derive({ profile: p, entries: weigh(28, (i) => ({ w: 80 - i * 0.05, ...(i % 7 === 0 && { bf: 20 - i * 0.05 }) })) });
  const m = T.madeOf(d.weeks, 0, 99999); assert.ok(Math.abs(m.fat + m.lean - m.weight) < 1e-9); assert.ok(m.fat < 0);
  assert.equal(T.madeOf(d.weeks.slice(0, 1), 0, 99999), null);
  const c = T.weekChanges(d.weeks, 0, 99999); assert.equal(c.length, 3); assert.ok(Math.abs(c[0].v + 0.35) < 1e-9);
});
test('what is burned: eaten, less what the weight gained took', () => {
  const from = T.dayNo('2026-01-05'), to = from + 41, today = addDays('2026-01-05', 42), food = Object.fromEntries(Array.from({ length: 42 }, (_, i) => [addDays('2026-01-05', i), [{ kcal: 2000 }]]));
  const b = T.burned({ food, entries: weigh(42, (i) => ({ w: 80 - i * 0.05 })) }, from, to, today);
  assert.equal(Math.round(b.total), 2385); // 0.05 kg a day is 385 kcal
  assert.equal(T.burned({ food, entries: {} }, from, to, today).why, 'weight'); assert.equal(T.burned({ food: {}, entries: {} }, from, to, today).why, 'food'); assert.equal(T.burned({ food, entries: {} }, to - 20, to, today).why, 'days');
});

test('colours stay with what has them, and weight is always the first', () => {
  let l = T.turnOn([], 'bf', 'w'); assert.deepEqual(l, [['bf', 1]]);
  l = T.turnOn(l, 'w', 'w'); l = T.turnOn(l, 'fm', 'w'); assert.deepEqual(l, [['bf', 1], ['w', 0], ['fm', 2]]);
  l = T.turnOff(l, 'bf', 'w'); assert.deepEqual(l, [['w', 0], ['fm', 2]]); assert.deepEqual(T.turnOn(l, 'neck', 'w').at(-1), ['neck', 1]);
  let g = []; for (const k of 'abcdefghi') g = T.turnOn(g, k); assert.deepEqual(g.at(-1), ['i', -1]); assert.deepEqual(T.turnOff(g, 'b').at(-1), ['i', 1]); // takes the free one
});
test('lines go through every reading and never past them', () => {
  const P = [[0, 10], [10, 50], [20, 50], [30, 5], [40, 30]], ys = T.smooth(P).match(/-?[\d.]+ -?[\d.]+/g).map((s) => +s.split(' ')[1]);
  assert.ok(Math.min(...ys) >= 5 && Math.max(...ys) <= 50); assert.ok(!/NaN/.test(T.smooth(P, [false, false, true, false, false])));
  assert.equal(T.smooth([]), ''); assert.equal(T.steps([[0, 5], [10, 3]]), 'M0.0 5.0H10.0V3.0');
  assert.deepEqual(T.ticks(0.5, 3.4, 3.5).at, [1, 2, 3]);
});
test('what is written under a chart fits the length', () => {
  const d = T.dayNo('2026-01-10'), say = (x) => T.keyOf(x).slice(5), t = (n, c) => T.dateTicks(d, d + n, say, c).map((x) => x[1]);
  assert.deepEqual(t(55, true), ['Week 1', 'Week 3', 'Week 5', 'Week 7']); assert.deepEqual(t(90), ['Feb', 'Mar', 'Apr']); assert.match(t(700)[0], /’26$/);
  for (const n of [6, 9, 13, 20, 30, 40, 60, 200, 1500]) assert.ok(t(n).length >= 1 && t(n).length <= 7, `${n}: ${t(n).length}`);
});
