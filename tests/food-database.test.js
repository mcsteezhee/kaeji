// The food database: the website may reach it, and only a key that is safe to share is in the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foodRow } from '../scripts/build-foods-sql.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const online = read('src/features/food/online.js'), server = online.match(/SERVER = '([^']+)'/)[1];

test('the website is allowed to reach the food database, and nowhere else', () => {
  assert.equal(read('vercel.json').match(/connect-src ([^;]+);/)[1], `'self' ${server}`);
});

test('the key in the app is the public one', () => {
  assert.match(online, /KEY = 'sb_publishable_/);
  assert.doesNotMatch(online, /sb_secret_|service_role/);
});

test('a food becomes a row, with quotes made safe', () => {
  assert.equal(foodRow({ id: 'hpb-F1', name: "Mum's Crème", aka: ['x y'], serving: '1 cup', g: 200, u: 'ml', kcal: 10, p: 0, c: 1.5, f: 0 }, 'hpb', 'SG'),
    "('hpb-F1','hpb','SG','Mum''s Crème',array['x y'],'1 cup',200,'ml',10,0,1.5,0,array['mum s creme','x y'],'mum s creme | x y')");
});
