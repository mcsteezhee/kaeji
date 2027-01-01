// Trends: the lines, and what is worked out from them. Pure logic, no DOM.
// A point is { d, v }: d is a day as a number (see dayNo), v the value in the unit that is shown. cut: the line doesn't run on to it,
// because too long passed or the way of measuring changed, so that part is drawn dotted.
import { DAY, addDays, isNum, slopePerDay, toKey, toT } from './calc.js';
import { matchScore, norm } from './foods.js';
import { PART, amount, comparable, exerciseOf, gymUnit, helpsYou, liftsSelf, manyGyms, needier, oneRepMax, placeOf, samePlace, showWeight, perOf, timesOf, unitIn, volume } from './training.js';
import { fromUnit, toUnit } from './units.js';

export const dayNo = (key) => Math.round(toT(key) / DAY);
export const keyOf = (d) => toKey(new Date(d * DAY));

/* ---------- lines ---------- */
const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
// Each reading as the average of the seven days up to it, so one odd day doesn't show as a change. Someone who measures once a week
// sees what was measured. s: how it was measured; only readings of the same kind are averaged. n: how many went into it.
export const weekAverage = (pts) => pts.map((p, i) => {
  const near = []; for (let j = i; j >= 0 && p.d - pts[j].d < 7; j--) if (pts[j].s === p.s) near.push(pts[j].v);
  return { ...p, v: mean(near), n: near.length };
});
// For an overlay: a lift as the average of its last three workouts. It starts again after a break (cut), or what was lifted before would hide the drop.
export const lastThree = (pts) => pts.map((p, i) => { let a = i; while (a > 0 && i - a < 2 && !pts[a].cut) a--; return { ...p, v: mean(pts.slice(a, i + 1).map((x) => x.v)) }; });
// For an overlay: about one point a week, always with the first and the last.
export function weekly(pts) {
  if (pts.length < 3) return pts;
  const end = pts.at(-1), out = [pts[0]];
  for (const p of pts.slice(1, -1)) if (p.d - out.at(-1).d >= 7 && end.d - p.d >= 4) out.push(p);
  return [...out, end];
}
// A break is four weeks without an entry, or three times as long as someone usually leaves in between.
const BREAK = 28;
export function marked(pts) {
  const gaps = pts.slice(1).map((p, i) => p.d - pts[i].d).sort((a, b) => a - b), most = Math.max(BREAK, 3 * (gaps[gaps.length >> 1] || 0));
  return pts.map((p, i) => (i && (p.d - pts[i - 1].d > most || p.s !== pts[i - 1].s) ? { ...p, cut: p.s !== pts[i - 1].s ? 'way' : 'break' } : p));
}
export const within = (pts, from, to) => pts.filter((p) => p.d >= from && p.d <= to);
export const nearest = (pts, d) => pts.reduce((a, p) => (Math.abs(p.d - d) < Math.abs(a.d - d) ? p : a));
// The change since the first point, in %.
export const asChange = (pts) => pts.map((p) => ({ ...p, v: (p.v / pts[0].v - 1) * 100 }));
// How far four in five readings are from the line. null with too few to say.
export function usualSwing(raw, line) {
  if (raw.length < 10) return null;
  const at = new Map(line.map((p) => [p.d, p.v])), off = raw.map((p) => Math.abs(p.v - at.get(p.d))).sort((a, b) => a - b);
  return off[Math.floor(off.length * 0.8)];
}
// Whether a weigh-in is more than 10% from the nearest one within 60 days: a slip of the finger more often than a real change. Gives that one.
export function bigJump(entries, date, kg) {
  const near = Object.keys(entries).filter((d) => d !== date && isNum(entries[d].w) && Math.abs(dayNo(d) - dayNo(date)) <= 60).sort((a, b) => Math.abs(dayNo(a) - dayNo(date)) - Math.abs(dayNo(b) - dayNo(date)))[0];
  return near && Math.abs(kg / entries[near].w - 1) > 0.1 ? { date: near, w: entries[near].w } : null;
}
// The places in a list of lifts whose change is so large that the others would look flat beside it: over 40%, and three times the next.
export function dwarfing(ends) {
  return ends.flatMap((e, i) => { const rest = ends.filter((_, j) => j !== i); return rest.length > 1 && e > 40 && e > 3 * Math.max(...rest) ? [i] : []; });
}

