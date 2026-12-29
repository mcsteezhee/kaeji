// The logbook: one routine's sessions side by side, and one saved workout to change or delete.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { amount, exerciseOf, sessionsOf, topSet, withBests } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { mU, toMass } from '../../app/units.js';
import { bestTag, chips, count, day, head, insteadOf, kgText, page, pastWorkout, rootHead, sheetTop, shortDay } from './pages.js';
import { sumUp } from './finish.js';
import { NUMBER } from './workout.js';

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
const signed = (d, unit) => `${d > 0 ? '+' : '−'}${Math.abs(d)} ${unit}`;

function change(a, b) {
  if (!a || !b || (a.t == null) !== (b.t == null)) return '';
  const dw = +(toMass(+a.w || 0) - toMass(+b.w || 0)).toFixed(2), dn = amount(a) - amount(b), d = dw || dn;
  return `<span class="tr-s ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${dw ? signed(dw, mU()) : !dn ? 'Steady' : a.t != null ? signed(dn, 's') : `${dn > 0 ? '+' : '−'}${count(Math.abs(dn), 'rep')}`}</span>`;
}
// One exercise: its name over the row of what was done each time.
function row(ex, name, cols, all) {
  const x = exerciseOf(ex, state, name), past = withBests(sessionsOf(state, ex)), at = cols.map((c) => past.find((s) => s.id === c.w.id)), did = at.filter(Boolean);
  const first = all.findLastIndex((c) => c.w.exs.some((e) => e.ex === ex && !e.instead)); // before that it wasn't part of this day, nor when it only stood in for another
  const cell = (s, c) => {
    if (!s) return `<td><b>–</b>${c.w.exs.some((e) => e.instead?.ex === ex) ? '<span class="tr-s">swapped</span>' : all.indexOf(c) < first ? '<span class="tr-s">skipped</span>' : ''}</td>`;
    const top = topSet(s.sets);
    return `<td><b>${+top.w ? kgText(top.w) : top.t != null ? `${top.t} s` : amount(top)}</b><span class="tr-s">${s.sets.map(amount).join(' ')}</span>${s.best ? bestTag : ''}</td>`;
  };
  return `<tbody><tr><th colspan="${WIDE}" scope="rowgroup"><div><button data-act="trLift" data-id="${esc(ex)}" data-name="${esc(x.name)}">${esc(x.name)}</button>${did.length > 1 ? change(topSet(did[0].sets), topSet(did.at(-1).sets)) : ''}</div></th></tr>
    <tr>${at.map((s, i) => cell(s, cols[i])).join('')}${'<td></td>'.repeat(WIDE - cols.length)}</tr></tbody>`;
}

export function bookPage() {
  const list = kept(), p = page(), id = list.some(([x]) => x === p.routine) ? p.routine : list[0]?.[0];
  if (!list.length) return `${rootHead()}<div class="tr-b"><p class="tr-missed">No workouts yet. Once you have saved one, it shows here beside the ones before it.</p></div>`;
  const all = timesOf(id), last = Math.max(0, all.length - WIDE), from = Math.min(p.from || 0, last), cols = all.slice(from, from + WIDE);
  const names = new Map(cols.flatMap((c) => c.w.exs.map((e) => [e.ex, e.name])).reverse()), order = [...new Set(cols.flatMap((c) => c.w.exs.map((e) => e.ex)))];
  const range = cols.length > 1 ? `${shortDay(cols.at(-1).date)} to ${shortDay(cols[0].date)}` : shortDay(cols[0].date);
  return `${rootHead(`<button class="tr-link" data-act="trExport">${I.download}Save a copy</button>`)}<div class="tr-b">
    ${chips(list.map(([v, n]) => [esc(v), esc(n)]), 'trBook', esc(id), 'tr-side tr-edgy')}
    <div class="tr-range"><span class="tr-s">${range}</span><button class="tr-ib" data-act="trOlder" data-n="${from + WIDE}" aria-label="Earlier workouts" ${from >= last ? 'disabled' : ''}>${I.chevL}</button><button class="tr-ib" data-act="trOlder" data-n="${Math.max(0, from - WIDE)}" aria-label="Later workouts" ${from ? '' : 'disabled'}>${I.chev}</button></div>
    <table class="tr-book"><caption class="tr-hide">Heaviest weight in ${mU()}, and the reps of each set</caption>
    <thead><tr>${cols.map((c) => `<th scope="col"><button data-act="trPast" data-date="${c.date}" data-id="${esc(c.w.id)}" aria-label="Open the workout of ${shortDay(c.date)}">${shortDay(c.date)}</button></th>`).join('')}${'<td></td>'.repeat(WIDE - cols.length)}</tr></thead>
    ${order.map((ex) => row(ex, names.get(ex), cols, all)).join('')}</table>
    <p class="tr-s tr-hint">The heaviest weight in ${mU()}, then the reps of each set. Tap a date to open that workout, or a name to see how it went over time.</p></div>`;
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
    const n = esc(exerciseOf(e.ex, state, e.name).name), k = e.sets[0].t != null ? 't' : 'r', noted = e.note || page().note === a;
    return `<section class="tr-past"><div class="tr-sec-h"><h2>${n}</h2><button class="tr-ib tr-rm" data-act="trPastEx" data-a="${a}" aria-label="Remove ${n}">${I.x}</button></div>${insteadOf(e)}
      <div class="tr-set tr-cols" aria-hidden="true"><span>Set</span><span>${mU()}</span><span>${NUMBER[k]}</span><span></span></div>
      ${e.sets.map((s, b) => `<div class="tr-set mine"><span>${b + 1}</span><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" data-f="w" aria-label="Weight, ${n}, set ${b + 1}">${kgText(s.w)}</button><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" data-f="n" aria-label="${NUMBER[k]}, ${n}, set ${b + 1}">${amount(s)}</button><button class="tr-ib" data-act="trPastSet" data-a="${a}" data-b="${b}" aria-label="Remove set ${b + 1} of ${n}">${I.minus}</button></div>`).join('')}
      <div class="tr-acts"><button class="tr-link" data-act="trPastAdd" data-a="${a}">${I.plus}Add set</button>${noted ? '' : `<button class="tr-link" data-act="trPastNote" data-a="${a}" aria-label="Add a note for ${n}">${I.pen}Add note</button>`}</div>
      ${noted ? `<textarea class="tr-in" data-past-note="${a}" rows="1" aria-label="Note for ${n}" placeholder="How it felt, what to watch for">${esc(e.note)}</textarea>` : ''}</section>`;
  }).join('')}
    <label class="tr-lab" for="trPastHow">How did it go?</label><textarea id="trPastHow" class="tr-in" data-past-note="all" rows="1" placeholder="Nothing written">${esc(w.note)}</textarea>
    <button class="tr-del" data-act="trDelPast">Delete workout</button></div>`;
}
