// The logbook: one routine's sessions side by side, and one saved workout to change or delete.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { amount, comparable, exerciseOf, sessionsOf, topSet, unitIn, withSteps } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { gU } from '../../app/units.js';
import { after, chips, count, day, head, insteadOf, inUnit, kgText, own, page, pastWorkout, sheetTop, shortDay, unitName } from './pages.js';
import { sumUp } from './finish.js';
import { NUMBER, tabHead, tabRest } from './workout.js';

export const WIDE = 4; // sessions beside each other
// Every routine with a workout: [id, name]. A deleted one goes by the name it had.
function kept() {
  const names = new Map();
  for (const d of Object.keys(state.workouts).sort()) for (const w of state.workouts[d]) names.set(w.routine, w.name);
  const now = state.routines.filter((r) => names.has(r.id)).map((r) => [r.id, r.name.trim() || 'Untitled']);
  return [...now, ...[...names].filter(([id]) => !state.routines.some((r) => r.id === id))];
}
// One routine's workouts, newest first.
const timesOf = (id) => Object.keys(state.workouts).sort().reverse().flatMap((date) => state.workouts[date].filter((w) => w.routine === id).map((w) => ({ date, w })).reverse());
const signed = (d, unit) => `${d > 0 ? '+' : '−'}${Math.abs(d)}${unit}`;

// u: the unit to say it in.
function change(a, b, u) {
  if (!a || !b || (a.t == null) !== (b.t == null)) return '';
  const dw = +(inUnit(a.w, u) - inUnit(b.w, u)).toFixed(2), dn = amount(a) - amount(b), d = dw || dn;
  return `<span class="tr-s ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${dw ? signed(dw, after(u)) : !dn ? 'Steady' : a.t != null ? signed(dn, ' s') : `${dn > 0 ? '+' : '−'}${count(Math.abs(dn), 'rep')}`}</span>`;
}
// Beside a weight: better or worse than the time before, and the best so far.
const MARK = { best: ['Best so far', 'M6 10V2M2.5 5.5 6 2l3.5 3.5'], up: ['Up', 'M6 10V2M2.5 5.5 6 2l3.5 3.5'], down: ['Down', 'M6 2v8M2.5 6.5 6 10l3.5-3.5'] };
const arrow = (k, label) => `<i class="tr-mark ${k}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><svg viewBox="0 0 12 12"><path d="${MARK[k][1]}"/></svg></i>`;
function mark({ top, step }) {
  const k = top ? 'best' : step > 0 ? 'up' : step < 0 ? 'down' : null;
  return k ? arrow(k, MARK[k][0]) : '';
}
// What the arrows mean, under the table.
const markKey = () => `<p class="tr-s tr-key">${[['best', 'Best so far'], ['up', 'Up'], ['down', 'Down']].map(([k, text]) => `<span>${arrow(k)}${text}</span>`).join('')}</p>`;
const best = ({ sets, unit }, say = '') => { const s = topSet(sets); return +s.w ? `${kgText(s.w, unit)}${say && `<small>${say}</small>`}` : s.t != null ? `${s.t} s` : amount(s); };
const reps = (sets) => `<span class="tr-s">${sets.map(amount).join(' ')}</span>`;
const has = (w, ex) => w.exs.some((e) => e.ex === ex);
const standIns = (w, ex) => w.exs.filter((e) => e.instead?.ex === ex);

