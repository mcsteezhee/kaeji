// What can be on the charts: measurements and lifts, each as an item that knows its line, its unit and how its numbers are written.
// { key, body, name, kind ('' | 'level' | 'reps' | 'secs'), unit, all (each reading), line (on its own), calm(from, to) (among others), least (the smallest height of its scale), put(v) }
import { state } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import * as T from '../../lib/trends.js';
import { M, metricKeys } from '../../app/metrics.js';
import { showWeight } from '../../lib/training.js';
import { fromUnit, toUnit } from '../../lib/units.js';
import { D } from '../../app/state.js';
import { conv, gU, mU, nk, rawW, toMass, unitOf } from '../../app/units.js';

const NAMES = { bf: 'Body fat', w: 'Weight' }, ROWS = ['w', 'bf', 'fm', 'lbm', 'waist', 'neck', 'hip'];
const minus = (s) => s.replace('-', '−');
export function bodyItems() {
  return ROWS.filter((k) => metricKeys().includes(k)).map((k) => {
    const days = D.days.filter((d) => C.isNum(d[k])), comp = ['bf', 'fm', 'lbm'].includes(k);
    const all = days.map((d) => ({ d: T.dayNo(d.date), v: conv(k, d[k]), ...(comp && { s: d.src }) }));
    const line = k === 'w' ? days.map((d) => ({ d: T.dayNo(d.date), v: toMass(d.trend), n: 7 })) : T.weekAverage(all);
    return { key: k, body: true, name: NAMES[k] || M[k].label, kind: '', unit: unitOf(k), all, line: T.marked(line), calm: (from, to) => T.marked(T.weekly(T.within(line, from, to))), least: k === 'w' ? 1 : 2, put: (v) => nk(k, v) };
  });
}
const LEAST = { level: 3, reps: 4, secs: 20, kg: 1 };
// by and joined: see liftsOf.
export function liftItems(by = state.ui.trends?.by || 'max', joined = state.ui.trends?.joined) {
  return T.liftsOf(state, C.todayKey(), joined, by).map((l) => {
    const kind = l.kind === 'kg' ? '' : l.kind, line = T.marked(l.pts), go = kind ? null : by;
    return { key: l.key, by: go, id: l.id, body: false, name: l.place ? `${l.name}, ${l.place}` : l.name, title: l.name, net: l.net, place: l.place, gyms: l.gyms, kind, unit: { '': l.unit, level: '', reps: 'reps', secs: 's' }[kind], per: l.per, all: l.pts, line, calm: (from, to) => T.within(kind || by === 'top' ? line : T.lastThree(line), from, to), least: LEAST[l.kind],
      put: (v) => (kind === 'level' ? String(+v.toFixed(1)) : v.toFixed(kind || by === 'all' ? 0 : 1)) };
  });
}

// What is switched on, kept in state.ui.trends: { body: [[key, colour]], lifts: […], rows, kg, solo, joined, by }. by: what lifts go by, see liftsOf. Something is always on. rows: a row
// each, kg: over each other in kg or lb, not as a change in %. solo: the exercise whose name was tapped. joined: exercises that are one line in every gym.
export function setup() {
  const u = state.ui, body = bodyItems(), lifts = liftItems(), has = (list, key) => list.some((x) => x.key === key), weighs = body.some((x) => x.all.length);
  const t = (u.trends ||= { body: [], lifts: [] });
  t.body = (t.body || []).filter((x) => weighs && has(body, x[0])); t.lifts = (t.lifts || []).filter((x) => has(lifts, x[0])); t.joined ||= [];
  t.body = T.coloured(t.body, 'w'); t.lifts = T.coloured(t.lifts); // there were only four colours before 1.89.1
  if (typeof t.rows === 'object') t.rows = !!(t.rows?.body || t.rows?.lifts); // one for each chart, in 1.87.0
  const first = fallback(weighs, body, lifts); if (!first) return { first };
  if (!t.body.length && !t.lifts.length && first) t[first.body ? 'body' : 'lifts'] = T.turnOn([], first.key, first.body && 'w');
  return { body: weighs ? body : [], lifts, on: t, first };
}
// What shows when the last one is switched off: the weight, or the lift that is done most by someone who doesn't weigh in.
const fallback = (weighs, body, lifts) => (weighs && body.find((x) => x.all.length)) || lifts[0] || null;

/* ---------- numbers in words ---------- */
// A change is always worked out from the numbers as they are shown, so 77.3 to 74.5 never reads as 2.9.
export const change = (x, a, b) => +x.put(b) - +x.put(a);
const places = (x) => (x.put(0).split('.')[1] || '').length;
export const signed = (v, dp) => { const s = Math.abs(v).toFixed(dp); return +s === 0 ? s : (v < 0 ? '−' : '+') + s; };
export const diff = (x, a, b) => signed(change(x, a, b), x.kind === 'level' && change(x, a, b) % 1 ? 1 : places(x));
export const diffUnit = (x) => (x.kind === 'level' ? (v) => (Math.abs(v) === 1 ? ' level' : ' levels') : () => (x.unit === '%' ? ' pts' : x.unit ? ` ${x.unit}` : ''));
export const diffText = (x, a, b) => diff(x, a, b) + diffUnit(x)(change(x, a, b));
export const pctText = (x, a, b) => `${signed((+x.put(b) / +x.put(a) - 1) * 100, 1)}%`;
export const withUnit = (x, v) => (x.kind === 'level' ? `level ${x.put(v)}` : x.put(v) + (x.unit === '%' ? '%' : x.unit ? ` ${x.unit}` : ''));
export const fromTo = (x, a, b) => `${x.kind === 'level' ? 'level ' : ''}${x.put(a)} to ${x.kind === 'level' ? x.put(b) : withUnit(x, b)}`;
export const axisText = (v, dp, sign) => (sign && v > 0 ? '+' : '') + minus(v.toFixed(dp));

/* ---------- one reading ---------- */
// What was weighed, measured or lifted at a point, as it was typed: { big, unit, was }. was: the same in the unit that is used now, where that is another one.
export function reading(x, p) {
  if (x.body) { const q = x.all.find((y) => y.d === p.d) || p; return { big: x.key === 'w' ? rawW(fromUnit(mU(), q.v)) : x.put(q.v), unit: x.unit === '%' ? '%' : x.unit, was: '' }; }
  if (x.kind === 'reps' || x.kind === 'secs') return { big: x.put(p.v), unit: x.unit, was: '' };
  if (x.by === 'all') return { big: Math.round(p.v).toLocaleString('en'), unit: x.unit, was: '' };
  const { w, n, unit } = p.set; if (x.kind === 'level') return { big: String(w), unit: `level × ${n}`, was: '' };
  return { big: showWeight(w, unit), unit: `${unit} × ${n}`, was: unit === gU() ? '' : `${(+toUnit(gU(), w)).toFixed(1)} ${gU()}` };
}
export const readingText = (x, p) => { const r = reading(x, p); return x.kind === 'level' ? `level ${r.big} × ${p.set.n}` : `${r.big}${r.unit === '%' ? '' : ' '}${r.unit}`; };
// How far a line went, as it says beside it: in % of where it began, but in points for what is a % itself, and in levels, reps or seconds.
export const moved = (x, a, b) => (x.kind || x.unit === '%' ? diffText : pctText)(x, a, b);
export const isMass = (x) => !x.kind && ['kg', 'lb'].includes(x.unit);
