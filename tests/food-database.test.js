// The food database: the website may reach it, and only a key that is safe to share is in the app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { foodRow } from '../scripts/build-foods-sql.mjs';
import { barcodeRow } from '../scripts/build-barcodes-sql.mjs';
import { productRow } from '../scripts/build-products-sql.mjs';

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

test('a packaged product becomes a row', () => {
  assert.equal(productRow('off-0000000000017,"Mum\'s ""Best"", Oats","Mum\'s",1 serving,40,,150,5,25.5,3,7,"{GB,IE}"," mum s best oats"'),
    "('off-0000000000017','Mum''s \"Best\", Oats','Mum''s','1 serving',40,null,150,5,25.5,3,7,'{GB,IE}',' mum s best oats')");
  assert.throws(() => productRow('off-1,"a"'), /Not a product/);
});

test('foods from the US, Australia and the UK, and packaged products, stay in the database: no file of the app has them', () => {
  const files = ['src', 'assets'].flatMap((dir) => readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true }).map((f) => `${dir}/${f}`))
    .filter((f) => /\.(js|json|css|html|csv|sql)$/.test(f) && !f.includes('__tests__'));
  assert.ok(files.includes('src/data/foods.js'));
  for (const f of files) assert.doesNotMatch(read(f), /\b(usda-(ndb|fndds)|afcd-F|cofid-|off-)\d/, f);
});

test('Open Food Facts and its licence are credited in Settings, the only place that names them', () => {
  const sources = read('src/data/sources.js');
  for (const s of ['Contains data from Open Food Facts, available under the Open Database License', 'https://openfoodfacts.org', 'https://opendatacommons.org/licenses/odbl/1-0/', '/open-food-facts.html']) assert.ok(sources.includes(s), s);
});

test('a line of the barcode list becomes a row', () => {
  assert.equal(barcodeRow('9556001330994,"Mum\'s Milo, iced",250,ml,140,3.8,22.5,3.8'), "(9556001330994,'Mum''s Milo, iced',250,'ml',140,3.8,22.5,3.8)");
  assert.match(barcodeRow('1,"Bun",100,,1,1,1,1'), /100,null,1/);
  assert.throws(() => barcodeRow('1,"Bun",100,,,1,1,1'), /Not a number/);
});
