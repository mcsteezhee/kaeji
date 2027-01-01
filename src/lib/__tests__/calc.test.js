// Body-fat maths and date helpers. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../calc.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test('US Navy body fat, men (metric form)', () => {
  // 178 cm, neck 38 cm, waist 90 cm
  near(C.navyBF('male', 178, 38, 90), 20.15);
});

test('US Navy body fat, women use the hip', () => {
  // 165 cm, neck 32 cm, waist 75 cm, hip 98 cm
  near(C.navyBF('female', 165, 32, 75, 98), 28.94);
});

test('impossible tape readings give no number', () => {
  assert.equal(C.navyBF('male', 178, 40, 39) ?? null, null); // waist smaller than neck
});

test('categories follow the ACE ranges', () => {
  assert.equal(C.categoryOf('male', 19.86), 'Average');
});

test('weeks start on the chosen day', () => {
  assert.equal(C.weekStartOf('2026-12-06', 1), '2026-11-30'); // Sunday → Monday before
  assert.equal(C.weekStartOf('2026-12-06', 0), '2026-12-06'); // Sunday-start week
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
});

test('dates from spreadsheets parse day-first', () => {
  assert.equal(C.parseDate('6/12/2026'), '2026-12-06');
  assert.equal(C.parseDate('2026-12-06'), '2026-12-06');
});

test('baselineWeek follows the range start, not the first week', () => {
  const wk = (start) => ({ start });
  const weeks = ['2026-07-27', '2026-08-03', '2026-08-10', '2026-08-17'].map(wk);
  const cur = weeks[3];
  assert.equal(C.baselineWeek(weeks, cur, '2026-08-03', 1), weeks[1]); // custom from 3 Aug (a Monday)
  assert.equal(C.baselineWeek(weeks, cur, '2026-08-05', 1), weeks[1]); // mid-week start → that week's Monday
  assert.equal(C.baselineWeek(weeks, cur, null, 1), weeks[0]);         // "All" → the very first week
  assert.equal(C.baselineWeek(weeks, cur, '2026-08-19', 1), null);     // range starts in the current week → nothing to compare
  assert.equal(C.baselineWeek(weeks, cur, '2026-09-30', 1), null);     // range starts after all data
});

// A profile and entries in the shape the store keeps them.
const st = (mode, entries) => ({ profile: { sex: 'male', height: 178, weekStart: 1, weightBasis: 'week', formula: 'metric', trackMode: mode }, entries });

test('body fat typed in from a scale or scan gives fat and lean mass', () => {
  const D = C.derive(st('device', { '2026-12-07': { w: 80, bf: 20 }, '2026-12-09': { w: 82, bf: 22 } }));
  const day = D.byDate.get('2026-12-07');
  assert.equal(day.src, 'device');
  assert.equal(day.bf, 20);
  near(day.fm, 81 * 0.2); // that week's average weight
  const wk = D.weeks[0];
  assert.equal(wk.src, 'device');
  assert.equal(wk.nMeas, 2);
  near(wk.bf, 21);
  near(wk.fm, 81 * 0.21);
  near(wk.lbm, 81 * 0.79);
});

test('a waist without neck is kept, but gives no tape body fat', () => {
  const wk = C.derive(st('device', { '2026-12-07': { w: 80, waist: 88 } })).weeks[0];
  assert.equal(wk.waist, 88);
  assert.equal(wk.bf, null);
});

test('switching method keeps past readings; the current method wins when both exist', () => {
  const entries = {
    '2026-11-30': { w: 80, neck: 38, waist: 90 }, // a tape week
    '2026-12-07': { w: 80, bf: 18 }, // a scan week
    '2026-12-14': { w: 80, neck: 38, waist: 90, bf: 18 }, // both
  };
  const tape = C.derive(st('full', entries)).weeks, dev = C.derive(st('device', entries)).weeks;
  assert.deepEqual(tape.map((w) => w.src), ['tape', 'device', 'tape']);
  assert.deepEqual(dev.map((w) => w.src), ['tape', 'device', 'device']);
  near(tape[0].bf, dev[0].bf); // the old tape week reads the same either way
  near(dev[2].bf, 18);
});

test('weight line: highest for the heaviest day, level for one weight, gaps kept', () => {
  assert.deepEqual(C.dayHeights([80, null, 79, 78]), [1, null, 0.5, 0]);
  assert.deepEqual(C.dayHeights([80, null]), [0.5, null]);
  const [a, b] = C.dayHeights([80.1, 80]);
  near(a - b, 0.1 / 0.6);
  assert.deepEqual(C.dayHeights([null, null]), [null, null]);
  assert.equal(C.dayHeights([80, null, 79, 78, 79])[4], 0.5); // the average, put after the days, doesn't move them
});

test('weight line: goes from weight to weight, and knows where days are missing', () => {
  assert.deepEqual(C.dayLinks([80, 79, null, null, 78, null]), [{ from: 0, to: 1, gap: false }, { from: 1, to: 4, gap: true }]);
  assert.deepEqual(C.dayLinks([null, 80, null]), []);
  assert.deepEqual(C.dayLinks([null, null]), []);
});

test('change colours: more fat is grey, not bad, for someone gaining on purpose', () => {
  assert.equal(C.changeTone('down', true), 'bad');
  assert.equal(C.changeTone('down', true, true), 'flat');
  assert.equal(C.changeTone('down', false, true), 'good');
  assert.equal(C.changeTone('up', false, true), 'bad'); // losing lean mass
  assert.equal(C.changeTone('up', true, true), 'good');
  assert.equal(C.changeTone('none', true, true), 'flat');
});
