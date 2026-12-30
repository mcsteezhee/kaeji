import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from '../cycles.js';

const c = (start, end = null, id = start) => ({ id, name: id, start, end });

test('a cycle counts both its first and its last day', () => {
  const w = c('2026-12-07', '2027-01-31');
  assert.deepEqual([Y.daysIn(w), Y.weeksIn(w), Y.lengthText(w)], [56, 8, '8 weeks']);
  assert.equal(Y.endAfter('2026-12-07', 8), '2027-01-31');
  assert.deepEqual(['2026-12-06', '2026-12-07', '2027-01-31', '2027-02-01'].map((d) => Y.isIn(w, d)), [false, true, true, false]);
  assert.deepEqual(['2026-12-07', '2026-12-13', '2026-12-14', '2026-12-30'].map((d) => Y.weekOf(w, d)), [1, 1, 2, 4]);
  assert.equal(Y.isIn(c('2026-12-07'), '2030-01-01'), true); // no end date
  assert.deepEqual([Y.weekText(w, '2026-12-30'), Y.weekText(c('2026-12-07'), '2026-12-30')], ['Week 4 of 8', 'Week 4']);
});

test('a length that is not whole weeks says the days too', () => {
  assert.equal(Y.lengthText(c('2026-12-07', '2026-12-07')), '1 day');
  assert.equal(Y.lengthText(c('2026-12-07', '2026-12-14')), '1 week and 1 day');
  assert.equal(Y.weeksIn(c('2026-12-07', '2026-12-14')), 2);
});

test('of two cycles on a day, the one that started last counts', () => {
  const list = [c('2026-10-05', '2026-12-31'), c('2026-12-07', '2027-01-31'), c('2027-02-01')];
  assert.equal(Y.cycleOn(list, '2026-12-30').id, '2026-12-07'); assert.equal(Y.cycleOn(list, '2026-11-01').id, '2026-10-05');
  assert.equal(Y.cycleOn(list, '2026-01-01'), null); assert.equal(Y.cycleOn([], '2026-01-01'), null);
});

test('the end can be weeks, a date or open, and changing between them keeps what it can', () => {
  const day = '2026-12-30', w = c('2026-12-07', '2027-01-31');
  assert.deepEqual([w, c('2026-12-07', '2027-02-02'), c('2026-12-07')].map(Y.endKind), ['weeks', 'date', 'open']);
  assert.equal(Y.endFor('date', w, day), '2027-01-31'); assert.equal(Y.endFor('open', w, day), null);
  assert.equal(Y.endFor('weeks', c('2026-12-07', '2027-02-02'), day), '2027-02-07'); // up to a whole week
  assert.equal(Y.endFor('weeks', c('2026-12-07'), day), '2027-01-31');
  assert.equal(Y.endFor('date', c('2026-12-07'), day), day); assert.equal(Y.endFor('date', c('2027-01-04'), day), '2027-02-28'); // not before it starts
});

test('another first day moves a length along, and a date only when it has to', () => {
  const w = c('2026-12-07', '2027-01-31');
  assert.deepEqual(Y.restart(w, '2026-12-14', 'weeks'), { start: '2026-12-14', end: '2027-02-07' });
  assert.deepEqual(Y.restart(w, '2026-12-14', 'date'), { start: '2026-12-14', end: '2027-01-31' });
  assert.deepEqual(Y.restart(w, '2027-03-01', 'date'), { start: '2027-03-01', end: '2027-03-01' });
  assert.deepEqual(Y.restart(c('2026-12-07'), '2026-12-14', 'open'), { start: '2026-12-14', end: null });
});

test('a new cycle ends the one that was still open, the day before', () => {
  const list = [c('2026-10-05')], ended = Y.putCycle(list, c('2026-12-07', '2027-01-31'));
  assert.equal(ended.end, '2026-12-06'); assert.deepEqual(list.map((x) => x.id), ['2026-12-07', '2026-10-05']);
  assert.equal(Y.putCycle(list, { ...list[0], name: 'Changed' }), null); assert.deepEqual(list.map((x) => x.name), ['Changed', '2026-10-05']);
  const later = [c('2026-12-07')]; assert.equal(Y.putCycle(later, c('2026-08-01', '2026-09-01')), null); assert.equal(later[0].end, null); // one from the past leaves it open
});
