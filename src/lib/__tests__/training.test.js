// Last time, new bests, half sets, the workout clock and the spreadsheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../training.js';
import { EXERCISES } from '../../data/exercises.js';

const LAT = 'ex-0198', ROW = 'ex-1350', PULL = 'ex-0652', PLANK = 'ex-2135'; // cable, machine, bodyweight, held
const s = (...l) => l.map(([w, r]) => ({ w, r }));
const mk = (over = {}) => ({ routines: [], workouts: {}, exOwn: [], exEdits: {}, gyms: [], live: null, ...over });
const did = (ex, sets, more = {}) => ({ id: Math.random().toString(36), routine: 'r1', name: 'Back day', gym: null, secs: 60, note: '', exs: [{ ex, name: 'As it was', note: '', sets }], ...more });

test('an exercise comes from the list, your own ones or your changes', () => {
  const st = mk({ exOwn: [{ id: 'own-1', name: 'Smith row', kit: 'Smith machine', main: ['rhomboids'], help: [], count: 'side' }], exEdits: { [LAT]: { name: 'Pulldown', main: ['biceps'] } } });
  assert.equal(T.exerciseOf('own-1', st).name, 'Smith row');
  const e = T.exerciseOf(LAT, st);
  assert.deepEqual([e.name, e.kit, e.main, e.edited], ['Pulldown', 'Cable', ['biceps'], true]);
  assert.equal(T.searchExercises(st, { q: 'lat pulldown' }).list.some((x) => x.id === LAT), true); // its old name still finds it
  assert.equal(T.exerciseOf('own-gone', st, 'Old one').name, 'Old one');
  assert.equal(T.originalOf(LAT).name, 'Lat pulldown');
});

test('bodyweight counts reps, planks and holds count time, the rest weight', () => {
  const c = (id) => T.exerciseOf(id, mk()).count;
  assert.deepEqual([c(LAT), c(PULL), c(PLANK)], ['wr', 'r', 't']);
  const all = T.allExercises(mk()), of = (n) => all.find((e) => e.name === n).count;
  assert.deepEqual(['Side bridge', 'L-sit on floor', 'Plank', 'Dead hang', 'Wall sit', 'Hollow hold', 'Push-up to side plank', 'Hanging leg raise', 'Sit-up', 'Kettlebell hang clean'].map(of), ['t', 't', 't', 't', 't', 't', 'r', 'r', 'r', 'wr']);
});

test('only what was changed is kept', () => {
  const base = T.originalOf(LAT);
  assert.equal(T.exerciseEdit(base, { ...base, help: [...base.help].reverse() }), null);
  assert.deepEqual(T.exerciseEdit(base, { ...base, count: 'side' }), { count: 'side' });
});

test('search looks at names, what else they are called, equipment and muscles', () => {
  const first = (q) => T.searchExercises(mk(), { q }).list[0]?.name;
  assert.equal(first('rdl'), 'Romanian deadlift');
  assert.equal(first('squat'), 'Squat');
  assert.equal(first('cable lats'), 'Lat pulldown');
  assert.equal(first('zzz'), undefined);
  const { list, total } = T.searchExercises(mk(), {});
  assert.equal(list.length, 40); assert.ok(total > 1000); assert.equal(list[0].name, 'Bench press');
  assert.ok(T.searchExercises(mk(), { group: 'Back', part: 'lats' }).list[0].main.includes('lats'));
});

test('muscles are named in a sentence', () => {
  assert.equal(T.partNames(['lats', 'glute-max', 'biceps']), 'Lats, glute max, biceps');
  assert.equal(T.partNames(['upper-chest', 'mid-chest', 'lower-chest', 'triceps']), 'Chest, triceps');
  assert.equal(T.partNames(['lats', 'biceps', 'triceps', 'forearms'], 2), 'Lats, biceps and 2 more');
  assert.equal(T.partNames(['upper-calf', 'lower-calf', 'tibialis']), 'Calves, tibialis');
  assert.equal(T.groupNames(['lats', 'rhomboids', 'glute-max']), 'Back, glutes and hips');
});

test('a new best is heavier, or as heavy with more reps', () => {
  const old = [{ sets: s([80, 10]) }, { sets: s([90, 8], [90, 7]) }], best = (...l) => T.isBest({ sets: s(...l) }, old);
  assert.equal(best([92.5, 5]), true);
  assert.equal(best([90, 8], [90, 9]), true);
  assert.equal(best([90, 8]), false);
  assert.equal(best([85, 12]), false);
  assert.equal(T.isBest({ sets: s([200, 5]) }, []), false); // a first session
});

test('where the weight is help, less is better', () => {
  const A = 'ex-0017', on = (date, ...l) => ({ [date]: [{ id: date, unit: 'kg', exs: [{ ex: A, name: 'x', sets: s(...l) }] }] }), st = mk({ workouts: { ...on('2026-01-01', [35, 8]), ...on('2026-01-08', [40, 9], [37.5, 8]), ...on('2026-01-15', [30, 8]), ...on('2026-01-22', [30, 9]), ...on('2026-06-01', [32.5, 8]), ...on('2026-06-08', [30, 8]) } });
  const all = T.sessionsOf(st, A); assert.deepEqual(T.withBests(all).map((x) => x.best), [false, false, true, true, false, false]); assert.equal(T.withBests(all)[5].since, '2026-01-22'); assert.equal(T.topSession(all).date, '2026-01-22');
  assert.deepEqual(T.topSet(s([30, 8], [25, 6], [25, 7], [40, 12]), true), s([25, 7])[0]); assert.equal(T.topSet(s([5, 8], [0, 3]), true).w, 0);
  const split = { w: 20, r: 8, L: { w: 20, r: 8 }, R: { w: 30, r: 8 } }; assert.equal(T.topSet([split], true).w, 30, 'a set goes by the side that needed the most'); assert.equal(T.topSet([split]).w, 20);
  const exs = [{ ex: A, sets: s([30, 10]) }, { ex: LAT, sets: s([50, 10]) }]; assert.equal(T.lifted(st, exs), 500, 'help was not lifted');
});
test('which exercises have help for a weight, and your own or a changed one', () => {
  const st = mk(), x = (id) => T.exerciseOf(id, st); assert.deepEqual(['ex-0017', 'ex-0572', 'ex-2364', 'ex-0970', 'ex-0971', 'ex-3235', 'ex-1758', 'ex-0841', 'ex-1451'].map((id) => T.helpsYou(x(id))), [true, true, true, true, true, true, false, false, false]);
  assert.deepEqual(T.allExercises(st).filter(T.helpsYou).length, 11); assert.deepEqual(T.allExercises(st).filter(T.liftsSelf).length, 8);
  const base = T.originalOf('ex-0017'), e = { ...base }; delete e.id; assert.equal(T.exerciseEdit(base, { ...e, helps: true }), null); assert.deepEqual(T.exerciseEdit(base, e), { helps: false }); st.exEdits = { 'ex-0017': { helps: false } }; assert.equal(T.helpsYou(x('ex-0017')), false);
  st.exOwn = [{ id: 'own-1', name: 'Assisted pistol squat', kit: 'Cable', main: ['glute-max'], helps: true }]; assert.ok(T.helpsYou(x('own-1'))); assert.ok(!T.liftsSelf(x('own-1'))); st.exOwn[0].kit = 'Barbell'; assert.equal(T.helpsYou(x('own-1')), false);
});
test('after a break, a workout says since when it is the best', () => {
  const on = (date, ...l) => ({ date, sets: s(...l) }), old = [on('2026-04-01', [80, 5]), on('2026-05-25', [90, 5]), on('2026-11-27', [70, 5]), on('2026-12-04', [75, 5])], since = (x, l = old) => T.bestSince(x, l);
  assert.equal(since(on('2026-12-11', [85, 5])), '2026-05-25'); assert.equal(since(on('2026-12-11', [90, 5])), '2026-05-25', 'as heavy counts as more');
  assert.equal(since(on('2026-12-11', [75, 5])), null, 'last week was as good'); assert.equal(since(on('2026-12-11', [95, 5])), null, 'that is a new best');
  assert.equal(since(old[2], old.slice(0, 2)), null, 'the first one back has beaten nothing yet'); assert.equal(since(on('2026-08-23', [85, 5]), [old[1], on('2026-06-01', [70, 5])]), null, '90 days');
  assert.equal(since(on('2026-08-24', [85, 5]), [old[1], on('2026-06-01', [70, 5])]), '2026-05-25', '91 days'); assert.equal(since(on('2026-12-11', [85, 5]), []), null);
  assert.deepEqual(T.withBests(old).map((x) => [x.best, x.since]), [[false, null], [true, null], [false, null], [false, '2026-05-25']]);
});

test('without weight the most reps count, and the longest hold', () => {
  assert.equal(T.isBest({ sets: s([0, 12]) }, [{ sets: s([0, 11]) }]), true);
  assert.equal(T.isBest({ sets: s([0, 11]) }, [{ sets: s([0, 11]) }]), false);
  assert.equal(T.isBest({ sets: [{ w: 0, t: 61 }] }, [{ sets: [{ w: 0, t: 60 }] }]), true);
  assert.equal(T.isBest({ sets: [{ w: 0, t: 30 }] }, [{ sets: s([0, 12]) }]), false); // counted another way until now
});

