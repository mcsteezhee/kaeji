// Reading the user's AI reply, and the calorie-target maths. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../model.js';

const fence = '```';
const line = 'KAEJI {"items":[{"name":"Chicken breast","g":120,"kcal":198,"p":37,"c":0,"f":4}]}';

test('reads the KAEJI line from a full reply', () => {
  const r = F.parseReply(`Here is your breakdown...\n\n${fence}\n${line}\n${fence}`);
  assert.deepEqual(r.items, [{ name: 'Chicken breast', g: 120, kcal: 198, p: 37, c: 0, f: 4 }]);
});

test('reads just the copied code block', () => {
  assert.equal(F.parseReply(line).items.length, 1);
});

test('survives smart quotes and braces inside names', () => {
  const r = F.parseReply('KAEJI {“items”:[{“name”:“Curry {spicy}”,“kcal”:350}]}');
  assert.equal(r.items[0].name, 'Curry {spicy}');
  assert.equal(r.items[0].p, 0); // missing macros default to 0
});

test('explains when the line is missing', () => {
  const r = F.parseReply('Looks like about 500 calories!');
  assert.equal(r.items.length, 0);
  assert.match(r.error, /KAEJI/);
});

test('reads the calorie-target reply', () => {
  assert.deepEqual(F.parseTarget(`${fence}\nKAEJI {"kcal":1900,"protein":150}\n${fence}`), { kcal: 1900, protein: 150 });
  assert.equal(F.parseTarget('KAEJI {"kcal":50}'), null); // implausible target is rejected
});

test('Mifflin-St Jeor and Katch-McArdle', () => {
  assert.equal(Math.round(F.bmrMifflin('male', 82.8, 178, 31)), 1791);
  assert.equal(Math.round(F.bmrKatch(66.32)), 1803);
});

test('target = BMR × activity − deficit, rounded to 50', () => {
  const t = F.target({ bmr: 1791, act: 1.2, rate: -0.5 });
  assert.equal(Math.round(t.tdee), 2149);
  assert.equal(Math.round(t.delta), -550);
  assert.equal(t.kcal, 1600);
});

test('totals add up every item', () => {
  assert.deepEqual(F.totals([{ kcal: 100, p: 1, c: 2, f: 3 }, { kcal: 50, p: 1, c: 0, f: 0 }]), { kcal: 150, p: 2, c: 2, f: 3 });
});
