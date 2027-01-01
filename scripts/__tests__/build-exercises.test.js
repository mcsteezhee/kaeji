// Turning the exercise dataset into the shipped list. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES } from '../../src/data/exercises.js';
import { MUSCLES } from '../../src/data/muscles.js';
import { OWN, buildAll, buildExercise, partsOf, tidyName } from '../build-exercises.mjs';

test('names lose camera angles and versions, and are spelled the way people say them', () => {
  assert.equal(tidyName('barbell one arm bent over row'), 'Barbell one-arm bent-over row');
  assert.equal(tidyName('lever seated row v. 2'), 'Machine seated row');
  assert.equal(tidyName('smith bench press'), 'Smith machine bench press');
  assert.equal(tidyName('push-up (male)'), 'Push-up');
  assert.equal(tidyName('dumbbell flyes'), 'Dumbbell fly');
});

test('the name picks the part of a broad muscle', () => {
  assert.deepEqual(partsOf('pectorals', 'incline bench press', 'pectorals'), ['upper-chest']);
  assert.deepEqual(partsOf('pectorals', 'chest dip', 'pectorals'), ['lower-chest']);
  assert.deepEqual(partsOf('delts', 'dumbbell lateral raise', 'delts'), ['side-delts']);
  assert.deepEqual(partsOf('delts', 'cable face pull', 'delts'), ['rear-delts']);
  assert.deepEqual(partsOf('calves', 'seated calf raise', 'calves'), ['lower-calf']);
  assert.deepEqual(partsOf('ankles', 'anything', 'calves'), []);
});

test('cardio, stretches and copies are left out, and teres major helps the lats', () => {
  const x = (id, name, more = {}) => ({ id, name, equipment: 'cable', target: 'lats', secondary_muscles: ['biceps'], category: 'back', ...more });
  const list = buildAll([x('9001', 'cable pull'), x('9002', 'cable pull v. 2'), x('9003', 'back stretch'), x('9004', 'treadmill', { category: 'cardio' })]);
  assert.deepEqual(list, [{ id: 'ex-9001', name: 'Cable pull', kit: 'Cable', main: ['lats'], help: ['teres-major', 'biceps', 'brachioradialis'] }]);
});

test('a squat has the quads as a main muscle too, and not among those that help', () => {
  const e = buildExercise({ id: '0043', name: 'barbell full squat', equipment: 'barbell', target: 'glutes', secondary_muscles: ['quadriceps', 'hamstrings'], category: 'upper legs' });
  assert.deepEqual([e.main, e.help], [['glute-max', 'rectus-femoris', 'outer-quad', 'inner-quad'], ['outer-hamstring', 'inner-hamstring']]);
});

test('the squats and the leg press on the list have both the glutes and the quads as main muscles', () => {
  for (const name of ['Squat', 'Front squat', 'Hack squat', 'Smith machine squat', 'Leg press']) {
    const e = EXERCISES.find((x) => x.name === name), both = ['glute-max', 'rectus-femoris', 'outer-quad', 'inner-quad'];
    assert.deepEqual(e.main, both, name); assert.ok(!e.help.some((m) => both.includes(m)), name);
  }
});

test('two kettlebells or cables are only marked on those, never on one done with one arm', () => {
  const two = EXERCISES.filter((e) => e.two); assert.equal(two.length, 22);
  for (const e of two) { assert.ok(['Kettlebell', 'Cable'].includes(e.kit), e.name); assert.ok(!e.sided && !/one-arm/i.test(e.name), e.name); }
});

const of = (name) => { const e = EXERCISES.find((x) => x.name === name); assert.ok(e, name); return e; };
const trains = (name, main, help, not = []) => {
  const e = of(name);
  for (const m of main) assert.ok(e.main.includes(m), `${name}: main ${m}`);
  for (const m of help) assert.ok(e.help.includes(m), `${name}: helping ${m}`);
  for (const m of not) assert.ok(!e.main.includes(m) && !e.help.includes(m), `${name}: no ${m}`);
};

test('the finer muscles are where the movement is', () => {
  trains('Hanging leg raise', ['lower-abs', 'hip-flexors'], [], ['rectus-femoris']);
  trains('Sit-up', [], ['hip-flexors', 'rectus-femoris']); trains('Crunch', ['upper-abs'], [], ['hip-flexors', 'rectus-femoris']);
  trains('Push-up plus', ['serratus'], []); trains('Push-up', [], ['serratus']); trains('Overhead press', [], ['serratus']); trains('Scapula push-up', ['serratus'], [], ['obliques']);
  trains('Barbell pullover', [], [], ['serratus']); trains('Bench press', [], [], ['serratus']);
  trains('Hammer curl', ['biceps', 'brachioradialis'], ['forearms'], ['forearm-extensors']); trains('Barbell reverse curl', ['biceps', 'brachioradialis'], ['forearm-extensors']);
  trains('Barbell curl', ['biceps'], ['brachioradialis']); trains('Lat pulldown', ['lats'], ['brachioradialis']); trains('Straight-arm pulldown', ['lats'], [], ['brachioradialis']);
  trains('Barbell wrist curl', ['forearms'], [], ['biceps', 'forearm-extensors']); trains('Barbell reverse wrist curl', ['forearm-extensors'], [], ['forearms']);
  trains('Deadlift', [], ['forearms']); trains('Band stiff-leg deadlift', [], [], ['forearms']); trains('Farmers walk', ['forearms'], []); trains('Machine gripless shrug', [], [], ['forearms']);
  trains('Barbell sumo deadlift', [], ['inner-thigh']);
  trains('Smith machine toe raise', ['upper-calf'], [], ['tibialis']); // heels off a step: a calf raise, whatever it is called
});

test('every exercise has known muscles, each once, and the finer muscles have exercises that are mainly for them', () => {
  const ids = MUSCLES.map((m) => m.id);
  for (const e of EXERCISES) { const all = [...e.main, ...e.help]; assert.ok(e.main.length && all.every((m) => ids.includes(m)), e.name); assert.equal(new Set(all).size, all.length, e.name); }
  for (const m of MUSCLES.filter((x) => x.minor)) assert.ok(EXERCISES.filter((e) => e.main.includes(m.id)).length > 1, m.id);
});

test("kaeji's own exercises are on the list, with ids and names of their own", () => {
  for (const e of OWN) { assert.match(e.id, /^kj-/); assert.deepEqual(EXERCISES.find((x) => x.id === e.id), e); }
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length); assert.equal(new Set(EXERCISES.map((e) => e.name.toLowerCase())).size, EXERCISES.length);
});