test('last time and bests look at every workout, whatever gym an older one names', () => {
  const st = mk({ gyms: [{ id: 'g1', name: 'Office' }], workouts: {
    '2026-12-01': [did(ROW, s([50, 10]), { gym: 'g1' })], '2026-12-05': [did(ROW, s([70, 10]), { gym: 'g2' })], '2026-12-08': [did(ROW, s([55, 10]))] } });
  assert.equal(T.lastTime(st, T.exerciseOf(ROW, st)).sets[0].w, 55); assert.equal(T.lastTime(st, T.exerciseOf(LAT, st)), null);
  assert.deepEqual(T.withBests(T.sessionsOf(st, ROW)).map((x) => x.best), [false, true, false]);
});

test('a set counts one for its main muscles and a half for the ones helping', () => {
  const st = mk({ workouts: { '2026-12-01': [did(LAT, s([50, 8], [50, 8], [50, 8]))], '2026-11-01': [did(LAT, s([50, 8]))] } });
  const n = T.muscleSets(st, '2026-11-25', '2026-12-01');
  assert.deepEqual(n, { lats: 3, 'teres-major': 1.5, biceps: 1.5, forearms: 1.5, brachioradialis: 1.5 });
  assert.deepEqual([0, 1, 2, 3].map((x) => T.shade(x, 3)), [0, 1, 2, 3]);
  assert.ok(!T.missedParts(n).includes('biceps') && T.missedParts(n).includes('upper-chest'));
  assert.ok(!T.missedParts({}).some((m) => ['tibialis', 'neck-front', 'serratus'].includes(m))); // few people train these, so they aren't named as missed
});

test('one rep max', () => {
  assert.equal(T.oneRepMax(90, 8), 114); assert.equal(T.oneRepMax(92.5, 1), 92.5); assert.equal(T.oneRepMax(50, 0), 0);
});

test('the clock and the rest go on through a locked phone, and stop in a pause', () => {
  const live = { start: 1000, pausedAt: null, pausedMs: 0, restEnd: 1000 + 700e3 };
  assert.equal(T.elapsed(live, 1000 + 600e3), 600); // ten minutes without a single tick
  assert.equal(T.restLeft(live, 1000 + 600e3), 100);
  assert.equal(T.restLeft(live, 1000 + 900e3), 0);
  T.pauseWorkout(live, 1000 + 600e3);
  assert.equal(T.elapsed(live, 1000 + 5000e3), 600); assert.equal(T.restLeft(live, 1000 + 5000e3), 100);
  T.pauseWorkout(live, 1000 + 1600e3); // on again, 1000 seconds later
  assert.equal(T.elapsed(live, 1000 + 1610e3), 610); assert.equal(T.restLeft(live, 1000 + 1610e3), 90);
  assert.deepEqual([5, 65, 1450, 3725].map(T.clock), ['0:05', '1:05', '24:10', '1:02:05']);
});

test('an untouched set follows today’s weight and last time’s reps', () => {
  const last = { sets: s([90, 8], [90, 8], [90, 7]) }, e = { sets: [{ w: 92.5, r: 8, done: true }, { w: null, r: null }, { w: null, r: null }, { w: null, r: null }] };
  assert.deepEqual(T.suggest(e, 2, last, 'wr'), { w: 92.5, n: 7 });
  assert.deepEqual(T.suggest(e, 3, last, 'wr'), { w: 92.5, n: 7 }); // a set more than last time
  assert.deepEqual(T.suggest({ sets: [{ w: null, r: null }] }, 0, last, 'wr'), { w: 90, n: 8 });
  assert.deepEqual(T.suggest({ sets: [{ w: null, r: null }] }, 0, null, 'wr'), { w: null, n: null });
  assert.deepEqual(T.suggest({ sets: [{ w: null, r: null }] }, 0, null, 'r'), { w: 0, n: null });
});

test('a workout starts from its routine, and only ticked sets are saved', () => {
  const st = mk({ routines: [{ id: 'r1', name: 'Back day', exs: [{ ex: LAT, sets: 2, rest: 90, note: 'Slow' }, { ex: PLANK, sets: 1, rest: 60, note: '' }] }] });
  const live = T.startWorkout(st, st.routines[0], Date.UTC(2026, 11, 1), 'w1');
  assert.deepEqual([live.exs[0].sets.length, live.exs[0].rest, live.exs[0].keep], [2, 90, 'Slow']);
  live.exs[0].sets[0] = { w: 50, r: 8, done: true }; live.exs[1].sets[0] = { w: 0, r: null, t: 45, done: true };
  const w = T.finishWorkout(live, live.start + 90e3);
  assert.equal(w.secs, 90);
  assert.deepEqual(w.exs.map((e) => e.sets), [[{ w: 50, r: 8 }], [{ w: 0, t: 45 }]]);
  live.exs[0].sets[1] = { w: 50, r: 8, done: true }; assert.equal(T.worthAsking(st, st.routines[0], live), false);
  live.exs.reverse(); assert.equal(T.worthAsking(st, st.routines[0], live), true);
  assert.deepEqual(T.routineFrom(live)[1], { ex: LAT, sets: 2, rest: 90, note: 'Slow' });
});

test('a set left unticked counts as skipped, but an exercise that was not started keeps its sets', () => {
  const st = mk({ routines: [{ id: 'r1', name: 'Back day', exs: [LAT, ROW].map((ex) => ({ ex, sets: 3, rest: 90, note: '' })) }] }), [r] = st.routines, live = T.startWorkout(st, r, 0, 'w1');
  assert.equal(T.worthAsking(st, r, live), false);
  for (const i of [0, 1]) Object.assign(live.exs[0].sets[i], { w: 50, r: 8, done: true });
  assert.equal(T.worthAsking(st, r, live), true); assert.deepEqual(T.routineFrom(live).map((e) => e.sets), [2, 3]);
});

test('what stood in for an exercise before is offered, the most often first, and on its own is not worth asking about', () => {
  const OTHER = 'ex-0652', ASSIST = 'ex-0017', of = { ex: LAT, name: 'Lat pulldown' }, w = (...exs) => [{ id: 'w', exs: exs.map((ex) => ({ ex, name: ex, sets: s([50, 8]), ...(ex !== LAT && { instead: of }) })) }];
  const st = mk({ routines: [{ id: 'r1', name: 'Back day', exs: [LAT, ROW].map((ex) => ({ ex, sets: 3, rest: 90, note: ex === LAT ? 'Slow' : '' })) }], workouts: { '2026-12-01': w(ASSIST), '2026-12-08': w(ASSIST), '2026-12-15': w(OTHER), '2026-12-20': w(LAT), '2026-12-22': w('own-gone') } }), [r] = st.routines;
  assert.deepEqual(T.standInsFor(st, LAT).map((x) => [x.ex, x.n, x.last]), [[ASSIST, 2, '2026-12-08'], [OTHER, 1, '2026-12-15']]); // a deleted one is left out
  assert.deepEqual(T.standInsFor(st, ROW), []); assert.deepEqual(T.standInsFor({}, LAT), []);
  const start = () => T.startWorkout(st, r, 0, 'w1'), swap = (live, a, id) => T.swapExercise(live, a, T.exerciseOf(id, st), r);
  let live = start(); swap(live, 0, ASSIST); assert.equal(live.exs[0].keep, ''); assert.equal(T.worthAsking(st, r, live), false);
  swap(live, 0, LAT); assert.equal(live.exs[0].instead, undefined); assert.equal(live.exs[0].keep, 'Slow'); // back, with its note
  live = start(); swap(live, 0, 'ex-0238'); assert.equal(T.worthAsking(st, r, live), true); // never done before
  live = start(); Object.assign(live.exs[0].sets[0], { w: 50, r: 8, done: true }); swap(live, 0, ASSIST); assert.deepEqual(live.exs.map((e) => e.sets.length), [1, 2, 3]);
  assert.equal(T.worthAsking(st, r, live), false); // halfway, with as many sets in all
  live.exs[2].sets.push(T.blankSet()); assert.equal(T.worthAsking(st, r, live), true);
});

test('what was different from the routine is said one by one', () => {
  const PULL = 'ex-0652', st = mk({ routines: [{ id: 'r1', name: 'Back day', exs: [LAT, ROW, PLANK].map((ex) => ({ ex, sets: 3, rest: 90, note: '' })) }] }), [r] = st.routines;
  const start = () => T.startWorkout(st, r, 0, 'w1'), said = (live) => T.changesOf(r, live).map((c) => [c.is, c.e?.ex, c.of?.ex, c.part ?? c.by].filter((x) => x != null)), swap = (live, a, id) => T.swapExercise(live, a, T.exerciseOf(id, st), r);
  let live = start(); assert.deepEqual(said(live), []);
  swap(live, 0, PULL); live.exs[0].sets.push(T.blankSet()); assert.deepEqual(said(live), [['swap', PULL, LAT], ['sets', PULL, 1]]);
  live = start(); live.exs[0].sets[0].done = true; swap(live, 0, PULL); assert.deepEqual(said(live), [['swap', PULL, LAT, 2]]);
  live = start(); live.exs.splice(1, 1); live.exs.push(T.liveExercise(T.exerciseOf(PULL, st))); live.exs[0].sets.pop(); assert.deepEqual(said(live), [['sets', LAT, -1], ['new', PULL], ['out', ROW]]);
  live = start(); live.exs.reverse(); assert.deepEqual(said(live), [['order']]);
});

