// The starter food list: search, portions and the user's own calorie edits. Pure logic, no DOM.
//
// A food in the list: { id, name, aka: [other names], serving: '1 plate', g: grams in one serving (ml if u is 'ml'),
//   kcal, p, c, f (per serving) }. Its id starts with where it is from: 'hpb-', 'usda-', 'afcd-', 'cofid-' or 'off-' (packaged).
// Ids never change between releases, so a user's edits and logged items keep pointing at the same food.
// Edits are stored apart from the list, as { [id]: { kcal, p, c, f } }, holding only what the user changed.
// That keeps the list replaceable (a new release, or later a server database) without touching anyone's edits.

import { US } from './start.js';

const MAC = ['kcal', 'p', 'c', 'f'];

// Lower-case, accents and punctuation removed, so "Nasi Lemak (with egg)" matches "nasi lemak egg".
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();

// How well one search word matches one name. It has to start a word, so "teh" doesn't find "pongteh", or end one when it is
// long enough to mean something, so "burger" does find "cheeseburger".
function wordScore(n, w) {
  if (n === w) return 6;
  if (n.startsWith(w)) return 5;
  if (n.includes(` ${w}`)) return 4;
  return w.length > 3 && `${n} `.includes(`${w} `) ? 2 : 0;
}

// How well the names of one thing (its own name first, then what else it is called) match the search words. 0 means no match;
// higher is better. The names go in through norm(). The exercise list searches with this too (lib/training.js).
// Every word has to be in the same name: "Economic beehoon with chicken wing", also known as "mixed rice", is no chicken rice.
export function matchScore(names, words, phrase) {
  let s = 0;
  for (const n of names) {
    const each = words.map((w) => wordScore(n, w));
    if (each.every(Boolean)) s = Math.max(s, each.reduce((a, b) => a + b, 0));
  }
  if (!s) return 0;
  if (names.includes(phrase)) s += 20;
  else if (names.some((n) => n.startsWith(phrase))) s += 10;
  else if (names.some((n) => n.includes(phrase))) s += 5;
  return s - names[0].length / 100; // shorter names first on a tie: "Rice, white" before "Rice, white, with ..."
}
const score = (food, words, phrase) => matchScore([norm(food.name), ...(food.aka || []).map(norm)], words, phrase);

