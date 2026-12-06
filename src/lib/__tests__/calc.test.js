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