test('a routine made from another gets the next free number', () => {
  const l = (...names) => names.map((name) => ({ name }));
  assert.equal(T.nextName(l('Back day'), 'Back day'), 'Back day 2'); assert.equal(T.nextName(l('Back day', 'back day 2'), 'Back day'), 'Back day 3');
  assert.equal(T.nextName(l('Back day', 'Back day 2'), 'Back day 2'), 'Back day 3'); assert.ok(T.nextName([], 'x'.repeat(60)).length <= 60);
});

test('the logbook has one best: the first time of the heaviest set', () => {
  const at = (...l) => { const all = l.map((x) => ({ sets: s(...x) })); return all.indexOf(T.topSession(all)); };
  assert.equal(at([[52.5, 10]], [[55, 10]], [[52.5, 10]], [[57.5, 10]]), 3);
  assert.equal(at([[50, 8]], [[50, 9]], [[50, 9]], [[50, 8]]), 1); // matched is not beaten
  assert.equal(at([[60, 8]]), 0); assert.equal(T.topSession([]), null);
  const a = { sets: s([100, 5]), unit: 'none' }, b = { sets: s([40, 5]), unit: 'kg' }, held = { sets: [{ w: 0, t: 30 }], unit: 'kg' };
  assert.equal(T.topSession([a, b]), b); assert.equal(T.topSession([b, held]), held); // only what can be compared with the latest
});

test('a weight is each hand with dumbbells and all of it otherwise, unless it was said', () => {
  const e = (kit, more) => ({ kit, count: 'wr', ...more }), per = (x) => T.perOf(x);
  assert.deepEqual([e('Dumbbells'), e('Barbell'), e('Dumbbells', { per: 'total' }), e('Kettlebell', { per: 'hand' }), e('Machine', { count: 'side' })].map(per), ['hand', 'total', 'total', 'hand', 'side']);
  assert.deepEqual(T.withPer(e('Dumbbells', { per: 'total' }), 'hand'), e('Dumbbells')); assert.deepEqual(T.withPer(e('Cable', { count: 'side' }), 'hand'), e('Cable', { per: 'hand' }));
  assert.deepEqual(T.withPer(e('Cable', { per: 'hand' }), 'side'), { kit: 'Cable', count: 'side' });
  const base = T.originalOf(LAT); assert.deepEqual(T.exerciseEdit(base, T.withPer(base, 'hand')), { per: 'hand' }); assert.equal(T.exerciseEdit(base, T.withPer(base, 'total')), null);
});

test('both dumbbells count in the total, and one dumbbell once', () => {
  const id = (name) => T.allExercises({}).find((e) => e.name === name).id, [bench, goblet] = ['Dumbbell bench press', 'Goblet squat'].map(id), of = (ex, st = {}) => T.exerciseOf(ex, st);
  const exs = [bench, goblet, LAT].map((ex) => ({ ex, name: '', sets: s([30, 10]) }));
  assert.deepEqual([bench, goblet, LAT].map((x) => T.timesOf(of(x))), [2, 1, 1]);
  assert.equal(T.lifted({}, exs), 600 + 300 + 300);
  const two = T.exerciseEdit(T.originalOf(goblet), T.withPer(of(goblet), 'hand')); assert.deepEqual(two, { per: 'hand' });
  assert.equal(T.lifted({ exEdits: { [goblet]: two } }, exs), 600 + 600 + 300); // also in what was done before
  assert.equal(T.exerciseEdit(T.originalOf(goblet), T.withPer(of(goblet, { exEdits: { [goblet]: two } }), 'total')), null); // and back
  assert.deepEqual(['wr', 'side'].map((count) => T.timesOf({ kit: 'Machine', count })), [1, 2]);
  assert.equal(T.lifted({}, [{ ex: 'own-gone', name: 'Gone', sets: s([30, 10]) }]), 300);
});

const CURL = 'ex-0294', LR = (l, r, w = 12, wr = w) => ({ ...(w < wr || (w === wr && l <= r) ? { w, r: l } : { w: wr, r }), L: { w, r: l }, R: { w: wr, r } });
const split = (sides = 'L', n = 2) => T.liveExercise({ id: CURL, name: 'Dumbbell curl', sides }, { sets: n });

test('a one-arm lift logged once counts both sides, and left and right apart count what each did', () => {
  const row = T.allExercises({}).find((e) => e.name === 'One-arm dumbbell row');
  assert.equal(T.timesOf(row), 2); assert.equal(T.timesOf({ name: 'Single-leg press', kit: 'Machine', count: 'wr' }), 2); assert.equal(T.timesOf({ name: 'Legendary press', kit: 'Machine', count: 'wr' }), 1);
  const of = (sets, ex = row.id) => T.lifted({}, [{ ex, name: '', sets }]);
  assert.equal(of(s([20, 10])), 400); assert.equal(of([LR(10, 9, 20)]), 380); assert.equal(of([LR(10, 10, 20)]), 400);
  assert.equal(of([LR(10, 9)], CURL), 12 * 19); assert.equal(of([{ w: 20, r: 10, L: { w: 20, r: 10 } }]), 200); // only one side done
});

test('one dumbbell on each side counts both, from the list or once someone says so', () => {
  const find = (n) => T.allExercises({}).find((e) => e.name === n), curl = find('Dumbbell concentration curl'), goblet = find('Goblet squat');
  assert.deepEqual([curl, find('Cable concentration curl'), find('One-arm dumbbell row'), goblet].map(T.perOf), ['side', 'side', 'side', 'total']);
  const base = T.originalOf(curl.id), one = T.exerciseEdit(base, T.withPer(base, 'total')); assert.deepEqual(one, { per: 'total' });
  assert.equal(T.timesOf(T.exerciseOf(curl.id, { exEdits: { [curl.id]: one } })), 1); assert.equal(T.exerciseEdit(base, T.withPer({ ...base, ...one }, 'side')), null);
  const g = T.originalOf(goblet.id), side = T.exerciseEdit(g, T.withPer(g, 'side')); assert.deepEqual(side, { count: 'side' }); assert.equal(T.timesOf({ ...g, ...side }), 2);
  assert.deepEqual([curl, { kit: 'Machine', count: 'side' }, find('Dumbbell bench press')].map(T.saidPer), ['total', 'side', 'hand']);
  assert.equal(T.perOf({ name: 'My one-arm press', kit: 'Dumbbells', count: 'wr' }), 'side');
});

test('kettlebells and cables start on one, unless the list says two, and can be changed and back', () => {
  const find = (n) => T.allExercises({}).find((e) => e.name === n), names = ['Kettlebell swing', 'Kettlebell two-arm row', 'Kettlebell two-arm clean', 'Kettlebell one-arm row', 'Lat pulldown', 'Cable fly', 'Cable one-arm lateral raise'];
  assert.deepEqual(names.map((n) => T.perOf(find(n))), ['total', 'hand', 'total', 'side', 'total', 'hand', 'side']);
  assert.deepEqual(names.map((n) => T.canSplit(find(n))), [false, true, false, true, false, true, true]);
  for (const n of ['Cable fly', 'Kettlebell swing']) {
    const base = T.originalOf(find(n).id), usual = T.perOf(base);
    for (const per of ['total', 'hand', 'side']) {
      const edit = T.exerciseEdit(base, T.withPer(base, per)), e = T.exerciseOf(base.id, { exEdits: { [base.id]: edit || undefined } });
      assert.equal(T.perOf(e), per); assert.equal(T.timesOf(e), per === 'total' ? 1 : 2); assert.equal(edit === null, per === usual);
      assert.equal(T.exerciseEdit(base, T.withPer(e, usual)), null, 'and back');
      assert.equal(T.saidPer(e), per === 'hand' ? 'hand' : 'total');
    }
  }
  const fly = find('Cable fly').id, was = (x) => T.perOf(T.exerciseOf(fly, { exEdits: { [fly]: x } })); // what was said before this was asked still goes
  assert.deepEqual([{ sided: true }, { count: 'side' }, { per: 'hand' }, { kit: 'Machine' }].map(was), ['side', 'side', 'hand', 'total']);
  assert.equal(T.lifted({}, [{ ex: fly, name: '', sets: s([15, 10]) }]), 300);
});

