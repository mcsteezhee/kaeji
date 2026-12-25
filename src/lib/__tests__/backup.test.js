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
  const s = { profile: {}, ui: { theme: 'dark', aiWeights: 'rice 100g', aiReply: 'x' } };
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