/* ---------- lifts ---------- */
// How long a range is, in days.
export const SPANS = { '1m': 31, '3m': 92, '6m': 183, '1y': 366 };
export const RANGE_DAYS = { '1w': 7, '2w': 14, '3w': 21, ...SPANS }; // the weeks were in the app before 1.87.0 and can still be saved
// The first day of a range, counted back from today. null for all of it.
export const rangeStart = (r, today) => (r === 'ytd' ? `${today.slice(0, 4)}-01-01` : RANGE_DAYS[r] ? addDays(today, 1 - RANGE_DAYS[r]) : null);
// What the chart of one exercise shows: { range, from, to }. days: the days it was done on. picked: a range, 'all' or 'cycle'. Until one is picked it
// is the training cycle, else the last three months, as far as two workouts are in there, which make a line. cycle: { start, end } or null.
export function liftSpan(days, today, picked, cycle) {
  const end = dayNo(today), of = (range) => {
    const c = range === 'cycle', to = c && cycle.end ? Math.min(dayNo(cycle.end), end) : end, from = Math.max(days[0] ?? end, c ? dayNo(cycle.start) : SPANS[range] ? end + 1 - SPANS[range] : 0);
    return { range, from: Math.min(from, to - 6), to };
  };
  const line = (s) => days.filter((d) => d >= s.from && d <= s.to).length > 1;
  if (picked && (picked !== 'cycle' || cycle)) return of(picked);
  return [cycle && of('cycle'), of('3m')].find((s) => s && line(s)) || of('all');
}
// What someone weighed on a day, or the nearest one within a month, in kg. Else null. Gives a function of the day.
export function weightOn(st) {
  const all = Object.entries(st.entries || {}).filter(([, e]) => +e?.w > 0).map(([date, e]) => ({ d: dayNo(date), v: +e.w }));
  return (date) => { const d = dayNo(date), at = all.length ? nearest(all, d) : null; return at && Math.abs(at.d - d) <= 31 ? at.v : null; };
}
// Someone's weight without the help of a machine, all in the unit u as it is shown, so the three numbers add up.
export const withoutHelp = (weight, help, u) => Math.max(0, +(+toUnit(u, weight).toFixed(1) - +showWeight(help, u)).toFixed(2));
// Some workouts as the points of a line, one for each day: [{ d, v, list }]. value: of a day's sets, and the day.
export function liftLine(sessions, value) {
  const on = new Map(); for (const s of sessions) { const d = dayNo(s.date); on.set(d, [...(on.get(d) || []), s]); }
  return marked([...on].map(([d, list]) => ({ d, v: value(list.flatMap((s) => s.sets), list[0].date), list })));
}
// What is followed of an exercise: 'kg' (an estimate of one rep), 'level' (a machine that doesn't say kg or lb), 'reps' or 'secs'.
const kindOf = (days) => { const sets = days.flatMap((s) => s.sets); return sets.some((s) => s.t != null) ? 'secs' : !sets.some((s) => +s.w) ? 'reps' : days.at(-1).unit === 'none' ? 'level' : 'kg'; };
// An estimate from more than 12 reps says little about one rep, so those sets only count for a lift that is mostly done that way.
const LOW = 12;
// The sets of a day with what was lifted in place of the help.
const lessHelp = (day, weight) => { const of = (s) => s && { ...s, w: fromUnit(day.unit, withoutHelp(weight, s.w, day.unit)) }; return day.sets.map((s) => ({ ...of(needier(s)), ...(s.L && { L: of(s.L) }), ...(s.R && { R: of(s.R) }) })); };
const worth = (kind, s, u, by) => (kind === 'kg' ? (by === 'top' ? +showWeight(s.w, u) : oneRepMax(+showWeight(s.w, u), amount(s))) : kind === 'level' ? +s.w || 0 : (kind === 'secs') === (s.t != null) ? amount(s) : 0);
// The set a day goes by, and what it is worth: [worth, set]. Of two alike, the one with more reps.
const best = (kind, sets, u, by) => sets.reduce((m, s) => { const v = worth(kind, s, u, by); return v > m[0] || (v === m[0] && m[1] && amount(s) > amount(m[1])) ? [v, s] : m; }, [0, null]);
// Every exercise that was done, the most often first: [{ key, id, name, place, gyms, kind, unit, per, pts, n }]. A machine or a cable is apart
// in each gym, and for each machine with a name, as it is in Training, unless the exercise is in joined: then it is one line, with its id as
// the key. place: only where there is more than one. gyms: the names of those it was done in, for a machine or a cable, when there are several.
// Only days that can be held against the latest count. A point also has the set it goes by, set: { w, n, unit }, and where that was, on one line.
// Where the weight is help (see helpsYou), it goes by what was lifted without it (net), on days with a weight. Where that can't be known it is left out.
// by: what a weight in kg or lb goes by: 'max' (an estimate of one rep), 'top' (the heaviest set) or 'all' (everything lifted that day, and sets says in how many).
export function liftsOf(st, today, joined = [], by = 'max') {
  const found = new Map(), spots = new Map(), gym = gymUnit(st), called = (list, id) => (list || []).find((x) => x.id === id)?.name;
  for (const date of Object.keys(st.workouts || {}).sort()) for (const w of st.workouts[date]) for (const e of w.exs || []) {
    if (!e.sets?.length) continue;
    const x = exerciseOf(e.ex, st, e.name), at = placeOf(st, x, w, e), spot = [e.ex, at.gym, at.machine].filter(Boolean).join('@'), one = joined.includes(e.ex), key = one ? e.ex : spot;
    if (!spots.has(e.ex)) spots.set(e.ex, new Map()); spots.get(e.ex).set(spot, at);
    if (!found.has(key)) found.set(key, { key, id: e.ex, at, one, days: [] });
    const l = found.get(key); l.x = x; l.days.push({ date, unit: unitIn(st, w, e), sets: e.sets, at });
  }
  const recent = dayNo(today) - 180, weighed = weightOn(st);
  const placeIn = (all, at) => (all.length < 2 ? '' : [all.some((o) => o.gym !== at.gym) && manyGyms(st) && called(st.gyms, at.gym), all.some((o) => o.gym === at.gym && !samePlace(o, at)) && called(st.machines, at.machine)].filter(Boolean).join(', '));
  return [...found.values()].map(({ key, id, x, at, one, days }) => {
    let like = days.filter((s) => comparable(s, days.at(-1))); const kind = kindOf(like), helps = helpsYou(x) && ['kg', 'level'].includes(kind), net = helps && kind === 'kg' && liftsSelf(x);
    if (helps) like = net ? like.filter((s) => weighed(s.date)).map((s) => ({ ...s, sets: lessHelp(s, weighed(s.date)) })) : [];
    if (!like.length) return null;
    const units = new Set(like.map((s) => s.unit)), unit = kind !== 'kg' ? null : units.size === 1 ? like[0].unit : gym;
    const few = (s) => s.sets.filter((y) => amount(y) <= LOW), only = by === 'max' && kind === 'kg' && like.filter((s) => few(s).some((y) => +y.w)).length * 2 >= like.length, places = [...spots.get(id).values()];
    const on = new Map(); for (const s of like) {
      const [top, set] = best(kind, only ? few(s) : s.sets, unit, by), all = by === 'all' && kind === 'kg', was = on.get(s.date), v = all ? +showWeight(volume(s.sets, timesOf(x)), unit) + (was?.v || 0) : top; if (!set || v <= (was?.v || 0)) continue;
      on.set(s.date, { d: dayNo(s.date), v, ...(all && { sets: s.sets.length + (was?.sets || 0) }), set: { w: +set.w || 0, n: amount(set), unit: s.unit }, ...(kind === 'level' && { reps: amount(set) }), ...(one && { where: placeIn(places, s.at) }) });
    }
    const pts = [...on.values()], gyms = [...new Set(places.map((o) => o.gym))].map((g) => called(st.gyms, g)).filter(Boolean);
    return { key, id, name: x.name, place: one ? '' : placeIn(places, at), gyms: gyms.length > 1 ? gyms : [], kind, unit, per: perOf(x), ...(net && { net }), pts, n: pts.filter((p) => p.d >= recent).length };
  }).filter((l) => l?.pts.length).sort((a, b) => b.n - a.n || b.pts.length - a.pts.length || a.name.localeCompare(b.name));
}

