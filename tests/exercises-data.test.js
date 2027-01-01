// The shipped exercise list and body figure: every exercise must be usable, and ids must never repeat (routines and workouts point at them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CREDIT, EXERCISES, POPULAR_COUNT } from '../src/data/exercises.js';
import { CREDIT as BODY, PIECES, SHAPES } from '../src/data/figure.js';
import { GROUPS, MUSCLES } from '../src/data/muscles.js';
import { heroView } from '../src/components/figure.js';
import { KITS } from '../src/lib/training.js';
import * as script from '../scripts/build-exercises.mjs';

test('every exercise has a unique id and name, equipment and a main muscle that exists', () => {
  const ids = new Set(), names = new Set(), parts = new Set(MUSCLES.map((m) => m.id));
  for (const e of EXERCISES) {
    assert.match(e.id, /^(ex-\d{4}|kj-[a-z-]+)$/); assert.ok(!ids.has(e.id), `duplicate id ${e.id}`); ids.add(e.id);
    const n = e.name.toLowerCase(); assert.ok(n && !names.has(n), `${e.name} is there twice`); names.add(n);
    assert.ok(KITS.includes(e.kit), `${e.name}: ${e.kit}`);
    assert.ok(e.main.length, `${e.name} has no main muscle`);
    for (const m of [...e.main, ...e.help]) assert.ok(parts.has(m), `${e.name}: no part called ${m}`);
    assert.ok(!e.help.some((m) => e.main.includes(m)), `${e.name} has a muscle twice`);
  }
  assert.ok(POPULAR_COUNT > 0 && POPULAR_COUNT < EXERCISES.length);
  assert.deepEqual(KITS, script.KITS);
});

test('the list knows which lifts take one dumbbell', () => {
  const one = (n) => !!EXERCISES.find((e) => e.name === n).one;
  for (const n of ['Goblet squat', 'One-arm dumbbell row', 'Dumbbell pullover', 'Dumbbell seated triceps extension', 'Dumbbell concentration curl']) assert.ok(one(n), n);
  for (const n of ['Dumbbell bench press', 'Lateral raise', 'Hammer curl', 'Dumbbell lunge', 'Dumbbell Romanian deadlift', 'Farmers walk']) assert.ok(!one(n), n);
  assert.ok(EXERCISES.every((e) => !e.one || e.kit === 'Dumbbells'));
});

test('the figure has 37 parts, each in a group and on a side', () => {
  assert.equal(new Set(MUSCLES.map((m) => m.id)).size, 37);
  for (const m of MUSCLES) assert.ok(GROUPS.includes(m.group) && ['front', 'back'].includes(m.side) && /^M[\d.ML Z]+Z$/.test(SHAPES[m.side][m.id]), m.id);
  for (const s of ['front', 'back']) for (const id of Object.keys(SHAPES[s])) assert.ok(MUSCLES.some((m) => m.id === id) && PIECES[s][id].length, id);
  assert.match(BODY, /BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4\.0 International/);
});

test('the big figure shows the part of the body that is trained', () => {
  assert.equal(heroView([]), 'top');
  assert.equal(heroView(['lats', 'glute-max']), 'top');
  assert.equal(heroView(['glute-max']), 'legs');
  assert.equal(heroView(['rectus-femoris', 'inner-thigh', 'upper-calf']), 'legs');
  assert.equal(heroView(['hip-flexors']), 'legs'); assert.equal(heroView(['tibialis', 'upper-calf']), 'low'); assert.equal(heroView(['neck-front']), 'top');
  assert.equal(heroView(['mid-chest', 'rectus-femoris']), 'all');
  assert.equal(heroView(['gone']), 'top');
});

test('the exercise list carries its credit and licence', () => {
  assert.match(CREDIT, /Exercises Dataset, © 2026 Hasan Emir Yıldırım, MIT licence/);
  assert.match(readFileSync(new URL('../assets/licences/exercises-dataset.txt', import.meta.url), 'utf8'), /MIT License[\s\S]*Permission is hereby granted/);
});