test('left, right, then the rest. One side first rests after every set, and is remembered', () => {
  const v = { w: 12, r: 10 }, e = split();
  assert.deepEqual(T.tickSide(e, 0, 'L', v), { sides: 'L', rest: false }); assert.equal(e.sets[0].done, false); assert.ok(T.ticked(e.sets[0]));
  assert.deepEqual(T.nextAt(e), { b: 0, side: 'R' });
  assert.deepEqual(T.tickSide(e, 0, 'R', { w: 12, r: 8 }), { sides: 'L', rest: true }); assert.deepEqual([e.sets[0].done, e.sets[0].w, e.sets[0].r], [true, 12, 8]); // the weaker side
  assert.deepEqual(T.tickSide(split(), 0, 'R', v), { sides: 'R', rest: false }); // started with the right
  const f = split(); T.tickSide(f, 0, 'L', v); assert.deepEqual(T.tickSide(f, 1, 'L', v), { sides: 'LL', rest: true });
  assert.deepEqual(T.nextAt(f, 'LL'), { b: 0, side: 'R' }); assert.deepEqual(T.tickSide(f, 0, 'R', v, 'LL'), { sides: 'LL', rest: true });
  const g = split('LL'); assert.equal(T.tickSide(g, 0, 'L', v).rest, true); assert.deepEqual(T.nextAt(g), { b: 1, side: 'L' });
  assert.equal(T.tickSide(g, 0, 'R', v).sides, 'L'); // back to one after the other
});

test('a side offers what it did last time, and follows the other side’s weight unless they differed', () => {
  const last = { unit: 'kg', sets: [LR(10, 9), LR(9, 8)] }, e = split(), at = (i, k, l = last) => { const { w, n } = T.suggest(e, i, l, 'wr', k); return [w, n]; };
  assert.deepEqual([at(0, 'L'), at(0, 'R')], [[12, 10], [12, 9]]);
  T.tickSide(e, 0, 'L', { w: 14, r: 10 }); assert.deepEqual([at(0, 'R'), at(1, 'L')], [[14, 9], [14, 9]]);
  assert.deepEqual(at(0, 'R', { unit: 'kg', sets: [LR(10, 9, 12, 10)] }), [10, 9]);
  assert.deepEqual(at(0, 'R', { unit: 'kg', sets: s([12, 11]) }), [14, 11]); // logged once before
  assert.deepEqual(T.suggest(split(), 0, null, 'wr', 'L'), { w: null, n: null });
});

test('left and right are saved with the set, and turning it on or off keeps what was done', () => {
  const live = T.startWorkout(mk({ exEdits: { [CURL]: { sides: 'R' } } }), { id: 'r', name: 'Arms', exs: [{ ex: CURL, sets: 3, rest: 60, note: '' }] }, 0, 'w'), [e] = live.exs;
  assert.equal(e.sides, 'R'); T.tickSide(e, 0, 'R', { w: 12, r: 9 }); T.tickSide(e, 0, 'L', { w: 12, r: 10 }); T.tickSide(e, 1, 'R', { w: 12, r: 8 });
  assert.deepEqual(T.finishWorkout(live, 1000).exs[0].sets, [LR(10, 9), { w: 12, r: 8, R: { w: 12, r: 8 } }]);
  T.skipSet(live, 0); assert.deepEqual([e.sets.length, e.sets[1].done, 'L' in e.sets[1]], [3, true, false]); // only the left was left out
  T.skipSet(live, 0); assert.equal(e.sets.length, 2);
  T.splitLive(e, null); assert.deepEqual([e.sides, e.sets], [undefined, [{ w: 12, r: 9, done: true }, { w: 12, r: 8, done: true }]]);
  T.splitLive(e, 'L'); assert.ok(e.sets.every((x) => x.done && x.L.done && x.R.done)); assert.deepEqual([e.sets[0].L.r, e.sets[0].R.r], [9, 9]);
  const st = mk(), w = { unit: 'kg', exs: [{ ex: CURL, sets: [LR(10, 9, 20)] }] }; T.switchUnit(st, w, CURL, 'lb'); assert.equal(T.showWeight(w.exs[0].sets[0].L.w, 'lb'), '20');
});

test('swapping after one side keeps that side, and the old exercise is done', () => {
  const live = { exs: [split()], open: 0 }; T.tickSide(live.exs[0], 0, 'L', { w: 12, r: 10 });
  T.swapExercise(live, 0, { id: LAT, name: 'Lat pulldown' }); const [a, b] = live.exs;
  assert.deepEqual([a.sets.length, a.sets[0].done, 'R' in a.sets[0], b.ex, b.sets.length], [1, true, false, LAT, 1]);
});

test('a new best goes by the weaker side', () => {
  const was = [{ unit: 'kg', sets: [LR(9, 9)] }];
  assert.equal(T.isBest({ unit: 'kg', sets: [LR(12, 9)] }, was), false); assert.equal(T.isBest({ unit: 'kg', sets: [LR(10, 10)] }, was), true);
});

test('up next is the routine done longest ago, one never done first', () => {
  const r = (id) => ({ id, name: id, exs: [{ ex: LAT, sets: 1 }] }), st = mk({ routines: [r('a'), r('b'), r('c'), { id: 'e', name: 'empty', exs: [] }], workouts: { '2026-12-01': [did(LAT, s([1, 1]), { routine: 'b' })], '2026-12-02': [did(LAT, s([1, 1]), { routine: 'a' })] } });
  assert.equal(T.nextUp(st).id, 'c');
  st.routines.splice(2, 1); assert.equal(T.nextUp(st).id, 'b');
  st.ui = { next: 'a' }; assert.equal(T.nextUp(st).id, 'a'); // the one that was picked
  st.ui.next = 'gone'; assert.equal(T.nextUp(st).id, 'b');
  assert.equal(T.nextUp(mk()), null);
});

test('pounds come back as they were typed', () => {
  for (const v of ['100', '102.25', '203.5', '2.5', '45']) assert.equal(T.showWeight(T.readWeight(v, 'lb'), 'lb'), v);
  assert.equal(T.showWeight(92.5, 'kg'), '92.5'); assert.equal(T.readWeight('', 'kg'), 0);
});

test('the spreadsheet has a row per set, and survives commas, quotes and new lines in a note', () => {
  const w = did(LAT, s([50, 8], [47.5, 9])); w.exs[0].note = 'Slow, "full" stretch\nthen drop'; w.exs[0].name = 'Lat pulldown';
  const csv = T.trainingCsv(mk({ workouts: { '2026-12-01': [w], '2026-12-02': [did(PLANK, [{ w: 0, t: 45 }], { secs: 0 })] } }));
  assert.ok(csv.startsWith('date,routine,exercise,equipment,set,weight_kg,reps,seconds,note,workout_minutes,logged_weight,logged_unit,side,gym,machine,warm_up,started,excluded\n2026-12-01,Back day,Lat pulldown,Cable,1,50,8,,"Slow, ""full"" stretch\nthen drop",1,50,kg,,,,,,\n2026-12-01,'));
  assert.ok(csv.endsWith('\n2026-12-02,Back day,As it was,Other,1,,,45,,,,,,,,,,'));
  assert.ok(T.trainingCsv(mk({ workouts: { '2026-12-01': [did(LAT, [{ w: 12, r: 9, L: { w: 12, r: 10 }, R: { w: 12, r: 9 } }])] } })).includes(',1,12,10,,') && T.trainingCsv(mk({ workouts: { '2026-12-01': [did(LAT, [{ w: 12, r: 9, L: { w: 12, r: 10 }, R: { w: 12, r: 9 } }])] } })).endsWith('12,kg,right,,,,,'));
});

test('another rest time changes the rest that is running, and only that one', () => {
  const live = { pausedAt: null, restEnd: 100e3, restFor: 120, restEx: 'a', exs: [{ ex: 'a', rest: 120 }, { ex: 'b', rest: 60 }] };
  T.changeRest(live, 1, 90, 40e3); assert.deepEqual([live.exs[1].rest, live.restEnd], [90, 100e3]);
  T.changeRest(live, 0, 180, 40e3); assert.deepEqual([live.exs[0].rest, live.restEnd, live.restFor], [180, 160e3, 180]);
  T.moveRest(live, -15, 40e3); assert.equal(T.restLeft(live, 40e3), 105);
  T.changeRest(live, 0, 60, 40e3); assert.equal(live.restEnd, null); // 75 s have gone already
  live.restEnd = 100e3; T.changeRest(live, 0, 0, 40e3); assert.equal(live.restEnd, null);
});

test('the usual rest reaches the exercises without a time of their own', () => {
  const st = mk({ profile: { restSecs: 120 }, routines: [{ exs: [{ rest: 120 }, { rest: 180 }, { rest: 0 }] }], live: { exs: [{ rest: 120 }] } });
  T.setUsualRest(st, 90);
  assert.deepEqual([st.profile.restSecs, st.routines[0].exs.map((e) => e.rest), st.live.exs[0].rest], [90, [90, 180, 0], 90]);
});

test('sets are counted between two days', () => {
  const st = mk({ workouts: { '2026-01-01': [did(LAT, s([50, 8], [50, 8]))], '2026-01-05': [did(LAT, s([50, 8])), did(ROW, s([40, 8], [40, 8]))] } });
  assert.equal(T.setsIn(st, '2026-01-02', '2026-01-09'), 3);
});