/* ---------- finding a lift ---------- */
// The routines that have a lift in them, the one done last first, and then the rest: [{ id, name, ids }]. ids: exercises. A lift can be in several.
export const OTHER = '-';
export function routineTabs(st, ids) {
  const last = {}; for (const date of Object.keys(st.workouts || {}).sort()) for (const w of st.workouts[date]) if (w.routine) last[w.routine] = `${date} ${String(w.start || 0).padStart(15, '0')}`;
  const tabs = (st.routines || []).map((r) => ({ id: r.id, name: r.name.trim() || 'Untitled', ids: [...new Set(r.exs.map((e) => e.ex))].filter((x) => ids.includes(x)) })).filter((r) => r.ids.length).sort((a, b) => (last[b.id] || '').localeCompare(last[a.id] || ''));
  if (!tabs.length) return [];
  const rest = ids.filter((x) => !tabs.some((r) => r.ids.includes(x)));
  return rest.length ? [...tabs, { id: OTHER, name: 'Other', ids: rest }] : tabs;
}
// A long name loses its middle, as names that start alike often differ at the end: "Pull and… (for workout A)".
export function shortName(name, most = 24) {
  if (name.length <= most) return name;
  const w = name.split(/\s+/); let a = w.shift(), z = w.pop() || '';
  while (w.length && z.length + w.at(-1).length + 1 <= 15) z = `${w.pop()} ${z}`;
  while (w.length && a.length + w[0].length + 1 <= 9) a += ` ${w.shift()}`;
  const cut = (t, from) => (t.length <= 16 ? t : from ? t.slice(-15) : t.slice(0, 15)); // one endless word
  return z ? `${cut(a)}… ${cut(z, true)}` : `${a.slice(0, 10)}…${a.slice(-10)}`;
}
// Those with every word of q in their name or place.
export function findLifts(list, q) {
  const phrase = norm(q), words = phrase.split(' '); if (!phrase) return list;
  return list.filter((l) => matchScore([norm(`${l.name} ${l.place || ''}`)], words, phrase) > 0);
}
// The highest of a lift up to a day, and when it was first reached. beat: it was higher than something before it.
export function bestOf(pts, to) {
  const list = pts.filter((p) => p.d <= to); if (!list.length) return null;
  const top = list.reduce((a, p) => (p.v > a.v ? p : a));
  return { ...top, beat: top.d > list[0].d };
}
// Sets in an average week for each part of the body, most first: [[group, sets]]. A set counts once for a part, or a half when it only helps.
export function weeklySets(st, from, to) {
  const n = {}, days = Object.keys(st.workouts || {}).sort(), first = Math.max(from, days.length ? dayNo(days[0]) : from);
  for (const date of days) {
    const d = dayNo(date); if (d < from || d > to) continue;
    for (const e of st.workouts[date].flatMap((w) => w.exs || [])) {
      const x = exerciseOf(e.ex, st, e.name), sets = (e.sets || []).length, group = (m) => PART[m]?.group, main = new Set(x.main.map(group)), help = new Set(x.help.map(group));
      for (const g of main) if (g) n[g] = (n[g] || 0) + sets;
      for (const g of help) if (g && !main.has(g)) n[g] = (n[g] || 0) + sets / 2;
    }
  }
  const weeks = Math.max(1, (to - first + 1) / 7);
  return Object.entries(n).map(([g, v]) => [g, v / weeks]).sort((a, b) => b[1] - a[1]);
}

