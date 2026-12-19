// Downloads every food and drink in HPB's Singapore Food Insights Database (SG FoodID) to data/raw/sgfoodid.json.
// A developer tool, run by hand: `node scripts/fetch-sgfoodid.mjs`. The app itself never calls it or any server.
// Then run `node scripts/build-foods.mjs` to turn the download into src/data/foods.js.
//
// The data is HPB's, reusable under the SG FoodID data licence with attribution:
// https://pphtpc.hpb.gov.sg/web/sgfoodid (Terms of Use). The site allows about 60 requests a minute,
// so this takes around 45 minutes. It saves as it goes and picks up where it left off if you run it again.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const API = 'https://pphtpc.hpb.gov.sg/bff/v1/food-portal/foods';
const OUT = new URL('../data/raw/sgfoodid.json', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let tries = 0; tries < 6; tries++) {
    let r;
    try { r = await fetch(url, { headers: { accept: 'application/json' } }); } catch { await sleep(5000); continue; }
    if (r.status === 429) { await sleep(30000); continue; } // over the rate limit: wait for the window to reset
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    return r.json();
  }
  throw new Error(`gave up on ${url}`);
}

async function main() {
  let raw = { accessed: null, list: [], foods: {} };
  try { raw = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* first run */ }
  const save = async () => { await mkdir(new URL('.', OUT), { recursive: true }); await writeFile(OUT, JSON.stringify(raw)); };

  if (!raw.list.length) {
    for (const g of await get(`${API}/groups`)) {
      for (let page = 1; ; page++) {
        const rows = await get(`${API}?pageNumber=${page}&foodGroupId=${g.id}`);
        for (const r of rows) raw.list.push({ crId: r.crId, group: g.name, subgroup: r.l2Category, type: r.type, off: r.isDeactivated });
        if (rows.length < 25) break;
        await sleep(1100);
      }
    }
    await save();
  }

  const todo = [...new Set(raw.list.map((x) => x.crId))].filter((id) => !raw.foods[id]);
  console.log(`${raw.list.length} foods listed, ${todo.length} still to fetch`);
  for (const [i, id] of todo.entries()) {
    const d = await get(`${API}/details/${id}`), b = d.baseFoodNutrients || {};
    raw.foods[id] = { name: d.name, desc: d.description, w: d.defaultWeight, portion: d.defaultPortion, alt: d.alternativePortions, edible: d.ediblePortion, src: d.sourceOfData, year: d.yearOfData, kcal: b.energy, p: b.protein, c: b.carbohydrate, f: b.fat };
    if (i % 50 === 49) { await save(); console.log(`${i + 1} / ${todo.length}`); }
    await sleep(1100);
  }
  raw.accessed = new Date().toISOString().slice(0, 10);
  await save();
  console.log(`Done. Saved to ${OUT.pathname}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