test('swapping keeps ticked sets with the exercise they were done on, and remembers what the routine asked for', () => {
  const e = (id) => ({ id, name: id.toUpperCase() }), routine = { exs: [{ ex: 'a' }] }, live = () => ({ id: 'w', routine: 'r', name: 'Day', note: '', start: 0, pausedAt: null, pausedMs: 0, open: 0, exs: [T.liveExercise(e('a'), { sets: 3, rest: 90 })] });
  let L = live(); T.swapExercise(L, 0, e('b'), routine);
  assert.deepEqual([L.exs.length, L.exs[0].ex, L.exs[0].sets.length, L.exs[0].rest, L.exs[0].instead], [1, 'b', 3, 90, { ex: 'a', name: 'A' }]);
  T.swapExercise(L, 0, e('c'), routine); assert.equal(L.exs[0].instead.ex, 'a'); // still in the place of the first
  T.swapExercise(L, 0, e('a'), routine); assert.equal(L.exs[0].instead, undefined); // back to the plan
  L = live(); Object.assign(L.exs[0].sets[0], { w: 50, r: 8, done: true }); T.swapExercise(L, 0, e('b'), routine);
  assert.deepEqual([L.exs.map((x) => [x.ex, x.sets.length]), L.open], [[['a', 1], ['b', 2]], 1]);
  Object.assign(L.exs[1].sets[0], { w: 20, r: 10, done: true });
  assert.deepEqual(T.finishWorkout(L, 1000).exs.map((x) => x.instead?.ex), [undefined, 'a']);
  L = live(); T.swapExercise(L, 0, e('b'), { exs: [] }); assert.equal(L.exs[0].instead, undefined); // it wasn't in the routine
});

test('skipping a set leaves out the next one, and the exercise when it was the only one', () => {
  const set = (done) => ({ w: 50, r: 8, done }), live = { open: 0, restEnd: 5, exs: [{ ex: LAT, sets: [set(true), set(false), set(false)] }, { ex: ROW, sets: [set(false)] }] };
  T.skipSet(live, 0); assert.deepEqual(live.exs[0].sets.map((x) => x.done), [true, false]); assert.equal(live.restEnd, 5);
  live.open = 1; T.skipSet(live, 1); assert.deepEqual([live.exs.map((e) => e.ex), live.open], [[LAT], 0]);
  T.skipSet(live, 0); assert.equal(live.restEnd, null); assert.equal(live.exs[0].sets.length, 1);
});

test('an exercise in another unit keeps its numbers, and one without a unit is never compared with kg', () => {
  const st = mk({ profile: {}, routines: [{ id: 'r1', name: 'Day', exs: [LAT, ROW].map((ex) => ({ ex, sets: 1, rest: 90, note: '' })) }] });
  const go = (now, w, unit) => {
    const L = st.live = T.startWorkout(st, st.routines[0], now, `w${now}`);
    if (unit) T.switchUnit(st, L, LAT, unit);
    for (const e of L.exs) Object.assign(e.sets[0], { w: T.readWeight(w, T.unitIn(st, L, e)), r: 8, done: true });
    const out = T.finishWorkout(L, now + 1000, T.gymUnit(st)); st.live = null; st.workouts[T.dayOf(now)] = [out]; return out;
  };
  const DAY = 864e5, at = (n) => Date.UTC(2026, 0, 5, 12) + n * DAY;
  assert.deepEqual([go(at(0), '80').unit, T.nextUnit(st, LAT)], ['kg', undefined]);
  const two = go(at(1), '100', 'lb');
  assert.deepEqual([two.exs[0].unit, two.exs[0].sets[0].w, two.exs[1].unit, T.nextUnit(st, LAT)], ['lb', 45.3592, undefined, 'lb']);
  assert.equal(go(at(2), '110').exs[0].unit, 'lb'); // it starts as last time
  assert.equal(T.topSession(T.sessionsOf(st, LAT)).id, `w${at(0)}`); // 80 kg is more than 100 and 110 lb
  const four = go(at(3), '12', 'none');
  assert.equal(T.topSession(T.sessionsOf(st, LAT)).id, four.id); // the only one of its kind
  assert.equal(T.lifted(mk(), four.exs), 12 * 8); // only the row
  T.switchUnit(st, four, LAT, 'kg');
  assert.deepEqual([four.exs[0].unit, four.exs[0].sets[0].w], [undefined, 12]);
});

test('a new gym unit is for what comes next: a workout keeps the one it was done in', () => {
  const day = (more, w = 50) => ({ ...did(LAT, s([w, 8])), ...more }), st = mk({ profile: { units: 'metric', gymUnit: 'lb' }, workouts: { '2026-01-05': [day({ unit: 'kg' })], '2026-01-06': [day({})] } });
  assert.deepEqual(T.sessionsOf(st, LAT).map((x) => x.unit), ['kg', 'lb']); // from before it was kept: as the gym's
  assert.equal(T.nextUnit(st, LAT), undefined);
  st.workouts['2026-01-07'] = [day({ unit: '<b>' })];
  assert.equal(T.sessionsOf(st, LAT).at(-1).unit, 'lb'); // nonsense from a file
});

test('a weight without a unit is only offered to a set without one', () => {
  const last = { unit: 'none', sets: s([12, 8]) }, set = { sets: [{ w: null, r: null }] };
  assert.deepEqual(T.suggest(set, 0, last, 'wr'), { w: null, n: 8 });
  assert.deepEqual(T.suggest({ ...set, unit: 'none' }, 0, last, 'wr'), { w: 12, n: 8 });
});

test('the spreadsheet has the weight as logged too', () => {
  const st = mk({ profile: {}, workouts: { '2026-01-05': [{ ...did(LAT, s([45.3592, 8])), unit: 'kg' }] } }), row = () => T.trainingCsv(st).split('\n')[1].split(',');
  const e = st.workouts['2026-01-05'][0].exs[0];
  e.unit = 'lb'; assert.deepEqual([row()[5], ...row().slice(10, 12)], ['45.36', '100', 'lb']);
  e.unit = 'none'; e.sets[0].w = 12; assert.deepEqual([row()[5], ...row().slice(10, 12)], ['', '12', 'none']);
});

test('the group with the most sets comes first for a routine, and a tie keeps the order of the exercises', () => {
  const main = { a: ['outer-quad'], b: ['lats', 'biceps'], c: ['lats'] }, of = (...l) => T.mostTrained(l.map(([ex, sets]) => ({ ex, sets })), (e) => ({ main: main[e.ex] }));
  assert.deepEqual(of(['a', 3], ['b', 2], ['c', 2]), ['lats', 'outer-quad', 'biceps']);
  assert.deepEqual(of(['a', 3], ['c', 3]), ['outer-quad', 'lats']);
  assert.deepEqual(of(), []);
});

test('left and right is only offered where one side can differ from the other', () => {
  const x = (e) => ({ name: 'Pull', kit: 'Cable', count: 'wr', main: ['lats'], help: [], ...e }), split = (e) => T.canSplit(x(e));
  assert.deepEqual([{}, { sided: true }, { name: 'One-arm pull' }, { name: 'One-arm pull', sided: false }, { count: 'side' }].map(split), [false, true, true, false, true]);
  const db = { kit: 'Dumbbells' }; assert.deepEqual([{ ...db, one: true }, db, { ...db, count: 'side' }, { ...db, per: 'total' }].map(split), [false, true, true, false]);
  const named = (n) => EXERCISES.find((e) => e.name === n);
  assert.deepEqual(['Lat pulldown', 'Alternate lat pulldown', 'Cable one-arm pulldown', 'Goblet squat', 'Dumbbell bench press', 'Dumbbell concentration curl'].map((n) => T.canSplit(T.originalOf(named(n).id))), [false, true, true, false, true, true]);
});

test('an exercise can be changed to one side at a time and back, and keeps it under another name', () => {
  const id = EXERCISES.find((e) => e.name === 'Lat pulldown').id, base = T.originalOf(id), one = T.withWay(base, true);
  assert.deepEqual([T.perOf(one), T.timesOf(one)], ['side', 2]); assert.deepEqual(T.exerciseEdit(base, one), { sided: true });
  assert.equal(T.exerciseEdit(base, T.withWay(one, false)), null, 'back to how it was, so nothing is kept');
  const arm = EXERCISES.find((e) => e.name === 'Cable one-arm pulldown').id, st = (x) => ({ exOwn: [], exEdits: { [arm]: x } });
  assert.equal(T.timesOf(T.exerciseOf(arm, st({ name: 'Pulldown' }))), 2, 'a shorter name doesn’t halve its total');
  const both = T.exerciseEdit(T.originalOf(arm), T.withWay(T.originalOf(arm), false)); assert.deepEqual(both, { sided: false }); assert.equal(T.timesOf(T.exerciseOf(arm, st(both))), 1);
  assert.equal(T.withWay({ ...base, count: 'r' }, true).count, 'r', 'reps stay reps');
});

