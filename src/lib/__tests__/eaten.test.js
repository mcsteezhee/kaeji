import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byTime, isTime, nowTime, setClock, stamp, timeText } from '../eaten.js';

test('the time now, with two digits', () => {
  assert.equal(nowTime(new Date(2027, 0, 2, 8, 5)), '08:05');
  assert.equal(nowTime(new Date(2027, 0, 2, 0, 0)), '00:00');
});

test('only a real time counts, as a backup can hold anything', () => {
  for (const t of ['00:00', '09:30', '23:59']) assert.ok(isTime(t), t);
  for (const t of [undefined, null, '', '24:00', '9:30', '12:60', '<b>', 930]) assert.ok(!isTime(t), String(t));
});

test('a time is written the way it is where you live', () => {
  assert.match(timeText('08:10', 'en-GB'), /^0?8:10$/);
  assert.match(timeText('13:05', 'en-US'), /^1:05\sPM$/);
});

test('logged foods get the time, and never keep one from another day', () => {
  const was = [{ name: 'Egg', t: '07:00' }, { name: 'Kopi' }];
  assert.deepEqual(stamp(was, '09:30'), [{ name: 'Egg', t: '09:30' }, { name: 'Kopi', t: '09:30' }]);
  assert.deepEqual(stamp(was, null), [{ name: 'Egg' }, { name: 'Kopi' }]);
  assert.equal(was[0].t, '07:00');
});

test('a meal by time: earliest first, the same time together, no time last', () => {
  const x = (id, t) => ({ id, t }), ids = (l) => byTime(l).map((g) => [g.t, g.items.map((i) => i.id).join('')]);
  assert.deepEqual(ids([x('a', '09:30'), x('b'), x('c', '08:10'), x('d', '09:30'), x('e', 'soon')]), [['08:10', 'c'], ['09:30', 'ad'], [null, 'be']]);
  assert.deepEqual(ids([x('a'), x('b')]), [[null, 'ab']]);
  assert.deepEqual(ids([]), []);
});

test('the phone’s switch for 24-hour time goes before the language', () => {
  assert.equal(setClock(true), true); assert.equal(setClock(true), false); assert.equal(timeText('18:40', 'en-US'), '18:40'); assert.equal(timeText('00:05', 'en-US'), '00:05');
  setClock(false); assert.match(timeText('18:40', 'en-GB'), /^0?6:40\spm$/i); assert.match(timeText('00:05', 'en-GB'), /^12:05\sam$/i);
  assert.equal(setClock(undefined), true); assert.equal(timeText('18:40', 'en-GB'), '18:40');
});
