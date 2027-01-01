// Picking which parts of a backup to save and restore. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBackup, buildBackup, describeBackup, foodCsv } from '../backup.js';

const mk = () => ({
  profile: { name: 'A', kcalGoal: 1900 }, ui: { theme: 'light' },
  entries: { '2026-12-01': { w: 80 } },
  food: { '2026-12-01': [{ id: 'a', meal: 'lunch', name: 'Rice', kcal: 200 }] },
  meals: [{ id: 'm', name: 'Usual breakfast', items: [] }],
});

test('buildBackup only includes the ticked parts', () => {
  const b = buildBackup(mk(), ['food']);
  assert.ok(b.food); assert.equal(b.entries, undefined); assert.equal(b.profile, undefined);
});

test('describeBackup lists what the file holds, and rejects other files', () => {
  const d = describeBackup(buildBackup(mk(), ['entries', 'food', 'meals', 'profile']));
  assert.deepEqual(d.map((p) => p.id), ['entries', 'food', 'meals', 'profile']);
  assert.match(d[1].detail, /1 day · 1 item/);
  assert.equal(describeBackup({ hello: 1 }), null);
  assert.equal(describeBackup([]), null);
});

test('restoring only food leaves measurements and settings alone', () => {
  const s = mk(); s.entries['2026-12-02'] = { w: 79 };
  const file = { entries: {}, food: { '2026-12-05': [{ id: 'z', meal: 'dinner', name: 'Fish', kcal: 400 }] }, profile: { name: 'Other' } };
  applyBackup(s, file, ['food'], 'replace');
  assert.deepEqual(Object.keys(s.food), ['2026-12-05']);
  assert.equal(s.entries['2026-12-02'].w, 79); assert.equal(s.profile.name, 'A');
});

test('merge keeps your days and adds missing ones', () => {
  const s = mk();
  const file = { entries: { '2026-12-01': { w: 99 }, '2026-12-03': { w: 78 } }, food: { '2026-12-01': [{ id: 'q', name: 'Cake', kcal: 1 }], '2026-12-03': [{ id: 'r', name: 'Egg', kcal: 70 }] }, meals: [{ id: 'x', name: 'usual breakfast', items: [] }, { id: 'y', name: 'Lunch box', items: [] }] };
  applyBackup(s, file, ['entries', 'food', 'meals'], 'merge');
  assert.equal(s.entries['2026-12-01'].w, 80); assert.equal(s.entries['2026-12-03'].w, 78);
  assert.equal(s.food['2026-12-01'][0].name, 'Rice'); assert.equal(s.food['2026-12-03'][0].name, 'Egg');
  assert.deepEqual(s.meals.map((m) => m.name), ['Usual breakfast', 'Lunch box']);
});

test('old full backups (no parts list) still restore', () => {
  const s = mk();
  applyBackup(s, { app: 'kaeji', v: 1, profile: { name: 'B' }, entries: {}, food: {}, ui: {} }, ['entries', 'food', 'profile'], 'replace');
  assert.equal(s.profile.name, 'B'); assert.deepEqual(s.entries, {});
});

test('food CSV has a header and one row per item', () => {
  const lines = foodCsv(mk().food).split('\n');
  assert.equal(lines.length, 2); assert.match(lines[1], /^2026-12-01,lunch,"Rice",/);
});

test('food list edits are saved and restored, and merge keeps your own', () => {
  const s = { ...mk(), foodEdits: { 'hpb-F1': { kcal: 500 } } };
  const b = buildBackup(s, ['foodEdits']);
  assert.deepEqual(b.foodEdits, { 'hpb-F1': { kcal: 500 } });
  assert.match(describeBackup(b)[0].detail, /1 food/);
  const t = { ...mk(), foodEdits: { 'hpb-F1': { kcal: 450 } } };
  applyBackup(t, { foodEdits: { 'hpb-F1': { kcal: 500 }, 'hpb-F2': { p: 9 } } }, ['foodEdits'], 'merge');
  assert.deepEqual(t.foodEdits, { 'hpb-F1': { kcal: 450 }, 'hpb-F2': { p: 9 } });
  applyBackup(t, { foodEdits: { 'hpb-F3': { kcal: 1 } } }, ['foodEdits'], 'replace');
  assert.deepEqual(t.foodEdits, { 'hpb-F3': { kcal: 1 } });
});

test('leaves text typed for the AI out of a backup', () => {
  const s = { profile: {}, ui: { theme: 'dark', aiWeights: 'rice 100g', aiReply: 'x', exAsk: { text: 'I pull a rope' } } };
  assert.deepEqual(buildBackup(s, ['profile']).ui, { theme: 'dark' });
  assert.equal(s.ui.aiWeights, 'rice 100g');
});

