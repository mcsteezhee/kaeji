// The pages inside Training: which one is open, going to one and back, and the pieces they share.
// ui.tr is the way here, the open page last: [{ p: 'home' }, { p: 'routine', id }, …]. The first is one of the three tabs.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { SIDES, allOut, amount, exerciseOf, isSplit, outList, runs, saidPer, setsAll, showWeight, sideOf, ticked, unitIn } from '../../lib/training.js';
import { render } from '../../app/render.js';
import { esc, ui } from '../../app/state.js';
import { gU } from '../../app/units.js';

export const page = () => (ui.tr ||= [{ p: 'home' }]).at(-1);
export const atRoot = () => (ui.tr || []).length < 2;
const show = (y = 0) => { render(); window.scrollTo(0, y); };
export function go(p) { page().y = window.scrollY; ui.tr.push(p); show(); }
export function goTab(p, more) { ui.tab = 'training'; ui.tr = [{ p, ...more }]; tidy(); show(); }
// The tabs of the running workout: they take each other's place, so Back leaves the workout as before. The sets are where they were left.
export const inSession = () => !!state.live && (page().p === 'log' || !!page().live);
export function sessionTab(p) {
  const { home, y } = page(), at = page().p === 'log' ? window.scrollY : y;
  ui.tr[ui.tr.length - 1] = p === 'log' ? { p, home } : { p, home, y: at, live: true, routine: state.live.routine };
  show(p === 'log' ? at : 0);
}
// A routine that got no name and no exercises was never really made.
const made = (r) => r.name.trim() || r.exs.length;
function tidy() {
  const n = state.routines.length;
  state.routines = state.routines.filter(made);
  if (state.routines.length !== n) save();
}
// Is a workout from an earlier day half filled in? It waits in the logbook.
export const begun = () => !!state.ui.past?.exs.some((e) => e.sets.some(ticked));
// A form that was changed asks first.
export const mayGoBack = () => !['edit', 'cycle'].includes(page().p) || !page().changed || confirm(`Leave without saving this ${page().p === 'cycle' ? 'training cycle' : 'exercise'}?`);
// Back one page, and from the first to Home. False when the page would rather stay. asked: it was asked already.
export function goBack(asked) {
  if (asked !== true && !mayGoBack()) return false;
  if (page().step) { Object.assign(page(), { step: null, wrong: null }); Object.assign(state.ui.exAsk, { sent: null }); save(); show(); return true; } // back to the words of a new exercise
  if (atRoot()) { ui.tab = 'home'; ui.tr = null; show(); return true; }
  const left = ui.tr.pop();
  if (left.p === 'routine') tidy();
  if (left.p === 'past' && !begun()) { delete state.ui.past; save(); } // nothing was filled in
  if (left.home) { ui.tab = 'home'; ui.tr = null; show(); return true; } // it was opened from Home
  show(page().y);
  return true;
}

// Calls draw as if Back was tapped, with how far that page was scrolled, and changes nothing: to show it under a swipe (app/swipe-back.js).
export function peekBack(draw) {
  const { tab, tr } = ui, { routines } = state, left = page(), before = tr.at(-2);
  try {
    if (left.step) { ui.tr = [...tr.slice(0, -1), { ...left, step: null, wrong: null }]; draw(0); return; }
    if (left.p === 'routine') state.routines = routines.filter(made);
    if (left.home) { ui.tab = 'home'; ui.tr = null; draw(0); return; }
    ui.tr = tr.slice(0, -1); draw(before.y || 0);
  } finally { Object.assign(ui, { tab, tr }); state.routines = routines; }
}

// The saved workout that is open, or the one being filled in (past.js), for the page itself and the pad.
export const pastWorkout = () => (page().p === 'past' ? state.ui.past : (state.workouts[page().date] || []).find((w) => w.id === page().id));

