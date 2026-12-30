// The first page's rules. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { modeFor, shownOn, startUnits } from '../start.js';
import { navyBF } from '../calc.js';

test('body fat decides the mode; everything else is weight only', () => {
  assert.equal(modeFor(['gym'], 'full'), 'weight');
  assert.equal(modeFor(['weight', 'food'], 'device'), 'weight');
  assert.equal(modeFor(['bf'], 'full'), 'full');
  assert.equal(modeFor(['weight', 'bf'], 'device'), 'device');
});

test('pounds only for a phone in the United States', () => {
  assert.equal(startUnits('en-US', 'America/New_York'), 'imperial');
  assert.equal(startUnits('es-US', 'America/Indiana/Knox'), 'imperial');
  assert.equal(startUnits('en-US', 'Asia/Singapore'), 'metric', 'plain English on an iPhone is en-US');
  assert.equal(startUnits('en-US', 'America/Toronto'), 'metric');
  assert.equal(startUnits('de-DE', 'America/Chicago'), 'metric');
  assert.equal(startUnits(undefined, undefined), 'metric');
});

test('Home shows what was picked and what is used; older profiles show everything', () => {
  const st = (profile, more) => ({ profile: { trackMode: 'weight', ...profile }, entries: {}, food: {}, workouts: {}, routines: [], ...more });
  assert.deepEqual(shownOn(st({})), { weight: true, food: true, gym: true });
  assert.deepEqual(shownOn(st({ picks: ['gym'] })), { weight: false, food: false, gym: true });
  assert.deepEqual(shownOn(st({ picks: ['bf'], trackMode: 'full' })), { weight: true, food: false, gym: false });
  assert.deepEqual(shownOn(st({ picks: ['gym'] }, { entries: { '2026-12-30': { w: 70 } }, food: { '2026-12-30': [{}] } })), { weight: true, food: true, gym: true });
  assert.deepEqual(shownOn(st({ picks: ['food'], kcalGoal: 2000 }, { routines: [{}] })), { weight: false, food: true, gym: true });
});

test('no body fat without knowing the sex: the formula is different', () => {
  assert.equal(navyBF(null, 175, 38, 85, null), null);
  assert.ok(navyBF('male', 175, 38, 85, null) > 0);
});