test('extra burn is saved and restored with the food, and older files leave it alone', () => {
  const s = { ...mk(), burn: { '2026-12-01': [{ id: 'b', kcal: 300, note: 'Run' }] } };
  const file = JSON.parse(JSON.stringify(buildBackup(s, ['food'])));
  assert.equal(file.burn['2026-12-01'][0].kcal, 300); assert.equal(buildBackup(s, ['entries']).burn, undefined);
  const other = mk(); applyBackup(other, file, ['food'], 'merge'); assert.equal(other.burn['2026-12-01'][0].note, 'Run');
  applyBackup(s, { food: {}, burn: { '2026-12-01': [{ id: 'c', kcal: 1 }], '2026-12-02': [{ id: 'd', kcal: 2 }] } }, ['food'], 'merge');
  assert.deepEqual(Object.values(s.burn).map((d) => d[0].kcal), [300, 2]);
  applyBackup(s, { food: {} }, ['food'], 'replace'); assert.equal(s.burn['2026-12-01'][0].kcal, 300);
  applyBackup(s, { food: {}, burn: {} }, ['food'], 'replace'); assert.deepEqual(s.burn, {});
});

const day = (id, name = 'Back day') => ({ id, routine: 'r1', name, gym: null, secs: 60, note: '', exs: [{ ex: 'ex-0198', name: 'Lat pulldown', note: '', sets: [{ w: 50, r: 8 }] }] });

test('workouts and routines are saved and restored, and never the one still running', () => {
  const s = { ...mk(), live: { id: 'w9' }, workouts: { '2026-12-01': [day('w1'), day('w2')] }, routines: [{ id: 'r1', name: 'Back day', exs: [] }], exOwn: [{ id: 'own-1', name: 'Mine', helps: true }], exEdits: { 'ex-0025': { name: 'Bench' }, 'ex-0017': { helps: false } }, gyms: [{ id: 'g1', name: 'Office' }] };
  const file = JSON.parse(JSON.stringify(buildBackup(s, ['workouts', 'routines'])));
  assert.equal(file.live, undefined);
  assert.deepEqual(describeBackup(file).map((p) => [p.id, p.label]), [['workouts', 'Workouts'], ['routines', 'Routines and exercises']]);
  assert.equal(describeBackup(file)[0].detail, '2 workouts');
  const t = mk(); applyBackup(t, file, ['workouts', 'routines'], 'merge');
  for (const k of ['workouts', 'routines', 'exOwn', 'exEdits', 'gyms']) assert.deepEqual(t[k], s[k], k);
});

test('merging workouts and routines adds what is missing without doubling', () => {
  const s = { ...mk(), workouts: { '2026-12-01': [day('w1', 'Mine')] }, routines: [{ id: 'r1', name: 'Mine', exs: [] }], exEdits: { a: { name: 'Mine' } } };
  const file = { workouts: { '2026-12-01': [day('w1', 'Theirs'), day('w2')], '2026-12-03': [day('w3')] }, routines: [{ id: 'r1', name: 'Theirs', exs: [] }, { id: 'r2', name: 'Legs', exs: [] }], exEdits: { a: { name: 'Theirs' }, b: { kit: 'Cable' } } };
  for (let i = 0; i < 2; i++) applyBackup(s, file, ['workouts', 'routines'], 'merge');
  assert.deepEqual(Object.values(s.workouts).flat().map((w) => [w.id, w.name]), [['w1', 'Mine'], ['w2', 'Back day'], ['w3', 'Back day']]);
  assert.deepEqual(s.routines.map((r) => r.name), ['Mine', 'Legs']);
  assert.deepEqual(s.exEdits, { a: { name: 'Mine' }, b: { kit: 'Cable' } });
  applyBackup(s, { workouts: { '2026-12-09': [day('w9')] } }, ['workouts'], 'replace');
  assert.deepEqual(Object.keys(s.workouts), ['2026-12-09']);
});