// A day another exercise was done in its place. A tap shows which one, and its name opens how that one went over time.
function swapped({ w }, ex, i) {
  const k = `${w.id} ${ex}`, on = page().open === k;
  return `<td class="tr-sw ${i > 1 ? 'end' : ''}"><button class="tr-swd" data-act="trSwapped" data-k="${esc(k)}" aria-expanded="${on}"><b>–</b><span>Swapped${I.chevD}</span></button>${on ? `<div class="tr-pop">${standIns(w, ex).map((e) => {
    const n = esc(exerciseOf(e.ex, state, e.name).name);
    return `<button data-act="trLift" data-id="${esc(e.ex)}" data-name="${n}"><span>${n}</span>${I.chev}</button><b>${best({ sets: e.sets, unit: unitIn(state, w, e) }, own(unitIn(state, w, e)))}</b>${reps(e.sets)}`;
  }).join('')}</div>` : ''}</td>`;
}
// One exercise: its name over the row of what was done each time. cols: the days shown, oldest first. all: every one, newest first.
function row(ex, name, cols, all, routine) {
  const x = exerciseOf(ex, state, name), past = withSteps(sessionsOf(state, ex)), at = cols.map((c) => past.find((s) => s.id === c.w.id)), did = at.filter(Boolean);
  const planned = !routine || routine.exs.some((e) => e.ex === ex), times = all.filter((c) => has(c.w, ex)).length;
  const first = all.findLastIndex((c) => c.w.exs.some((e) => e.ex === ex && !e.instead)); // before that it wasn't part of this day, nor when it only stood in for another
  const stood = cols.flatMap((c) => c.w.exs).find((e) => e.ex === ex && e.instead), why = planned ? '' : stood ? insteadOf(stood) : times === 1 ? '<span class="tr-s tr-inst">Added that day</span>' : '';
  // Done in one other unit all along, the name says so. Else the days that differ do.
  const units = [...new Set(did.filter((s) => s.sets.some((y) => +y.w)).map((s) => s.unit))], one = units.length === 1 ? units[0] : null, tag = one && one !== gU() ? `<small>${unitName(one)}</small>` : '';
  const a = did.at(-1), b = did[0], moved = did.length > 1 && comparable(a, b) ? change(topSet(a.sets), topSet(b.sets), one || (a.unit === 'none' ? 'none' : gU())) : '';
  const cell = (s, c, i) => {
    if (s) return `<td><b>${best(s, one ? '' : own(s.unit))}${mark(s)}</b>${reps(s.sets)}${!one && s.unit === 'none' && +topSet(s.sets).w ? '<span class="tr-s">no unit</span>' : ''}</td>`;
    if (standIns(c.w, ex).length) return swapped(c, ex, i);
    return planned ? `<td><b>–</b>${all.indexOf(c) < first ? '<span class="tr-s">skipped</span>' : ''}</td>` : '<td></td>'; // not in the routine: it wasn't due
  };
  return `<tbody><tr><th colspan="${WIDE}" scope="rowgroup"><div><button data-act="trLift" data-id="${esc(ex)}" data-name="${esc(x.name)}">${esc(x.name)}${tag}</button>${moved}</div>${why}</th></tr>
    <tr>${at.map((s, i) => cell(s, cols[i], i)).join('')}${'<td></td>'.repeat(WIDE - cols.length)}</tr></tbody>`;
}
// The exercises to show, in the order of the latest day. One that only stood in for another is behind that one's Swapped.
function rowsOf(cols, routine) {
  const names = new Map(cols.flatMap((c) => c.w.exs.flatMap((e) => [...(e.instead ? [[e.instead.ex, e.instead.name]] : []), [e.ex, e.name]])));
  const order = [...new Set([...cols].reverse().flatMap((c) => c.w.exs.flatMap((e) => (e.instead ? [e.instead.ex, e.ex] : [e.ex]))))];
  const behind = (ex) => !routine?.exs.some((e) => e.ex === ex) && cols.every(({ w }) => w.exs.every((e) => e.ex !== ex || (e.instead && !has(w, e.instead.ex))));
  return order.filter((ex) => !behind(ex)).map((ex) => [ex, names.get(ex)]);
}