/* ---------- shared pieces ---------- */
export const day = (d) => C.fmtDate(d, { wd: true }).replace(',', ''); // Mon 5 Jan
export const shortDay = (d) => C.fmtDate(d, { year: d.slice(0, 4) !== C.todayKey().slice(0, 4) && C.daysBetween(d, C.todayKey()) > 180 });
export const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// In the gym's unit, or in the one an exercise was done in: 'kg', 'lb' or 'none'.
export const kgText = (w, u = gU()) => showWeight(w, u);
export const inUnit = (w, u) => +showWeight(w, u);
export const unitName = (u) => (u === 'none' ? 'no unit' : u);
export const after = (u) => (u === 'none' ? '' : ` ${u}`); // behind a number
export const own = (u) => (u === gU() ? '' : after(u)); // only where it isn't the gym's
export const liveUnit = (a) => unitIn(state, null, state.live.exs[a]);
export const whole = (n) => Math.round(n).toLocaleString('en');
// "90 × 8", "12 reps" without weight, "45 s" for a hold.
// say: the unit to put behind the weight.
export const setText = (s, u, say = '') => { const n = amount(s); return +s.w ? `${kgText(s.w, u)}${say} × ${n}${s.t != null ? ' s' : ''}` : s.t != null ? `${n} s` : count(n, 'rep'); };
// Some sets on one line: ["80 × 8, 8, 7"], or ["60 × 10", "70 × 8"] when the weight changes. Without weight: ["12, 10 reps"], ["45, 40 s"].
export const runTexts = (sets, u, say = '') => runs(sets).map((l) => {
  const [s] = l, n = l.map(amount).join(', ');
  return +s.w ? `${kgText(s.w, u)}${say} × ${n}${s.t != null ? ' s' : ''}` : s.t != null ? `${n} s` : `${n} ${l.length === 1 && amount(s) === 1 ? 'rep' : 'reps'}`;
});
// With left and right apart: ["Left 10, 9", "Right 9, 9"], with the weights where they aren't all the same. Else nothing.
export function sideLines(sets, u) {
  if (!sets.some(isSplit)) return [];
  const one = new Set(sets.flatMap((s) => (isSplit(s) ? [s.L, s.R].filter(Boolean) : [s])).map((s) => +s.w || 0)).size < 2;
  return Object.entries(SIDES).map(([k, name]) => [name, sets.map((s) => sideOf(s, k)).filter(Boolean)]).filter(([, l]) => l.length).map(([name, l]) => `${name} ${l.map((s) => (one ? amount(s) : setText(s, u))).join(', ')}`);
}
export const amountOf = (e) => (e.count === 't' ? 't' : 'r'); // where a set of this exercise keeps its number
export const unitOf = (e, u) => (u === 'none' ? 'Weight' : u) + { side: ' a side', hand: ' each', total: '' }[saidPer(e)];
export const eachOf = (e) => ({ side: ', each side', hand: ', each hand', total: '' }[saidPer(e)]);
// What the routine asked for, under an exercise that was swapped in.
export const insteadOf = (e) => (e.instead ? `<span class="tr-s tr-inst">Instead of ${esc(exerciseOf(e.instead.ex, state, e.instead.name).name)}</span>` : '');
// A gym or a machine, which opens the list to choose another. more: its data attributes.
export const placeBtn = (act, name, say, more = '') => `<button class="tr-place" data-act="${act}" ${more} aria-label="${say}: ${name}. Change it"><span>${name}</span>${I.chevD}</button>`;
export const nameIn = (list, id) => esc(list.find((x) => x.id === id)?.name || '');
export const bestTag = '<span class="tr-best"><i></i>New best</span>';
// After a break: the best since a day, or nothing without one.
export const sinceTag = (date) => (date ? `<span class="tr-best"><i></i>Best since ${shortDay(date)}</span>` : '');
// A question with Yes and No beside it. act gets data-v: 1, or nothing for No.
export const yesNo = (text, act, on) => `<div class="tr-yn"><span>${text}</span><div class="seg sm" role="group" aria-label="${text}">${[['Yes', true], ['No', false]].map(([t, v]) => `<button class="chip ${!!on === v ? 'on' : ''}" data-act="${act}" data-v="${v ? 1 : ''}" aria-pressed="${!!on === v}">${t}</button>`).join('')}</div></div>`;
// What is excluded: "No", "2 exercises" or "Whole workout". A tap opens the list (openOut in sheets.js).
export const OUT = 'Exclude from charts and bests';
export function outRow(w) {
  const n = outList(w).filter((e) => e.out).length, say = allOut(w) ? 'Whole workout' : n ? count(n, 'exercise') : 'No';
  return `<button class="tr-xo" data-act="trOut" aria-label="${OUT}: ${say}. Change it"><span>${OUT}</span><b>${say}</b>${I.chevD}</button>`;
}
export const outTag = '<span class="tr-s tr-out">Excluded</span>';
export const progress = (live) => `${live.exs.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)} of ${count(setsAll(live), 'set')}`;

export const head = (title, { sub = '', right = '', cls = '', back = 'Back', edgeMore = '' } = {}) => `<header class="tr-h ${cls}"><button class="tr-back" data-act="trBack" aria-label="${back}">${I.back}</button>
  <div class="tr-ht"><h1>${title}</h1>${sub ? `<span class="tr-s">${sub}</span>` : ''}</div>${right}${edgeMore}</header>`;
export const tabs = (list, label) => `<nav class="tr-tabs" aria-label="${label}">${list.map(([p, l]) => `<button data-act="trTab" data-p="${p}" ${page().p === p ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
// Training's first three pages are under the header they share with Today and Food (render.js), so their own tabs are small.
export const rootHead = (right = '') => `<header class="tr-root"><h1 class="sr-only">Training</h1>${tabs([['home', 'Workouts'], ['book', 'Logbook'], ['muscles', 'Muscles']], 'Training')}${right}</header>`;
export const chips = (list, act, on, cls = '') => `<div class="tr-chips ${cls}">${list.map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${v === on}">${l}</button>`).join('')}</div>`;
export const sheetTop = (title, sub = '', right = '') => `<div class="tr-sh"><div><h2>${title}</h2>${sub ? `<span class="tr-s">${sub}</span>` : ''}</div>${right}<button class="tr-x" data-act="closeSheet" aria-label="Close">${I.x}</button></div>`;
