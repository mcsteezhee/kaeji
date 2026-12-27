// The shipped exercise list and body figure: every exercise must be usable, and ids must never repeat (routines and workouts point at them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CREDIT, EXERCISES, POPULAR_COUNT } from '../src/data/exercises.js';
import { GROUPS, MUSCLES } from '../src/data/muscles.js';
import { KITS } from '../src/lib/training.js';
import * as script from '../scripts/build-exercises.mjs';

test('every exercise has a unique id and name, equipment and a main muscle that exists', () => {
  const ids = new Set(), names = new Set(), parts = new Set(MUSCLES.map((m) => m.id));
  for (const e of EXERCISES) {
    assert.match(e.id, /^ex-\d{4}$/); assert.ok(!ids.has(e.id), `duplicate id ${e.id}`); ids.add(e.id);
    const n = e.name.toLowerCase(); assert.ok(n && !names.has(n), `${e.name} is there twice`); names.add(n);
    assert.ok(KITS.includes(e.kit), `${e.name}: ${e.kit}`);
    assert.ok(e.main.length, `${e.name} has no main muscle`);
    for (const m of [...e.main, ...e.help]) assert.ok(parts.has(m), `${e.name}: no part called ${m}`);
    assert.ok(!e.help.some((m) => e.main.includes(m)), `${e.name} has a muscle twice`);
  }
  assert.ok(POPULAR_COUNT > 0 && POPULAR_COUNT < EXERCISES.length);
  assert.deepEqual(KITS, script.KITS);
});

test('the figure has 30 parts, each in a group and on a side', () => {
  assert.equal(new Set(MUSCLES.map((m) => m.id)).size, 30);
  for (const m of MUSCLES) assert.ok(GROUPS.includes(m.group) && ['front', 'back'].includes(m.side) && m.d.startsWith('M'), m.id);
});

test('the exercise list carries its credit and licence', () => {
  assert.match(CREDIT, /Exercises Dataset, © 2026 Hasan Emir Yıldırım, MIT licence/);
  assert.match(readFileSync(new URL('../assets/licences/exercises-dataset.txt', import.meta.url), 'utf8'), /MIT License[\s\S]*Permission is hereby granted/);
});
