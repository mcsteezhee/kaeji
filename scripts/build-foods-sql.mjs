// Turns src/data/foods.js into supabase/seed.sql, which fills the food table in Supabase. Run by hand, then
// `npx supabase db push --include-seed --remote`. Running it again updates the foods that are already there.
import { writeFile } from 'node:fs/promises';
import { norm } from '../src/lib/foods.js';

const OUT = new URL('../supabase/seed.sql', import.meta.url);
const COLS = ['id', 'source', 'country', 'name', 'aka', 'serving', 'g', 'u', 'kcal', 'p', 'c', 'f', 'names', 'hay'];
const text = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const list = (a) => (a.length ? `array[${a.map(text).join(',')}]` : "'{}'");

export function foodRow(f, source, country) {
  const names = [f.name, ...(f.aka || [])].map(norm);
  return `(${[text(f.id), text(source), text(country), text(f.name), list(f.aka || []), text(f.serving), f.g ?? 'null', text(f.u), f.kcal, f.p, f.c, f.f, list(names), text(names.join(' | '))].join(',')})`;
}
export const foodsSQL = (foods, source, country) => `insert into public.foods (${COLS.join(', ')}) values
${foods.map((f) => foodRow(f, source, country)).join(',\n')}
on conflict (id) do update set ${COLS.slice(1).map((c) => `${c} = excluded.${c}`).join(', ')};
`;

async function main() {
  const { FOODS } = await import('../src/data/foods.js');
  await writeFile(OUT, foodsSQL(FOODS, 'hpb', 'SG'));
  console.log(`Wrote ${FOODS.length} foods to ${OUT.pathname}`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e.message); process.exit(1); });
