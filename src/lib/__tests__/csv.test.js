// Reading a spreadsheet of weigh-ins. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV } from '../csv.js';

test('reads weight and tape columns', () => {
  const { rows, errors } = parseCSV('date,weight,neck,waist\n2026-12-07,80.4,38,90');
  assert.deepEqual(errors, []);
  assert.deepEqual(rows, [{ date: '2026-12-07', w: 80.4, neck: 38, waist: 90 }]);
});

test('reads body fat from a scale or scan export', () => {
  const { rows } = parseCSV('Date;Weight (kg);Body Fat (%)\n7/12/2026;80,4;21,5');
  assert.deepEqual(rows, [{ date: '2026-12-07', w: 80.4, bf: 21.5 }]);
  assert.equal(parseCSV('date,PBF\n2026-12-07,19').rows[0].bf, 19); // InBody's "percent body fat"
});

test('kaeji’s own export: tape-derived body fat is not read back as a scan', () => {
  const csv = 'date,weight_kg,neck_cm,waist_cm,hip_cm,height_cm,body_fat_pct,fat_mass_kg,lean_mass_kg,method,note\n'
    + '2026-11-30,80,38,90,,,20.15,16.1,63.9,tape,\n'
    + '2026-12-07,80,,,,,18,14.4,65.6,scan,';
  const { rows } = parseCSV(csv);
  assert.equal(rows[0].bf, undefined);
  assert.equal(rows[0].neck, 38);
  assert.equal(rows[1].bf, 18);
});
