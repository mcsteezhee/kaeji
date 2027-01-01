// Turns the official US, Australian and UK food tables into rows for the food database. They are not shipped with the app.
//   node scripts/build-food-sources.mjs --fetch   downloads the files first (data/raw/sources/, git-ignored)
//   node scripts/build-food-sources.mjs           writes data/raw/sources/foods.json and supabase/seed-sources.sql (both git-ignored)
// Nothing is sent anywhere. Licences: USDA is CC0; AFCD is CC BY 4.0; CoFID is under the Open Government Licence v3.0.
//
// USDA's fdc_id changes with each release, so ids use its lasting codes: the NDB number, or the FNDDS food code.
// Numbers are per serving, like the rest of the table. AFCD and CoFID give no servings, so theirs are per 100 g or 100 ml.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { foodsSQL } from './build-foods-sql.mjs';
import { norm } from '../src/lib/foods.js';

const RAW = fileURLToPath(new URL('../data/raw/sources/', import.meta.url));
const SQL = fileURLToPath(new URL('../supabase/seed-sources.sql', import.meta.url));
const FDC = 'https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_';
const FILES = [
  ['usda-foundation', `${FDC}foundation_food_csv_2026-10-29.zip`],
  ['usda-sr', `${FDC}sr_legacy_food_csv_2018-04.zip`],
  ['usda-fndds', `${FDC}survey_food_csv_2024-10-31.zip`],
  ['afcd', 'https://www.foodstandards.gov.au/sites/default/files/2025-12/AFCD%20Release%203%20-%20Nutrient%20profiles.xlsx', 'profiles.xlsx'],
  ['cofid', 'https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx', 'cofid.xlsx'],
];

const r1 = (v) => Math.round(v * 10) / 10;
// A number as the tables write it. Tr is a trace, so 0. N means "in there, amount not known", so it is not a number at all.
export function amount(v) {
  const s = String(v ?? '').trim().replace(/^\[(.*)\]$/, '$1');
  if (/^tr$/i.test(s)) return 0;
  return s !== '' && Number.isFinite(+s) ? Math.max(0, +s) : null;
}

// One row. per: { kcal, p, c, f } in 100 g. Null when any of the four isn't known, rather than calling it 0.
export function sourceFood(id, name, per, { serving = '100 g', g = 100, u } = {}) {
  if (['kcal', 'p', 'c', 'f'].some((k) => per[k] == null)) return null;
  const k = g / 100;
  return { id, name, serving, g, ...(u && { u }), kcal: Math.round(per.kcal * k), p: r1(per.p * k), c: r1(per.c * k), f: r1(per.f * k) };
}

