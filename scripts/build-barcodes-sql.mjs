// Turns the longer cleaned Open Food Facts list into supabase/seed-barcodes-*.sql (git-ignored), which fill the barcodes table:
// `node scripts/build-barcodes-sql.mjs <codes.csv>`, then `npx supabase db push --include-seed --remote`. The list is never committed.
import { createReadStream } from 'node:fs';
import { readdir, rm, writeFile } from 'node:fs/promises';
import readline from 'node:readline';
import { cells } from './build-products-sql.mjs';

const DIR = new URL('../supabase/', import.meta.url), ROWS = 1000, PER_FILE = 100000;
const COLS = ['code', 'name', 'g', 'u', 'kcal', 'p', 'c', 'f'];

export function barcodeRow(line) {
  const all = cells(line); if (all.length !== COLS.length) throw new Error(`Not a product: ${line}`);
  return `(${all.map((v, i) => {
    if (COLS[i] === 'name') return `'${v.replace(/'/g, "''")}'`;
    if (COLS[i] === 'u') { if (v && v !== 'ml') throw new Error(`Not a unit: ${line}`); return v ? "'ml'" : 'null'; }
    if (v === '' || !Number.isFinite(+v)) throw new Error(`Not a number: ${line}`);
    return +v;
  }).join(',')})`;
}

async function main() {
  const rows = [];
  for await (const line of readline.createInterface({ input: createReadStream(process.argv[2]) })) if (line) rows.push(barcodeRow(line));
  for (const f of await readdir(DIR)) if (/^seed-barcodes-\d+\.sql$/.test(f)) await rm(new URL(f, DIR));
  for (let i = 0; i < rows.length; i += PER_FILE) {
    const part = rows.slice(i, i + PER_FILE); let sql = '';
    for (let k = 0; k < part.length; k += ROWS) sql += `insert into public.barcodes (${COLS.join(', ')}) values\n${part.slice(k, k + ROWS).join(',\n')}\non conflict (code) do update set ${COLS.slice(1).map((c) => `${c} = excluded.${c}`).join(', ')};\n`;
    await writeFile(new URL(`seed-barcodes-${String(i / PER_FILE + 1).padStart(2, '0')}.sql`, DIR), sql);
  }
  console.log(`Wrote ${rows.length} barcodes`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