test('other equipment can have a name, and one from the list is that one', () => {
  assert.deepEqual(['  Sled ', '', '   ', 'cable', 'DUMBBELLS', 'x'.repeat(40)].map(T.namedKit), ['Sled', 'Other', 'Other', 'Cable', 'Dumbbells', 'x'.repeat(30)]);
  assert.deepEqual(['Sled', 'Other', 'Cable'].map((kit) => T.kitOf({ kit })), ['Other', 'Other', 'Cable']);
  const st = mk({ exOwn: [{ id: 'own-1', name: 'Push', kit: 'Sled, "big"', main: ['glute-max'], help: [] }], workouts: { '2026-01-05': [did('own-1', s([50, 10]))] } });
  assert.ok(T.searchExercises(st, { q: 'sled' }).list.some((e) => e.id === 'own-1')); assert.match(T.trainingCsv(st), /"Sled, ""big"""/);
});

/* ---------- gyms and machines ---------- */
const PRESS = 'ex-0739', GYMS = [{ id: 'g1', name: 'Office' }, { id: 'g2', name: 'Home, near' }];
const at = (ex, w, gym, machine, r = 10) => { const x = did(ex, s([w, r]), gym && { gym }); if (machine) x.exs[0].machine = machine; return x; };
const weights = (st, ex, place) => T.lastTime(st, T.exerciseOf(ex, st), place)?.sets[0].w;

test('machines and cables have their own last weights and bests in each gym, and a barbell has the same everywhere', () => {
  const st = mk({ gyms: GYMS, workouts: { '2026-12-01': [at(PRESS, 110), at(ROW, 50)], '2026-12-02': [at(PRESS, 160, 'g2'), at(ROW, 60, 'g2')], '2026-12-03': [at(PRESS, 115, 'g1')], '2026-12-04': [at(PRESS, 150, 'g2')] } });
  assert.ok(T.perGym(T.exerciseOf(PRESS, st)) && T.perGym(T.exerciseOf(LAT, st)));
  assert.equal(weights(st, PRESS, { gym: 'g1' }), 115); assert.equal(weights(st, PRESS, { gym: 'g2' }), 150); assert.equal(weights(st, PRESS), 150);
  assert.deepEqual(T.withBests(T.sessionsOf(st, PRESS)).map((x) => [x.gym, x.best]), [['g1', false], ['g2', false], ['g1', true], ['g2', false]]);
  assert.equal(T.topSession(T.sessionsOf(st, PRESS)).sets[0].w, 160); // held against the latest, so in that gym
  const bar = T.searchExercises(st, { q: 'bench press' }).list.find((e) => e.kit === 'Barbell'); st.workouts['2026-12-05'] = [at(bar.id, 60, 'g1'), at(bar.id, 70, 'g2')];
  assert.deepEqual(T.withBests(T.sessionsOf(st, bar.id)).map((x) => [x.gym, x.best]), [[null, false], [null, true]]);
  st.gyms = [GYMS[0]]; assert.deepEqual(T.sessionsOf(st, PRESS).map((x) => x.gym), [null, null, null, null]); // one gym: nothing to keep apart
});

test('a cable machine is offered for every cable exercise in its gym, any other machine only for its own', () => {
  const st = mk({ gyms: GYMS, machines: [{ id: 'm1', name: 'A', gym: null, of: 'Cable' }, { id: 'm2', name: 'B', gym: 'g1', of: 'Cable' }, { id: 'm3', name: 'C', gym: 'g2', of: PRESS }] });
  const cable = T.searchExercises(st, { q: 'cable curl' }).list.find((e) => e.kit === 'Cable'), of = (id, g) => T.machinesOf(st, T.exerciseOf(id, st), g).map((m) => m.id);
  assert.deepEqual([of(LAT, 'g1'), of(cable.id, 'g1'), of(LAT, 'g2'), of(PRESS, 'g2'), of(PRESS, 'g1')], [['m1', 'm2'], ['m1', 'm2'], [], ['m3'], []]);
});

test('each machine keeps its own weights, older sets are the first one, and it goes on with the one used last', () => {
  const machines = [{ id: 'm1', name: 'Window', gym: null, of: 'Cable' }, { id: 'm2', name: 'Techno', gym: null, of: 'Cable' }];
  const st = mk({ machines, workouts: { '2026-12-01': [at(LAT, 60)], '2026-12-02': [at(LAT, 45, null, 'm2')], '2026-12-03': [at(LAT, 62, null, 'gone')] } }), x = T.exerciseOf(LAT, st);
  assert.deepEqual(T.sessionsOf(st, LAT).map((y) => y.machine), ['m1', 'm2', 'm1']); assert.equal(weights(st, LAT, { gym: null, machine: 'm2' }), 45);
  st.live = T.startWorkout(st, { id: 'r', name: 'Back', exs: [{ ex: LAT, sets: 1, rest: 60, note: '' }] }, 0, 'w'); assert.equal(st.live.gym, undefined);
  assert.equal(T.livePlace(st, x).machine, 'm1'); st.live.exs[0].machine = 'm2'; assert.equal(T.livePlace(st, x).machine, 'm2');
  Object.assign(st.live.exs[0].sets[0], { w: 47, r: 10, done: true }); const w = T.finishWorkout(st.live, 1000, 'kg', st); assert.deepEqual([w.gym, w.exs[0].machine], [undefined, 'm2']);
  st.workouts['2026-12-04'] = [w]; st.live = T.startWorkout(st, { id: 'r', name: 'Back', exs: [{ ex: LAT, sets: 1, rest: 60, note: '' }] }, 0, 'w5'); assert.equal(T.livePlace(st, x).machine, 'm2');
});

test('a workout starts in the gym used last, or in the one chosen, and is saved with it', () => {
  const st = mk({ gyms: GYMS, ui: {}, workouts: { '2026-12-01': [at(LAT, 60)], '2026-12-02': [at(LAT, 45, 'g2')] } }), r = { id: 'r', name: 'Back', exs: [{ ex: LAT, sets: 1, rest: 60, note: '' }] };
  assert.equal(T.nextGym(st), 'g2'); st.ui.gym = 'g1'; assert.equal(T.nextGym(st), 'g1'); st.ui.gym = 'gone'; assert.equal(T.startWorkout(st, r, 0, 'w').gym, 'g2');
  st.live = { ...T.startWorkout(st, r, 0, 'w'), gym: 'g1' }; Object.assign(st.live.exs[0].sets[0], { w: 50, r: 5, done: true }); assert.equal(T.finishWorkout(st.live, 1, 'kg', st).gym, 'g1');
  assert.equal(T.nextGym(mk({ gyms: GYMS })), 'g1'); assert.equal(T.nextGym(mk()), null);
  assert.deepEqual([...T.usedPlaces({ ...st, live: null })].filter(Boolean).sort(), ['g1', 'g2']);
});

test('the spreadsheet says which gym and machine', () => {
  const st = mk({ gyms: GYMS, machines: [{ id: 'm1', name: 'Window', gym: 'g2', of: 'Cable' }], workouts: { '2026-12-02': [at(LAT, 45, 'g2')] } });
  assert.ok(T.trainingCsv(st).endsWith(',45,kg,,"Home, near",Window,,,')); st.gyms = []; assert.ok(T.trainingCsv(st).endsWith(',45,kg,,,Window,,,') || T.trainingCsv(st).endsWith(',45,kg,,,,,,'));
});

/* ---------- warm-ups ---------- */
const warmed = (warm, sets = s([80, 8])) => { const w = did(LAT, sets); if (warm) w.exs[0].warm = s(...warm); return w; };
const day1 = { id: 'r1', name: 'Back day', exs: [{ ex: LAT, sets: 2, rest: 120, note: '' }] };

test('warm-ups come back next time, also after skipping them once but not twice', () => {
  const st = mk({ workouts: { '2026-12-01': [warmed([[40, 10], [60, 5]])] } }), n = () => T.startWorkout(st, day1, 0, 'x').exs[0].warm?.length;
  assert.equal(n(), 2);
  st.workouts['2026-12-03'] = [warmed()]; assert.equal(n(), 2);
  st.workouts['2026-12-05'] = [warmed()]; assert.equal(n(), undefined);
  st.workouts['2026-12-07'] = [warmed([[45, 10]])]; assert.equal(n(), 1);
  assert.equal(T.startWorkout(mk(), day1, 0, 'x').exs[0].warm, undefined, 'none for someone new');
});

test('a warm-up offers what it was then, and a new one nothing', () => {
  const st = mk({ workouts: { '2026-12-01': [warmed([[40, 10]])] } }), last = T.warmBefore(st, LAT), e = { warm: [{}, {}] };
  assert.deepEqual(T.suggestWarm(e, 0, last, 'wr'), { w: 40, n: 10 }); assert.deepEqual(T.suggestWarm(e, 1, last, 'wr'), { w: null, n: null });
  assert.deepEqual(T.suggestWarm(e, 0, null, 'r'), { w: 0, n: null }); assert.deepEqual(T.suggestWarm({ ...e, unit: 'none' }, 0, last, 'wr'), { w: null, n: 10 });
});

