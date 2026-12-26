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

test('calorie week follows the measurement day unless chosen', () => {
  const p = { kcalWeekStart: null, trackMode: 'full', measureFreq: 'weekly', measureDay: 0, weekStart: 1 };
  assert.equal(F.calWeekStart(p), 0); // measure on Sunday → week starts Sunday
  assert.equal(F.calWeekStart({ ...p, kcalWeekStart: 3 }), 3); // explicit choice wins
  assert.equal(F.calWeekStart({ ...p, kcalWeekStart: 0 }), 0); // Sunday is a real choice, not "unset"
  assert.equal(F.calWeekStart({ ...p, measureFreq: 'daily' }), 1); // no weekly measurement day → weight week
  assert.equal(F.calWeekStart({ ...p, trackMode: 'weight' }), 1); // weight-only → weight week
});

test('buildPrompt adds what was typed as what they ate, and only stated weights are exact', () => {
  assert.equal(F.buildPrompt(' ', 'Lunch today was'), F.PROMPT);
  const p = F.buildPrompt('chicken rice, egg 50g and kopi', 'Lunch today was');
  assert.ok(p.startsWith(F.PROMPT));
  assert.match(p, /Lunch today was chicken rice, egg 50g and kopi\n/);
  assert.match(p, /Only weights I state here are exact/);
  assert.doesNotMatch(p, /I weighed this myself/);
});

test('the message after logging', () => {
  const say = (o) => { const { head, rest } = F.loggedText({ meal: 'lunch', total: '721', left: '959', eaten: '1,141', day: 'today', ...o }); return `${head} ${rest}`; };
  assert.equal(say(), 'Lunch was 721. 959 left today.');
  assert.equal(say({ had: true, total: '799' }), 'Lunch is now 799. 959 left today.');
  assert.equal(say({ meal: 'snack', total: '150' }), 'Snacks were 150. 959 left today.');
  assert.equal(say({ meal: 'snack', had: true, total: '230' }), 'Snacks are now 230. 959 left today.');
  assert.equal(say({ day: 'yesterday', left: '1,360' }), 'Lunch was 721. 1,360 left yesterday.');
  assert.equal(say({ day: 'on Thu, 24 Dec', left: '1,360' }), 'Lunch was 721. 1,360 left on Thu, 24 Dec.');
  assert.equal(say({ over: true, left: '240' }), 'Lunch was 721. 240 over today.');
  assert.equal(say({ left: null }), 'Lunch was 721. 1,141 eaten today.');
});

test('parseReply keeps an optional note', () => {
  const r = F.parseReply('KAEJI {"items":[{"name":"Chicken","g":70,"kcal":115,"p":22,"c":0,"f":3,"note":"100g with bone"}]}');
  assert.equal(r.items[0].note, '100g with bone');
});

test('goal rates follow the units: kg as is, lb matching 3,500 kcal per lb', () => {
  assert.deepEqual(F.rates(false).map((r) => r[1]), ['Lose 1 kg/week', 'Lose 0.75 kg/week', 'Lose 0.5 kg/week', 'Lose 0.25 kg/week', 'Maintain', 'Gain 0.25 kg/week', 'Gain 0.5 kg/week', 'Gain 0.75 kg/week', 'Gain 1 kg/week']);
  assert.deepEqual(F.rates(true).map((r) => r[1]).slice(-4), ['Gain 0.5 lb/week', 'Gain 1 lb/week', 'Gain 1.5 lb/week', 'Gain 2 lb/week']);
  const lb = F.rates(true);
  assert.equal(lb[2][1], 'Lose 1 lb/week');
  assert.equal(Math.round(F.target({ bmr: 2000, act: 1, rate: lb[2][0] }).delta), -500);
  assert.equal(F.rateText(lb[2][0], true), '1 lb');
  assert.equal(F.rateText(-0.5, false), '0.5 kg');
  assert.equal(F.nearestRate(lb, -0.5), lb[2][0]); // 0.5 kg/week becomes 1 lb/week after switching units
  assert.equal(F.nearestRate(F.rates(false), lb[1][0]), -0.75);
});

test('the likeliest meal to copy: the closest that day, else the same meal on an earlier day', () => {
  const day = (...meals) => meals.map((meal) => ({ meal })), days = ['d0', 'd1', 'd2'];
  const from = (food, meal) => { const r = F.likelyCopy(food, days, meal); return r && `${r.date} ${r.meal}`; };
  assert.equal(from({ d0: day('breakfast', 'lunch') }, 'dinner'), 'd0 lunch');
  assert.equal(from({ d0: day('dinner'), d1: day('lunch') }, 'lunch'), 'd0 dinner');
  assert.equal(from({ d0: day('lunch'), d1: day('dinner'), d2: day('lunch') }, 'lunch'), 'd2 lunch'); // never itself
  assert.equal(from({ d1: day('dinner') }, 'lunch'), null);
  assert.equal(from(undefined, 'lunch'), null);
});

test('the week’s balance: past logged days against the goal, plus extra burn on any day', () => {
  const days = [{ past: true, logged: true, kcal: 1800 }, { past: true, logged: true, kcal: 2500, burn: 300 }, { past: true, logged: false, kcal: 0, burn: 200 }, { past: false, logged: true, kcal: 900, burn: 100 }];
  assert.deepEqual(F.weekBalance(days, 2000), { food: -300, burn: 600, total: 300 });
  assert.deepEqual(F.weekBalance([], 2000), { food: 0, burn: 0, total: 0 });
});