/* ---------- body ---------- */
const inSpan = (weeks, from, to) => weeks.filter((w) => dayNo(w.end) >= from && dayNo(w.start) <= to);
// What the weight that came or went was made of, in kg, from the first week with body fat to the last. Measured the same way, or it says nothing.
export function madeOf(weeks, from, to) {
  const all = inSpan(weeks, from, to).filter((w) => isNum(w.fm) && isNum(w.lbm)), list = all.filter((w) => w.src === all.at(-1).src), a = list[0], z = list.at(-1);
  return list.length < 2 ? null : { a, z, fat: z.fm - a.fm, lean: z.lbm - a.lbm, weight: z.fm + z.lbm - a.fm - a.lbm };
}
// The weight of each week against the week right before it, in kg: [{ week, v }].
export function weekChanges(weeks, from, to) {
  const list = weeks.filter((w) => isNum(w.w));
  return list.flatMap((w, i) => (i && dayNo(w.start) - dayNo(list[i - 1].start) === 7 && dayNo(w.end) >= from && dayNo(list[i - 1].start) >= from - 6 && dayNo(w.start) <= to ? [{ week: w, v: w.w - list[i - 1].w }] : []));
}
// What someone burns in a day: what they ate, less what the weight they gained took (about 7,700 kcal a kg). Today is left out, as it
// isn't over yet. why: what is missing: 'days' (four weeks), 'food' (7 days in 10) or 'weight' (enough weigh-ins for a slope).
export const KG_KCAL = 7700;
export function burned(st, from, to, today) {
  const end = Math.min(to, dayNo(today) - 1), days = end - from + 1, eaten = [], w = [];
  for (let d = from; d <= end; d++) {
    const k = keyOf(d), kcal = (st.food?.[k] || []).reduce((n, x) => n + (+x.kcal || 0), 0), kg = st.entries?.[k]?.w;
    if (kcal > 0) eaten.push(kcal);
    if (isNum(kg)) w.push({ t: d * DAY, v: kg });
  }
  const out = { days, logged: eaten.length }, why = days < 28 ? 'days' : eaten.length < days * 0.7 ? 'food' : w.length < 8 || (w.at(-1).t - w[0].t) / DAY < 21 ? 'weight' : null;
  if (why) return { ...out, why };
  const ate = mean(eaten), body = -slopePerDay(w) * KG_KCAL;
  return { ...out, ate, body, total: ate + body };
}