test('warm-ups are done first, can be skipped, and stop being next once a set is done', () => {
  const st = mk({ workouts: { '2026-12-01': [warmed([[40, 10], [60, 5]])] } }), live = T.startWorkout(st, day1, 0, 'x'), [e] = live.exs;
  assert.deepEqual(T.nextAt(e), { b: 0, side: 'W' }); e.warm[0].done = true; assert.deepEqual(T.nextAt(e), { b: 1, side: 'W' });
  T.skipSet(live, 0); assert.equal(e.warm.length, 1); assert.equal(e.sets.length, 2); assert.deepEqual(T.nextAt(e), { b: 0 });
  e.warm[0].done = false; e.sets[0].done = true; assert.deepEqual(T.nextAt(e), { b: 1 });
});

test('warm-ups are saved apart, and count for no total, muscle, best, last time or change', () => {
  const st = mk(), live = T.startWorkout(st, day1, 0, 'x'), [e] = live.exs;
  e.warm = [{ w: 100, r: 10, done: true }, { w: null, r: null, done: false }]; for (const x of e.sets) Object.assign(x, { w: 80, r: 8, done: true });
  assert.deepEqual([T.setsAll(live), T.setsDone(live)], [2, 2]); assert.equal(T.worthAsking(st, day1, live), false);
  const w = T.finishWorkout(live, 60000), [x] = w.exs; st.workouts['2026-12-01'] = [w];
  assert.deepEqual(x.warm, [{ w: 100, r: 10 }]); assert.equal(x.sets.length, 2);
  assert.equal(T.lifted(st, w.exs), 1280); assert.equal(T.setsIn(st, '2026-12-01', '2026-12-01'), 2);
  const [one] = T.sessionsOf(st, LAT); assert.equal(T.topSet(one.sets).w, 80); assert.equal(one.warm.length, 1);
  T.switchUnit({ profile: {} }, w, LAT, 'lb'); assert.equal(T.showWeight(x.warm[0].w, 'lb'), '100');
});

test('warm-ups have a rest of their own, which only changes a rest that runs after one', () => {
  const live = T.startWorkout(mk(), day1, 0, 'x'), [e] = live.exs; assert.equal(T.warmRest(e), 60);
  Object.assign(live, { restEnd: 60000, restFor: 60, restEx: LAT, restWarm: true });
  T.changeRest(live, 0, 180, 0); assert.deepEqual([e.rest, live.restEnd], [180, 60000]);
  T.changeRest(live, 0, 90, 0, true); assert.deepEqual([e.warmRest, live.restEnd], [90, 90000]); assert.equal(T.routineFrom(live)[0].warmRest, 90);
  assert.equal(T.startWorkout(mk(), { ...day1, exs: T.routineFrom(live) }, 0, 'y').exs[0].warmRest, 90);
});

test('swapping before any set is done brings the other exercise’s warm-ups, and later none', () => {
  const go = (done) => { const live = T.startWorkout(mk(), day1, 0, 'x'); live.exs[0].sets[0].done = done; T.swapExercise(live, 0, T.exerciseOf(ROW, mk()), day1, undefined, 2); return live.exs.at(-1).warm?.length; };
  assert.equal(go(false), 2); assert.equal(go(true), undefined);
});

test('sets in a row with one weight go together, in the order they were done', () => {
  const said = (l) => T.runs(s(...l)).map((g) => [g[0].w, g.map((x) => x.r).join(' ')]);
  assert.deepEqual(said([[75, 8], [75, 8], [75, 7]]), [[75, '8 8 7']]); assert.deepEqual(said([[70, 8], [80, 6], [70, 7]]), [[70, '8'], [80, '6'], [70, '7']]); assert.deepEqual(said([]), []);
});

test('the spreadsheet says which rows are warm-ups', () => {
  const rows = T.trainingCsv(mk({ workouts: { '2026-12-01': [warmed([[40, 10]])] } })).split('\n').slice(1);
  assert.equal(rows.length, 2); assert.match(rows[0], /,1,40,10,.*,yes,,$/); assert.match(rows[1], /,1,80,8,.*,,,$/);
});

test('a workout keeps when it started, and its length is said in hours and minutes', () => {
  const live = T.startWorkout(mk(), { id: 'r', name: 'A', exs: [{ ex: LAT, sets: 1 }] }, new Date(2026, 11, 1, 18, 40).getTime(), 'w'); Object.assign(live.exs[0].sets[0], { w: 50, r: 8, done: true });
  const w = T.finishWorkout(live, live.start + 64 * 60e3); assert.equal(w.began, '18:40');
  assert.deepEqual([0, 20, 29 * 60, 3600, 64 * 60].map(T.lengthText), ['', '', '29 min', '1 hr', '1 hr 4 min']);
  assert.equal(T.timeLine(w, 'en-GB'), '18:40, 1 hr 4 min'); assert.equal(T.timeLine({ secs: 0 }), ''); assert.match(T.timeLine({ began: '07:05' }, 'en-GB'), /^0?7:05$/); assert.equal(T.timeLine({ began: 'x', secs: 600 }), '10 min');
  const a = { id: 'a', began: '18:00' }, b = { id: 'b', began: '07:00' }; assert.deepEqual(T.inOrder([a, b]).map((x) => x.id), ['b', 'a']); assert.deepEqual(T.inOrder([a, { id: 'c' }, b]).map((x) => x.id), ['a', 'c', 'b']);
});

test('a past workout offers what was done before its day, and saves only what was ticked', () => {
  const st = mk({ workouts: { '2026-12-01': [did(LAT, s([50, 8]))], '2026-12-20': [did(LAT, s([70, 8]))] } }), r = { id: 'r', name: ' ', exs: [{ ex: LAT, sets: 2 }, { ex: PLANK, sets: 1 }] };
  const w = T.fillWorkout(st, r, { date: '2026-12-10', began: '09:00' }, 'new'), x = T.exerciseOf(LAT, st);
  assert.equal(w.name, 'Untitled'); assert.equal(T.lastBefore(st, x, w, w.exs[0]).sets[0].w, 50, 'not the later one'); assert.equal(T.lastBefore(st, x, { ...w, date: '2026-11-01' }, w.exs[0]), null);
  Object.assign(w.exs[0].sets[1], { w: 52.5, r: 6, done: true }); const out = T.filled(w);
  assert.deepEqual([out.id, out.secs, out.began, 'date' in out], ['new', 0, '09:00', false]); assert.deepEqual(out.exs.map((e) => [e.ex, e.sets]), [[LAT, [{ w: 52.5, r: 6 }]]]);
  assert.equal('began' in T.filled({ ...w, began: null }), false);
});

test('a past workout is in the gym, on the machine and in the unit of the time before', () => {
  const st = mk({ gyms: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }], machines: [{ id: 'm1', name: '1', gym: 'g2', of: 'Cable' }, { id: 'm2', name: '2', gym: 'g2', of: 'Cable' }] });
  const w = did(LAT, s([50, 8])); w.gym = 'g2'; w.exs[0].machine = 'm2'; w.exs[0].unit = 'lb'; st.workouts = { '2026-12-01': [w] };
  const p = T.fillWorkout(st, { id: 'r', name: 'A', exs: [{ ex: LAT, sets: 1 }] }, { date: '2026-12-02' }, 'n'); assert.deepEqual([p.gym, p.exs[0].machine, p.exs[0].unit], ['g2', 'm2', 'lb']);
  Object.assign(p.exs[0].sets[0], { w: 50, r: 8, done: true }); const out = T.filled(p); assert.deepEqual([out.gym, out.exs[0].machine, out.exs[0].unit], ['g2', 'm2', 'lb']);
});

test('every routine at once: each exercise with its own days, and which were outside its routine', () => {
  const d = (date, routine, ...exs) => ({ date, w: { routine, exs: exs.map((ex) => ({ ex, name: ex, sets: [] })) } }), all = [d('3', 'a', 'x', 'y', 'x'), d('2', 'b', 'y'), d('1', 'a', 'x')];
  assert.deepEqual(T.byExercise(all).map((x) => [x.ex, x.days.map((y) => y.date)]), [['x', ['3', '1']], ['y', ['3', '2']]]);
  const routines = [{ id: 'a', exs: [{ ex: 'x' }] }, { id: 'b', exs: [{ ex: 'y' }] }], out = (ex, r) => T.elsewhereThan(routines, ex, { routine: r });
  assert.deepEqual([out('y', 'a'), out('y', 'b'), out('z', 'a'), out('y', 'deleted')], [true, false, false, false]);
});

