import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSCLES } from '../../data/muscles.js';
import { exercisePrompt, readExercise } from '../exercise-ai.js';

const SAY = 'Standing at the cable, I pull a rope to my face with my elbows high.';
// With and the lines after it were asked for by an older prompt. A reply to that one still works.
const BLOCK = `KAEJI EXERCISE
Name: Face pull
Main: Rear delts, Middle traps
Helping: Rhomboids, Rotator cuff
With: Cable
Count: Weight and reps
Main words: pull a rope to my face
Helping words: elbows high`;
const FACE = { name: 'Face pull', main: ['rear-delts', 'mid-traps'], help: ['rhomboids', 'rotator-cuff'] };

test('the prompt has the user’s words and every muscle kaeji knows', () => {
  const p = exercisePrompt(` ${SAY} `, 'face pull');
  assert.ok(p.includes(`"${SAY}"`)); assert.ok(p.includes('I call it "face pull".'));
  for (const m of MUSCLES) assert.ok(p.includes(m.name), m.name);
  assert.ok(!exercisePrompt(SAY).includes('I call it')); assert.doesNotMatch(p, /With:|Count:/, 'the equipment is chosen on the form');
});

test('reads the block, alone or inside the whole reply', () => {
  const r = readExercise(BLOCK);
  assert.deepEqual(r.ex, FACE); assert.deepEqual(r.unknown, []);
  assert.deepEqual(readExercise(`That is a face pull.\n\n\`\`\`\n${BLOCK}\n\`\`\`\nAnything else? Name: not this`).ex, FACE);
});

test('every muscle name leads to its own part', () => {
  for (const m of MUSCLES) assert.deepEqual(readExercise(`KAEJI EXERCISE\nMain: ${m.name}`).ex.main, [m.id]);
});

test('forgives small differences in how an AI writes it', () => {
  assert.deepEqual(readExercise(BLOCK.replace(/\n/g, '\r\n')).ex, FACE);
  assert.deepEqual(readExercise(BLOCK.replace(/\n/g, ' ')).ex, FACE);
  assert.deepEqual(readExercise(BLOCK.replace(/^(\w[\w ]*):/gm, '- **$1:**')).ex, FACE);
  assert.deepEqual(readExercise(BLOCK.replace('Rear delts, Middle traps', 'rear-delts; middle trap.').replace('Rhomboids, Rotator cuff', 'None').replace('Cable', 'cables')).ex, { ...FACE, help: [] });
  const r = readExercise('KAEJI EXERCISE\nName: “Bridge”\nMain: Glutes\nHelping: Hamstrings, Glute max\nWith: Dumbbell\nCount: reps only').ex;
  assert.deepEqual(r, { name: 'Bridge', main: ['glute-max'], help: ['outer-hamstring', 'inner-hamstring'] });
});

test('a muscle kaeji doesn’t have is left out and named', () => {
  const r = readExercise(BLOCK.replace('Rhomboids', 'Diaphragm'));
  assert.deepEqual(r.ex.help, ['rotator-cuff']); assert.deepEqual(r.unknown, ['Diaphragm']);
});

test('the finer muscles are known by what else they are called', () => {
  const main = (words) => readExercise(`KAEJI EXERCISE\nName: X\nMain: ${words}`).ex.main;
  assert.deepEqual(main('Serratus anterior, Tibialis anterior'), ['serratus', 'tibialis']); assert.deepEqual(main('Neck'), ['neck-front', 'neck-back']);
  assert.deepEqual(main('Forearms'), ['forearms']); assert.deepEqual(main('Grip, Adductors, Inner thigh'), ['forearms', 'inner-thigh']);
});

test('says what is wrong with anything else', () => {
  assert.equal(readExercise(exercisePrompt(SAY)).error, 'own');
  assert.equal(readExercise('Hello').error, 'none'); assert.equal(readExercise('').error, 'none');
  assert.equal(readExercise('KAEJI EXERCISE\nName: Breathing\nMain: Diaphragm').error, 'muscles');
  assert.deepEqual(readExercise(`${exercisePrompt(SAY)}\n\n${BLOCK}`).ex, FACE, 'the whole chat, prompt and all');
  assert.deepEqual(readExercise(`${BLOCK.replace('Rear delts', 'Lats')}\n\nSorry, better:\n${BLOCK}`).ex, FACE, 'the last one counts');
});
