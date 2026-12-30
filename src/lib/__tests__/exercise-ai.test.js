import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSCLES } from '../../data/muscles.js';
import { exercisePrompt, markWords, readExercise } from '../exercise-ai.js';

const SAY = 'Standing at the cable, I pull a rope to my face with my elbows high.';
const BLOCK = `KAEJI EXERCISE
Name: Face pull
Main: Rear delts, Middle traps
Helping: Rhomboids, Rotator cuff
With: Cable
Count: Weight and reps
Main words: pull a rope to my face
Helping words: elbows high`;
const FACE = { name: 'Face pull', kit: 'Cable', main: ['rear-delts', 'mid-traps'], help: ['rhomboids', 'rotator-cuff'], count: 'wr' };

test('the prompt has the user’s words and every muscle kaeji knows', () => {
  const p = exercisePrompt(` ${SAY} `, 'face pull');
  assert.ok(p.includes(`"${SAY}"`)); assert.ok(p.includes('I call it "face pull".'));
  for (const m of MUSCLES) assert.ok(p.includes(m.name), m.name);
  assert.ok(!exercisePrompt(SAY).includes('I call it'));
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
  assert.deepEqual(r, { name: 'Bridge', kit: 'Dumbbells', main: ['glute-max'], help: ['outer-hamstring', 'inner-hamstring'], count: 'r' });
});

test('a muscle kaeji doesn’t have is left out and named', () => {
  const r = readExercise(BLOCK.replace('Rhomboids', 'Serratus anterior'));
  assert.deepEqual(r.ex.help, ['rotator-cuff']); assert.deepEqual(r.unknown, ['Serratus anterior']);
});

test('unknown equipment and counting get something safe', () => {
  const { kit, count } = readExercise('KAEJI EXERCISE\nMain: Lats\nWith: Suspension trainer\nCount: laps').ex;
  assert.deepEqual([kit, count], ['Other', 'wr']);
});

test('one dumbbell or two comes from the reply', () => {
  const per = (w) => { const { ex } = readExercise(BLOCK.replace('With: Cable', `With: ${w}`)); return [ex.kit, ex.per]; };
  assert.deepEqual(['One dumbbell', '1 dumbbell', 'a dumbbell.'].map(per), Array(3).fill(['Dumbbells', 'total']));
  assert.deepEqual(['Two dumbbells', '2 dumbbells', 'Dumbbells'].map(per), Array(3).fill(['Dumbbells', undefined]));
  assert.equal(readExercise(BLOCK.replace('With: Cable', 'With: One dumbbell each side')).ex.count, 'side');
  assert.match(exercisePrompt(SAY), /Barbell, One dumbbell, Two dumbbells, One dumbbell each side, Machine/);
});

test('says what is wrong with anything else', () => {
  assert.equal(readExercise(exercisePrompt(SAY)).error, 'own');
  assert.equal(readExercise('Hello').error, 'none'); assert.equal(readExercise('').error, 'none');
  assert.equal(readExercise('KAEJI EXERCISE\nName: Neck curl\nMain: Neck').error, 'muscles');
  assert.deepEqual(readExercise(`${exercisePrompt(SAY)}\n\n${BLOCK}`).ex, FACE, 'the whole chat, prompt and all');
  assert.deepEqual(readExercise(`${BLOCK.replace('Rear delts', 'Lats')}\n\nSorry, better:\n${BLOCK}`).ex, FACE, 'the last one counts');
});

test('underlines only words that are in the sentence', () => {
  const m = markWords(SAY, { main: 'pull a rope to my face', help: '“Elbows high”.' });
  assert.deepEqual(m, [['Standing at the cable, I ', ''], ['pull a rope to my face', 'main'], [' with my ', ''], ['elbows high', 'help'], ['.', '']]);
  assert.deepEqual(markWords(SAY, { main: 'push a sled', help: 'none' }), [[SAY, '']]);
  assert.equal(markWords(SAY, { main: 'standing, rope, my face' }).filter((x) => x[1]).length, 3);
  assert.equal(markWords('I don’t bend', { main: 'don\'t bend' })[1][0], 'don’t bend');
  assert.deepEqual(markWords('', {}), []);
});
