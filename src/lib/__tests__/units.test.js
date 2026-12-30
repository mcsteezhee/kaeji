import test from 'node:test';
import assert from 'node:assert/strict';
import { feetInches, fromUnit, otherUnit, setUnit, switchHeight, toUnit, unitsOf } from '../units.js';

test('older profiles keep their units', () => {
  assert.deepEqual(unitsOf({ units: 'metric' }), { mass: 'kg', len: 'cm', height: 'cm', energy: 'kcal', gym: 'kg' });
  assert.deepEqual(unitsOf({ units: 'imperial', lenUnit: null, heightUnit: null }), { mass: 'lb', len: 'in', height: 'in', energy: 'kcal', gym: 'lb' });
});

test('changing one unit leaves the others alone', () => {
  const p = { units: 'imperial' };
  setUnit(p, 'mass', 'kg'); assert.deepEqual(unitsOf(p), { mass: 'kg', len: 'in', height: 'in', energy: 'kcal', gym: 'kg' });
  setUnit(p, 'height', 'cm'); assert.deepEqual(unitsOf(p), { mass: 'kg', len: 'in', height: 'cm', energy: 'kcal', gym: 'kg' });
  setUnit(p, 'mass', 'lb'); assert.deepEqual(unitsOf(p), { mass: 'lb', len: 'in', height: 'cm', energy: 'kcal', gym: 'lb' });
  setUnit(p, 'len', 'cm'); assert.deepEqual(unitsOf(p), { mass: 'lb', len: 'cm', height: 'cm', energy: 'kcal', gym: 'lb' });
});

test('energy is in kcal until kJ is picked, and the other units stay', () => {
  const p = { units: 'imperial', lenUnit: 'cm' };
  setUnit(p, 'energy', 'kJ'); assert.deepEqual(unitsOf(p), { mass: 'lb', len: 'cm', height: 'cm', energy: 'kJ', gym: 'lb' });
  setUnit(p, 'mass', 'kg'); assert.equal(unitsOf(p).energy, 'kJ');
  assert.equal(toUnit('kJ', 100).toFixed(1), '418.4');
  assert.equal(toUnit('kcal', 100), 100);
  for (const kj of [1, 500, 8700]) assert.equal(Math.round(toUnit('kJ', Math.round(fromUnit('kJ', kj) * 100) / 100)), kj); // as stored
  assert.equal(otherUnit('energy', 'kcal'), 'kJ');
});

test('converts there and back', () => {
  assert.equal(toUnit('in', 81.28).toFixed(1), '32.0');
  assert.equal(toUnit('lb', 80).toFixed(1), '176.4');
  assert.equal(toUnit('kg', 80), 80);
  assert.equal(toUnit('in', null), null);
  for (const u of ['kg', 'lb', 'cm', 'in']) assert.ok(Math.abs(fromUnit(u, toUnit(u, 83.7)) - 83.7) < 1e-9);
  assert.equal(otherUnit('mass', 'kg'), 'lb'); assert.equal(otherUnit('height', 'in'), 'cm');
});

test('heights in feet and inches', () => {
  assert.deepEqual(feetInches(69), [5, 9]);
  assert.deepEqual(feetInches(69.5), [5, 9.5]);
  assert.deepEqual(feetInches(71.98), [6, 0]);
  assert.deepEqual(feetInches(toUnit('in', 180)), [5, 10.9]);
});

test('switching the unit of a height that was just typed', () => {
  assert.equal(switchHeight(172, 'in').toFixed(1), '67.7');
  assert.equal(switchHeight(69, 'in'), 69); // typed under cm, meant as inches
  assert.equal(switchHeight(6, 'in'), 72); // meant as feet
  assert.equal(switchHeight(69, 'cm').toFixed(1), '175.3');
  assert.equal(switchHeight(172, 'cm'), 172);
  assert.equal(switchHeight(1, 'in'), null);
  assert.equal(switchHeight(NaN, 'cm'), null);
});

test('the gym has a unit of its own once it is picked, and follows the body weight until then', () => {
  const p = { units: 'metric' };
  setUnit(p, 'mass', 'lb'); assert.equal(unitsOf(p).gym, 'lb');
  setUnit(p, 'gym', 'kg'); assert.deepEqual([unitsOf(p).gym, unitsOf(p).mass], ['kg', 'lb']);
  setUnit(p, 'mass', 'kg'); setUnit(p, 'gym', 'lb'); assert.deepEqual([unitsOf(p).gym, unitsOf(p).mass], ['lb', 'kg']);
});