/* ---------- excluded workouts ---------- */
const easy = (ex, sets, more = {}) => did(ex, sets, { out: true, ...more });
test('an excluded workout is not what the next one offers, unless there is nothing else', () => {
  const st = mk({ workouts: { '2026-12-01': [did(LAT, s([60, 8]))], '2026-12-08': [easy(LAT, s([40, 8]))] } }), x = T.exerciseOf(LAT, st);
  assert.deepEqual(T.sessionsOf(st, LAT).map((y) => !!y.out), [false, true]); assert.equal(T.lastTime(st, x).sets[0].w, 60);
  const w = T.fillWorkout(st, { id: 'r', name: 'A', exs: [{ ex: LAT, sets: 1 }] }, { date: '2026-12-10' }, 'n'); assert.equal(T.lastBefore(st, x, w, w.exs[0]).sets[0].w, 60);
  st.workouts = { '2026-12-08': [easy(LAT, s([40, 8]))] }; assert.equal(T.lastTime(st, x).sets[0].w, 40); assert.equal(T.lastTime(mk(), x), null);
});
test('the warm-ups, the unit and the machine of an excluded workout do not come back either', () => {
  const st = mk({ profile: {}, machines: [{ id: 'm1', name: '1', of: 'Cable' }, { id: 'm2', name: '2', of: 'Cable' }] }), a = did(LAT, s([60, 8])), b = easy(LAT, s([40, 8]));
  Object.assign(a.exs[0], { machine: 'm1', warm: s([20, 10]) }); Object.assign(b.exs[0], { machine: 'm2', unit: 'lb', warm: s([10, 10], [20, 10]) }); st.workouts = { '2026-12-01': [a], '2026-12-08': [b] };
  assert.equal(T.warmBefore(st, LAT).warm.length, 1); assert.equal(T.nextUnit(st, LAT), undefined);
  st.live = { exs: [{ ex: LAT }] }; assert.equal(T.livePlace(st, T.exerciseOf(LAT, st)).machine, 'm1');
});
test('an excluded workout is never a best and beats none', () => {
  const on = (date, w, out) => ({ date, sets: s([w, 5]), ...(out && { out }) }), l = [on('2026-01-01', 80), on('2026-01-08', 120, true), on('2026-01-15', 85)];
  assert.deepEqual(T.withBests(l).map((x) => [x.best, x.since]), [[false, null], [false, null], [true, null]]); assert.equal(T.topSession(l).date, '2026-01-15'); assert.equal(T.topSession([l[1]]), null);
});
test('an excluded workout still counts as a workout, for the muscles and for what is next', () => {
  const st = mk({ workouts: { '2026-12-01': [easy(LAT, s([40, 8], [40, 8]))] } });
  assert.equal(T.workoutsIn(st, '2026-12-01', '2026-12-01'), 1); assert.equal(T.muscleSets(st, '0', '9').lats, 2); assert.equal(T.lastDone(st.workouts).r1, '2026-12-01');
});
test('the choice is saved with the workout, and is in the spreadsheet', () => {
  const live = T.startWorkout(mk(), { id: 'r', name: 'A', exs: [{ ex: LAT, sets: 1 }] }, 0, 'w'); Object.assign(live.exs[0].sets[0], { w: 50, r: 8, done: true });
  assert.equal('out' in T.finishWorkout(live, 1), false); live.exs[0].out = true; assert.equal(T.finishWorkout(live, 1).exs[0].out, true); delete live.exs[0].out; live.out = true; assert.equal(T.finishWorkout(live, 1).out, true);
  const rows = T.trainingCsv(mk({ workouts: { '2026-12-01': [easy(LAT, s([40, 8]))], '2026-12-02': [did(LAT, s([60, 8]))] } })).split('\n'); assert.match(rows[0], /,excluded$/); assert.match(rows[1], /,yes$/); assert.match(rows[2], /,$/);
});

/* ---------- muscle groups ---------- */
test('a set counts once for a group, and helping can be left out', () => {
  const st = mk({ workouts: { '2026-12-01': [did(LAT, s([50, 8], [50, 8]))] }, exEdits: { [LAT]: { main: ['lats', 'rhomboids'], help: ['teres-major', 'biceps', 'forearms'] } } });
  assert.deepEqual(T.groupSets(st, '0', '9'), { Back: 2, Arms: 1 }); assert.deepEqual(T.groupSets(st, '0', '9', false), { Back: 2 }); assert.deepEqual(T.groupSets(st, '2027', '9'), {});
  assert.deepEqual(T.muscleSets(st, '0', '9', false), { lats: 2, rhomboids: 2 });
});
test('the shares of the groups are whole and come to 100', () => {
  assert.deepEqual(T.shares({ a: 1, b: 1, c: 1 }), { a: 34, b: 33, c: 33 }); assert.deepEqual(T.shares({ a: 300, b: 1 }), { a: 100, b: 0 }); assert.deepEqual(T.shares({}), {});
  for (let i = 1; i < 17; i++) { const n = Object.fromEntries(Array.from({ length: 11 }, (_, k) => [k, ((i * (k + 3)) % 17) / 2])); assert.equal(Object.values(T.shares(n)).reduce((a, b) => a + b, 0), 100); }
});

test('a held set is timed after five seconds, and waits while the workout is paused', () => {
  const set = () => ({ w: null, r: null, done: false }), L = { start: 0, pausedAt: null, pausedMs: 0, restEnd: 9e5, over: true, open: 0, exs: [{ ex: 'a', sets: [set()] }, { ex: 'b', sets: [set(), set()] }] };
  T.startHold(L, 1, 0, undefined, 1000);
  assert.deepEqual([L.restEnd, L.over, L.open, T.holdAt(L)], [null, false, 1, { a: 1, b: 0 }]);
  assert.deepEqual([1000, 1001, 5999, 6000, 53999].map((t) => T.holdSecs(L, t)), [-5, -5, -1, 0, 47]);
  T.pauseWorkout(L, 10000); assert.equal(T.holdSecs(L, 90000), 4); T.pauseWorkout(L, 20000); assert.equal(T.holdSecs(L, 20000), 4);
  L.exs.reverse(); assert.deepEqual(T.holdAt(L), { a: 0, b: 0 }); // moved up
  L.exs[0].sets[0].done = true; assert.equal(T.holdAt(L), null); L.exs[0].sets[0].done = false;
  assert.equal(T.stopHold(L, 64500), 48); assert.equal(L.hold, undefined); // not rounded
  T.startHold(L, 0, 1, undefined, 0); assert.equal(T.stopHold(L, 3000), 0);
  L.pausedAt = 5000; T.startHold(L, 0, 1, undefined, 8000); assert.deepEqual([L.pausedAt, T.holdSecs(L, 8000)], [null, -5]); // starting goes on with the workout
  L.exs.length = 0; assert.equal(T.holdAt(L), null);
});

test('one side or a warm-up can be held, and counting down starts from a round time', () => {
  const L = { exs: [{ ex: 'a', warm: [{ done: false }], sets: [{ L: { done: true }, R: { done: false } }] }] };
  T.startHold(L, 0, 0, 'R', 0); assert.deepEqual(T.holdAt(L), { a: 0, b: 0, side: 'R' });
  T.startHold(L, 0, 0, 'L', 0); assert.equal(T.holdAt(L), null);
  T.startHold(L, 0, 0, T.WARM, 0); assert.deepEqual(T.holdAt(L), { a: 0, b: 0, side: T.WARM });
  assert.deepEqual([[undefined, 48], [undefined, 3], [undefined, null], [60, 48]].map((x) => T.downFrom(...x)), [45, 5, 30, 60]);
});

test('only some exercises of a workout are excluded: those offer the numbers from before, the others carry on', () => {
  const ex = (id, w) => ({ ex: id, name: id, sets: [{ w, r: 8 }] }), day = (a, b) => ({ id: `w${a}`, name: 'Push', unit: 'kg', exs: [ex('ex-0025', a), ex('ex-0334', b)] });
  const st = { workouts: { '2027-01-01': [day(80, 10)], '2027-01-08': [day(85, 6)] }, exercises: {}, ui: {} }, w = st.workouts['2027-01-08'][0];
  const outs = () => T.outList(w).map((e) => e.out);
  T.switchOut(w, 'ex-0334'); assert.deepEqual(outs(), [false, true]); assert.equal(w.out, undefined); assert.equal(T.allOut(w), false);
  assert.deepEqual(T.counted(T.sessionsOf(st, 'ex-0334')).map((s) => s.sets[0].w), [10]); assert.deepEqual(T.counted(T.sessionsOf(st, 'ex-0025')).map((s) => s.sets[0].w), [80, 85]);
  T.switchOut(w, 'ex-0025'); assert.equal(T.allOut(w), true); // each of them is the whole workout
  T.switchOut(w, null); assert.deepEqual(w, day(85, 6)); // counted again: nothing stays behind
  T.switchOut(w, null); assert.equal(w.out, true); assert.deepEqual(outs(), [true, true]);
  T.switchOut(w, 'ex-0025'); assert.equal(w.out, undefined); assert.deepEqual(outs(), [false, true]); // from the whole workout, one back
});
test('in a running workout only exercises with a set ticked can be excluded', () => {
  const live = { start: 1, exs: [{ ex: 'a', name: 'A', sets: [{ w: 1, r: 1, done: true }] }, { ex: 'b', name: 'B', sets: [{ w: 1, r: 1, done: false }] }] };
  assert.deepEqual(T.outList(live), [{ ex: 'a', name: 'A', out: false }]); T.switchOut(live, 'a'); assert.equal(T.allOut(live), true); live.exs[0].sets[0].done = false; assert.equal(T.allOut(live), false);
});
