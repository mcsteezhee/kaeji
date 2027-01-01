// Turns the cleaned Open Food Facts list into supabase/seed-products-*.sql (git-ignored), which fill the products table:
// `node scripts/build-products-sql.mjs <products.csv>`, then `npx supabase db push --include-seed --remote`.
// How the list is cleaned: open-food-facts.html. The list itself is never committed.
import { createReadStream } from 'node:fs';
import { readdir, rm, writeFile } from 'node:fs/promises';
import readline from 'node:readline';

const DIR = new URL('../supabase/', import.meta.url), ROWS = 1000, PER_FILE = 40000;
const COLS = ['id', 'name', 'brand', 'serving', 'g', 'u', 'kcal', 'p', 'c', 'f', 'scans', 'countries', 'hay'], NUMBERS = new Set(['g', 'kcal', 'p', 'c', 'f', 'scans']);

export const cells = (line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] == null ? m[2] : m[1].replace(/""/g, '"')));
export function productRow(line) {
  const all = cells(line);
  if (all.length !== COLS.length) throw new Error(`Not a product: ${line}`);
  return `(${all.map((v, i) => {
    if (NUMBERS.has(COLS[i])) { if (v === '' || !Number.isFinite(+v)) throw new Error(`Not a number: ${line}`); return +v; }
    return COLS[i] === 'u' && !v ? 'null' : `'${v.replace(/'/g, "''")}'`;
  }).join(',')})`;
}
const insert = (rows) => `insert into public.products (${COLS.join(', ')}) values\n${rows.join(',\n')}\non conflict (id) do update set ${COLS.slice(1).map((c) => `${c} = excluded.${c}`).join(', ')};\n`;

async function main() {
  const rows = [];
  for await (const line of readline.createInterface({ input: createReadStream(process.argv[2]) })) if (line) rows.push(productRow(line));
  for (const f of await readdir(DIR)) if (/^seed-products-\d+\.sql$/.test(f)) await rm(new URL(f, DIR));
  for (let i = 0; i < rows.length; i += PER_FILE) {
    const part = rows.slice(i, i + PER_FILE), sql = [];
    for (let k = 0; k < part.length; k += ROWS) sql.push(insert(part.slice(k, k + ROWS)));
    await writeFile(new URL(`seed-products-${String(i / PER_FILE + 1).padStart(2, '0')}.sql`, DIR), sql.join(''));
  }
  console.log(`Wrote ${rows.length} products`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
