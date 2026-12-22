// The logging streak: days in a row with any food logged. Weigh-ins don't count: weight is a weekly average, so skipping
// one should cost nothing. One missed day in each week is a free rest day: it
// doesn't add to the streak and doesn't end it. Everything is worked out from the logs, so filling in a past day counts.
import { addDays, weekStartOf } from './calc.js';

export const isLogged = (st, d) => !!st.food?.[d]?.length;

// { n: streak now, start: its first day, done: logged today, best, total, first: first day logged, rest: Set of rest days,
//   restUsed: this week's rest day or null }. Today never counts as missed: there is still time.
export function streakInfo(st, today, weekStart = 1) {
  const days = Object.keys(st.food || {}).filter((d) => d <= today && isLogged(st, d)).sort();
  const out = { n: 0, start: null, done: false, best: 0, total: days.length, first: days[0] || null, rest: new Set(), restUsed: null };
  if (!days.length) return out;
  const has = new Set(days);
  let open = []; // rest days since the last log; they only stand if the streak survives
  for (let d = days[0]; d <= today; d = addDays(d, 1)) {
    if (has.has(d)) { if (!out.n++) out.start = d; out.best = Math.max(out.best, out.n); open = []; continue; }
    if (d === today || !out.n) continue;
    const week = weekStartOf(d, weekStart);
    if ([...out.rest].some((r) => weekStartOf(r, weekStart) === week)) { open.forEach((r) => out.rest.delete(r)); open = []; out.n = 0; out.start = null; } else { out.rest.add(d); open.push(d); }
  }
  out.done = has.has(today);
  out.restUsed = [...out.rest].find((r) => weekStartOf(r, weekStart) === weekStartOf(today, weekStart)) || null;
  return out;
}

// The blob's outfits, one more at each of these. 0 = none yet.
export const STAGES = [10, 30, 100];
export const stageFor = (n) => STAGES.filter((s) => n >= s).length;

// The flame gets hotter with the streak: orange, purple from 10 days, blue from 30, emerald from 100. The colours are in 15-streak.css.
export const HEAT = [10, 30, 100];
export const heatFor = (n) => HEAT.filter((h) => n >= h).length;

// Outfits belong to one streak: when it ends they go, and the next streak earns them again. `m` ({ stage, from: the day
// that streak began }) is updated in place; true when something changed. Going by the first day, and not the number,
// means deleting and re-logging today's food takes nothing away.
export function keepOutfit(m, s) {
  const had = m.stage || 0;
  if (!s.n || (m.from && s.start > m.from)) m.stage = 0;
  else m.stage = m.from ? had : Math.min(had, stageFor(s.n));
  const from = s.start || undefined, changed = m.stage !== had || m.from !== from;
  m.from = from;
  return changed;
}

// Which little scene to play today, or null on most days. Drawn from a shuffled bag of seven, so over seven logged days
// it is one campfire, two short scenes and four quiet days, in no fixed order. The very first one is the campfire.
// `m` remembers the bag and the last short scene, and is updated in place.
export const SHORTS = ['smith', 'burp', 'heavy', 'torch'];
export function drawScene(m, rnd = Math.random) {
  if (!m.bag?.length) {
    const bag = ['fire', 'short', 'short', '', '', '', ''];
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (!m.bag) { bag.splice(bag.indexOf('fire'), 1); bag.push('fire'); }
    m.bag = bag;
  }
  const k = m.bag.pop();
  if (k !== 'short') return k || null;
  const list = SHORTS.filter((s) => s !== m.short);
  m.short = list[Math.floor(rnd() * list.length)];
  return m.short;
}