export function bookPage() {
  const list = kept(), p = page(), id = list.some(([x]) => x === p.routine) ? p.routine : list[0]?.[0];
  if (!list.length) return `${tabHead()}<div class="tr-b"><p class="tr-missed">No workouts yet. Once you have saved one, it shows here beside the ones before it.</p></div>${tabRest()}`;
  const all = timesOf(id), last = Math.max(0, all.length - WIDE), from = Math.min(p.from || 0, last), cols = all.slice(from, from + WIDE).reverse(); // the latest on the right
  const routine = state.routines.find((r) => r.id === id), range = cols.length > 1 ? `${shortDay(cols[0].date)} to ${shortDay(cols.at(-1).date)}` : shortDay(cols[0].date);
  return `${tabHead(`<button class="tr-link" data-act="trExport">${I.download}Save a copy</button>`)}<div class="tr-b">
    ${chips(list.map(([v, n]) => [esc(v), esc(n)]), 'trBook', esc(id), 'tr-side tr-edgy')}
    <div class="tr-range"><span class="tr-s">${range}</span><button class="tr-ib" data-act="trOlder" data-n="${from + WIDE}" aria-label="Earlier workouts" ${from >= last ? 'disabled' : ''}>${I.chevL}</button><button class="tr-ib" data-act="trOlder" data-n="${Math.max(0, from - WIDE)}" aria-label="Later workouts" ${from ? '' : 'disabled'}>${I.chev}</button></div>
    <table class="tr-book"><caption class="tr-hide">Heaviest weight, in ${gU()} unless it says otherwise, and the reps of each set</caption>
    <thead><tr>${cols.map((c) => `<th scope="col"><button data-act="trPast" data-date="${c.date}" data-id="${esc(c.w.id)}" aria-label="Open the workout of ${shortDay(c.date)}">${shortDay(c.date)}</button></th>`).join('')}${'<td></td>'.repeat(WIDE - cols.length)}</tr></thead>
    ${rowsOf(cols, routine).map(([ex, name]) => row(ex, name, cols, all, routine)).join('')}</table>
    ${markKey()}
    <p class="tr-s tr-hint">The heaviest weight, in ${gU()} unless it says otherwise, then the reps of each set. Tap a date to open that workout, or a name to see how it went over time.</p></div>${tabRest()}`;
}

export function openExport() {
  ui.sheet = 'trExport';
  const line = (act, name, text) => `<button class="tr-row" data-act="${act}"><span class="tr-n"><b>${name}</b><span class="tr-s">${text}</span></span>${I.chev}</button>`;
  openSheet(`${sheetTop('Save a copy', 'Every set saves on this phone as you tick it. Keep a copy somewhere else too.')}${line('trCsv', 'Spreadsheet', 'One row per set. Opens in Google Sheets or Excel.')}${line('trBackup', 'Full kaeji backup', 'Training, food and weight together, to restore on a new phone.')}`, 'tr-sheet');
}

export function sessionPage() {
  const w = pastWorkout();
  return `${head(day(page().date), { sub: esc(w.name), right: '<span class="tr-s">Saves as you go</span>' })}<div class="tr-b">${sumUp(w)}
    ${w.exs.map((e, a) => {
    const n = esc(exerciseOf(e.ex, state, e.name).name), k = e.sets[0].t != null ? 't' : 'r', noted = e.note || page().note === a, u = unitIn(state, w, e);
    return `<section class="tr-past"><div class="tr-sec-h"><h2>${n}</h2><button class="tr-ib tr-rm" data-act="trPastEx" data-a="${a}" aria-label="Remove ${n}">${I.x}</button></div>${insteadOf(e)}
      <div class="tr-set tr-cols" aria-hidden="true"><span>Set</span><span>${u === 'none' ? 'Weight' : u}</span><span>${NUMBER[k]}</span><span></span></div>
      ${e.sets.map((s, b) => `<div class="tr-set mine"><span>${b + 1}</span><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" data-f="w" aria-label="Weight, ${n}, set ${b + 1}">${kgText(s.w, u)}</button><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" data-f="n" aria-label="${NUMBER[k]}, ${n}, set ${b + 1}">${amount(s)}</button><button class="tr-ib" data-act="trPastSet" data-a="${a}" data-b="${b}" aria-label="Remove set ${b + 1} of ${n}">${I.minus}</button></div>`).join('')}
      <div class="tr-acts"><button class="tr-link" data-act="trPastAdd" data-a="${a}">${I.plus}Add set</button>${noted ? '' : `<button class="tr-link" data-act="trPastNote" data-a="${a}" aria-label="Add a note for ${n}">${I.pen}Add note</button>`}</div>
      ${noted ? `<textarea class="tr-in" data-past-note="${a}" rows="1" aria-label="Note for ${n}" placeholder="How it felt, what to watch for">${esc(e.note)}</textarea>` : ''}</section>`;
  }).join('')}
    <label class="tr-lab" for="trPastHow">How did it go?</label><textarea id="trPastHow" class="tr-in" data-past-note="all" rows="1" placeholder="Nothing written">${esc(w.note)}</textarea>
    <button class="tr-del" data-act="trDelPast">Delete workout</button></div>`;
}