/* ---------- what is switched on ---------- */
// [[key, colour]], colour a place in the set of eight, or -1 when they are all taken. Whatever stays on keeps its colour. Weight (own) is always the first colour.
export const COLOURS = 8;
export function coloured(list, own) {
  const used = new Set(list.map((x) => x[1])), free = () => { for (let c = own ? 1 : 0; c < COLOURS; c++) if (!used.has(c)) { used.add(c); return c; } return -1; };
  return list.map(([k, c]) => [k, own && k === own ? 0 : c >= 0 ? c : free()]);
}
export const turnOn = (list, key, own) => coloured([...list.filter((x) => x[0] !== key), [key, -1]], own);
export const turnOff = (list, key, own) => coloured(list.filter((x) => x[0] !== key), own);

/* ---------- drawing ---------- */
const xy = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
export const straight = (P) => P.map(([x, y], i) => (i ? 'L' : 'M') + xy(x, y)).join('');
// A smooth line that never goes past the readings. jump[i]: nothing is drawn between i - 1 and i.
export function smooth(P, jump = []) {
  const n = P.length; if (!n) return '';
  const h = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { h[i] = P[i + 1][0] - P[i][0] || 1e-6; m[i] = (P[i + 1][1] - P[i][1]) / h[i]; }
  for (let i = 0; i < n; i++) t[i] = i === 0 || jump[i] ? m[i] || 0 : i === n - 1 || jump[i + 1] ? m[i - 1] || 0 : m[i - 1] * m[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / m[i - 1] + (h[i] + 2 * h[i - 1]) / m[i]);
  let d = `M${xy(...P[0])}`;
  for (let i = 0; i < n - 1; i++) { const k = h[i] / 3, [a, b] = [P[i], P[i + 1]]; d += jump[i + 1] ? `M${xy(...b)}` : `C${xy(a[0] + k, a[1] + t[i] * k)} ${xy(b[0] - k, b[1] - t[i + 1] * k)} ${xy(...b)}`; }
  return d;
}
// A level stays as it is until the next workout.
export const steps = (P) => P.map(([x, y], i) => (i ? `H${x.toFixed(1)}V${y.toFixed(1)}` : `M${xy(x, y)}`)).join('');
// Round numbers between lo and hi, about n of them. whole: never in between.
export function ticks(lo, hi, n, whole) {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), e = raw / mag, step = Math.max(whole ? 1 : 0, (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag), out = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + 1e-9; i++) out.push(+(i * step).toFixed(6));
  return { at: out, dp: step >= 1 ? 0 : step >= 0.1 ? 1 : 2 };
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// What is written under a chart: [[day, text]]. Weeks in a training cycle, else days, weeks or months by how long it is. say: writes a day.
export function dateTicks(from, to, say, cycle = false) {
  const span = to - from, out = [];
  if (cycle) { const n = Math.ceil((span + 1) / 7), by = Math.max(1, Math.ceil(n / 4)); for (let w = 1; w <= n; w += by) out.push([from + (w - 1) * 7, `Week ${w}`]); return out; }
  if (span <= 40) { for (let d = to - (span < 10 ? 1 : 3); d >= from; d -= span < 10 ? 2 : span < 20 ? 4 : 7) out.unshift([d, say(d)]); return out; }
  const firsts = []; for (let d = from; d <= to; d++) if (keyOf(d).endsWith('-01')) firsts.push(d);
  const by = Math.ceil(firsts.length / 5);
  return firsts.filter((_, i) => i % by === 0).map((d) => { const k = keyOf(d); return [d, MON[+k.slice(5, 7) - 1] + (span > 400 ? ` ’${k.slice(2, 4)}` : '')]; });
}