test('training cycles go with the workouts, and an older file leaves them alone', () => {
  const c = (id, start, end = null, name = id) => ({ id, name, start, end }), s = { ...mk(), workouts: { '2026-12-01': [day('w1')] }, trainCycles: [c('c1', '2026-12-07', '2027-01-31')] };
  const file = JSON.parse(JSON.stringify(buildBackup(s, ['workouts']))); assert.equal(describeBackup(file)[0].detail, '1 workout · 1 training cycle');
  const t = { ...mk(), trainCycles: [c('c0', '2026-10-05', '2026-11-29'), c('c1', '2026-12-07', null, 'Mine')] };
  for (let i = 0; i < 2; i++) applyBackup(t, file, ['workouts'], 'merge');
  assert.deepEqual(t.trainCycles.map((x) => [x.id, x.name]), [['c1', 'Mine'], ['c0', 'c0']]);
  applyBackup(t, { workouts: file.workouts }, ['workouts'], 'replace'); assert.equal(t.trainCycles.length, 2);
  applyBackup(t, { ...file, trainCycles: [...file.trainCycles, c('x', 'soon'), c('y', '2026-02-01', '2026-01-01'), null] }, ['workouts'], 'replace'); assert.deepEqual(t.trainCycles, s.trainCycles); // broken ones stay out
});

test('the notes of exercises go with the routines, and an older file leaves them alone', () => {
  const s = { ...mk(), exNotes: { a: 'Seat 4', b: 'Slow' } }, file = JSON.parse(JSON.stringify(buildBackup(s, ['routines']))), t = { ...mk(), exNotes: { a: 'Mine' } };
  assert.match(describeBackup(file)[0].detail, /2 exercise notes/); // also without a routine
  applyBackup(t, { ...file, exNotes: { ...file.exNotes, c: 5, d: ' ' } }, ['routines'], 'merge'); assert.deepEqual(t.exNotes, { a: 'Mine', b: 'Slow' });
  applyBackup(t, { routines: [{ id: 'r', name: 'A', exs: [] }] }, ['routines'], 'replace'); assert.deepEqual(t.exNotes, { a: 'Mine', b: 'Slow' });
  applyBackup(t, file, ['routines'], 'replace'); assert.deepEqual(t.exNotes, s.exNotes);
});

test('a backup from before training leaves workouts and routines alone', () => {
  const s = { ...mk(), workouts: { '2026-12-01': [day('w1')] }, routines: [{ id: 'r1' }] }, old = { app: 'kaeji', v: 1, entries: {}, food: {}, profile: {} };
  assert.ok(!describeBackup(old).some((p) => ['workouts', 'routines'].includes(p.id)));
  applyBackup(s, old, ['entries', 'food', 'workouts', 'routines', 'profile'], 'replace');
  assert.equal(s.workouts['2026-12-01'].length, 1); assert.equal(s.routines.length, 1);
});

test('gyms and machines go with the workouts and with the routines, and are never lost while workouts need them', () => {
  const g = (id) => ({ id, name: id }), m = { id: 'm1', name: 'Window', gym: 'g2', of: 'Cable' }, s = { ...mk(), workouts: { '2026-12-01': [{ ...day('w1'), gym: 'g2' }] }, routines: [{ id: 'r1', name: 'A', exs: [] }], gyms: [g('g1'), g('g2')], machines: [m] };
  for (const part of ['workouts', 'routines']) {
    const file = JSON.parse(JSON.stringify(buildBackup(s, [part]))), t = mk(); applyBackup(t, file, [part], 'merge'); applyBackup(t, file, [part], 'merge');
    assert.deepEqual([t.gyms, t.machines], [s.gyms, [m]], part);
  }
  assert.equal(buildBackup(s, ['food']).gyms, undefined);
  const mine = { ...mk(), workouts: { '2026-12-02': [{ ...day('w2'), gym: 'g9' }] }, gyms: [g('g8'), g('g9')] }, file = JSON.parse(JSON.stringify(buildBackup(s, ['workouts', 'routines'])));
  applyBackup(mine, file, ['routines'], 'replace'); assert.deepEqual(mine.gyms.map((x) => x.id), ['g8', 'g9', 'g1', 'g2']);
  applyBackup(mine, file, ['workouts'], 'replace'); assert.deepEqual(mine.gyms.map((x) => x.id), ['g1', 'g2']);
  applyBackup(mine, { workouts: file.workouts }, ['workouts'], 'replace'); assert.equal(mine.gyms.length, 2); // a file without any
});

test('packets added from their label go with the food list edits', () => {
  const milo = { name: 'Milo', g: 250, kcal: 140, p: 4, c: 23, f: 4 }, s = { ...mk(), foodEdits: {}, scanned: { '9556001330994': milo } };
  const b = buildBackup(s, ['foodEdits']), t = { ...mk(), foodEdits: {}, scanned: {} };
  assert.ok(describeBackup(b).some((p) => p.id === 'foodEdits'));
  applyBackup(t, { ...b, scanned: { ...b.scanned, bad: { name: 1 } } }, ['foodEdits'], 'merge');
  assert.deepEqual(t.scanned, { '9556001330994': milo });
});