// "Milk, NFS" → "Milk": NFS and "NS as to ..." are the survey's own notes for "not specified".
export const cleanName = (s) => s.replace(/\s*\(Includes foods for USDA's[^)]*\)/gi, '').replace(/,?\s*\bNFS\b/g, '').replace(/,\s*NS as to [^,]*/g, '').replace(/\s+/g, ' ').replace(/^[,\s]+|[,\s]+$/g, '').trim();

export function parseCSV(s) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, h, d, n) => (h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ENT[n] ?? all));
const plain = (x) => decode([...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
// One sheet of an Excel file, as rows of cells.
function sheet(file, title) {
  const part = (p) => execFileSync('unzip', ['-p', file, p], { encoding: 'utf8', maxBuffer: 1 << 30 });
  const attr = (x, a) => x.match(new RegExp(`\\s${a}="([^"]*)"`))?.[1];
  const tag = [...part('xl/workbook.xml').matchAll(/<sheet\s[^>]*>/g)].map((m) => m[0]).find((t) => decode(attr(t, 'name')).trim() === title);
  if (!tag) throw new Error(`No sheet "${title}" in ${file}`);
  const rel = [...part('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, 'Id') === attr(tag, 'r:id'));
  const strings = [...part('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => plain(m[1]));
  const col = (ref) => [...ref.replace(/\d/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  return [...part(`xl/${attr(rel, 'Target').replace(/^\/?xl\//, '')}`).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const out = [];
    for (const [, a, body] of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = body?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      out[col(attr(a, 'r'))] = attr(a, 't') === 's' ? strings[+v] : attr(a, 't') === 'inlineStr' ? plain(body) : v;
    }
    return out;
  });
}
// The column whose heading starts with these words.
const column = (head, start) => { const i = head.findIndex((h) => norm(h).startsWith(start)); if (i < 0) throw new Error(`No column "${start}"`); return i; };

// USDA: how each set names energy, protein, carbs and fat. Foundation foods often have only the Atwater energies.
const NUTRIENTS = { 1008: 'kcal', 208: 'kcal', 2048: 'specific', 958: 'specific', 2047: 'general', 957: 'general', 1003: 'p', 203: 'p', 1005: 'c', 205: 'c', 1004: 'f', 204: 'f' };
// A serving people would recognise. The dishes say how much is usually eaten ("Quantity not specified"): the named portion nearest to
// it is used, or "1 serving" of that weight when none is near. Other foods get their first portion, but not a single fl oz if there is more.
export function usdaServing(portions, units) {
  const list = [...portions].sort((a, b) => a.seq_num - b.seq_num).filter((x) => +x.gram_weight > 0), g = (x) => +x.gram_weight;
  const usual = list.find((x) => /not specified/i.test(x.portion_description));
  const named = list.map((x) => {
    const unit = units[x.measure_unit_id], n = +x.amount > 0 ? `${+(+x.amount).toFixed(2)} ` : '';
    const what = x.portion_description || [unit && unit !== 'undetermined' ? unit : '', x.modifier].filter(Boolean).join(', ');
    return { serving: (x.portion_description ? what : what && n + what).trim(), g: g(x) };
  }).filter((x) => x.serving && !/not specified|guideline/i.test(x.serving));
  if (usual) {
    const off = (x) => Math.max(x.g / g(usual), g(usual) / x.g), best = named.reduce((a, x) => (!a || off(x) < off(a) ? x : a), null);
    return best && off(best) <= 1.5 ? best : { serving: '1 serving', g: g(usual) };
  }
  return named.find((x) => !/^1 (fl oz|cubic inch)\b/.test(x.serving)) || named[0] || {};
}
// The same name with nearly the same calories in 100 g is the same food: the first is kept. Different calories: both stay.
export function withoutRepeats(foods) {
  const kept = new Map(), per = (x) => (x.kcal / x.g) * 100;
  return foods.filter((x) => {
    const n = norm(x.name), same = kept.get(n) || [];
    if (same.some((y) => Math.abs(per(x) - per(y)) <= Math.max(10, 0.1 * Math.max(per(x), per(y))))) return false;
    kept.set(n, [...same, x]);
    return true;
  });
}
function usda(dir, type, codeFile, codeCol, prefix) {
  const read = (f) => parseCSV(readFileSync(`${RAW}${dir}/${f}.csv`, 'utf8'));
  const foods = read('food').filter((x) => x.data_type === type), want = new Set(foods.map((x) => x.fdc_id));
  const code = Object.fromEntries(read(codeFile).map((x) => [x.fdc_id, x[codeCol]])), units = Object.fromEntries(read('measure_unit').map((x) => [x.id, x.name]));
  const per = {}, portions = {};
  for (const n of read('food_nutrient')) if (want.has(n.fdc_id) && NUTRIENTS[n.nutrient_id]) (per[n.fdc_id] ||= {})[NUTRIENTS[n.nutrient_id]] = amount(n.amount);
  for (const x of read('food_portion')) if (want.has(x.fdc_id)) (portions[x.fdc_id] ||= []).push(x);
  return foods.map((x) => {
    const n = per[x.fdc_id] || {};
    return code[x.fdc_id] ? sourceFood(`usda-${prefix}${code[x.fdc_id]}`, cleanName(x.description), { ...n, kcal: n.kcal ?? n.specific ?? n.general }, usdaServing(portions[x.fdc_id] || [], units)) : null;
  });
}
function afcd() {
  const read = (title, opts) => {
    const rows = sheet(`${RAW}afcd/profiles.xlsx`, title), at = rows.findIndex((r) => r[0] === 'Public Food Key'), head = rows[at];
    const [name, kj, p, f, c] = ['food name', 'energy with dietary fibre', 'protein', 'fat total', 'available carbohydrate with sugar alcohols'].map((h) => column(head, h));
    return rows.slice(at + 1).filter((r) => r[0]).map((r) => { const e = amount(r[kj]); return sourceFood(`afcd-${r[0]}`, r[name].trim(), { kcal: e == null ? null : e / 4.184, p: amount(r[p]), c: amount(r[c]), f: amount(r[f]) }, opts); });
  };
  const ml = read('Liquids only per 100 mL', { serving: '100 ml', u: 'ml' }), liquid = new Set(ml.map((x) => x?.id));
  return [...read('All solids & liquids per 100 g').filter((x) => !liquid.has(x?.id)), ...ml];
}
// The UK file gives 13-669 to two foods, roasted aubergine and raw watercress. Watercress gets an id of its own.
const cofidId = (code, name) => `cofid-${code.replace('-', 'x')}${code === '13-669' && name.startsWith('Watercress') ? 'w' : ''}`;
function cofid() {
  const rows = sheet(`${RAW}cofid/cofid.xlsx`, '1.3 Proximates'), head = rows[0];
  const [name, p, f, c, kcal] = ['food name', 'protein', 'fat g', 'carbohydrate', 'energy kcal'].map((h) => column(head, h));
  return rows.slice(1).filter((r) => /^\d+-\d+$/.test(r[0])).map((r) => sourceFood(cofidId(r[0], r[name]), r[name].trim(), { kcal: amount(r[kcal]), p: amount(r[p]), c: amount(r[c]), f: amount(r[f]) }));
}

function main() {
  for (const [dir, url, file] of process.argv.includes('--fetch') ? FILES : []) {
    mkdirSync(RAW + dir, { recursive: true });
    const to = `${RAW}${dir}/${file || 'all.zip'}`;
    execFileSync('curl', ['-sSLf', '-A', 'Mozilla/5.0', url, '-o', to]);
    if (!file) execFileSync('unzip', ['-qjo', to, '-d', RAW + dir]);
  }
  const report = (label, all) => { const ok = all.filter(Boolean); console.log(`${label}: ${ok.length} foods, ${all.length - ok.length} left out (a number or its code is missing)`); return ok; };
  const newer = report('USDA Foundation', usda('usda-foundation', 'foundation_food', 'foundation_food', 'NDB_number', 'ndb'));
  const older = report('USDA SR Legacy', usda('usda-sr', 'sr_legacy_food', 'sr_legacy_food', 'NDB_number', 'ndb'));
  const dishes = report('USDA FNDDS', usda('usda-fndds', 'survey_fndds_food', 'survey_fndds_food', 'food_code', 'fndds'));
  const has = new Set(newer.map((x) => x.id)); // the same food in both: the newer one counts
  const sets = [['usda', 'US', withoutRepeats([...newer, ...dishes, ...older.filter((x) => !has.has(x.id))])], ['afcd', 'AU', report('AFCD', afcd())], ['cofid', 'GB', report('CoFID', cofid())]];
  const ids = sets.flatMap((s) => s[2].map((x) => x.id)), twice = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (twice.length) throw new Error(`The same id twice: ${twice.slice(0, 5)}`);
  writeFileSync(`${RAW}foods.json`, JSON.stringify(Object.fromEntries(sets.map(([s, , foods]) => [s, foods]))));
  const sql = sets.map(([s, country, foods]) => foodsSQL(foods, s, country)).join('\n');
  writeFileSync(SQL, sql);
  console.log(`${ids.length} foods, ${(sql.length / 1e6).toFixed(1)} MB of SQL. Nothing was sent.`);
}
if (import.meta.url === `file://${process.argv[1]}`) main();