export const LIMIT = 40; // no more than this many matches
// The best matches for what the user typed, best first.
export function searchFoods(list, query, limit = LIMIT) {
  const phrase = norm(query);
  if (!phrase) return [];
  const words = phrase.split(' ');
  const out = [];
  for (const f of list) { const s = score(f, words, phrase); if (s > 0) out.push([s, f]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, limit).map((x) => x[1]);
}

// Foods as the food database sends them. A row that makes no sense is left out.
export function fromServer(rows) {
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0, word = (v) => typeof v === 'string' && v.trim() !== '';
  return (Array.isArray(rows) ? rows : []).filter((r) => r && word(r.id) && /^[a-z]+-[A-Za-z0-9]+$/.test(r.id) && word(r.name) && word(r.serving) && MAC.every((k) => ok(r[k])))
    .map((r) => ({ id: r.id, name: r.name, ...(word(r.brand) && { brand: r.brand }), ...(Array.isArray(r.aka) && r.aka.some(word) && { aka: r.aka.filter(word) }), serving: r.serving, g: ok(r.g) && r.g > 0 ? r.g : null, kcal: r.kcal, p: r.p, c: r.c, f: r.f, ...(r.u === 'ml' && { u: 'ml' }) }));
}

// Where a food's numbers are from, and the time zones where that table fits best. New Zealand, Ireland, Canada and Malaysia go with a
// neighbour. The time zone is used because the language isn't enough (see start.js), and it never leaves the phone: of it, only the country is sent (online.js).
const FROM = { hpb: 'Singapore', usda: 'US', afcd: 'Australia', cofid: 'UK' };
const sourceOf = (f) => String(f.id).split('-')[0];
export function homeSource(zone = '') {
  if (/^(Singapore|Asia\/(Singapore|Kuala_Lumpur|Kuching|Brunei))$/.test(zone)) return 'hpb';
  if (/^(Australia\/|Pacific\/(Auckland|Chatham)$)/.test(zone)) return 'afcd';
  if (/^(GB|Europe\/(London|Belfast|Dublin|Jersey|Guernsey|Isle_of_Man))$/.test(zone)) return 'cofid';
  return US.test(zone) || /^(Canada\/|America\/(Toronto|Vancouver|Edmonton|Winnipeg|Regina|Halifax|Moncton|St_Johns|Montreal)$)/.test(zone) ? 'usda' : null;
}
// The country of a time zone, as its two letters, or null. Small places go by the country whose shops they share.
const SHOPS = { GG: 'GB', JE: 'GB', IM: 'GB', PR: 'US', VI: 'US', GU: 'US', AS: 'US', MP: 'US', VA: 'IT', SM: 'IT', LI: 'CH' };
export function countryOf(zone, zones) {
  const code = zone ? Object.keys(zones).find((c) => zones[c].split(' ').includes(zone)) : null;
  return SHOPS[code] || code || null;
}
// Said beside a food from somewhere else, as the same dish can differ from country to country.
export const fromWhere = (f, home) => (sourceOf(f) === home ? '' : FROM[sourceOf(f)] || '');
// The small words beside a food that was found: where it is from, and "100 g" when its calories are for a weight and not a helping.
export const asideOf = (f, home) => [fromWhere(f, home), /^100 (g|ml)$/.test(f.serving) ? f.serving : ''].filter(Boolean).join(' · ');

// The same name with nearly the same calories in 100 g (or ml).
const per100 = (f) => (f.g ? (f.kcal / f.g) * 100 : null);
function sameFood(a, b) {
  const x = per100(a), y = per100(b);
  return x == null || y == null ? a.serving === b.serving && a.kcal === b.kcal : Math.abs(x - y) <= Math.max(10, 0.1 * Math.max(x, y));
}
// Each food once: the first stays. Foods from one table are left alone, as it has its reasons to list both.
function once(foods) {
  const kept = new Map(), ids = new Set();
  return foods.filter((f) => {
    const n = norm(f.name), same = kept.get(n) || [];
    if (ids.has(f.id) || same.some((x) => sourceOf(x) !== sourceOf(f) && sameFood(x, f))) return false;
    ids.add(f.id); kept.set(n, [...same, f]);
    return true;
  });
}
// The phone's matches and the database's in one list, best first. On a near tie, foods from the person's own part of the world come
// first. Near spellings, which match no word, stay at the end.
export function mixMatches(phone, online, query, home, limit = LIMIT) {
  const phrase = norm(query), words = phrase.split(' ');
  const all = [...phone, ...online].map((f) => { const s = score(f, words, phrase); return [s && s + (sourceOf(f) === home ? 1 : 0), f]; });
  return once(all.sort((a, b) => b[0] - a[0]).map((x) => x[1])).slice(0, limit);
}
// Packaged products go below the basic foods, unless a brand was typed: then the ones of that brand come first. A word that several
// basic foods start with, such as milk, is no brand, or Milka would come before milk. Some room is kept for
// them, so a search with many basic foods still shows a few.
export const isPack = (f) => sourceOf(f) === 'off';
export function withPacks(foods, packs, query, limit = LIMIT, room = 12) {
  const words = norm(query).split(' ').filter((w) => w.length > 2 && foods.filter((f) => norm(f.name).startsWith(w)).length < 3), has = new Set(foods.map((f) => f.id));
  const branded = (f) => norm(f.brand).split(' ').some((b) => words.some((w) => b.startsWith(w) || (b.length > 3 && w.startsWith(b))));
  const fresh = packs.filter((f) => !has.has(f.id)), first = fresh.filter(branded), rest = fresh.filter((f) => !branded(f));
  const keep = Math.max(0, limit - first.length - Math.min(rest.length, room));
  return [...first, ...foods.slice(0, keep), ...rest].slice(0, limit);
}
// The database's extra ones below the phone's, so no row moves once someone has started ticking.
export const addMatches = (phone, online, limit = LIMIT) => once([...phone, ...online]).slice(0, phone.length + limit);

const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 10) / 10 : null; };

