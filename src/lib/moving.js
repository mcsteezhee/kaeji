// What's moving on Home: what is pinned, which dates it looks at, and which lines show. Pure logic, no DOM.
// Kept in state.ui.home: { range, from, pins, fold }. range: one that counts back from today, or 'custom' with from, a date. pins: the ids
// of what always shows. fold: the groups of the Edit sheet that are closed. Trends has its own dates; neither changes the other.
import { addDays, daysBetween, slopePerDay, weekStartOf } from './calc.js';
import { dayNo, keyOf, rangeStart, usualSwing } from './trends.js';

export const RANGES = [['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['1y', '1Y'], ['all', 'All']];
export const MOST = 3; // lines that kaeji fills up to, and the most that are written as a sentence
const MANY = 8, FIRST = 6; // from eight lines on only the first six show, until the rest is asked for
const WEEK = 7;

const isDay = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x);
const words = (x) => (Array.isArray(x) ? [...new Set(x.filter((s) => typeof s === 'string'))] : []);
// What was saved, or came from a backup, with whatever is missing or can't be right put to what it is at first.
export function homeSetup(saved) {
  const h = saved && typeof saved === 'object' ? saved : {}, custom = h.range === 'custom' && isDay(h.from);
  return { range: custom ? 'custom' : RANGES.some(([k]) => k === h.range) ? h.range : '3m', from: custom ? h.from : null, pins: words(h.pins), fold: words(h.fold) };
}

/* ---------- dates ---------- */
// The last day that can be picked: a week ago.
export const lastPick = (today) => addDays(today, -WEEK);
// The day it all counts from. Never before the first entry.
export function startOf({ range, from }, today, first) {
  const s = range === 'custom' ? [from, lastPick(today)].sort()[0] : rangeStart(range, today);
  return s && s > first ? s : first;
}
// About three weeks: before that a change says little.
export const enoughDays = (first, today) => daysBetween(first, today) >= 20;
// What a line is compared with: the average of the week that start is in, or of the first week after it with something in it.
// pts: [{ d, v }]. Gives { v, d, pts }, pts from there on, and late when it began after that week. null when there is nothing since then, or
// only in one week.
export function since(pts, start, weekStart = 1) {
  const week = (key) => dayNo(weekStartOf(key, weekStart)), a = week(start), list = pts.filter((p) => p.d >= a); if (!list.length) return null;
  const w = week(keyOf(list[0].d)), early = list.filter((p) => p.d < w + WEEK); if (early.length === list.length) return null;
  return { v: early.reduce((n, p) => n + p.v, 0) / early.length, d: list[0].d, late: w > a, pts: list };
}

/* ---------- choosing ---------- */
// How large a change is beside the normal swing: over 1 it counts. least: what is never more than chance, for who logs too little to tell.
export const scoreOf = (change, raw, line, least) => Math.abs(change) / Math.max(usualSwing(raw, line) || 0, least);
// The lines on Home. items: all there is, in the order of the Edit list, each { id, kind, score }. Pinned ones always show. Up to three, the
// goal, a body change and a lift are added, unless one of that kind is pinned. Someone with none of those gets what they do have.
export function chooseLines(items, pins) {
  const out = items.filter((x) => pins.includes(x.id)), had = new Set(out.map((x) => x.kind)), kinds = ['goal', 'body', 'lift'];
  for (const kind of kinds) {
    if (had.has(kind) || out.length >= MOST) continue;
    const best = items.filter((x) => x.kind === kind && x.score > 1).reduce((a, x) => (!a || x.score > a.score ? x : a), null);
    if (best) out.push(best);
  }
  return out.length || items.some((x) => kinds.includes(x.kind)) ? out : items.slice(0, MOST);
}
export const shownOf = (n, all) => (n >= MANY && !all ? FIRST : n);
export const hasMore = (n) => n >= MANY;
export const togglePin = (pins, id) => (pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id]);
// Pins all of a group, or none when they all are. The other groups stay as they are.
export const pinAll = (pins, ids) => (ids.every((id) => pins.includes(id)) ? pins.filter((x) => !ids.includes(x)) : [...new Set([...pins, ...ids])]);

/* ---------- goals ---------- */
// In how many days a goal is reached at the pace of the last eight weeks with a reading. pts: [{ t, v }]. null without three of them, when it isn't
// going that way, or when it would take so long that a date means nothing.
export function goalDays(pts, goal) {
  const list = pts.slice(-8), slope = slopePerDay(list), toGo = goal - (list.at(-1)?.v ?? goal);
  if (list.length < 3 || slope == null || Math.abs(slope) <= 0.0005 || toGo * slope <= 0) return null;
  const days = Math.round(toGo / slope);
  return days <= 1830 ? days : null;
}
// A body fat goal is always down. 0 to 1.
export const fatGoal = (first, cur, goal) => (cur <= goal ? 1 : first > goal ? Math.max(0, Math.min(1, (first - cur) / (first - goal))) : 0);

/* ---------- food and gym ---------- */
// Protein of seven days, and the average of those with some logged. Today isn't over yet, so it only counts for who starts today.
export function proteinDays(food, today) {
  const upTo = (end) => Array.from({ length: WEEK }, (_, i) => (food?.[addDays(end, i + 1 - WEEK)] || []).reduce((n, x) => n + (+x.p || 0), 0));
  let days = upTo(addDays(today, -1)); if (!days.some((v) => v > 0)) days = upTo(today);
  const on = days.filter((v) => v > 0);
  return { days, avg: on.length ? on.reduce((n, v) => n + v, 0) / on.length : null };
}
// Workouts in each of the last seven weeks, and in an average week since start.
export function workoutWeeks(workouts, today, start, weekStart = 1) {
  const from = weekStartOf(today, weekStart), count = (a, b) => Object.entries(workouts || {}).reduce((n, [d, l]) => n + (d >= a && d <= b ? l.length : 0), 0);
  const weeks = Array.from({ length: WEEK }, (_, i) => { const a = addDays(from, (i + 1 - WEEK) * 7); return count(a, addDays(a, 6)); });
  return { weeks, now: weeks.at(-1), avg: count(start, today) / Math.max(1, (daysBetween(start, today) + 1) / 7) };
}
