// Food tables from the US, Australia and the UK: reading their numbers, names and servings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amount, cleanName, parseCSV, sourceFood, usdaServing, withoutRepeats } from '../build-food-sources.mjs';

test('a trace is 0, and an unknown amount is not', () => {
  assert.deepEqual(['Tr', '1.5', '[2]', '0', 'N', '', null].map(amount), [0, 1.5, 2, 0, null, null, null]);
});

test('numbers in 100 g become numbers per serving, and a food with one missing is left out', () => {
  const per = { kcal: 60, p: 3.28, c: 4.67, f: 3.2 };
  assert.deepEqual(sourceFood('usda-ndb1', 'Milk', per, { serving: '1 cup', g: 244 }), { id: 'usda-ndb1', name: 'Milk', serving: '1 cup', g: 244, kcal: 146, p: 8, c: 11.4, f: 7.8 });
  assert.equal(sourceFood('usda-ndb1', 'Milk', { ...per, c: null }), null);
});

test('survey notes are taken out of names', () => {
  assert.equal(cleanName('Milk, NFS'), 'Milk');
  assert.equal(cleanName("Carrots, frozen (Includes foods for USDA's Food Distribution Program)"), 'Carrots, frozen');
  assert.equal(cleanName('Coffee, NS as to brewed or instant'), 'Coffee');
});

test('CSV with quotes, commas and line breaks inside', () => {
  assert.deepEqual(parseCSV('"a","b"\r\n"1","Fat, 0"" trim"\n'), [{ a: '1', b: 'Fat, 0" trim' }]);
});

test('USDA servings', () => {
  const dish = (portion_description, gram_weight, seq_num) => ({ portion_description, gram_weight, seq_num, measure_unit_id: '9999', amount: '', modifier: '10205' });
  const units = { 1000: 'cup', 9999: 'undetermined' };
  assert.deepEqual(usdaServing([dish('1 cracker-size slice', 9, 1), dish('1 slice', 21, 2), dish('Quantity not specified', 21, 3)], units), { serving: '1 slice', g: 21 });
  assert.deepEqual(usdaServing([dish('1 slice', 2, 1), dish('1 cup', 72, 2), dish('Quantity not specified', 40, 3)], units), { serving: '1 serving', g: 40 });
  const plain = (amount, measure_unit_id, modifier, gram_weight, seq_num) => ({ amount, measure_unit_id, modifier, gram_weight, seq_num, portion_description: '' });
  assert.deepEqual(usdaServing([plain('1', '9999', 'fl oz', 29.6, 1), plain('1.0', '1000', '', 237, 2)], units), { serving: '1 cup', g: 237 });
  assert.deepEqual(usdaServing([], units), {});
});

test('only a repeat with nearly the same calories is dropped', () => {
  const x = (id, name, kcal, g = 100) => ({ id, name, kcal, g });
  assert.deepEqual(withoutRepeats([x(1, 'Kale, raw', 35), x(2, 'Kale raw', 7, 20), x(3, 'Kale, raw', 90)]).map((f) => f.id), [1, 3]);
});