// Keep only the numbers a user really changed. Returns null when nothing differs from the list.
export function cleanEdit(food, edit) {
  const out = {};
  for (const k of MAC) {
    const v = num(edit?.[k]);
    if (v != null && v !== food[k]) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

// The food as this user sees it: the list's numbers with their edits on top.
export function withEdit(food, edits) {
  const e = edits?.[food.id];
  if (!e) return food;
  const out = { ...food, edited: true };
  for (const k of MAC) if (num(e[k]) != null) out[k] = num(e[k]);
  return out;
}

// A log item for `servings` of a food (1 = one serving as listed). Servings are used exactly as given, however
// small: only the finished numbers are rounded, so 10 g of a 192 g slice is logged as 10 g.
// dp: decimals for the kcal. Whole by default; someone working in kJ needs more, or 500 kJ would be logged as 502.
export function portion(food, servings, dp = 0) {
  const n = Number.isFinite(servings) && servings > 0 ? servings : 0, by = 10 ** dp, r = (v) => Math.round(v * n * 10) / 10;
  return { name: food.name, g: food.g ? r(food.g) : null, kcal: Math.round(food.kcal * n * by) / by, p: r(food.p || 0), c: r(food.c || 0), f: r(food.f || 0), fid: food.id };
}

// Servings for a weight in grams (when the user weighs instead of counting plates).
export const servingsFor = (food, grams) => (food.g && num(grams) ? num(grams) / food.g : null);
// Servings that come to a calorie total. The macros follow, since they scale with the amount.
export const servingsForKcal = (food, kcal) => (food.kcal && num(kcal) ? num(kcal) / food.kcal : null);

// "plate" → "plates" for more than one. Only units that simply take an s; any other stays as it is.
export const unitFor = (unit, n) => (n > 1 && /(^|\s)(plate|bowl|cup|mug|piece|set|slice|tub|stick|tablespoon|teaspoon|can|bottle|packet|portion|serving)$/.test(unit) ? `${unit}s` : unit);

// Servings behind an item that was picked from the list earlier, so its amount can be changed and the rest follows.
// Null when the item no longer matches the food (renamed, or its numbers were typed by hand).
export function servingsOf(food, item) {
  const n = servingsFor(food, item.g) ?? servingsForKcal(food, item.kcal);
  if (!n || item.name !== food.name) return null;
  const now = portion(food, n), near = (k, by) => Math.abs((now[k] || 0) - (item[k] || 0)) <= by;
  return near('kcal', 1) && ['p', 'c', 'f'].every((k) => near(k, 0.2)) ? n : null;
}

// A logged item that isn't on the list (from an AI, or typed in) as a food of its own: the portion logged is one serving.
export const loggedAsFood = (x) => ({ id: `log:${norm(x.name)}`, name: x.name, serving: x.g ? `${x.g} g` : '1 portion', g: x.g || null, kcal: x.kcal, p: x.p || 0, c: x.c || 0, f: x.f || 0, src: x.src });

// Foods logged lately, newest first, each once. `find` looks up a food from the list by id. Anything else goes
// through loggedAsFood.
export function recentFoods(log, find, limit = 20) {
  const seen = new Set(), out = [];
  for (const d of Object.keys(log || {}).sort().reverse()) {
    for (const x of [...log[d]].reverse()) {
      if (!x.name || x.kcal == null) continue;
      const f = (x.fid && find(x.fid)) || loggedAsFood(x);
      const key = norm(f.name);
      if (seen.has(key)) continue;
      seen.add(key); out.push(f);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

// The next whole serving up (dir 1) or down (dir -1), from any amount, with a half below 1. Stays between 0.5 and 20, except
// that an amount typed outside that range is left alone rather than jumping the wrong way.
export function stepServings(n, dir) {
  if (dir > 0) return n >= 20 ? n : n > 0 && n < 0.5 ? 0.5 : Math.floor(n) + 1;
  return n <= 0.5 ? n : n <= 1 ? 0.5 : Math.ceil(n) - 1;
}

