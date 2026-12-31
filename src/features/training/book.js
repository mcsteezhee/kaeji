// The logbook: one routine's sessions side by side or every workout day by day, and one saved workout to change or delete.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { isIn, weekOf } from '../../lib/cycles.js';
import { SIDES, amount, comparable, exerciseOf, gymOf, isSplit, machinesOf, manyGyms, notedIn, placeOf, samePlace, sessionsOf, sideOf, topSession, topSet, unitIn } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { gU } from '../../app/units.js';
import { after, count, day, head, insteadOf, inUnit, kgText, nameIn, own, page, pastWorkout, placeBtn, setText, sheetTop, shortDay, sideLines, unitName } from './pages.js';
import { cycleAt, cycleSub } from './cycles.js';
import { sumUp } from './finish.js';
import { openSmall } from './sheets.js';
import { NUMBER, tabHead, tabRest } from './workout.js';

export const WIDE = 4; // sessions beside each other
const PAGE = 30; // workouts at a time, day by day
// Every workout in the training cycle that is shown, or all of them. Newest first.
const shown = (c) => Object.keys(state.workouts).sort().reverse().filter((d) => !c || isIn(c, d)).flatMap((date) => state.workouts[date].map((w) => ({ date, w })).reverse());
// Every routine with a workout in there: [id, name]. A deleted one goes by the name it had last.
function kept(all) {
  const names = new Map([...all].reverse().map(({ w }) => [w.routine, w.name]));
  const now = state.routines.filter((r) => names.has(r.id)).map((r) => [r.id, r.name.trim() || 'Untitled']);
  return [...now, ...[...names].filter(([id]) => !state.routines.some((r) => r.id === id))];
}
// "+5 kg since 9 Dec": the heaviest set of the latest of these against the first one's. With the same weight, its reps. u: the unit to say it in.
function gain(first, last, u) {
  if (!first || first === last || !comparable(first, last)) return '';
  const a = topSet(last.sets), b = topSet(first.sets); if ((a.t == null) !== (b.t == null)) return '';
  const dw = +(inUnit(a.w, u) - inUnit(b.w, u)).toFixed(2), dn = amount(a) - amount(b), d = dw || dn, n = Math.abs(d);
  return `<span class="tr-s tr-gain"><b class="${d > 0 ? 'up' : ''}">${!d ? 'Steady' : `${d > 0 ? '+' : '−'}${dw ? `${n}${after(u)}` : a.t != null ? `${n} s` : count(n, 'rep')}`}</b> since ${shortDay(first.date)}</span>`;
}
const dot = '<i class="tr-dot"></i>'; // something was written
const best = ({ sets, unit }, say = '') => { const s = topSet(sets); return +s.w ? `${kgText(s.w, unit)}${say && `<small>${say}</small>`}` : s.t != null ? `${s.t} s` : amount(s); };
// With left and right apart, a line for each.
const reps = (sets) => (sets.some(isSplit) ? Object.keys(SIDES).map((k) => [k, sets.map((s) => sideOf(s, k)).filter(Boolean)]).filter(([, l]) => l.length).map(([k, l]) => `<span class="tr-s">${k} ${l.map(amount).join(' ')}</span>`).join('') : `<span class="tr-s">${sets.map(amount).join(' ')}</span>`);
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
function row(ex, name, cols, all, routine, c) {
  const x = exerciseOf(ex, state, name), past = sessionsOf(state, ex).filter((s) => !c || isIn(c, s.date)), top = topSession(past), at = cols.map((d) => past.find((s) => s.id === d.w.id)), did = at.filter(Boolean);
  const planned = !routine || routine.exs.some((e) => e.ex === ex), times = all.filter((d) => has(d.w, ex)).length;
  const first = all.findLastIndex((d) => d.w.exs.some((e) => e.ex === ex && !e.instead)); // before that it wasn't part of this day, nor when it only stood in for another
  const stood = cols.flatMap((d) => d.w.exs).find((e) => e.ex === ex && e.instead), why = planned ? '' : stood ? insteadOf(stood) : times === 1 ? '<span class="tr-s tr-inst">Added that day</span>' : '';
  // Done in one other unit all along, the name says so. Else the days that differ do.
  const units = [...new Set(did.filter((s) => s.sets.some((y) => +y.w)).map((s) => s.unit))], one = units.length === 1 ? units[0] : null, tag = one && one !== gU() ? `<small>${unitName(one)}</small>` : '';
  const span = c ? past : did, z = span.at(-1), a = span.find((s) => samePlace(s, z)), same = span.every((s) => s.unit === z.unit); // in a cycle from its first time, also when that is on an earlier page
  const cell = (s, d, i) => {
    if (s) {
      const n = topSet(s.sets), say = [x.name, shortDay(s.date), +n.w ? `${kgText(n.w, s.unit)}${after(s.unit)}` : '', `${sideLines(s.sets, s.unit).join('. ') || s.sets.map(amount).join(', ')} ${n.t != null ? 'seconds' : 'reps'}`, s === top && 'your best here', s.note && 'has a note'].filter(Boolean).join(', ');
      return `<td><button class="tr-cell ${s === top ? 'tr-cbest' : ''}" data-act="trCell" data-date="${s.date}" data-id="${esc(s.id)}" data-ex="${esc(ex)}" aria-label="${esc(say)}"><b>${best(s, one ? '' : own(s.unit))}${s.note ? dot : ''}</b>${reps(s.sets)}${!one && s.unit === 'none' && +n.w ? '<span class="tr-s">no unit</span>' : ''}</button></td>`;
    }
    if (standIns(d.w, ex).length) return swapped(d, ex, i);
    return planned ? `<td><b>–</b>${all.indexOf(d) < first ? '<span class="tr-s">skipped</span>' : ''}</td>` : '<td></td>'; // not in the routine: it wasn't due
  };
  return `<tbody><tr><th colspan="${WIDE}" scope="rowgroup"><div><button data-act="trLift" data-id="${esc(ex)}" data-name="${esc(x.name)}">${esc(x.name)}${tag}</button>${gain(a, z, z?.unit === 'none' || same ? z?.unit : gU())}</div>${why}</th></tr>
    <tr>${at.map((s, i) => cell(s, cols[i], i)).join('')}${'<td></td>'.repeat(WIDE - cols.length)}</tr></tbody>`;
}
// The exercises to show, in the order of the latest day. One that only stood in for another is behind that one's Swapped.
function rowsOf(cols, routine) {
  const names = new Map(cols.flatMap((c) => c.w.exs.flatMap((e) => [...(e.instead ? [[e.instead.ex, e.instead.name]] : []), [e.ex, e.name]])));
  const order = [...new Set([...cols].reverse().flatMap((c) => c.w.exs.flatMap((e) => (e.instead ? [e.instead.ex, e.ex] : [e.ex]))))];
  const behind = (ex) => !routine?.exs.some((e) => e.ex === ex) && cols.every(({ w }) => w.exs.every((e) => e.ex !== ex || (e.instead && !has(w, e.instead.ex))));
  return order.filter((ex) => !behind(ex)).map((ex) => [ex, names.get(ex)]);
}

// One routine: up to four of its workouts beside each other, the latest on the right.
function sideBySide(all, c) {
  const list = kept(all), p = page(), id = list.some(([x]) => x === p.routine) ? p.routine : list[0][0], name = esc(list.find(([x]) => x === id)[1]);
  const its = all.filter(({ w }) => w.routine === id), last = Math.max(0, its.length - WIDE), from = Math.min(p.from || 0, last), cols = its.slice(from, from + WIDE).reverse();
  const routine = state.routines.find((r) => r.id === id);
  const pick = list.length < 2 ? `<b class="tr-which">${name}</b>` : `<label class="tr-which"><b>${name}</b>${I.chevD}<select data-tr-book aria-label="Routine">${list.map(([v, n]) => `<option value="${esc(v)}" ${v === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  return `<div class="tr-range">${pick}${last ? `<button class="tr-ib" data-act="trOlder" data-n="${from + WIDE}" aria-label="Earlier workouts" ${from >= last ? 'disabled' : ''}>${I.chevL}</button><button class="tr-ib" data-act="trOlder" data-n="${Math.max(0, from - WIDE)}" aria-label="Later workouts" ${from ? '' : 'disabled'}>${I.chev}</button>` : ''}</div>
    <table class="tr-book"><caption class="tr-hide">Heaviest weight, in ${gU()} unless it says otherwise, and the reps of each set</caption>
    <thead><tr>${cols.map(({ date, w }) => `<th scope="col"><button data-act="trPast" data-date="${date}" data-id="${esc(w.id)}" aria-label="Open the workout of ${shortDay(date)}${w.note ? ', has a note' : ''}">${shortDay(date)}${w.note ? dot : ''}</button></th>`).join('')}${'<td></td>'.repeat(WIDE - cols.length)}</tr></thead>
    ${rowsOf(cols, routine).map(([ex, n]) => row(ex, n, cols, its, routine, c)).join('')}</table>
    <p class="tr-s tr-hint">Weights are in ${gU()} unless it says otherwise. Bold is your best${c ? ' in this cycle' : ''}, and a dot means you wrote something. Tap a number, a date or a name to open it.</p>`;
}

// Every workout with what was written, under the week of the cycle or the month it was in.
function dayByDay(all, c) {
  const upto = page().upto || PAGE, groups = new Map(), year = C.todayKey().slice(0, 4);
  const month = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { month: 'long', ...(d.slice(0, 4) !== year && { year: 'numeric' }) });
  for (const x of all.slice(0, upto)) { const k = c ? `Week ${weekOf(c, x.date)}` : month(x.date); groups.set(k, [...(groups.get(k) || []), x]); }
  const wrote = (w) => [w.note && esc(w.note), ...w.exs.filter((e) => e.note).map((e) => `<i>${esc(exerciseOf(e.ex, state, e.name).name)}</i> ${esc(e.note)}`)].filter(Boolean).map((t) => `<span class="tr-wrote">${t}</span>`).join('');
  return `${[...groups].map(([k, list]) => `<section class="tr-days"><h2 class="tr-s">${k}</h2>${list.map(({ date, w }) => `<button data-act="trPast" data-date="${date}" data-id="${esc(w.id)}"><span class="tr-days-d">${C.DOW[C.dow(date)].slice(0, 3)} ${+date.slice(8)}</span><span class="tr-n"><b>${esc(w.name)}</b>${wrote(w)}</span></button>`).join('')}</section>`).join('')}
    ${all.length > upto ? `<button class="tr-link" data-act="trMoreDays" data-n="${upto + PAGE}">Show earlier workouts</button>` : ''}`;
}

export function bookPage() {
  const c = cycleAt(), all = shown(c), { view } = page();
  if (!Object.keys(state.workouts).length && !state.trainCycles.length) return `${tabHead()}<div class="tr-b"><p class="tr-missed">No workouts yet. Once you have saved one, it shows here beside the ones before it.</p></div>${tabRest()}`;
  const views = [['side', 'Side by side'], ['days', 'Day by day']].map(([v, n]) => `<button data-act="trView" data-v="${v}" aria-pressed="${v === (view || 'side')}">${n}</button>`).join('');
  return `${tabHead()}<div class="tr-b">
    ${state.trainCycles.length ? `<button class="tr-title" data-act="trCycles" aria-label="${c ? esc(c.name) : 'All workouts'}. Change training cycle"><h2>${c ? esc(c.name) : 'All workouts'}</h2>${I.chevD}</button><p class="tr-s tr-sub">${cycleSub(c)}</p>`
    : `<div class="tr-title"><h2>All workouts</h2></div><div class="tr-cy-new"><span class="tr-s">${cycleSub(c)}</span><button class="tr-link" data-act="trCycleNew">${I.plus}Training cycle</button></div>`}
    ${all.length ? `<div class="tr-chips tr-words">${views}</div>${view === 'days' ? dayByDay(all, c) : sideBySide(all, c)}
    <button class="tr-link tr-save" data-act="trExport">${I.download}Save a copy</button>` : '<p class="tr-missed">No workouts in these dates yet. The ones you do show up here by themselves.</p>'}</div>${tabRest()}`;
}

/* ---------- one number of the logbook ---------- */
const workoutOf = ({ date, id }) => (state.workouts[date] || []).find((w) => w.id === id);
const sideSet = (y, u) => Object.entries(SIDES).filter(([k]) => y[k]).map(([k, name]) => `<span class="tr-s">${name}</span><b class="tr-did-s">${setText(y[k], u)}</b>`).join('');
// What was done of one exercise that day, set by set, and what was written.
export function openCell(at) {
  const w = workoutOf(at), s = sessionsOf(state, at.ex).find((x) => x.date === at.date && x.id === at.id), x = exerciseOf(at.ex, state, s.name), data = `data-date="${at.date}" data-id="${esc(at.id)}" data-ex="${esc(at.ex)}"`;
  const set = (y) => (+y.w ? `<b>${kgText(y.w, s.unit)}<small>${s.unit === 'none' ? '' : s.unit}</small></b><span class="tr-s">${y.t != null ? `${amount(y)} s` : count(amount(y), 'rep')}</span>` : `<b>${amount(y)}</b><span class="tr-s">${y.t != null ? 'seconds' : amount(y) === 1 ? 'rep' : 'reps'}</span>`);
  openSmall('trCell', `${sheetTop(esc(x.name), [day(at.date), esc(w.name), nameIn(state.gyms, s.gym), nameIn(state.machines, s.machine)].filter(Boolean).join(', '))}
    <ol class="tr-did">${s.sets.map((y) => `<li>${isSplit(y) ? sideSet(y, s.unit) : set(y)}</li>`).join('')}</ol>
    ${s.note ? `<p class="tr-said">${esc(s.note)}</p>` : ''}${w.note ? `<p class="tr-said"><span class="tr-s">About the whole workout</span>${esc(w.note)}</p>` : ''}${s.note || w.note ? '' : '<p class="tr-s tr-said">Nothing written that day.</p>'}
    <div class="tr-acts"><button class="tr-link" data-act="trPast" ${data}>Open the workout</button><button class="tr-link" data-act="trCellNote" ${data}>${s.note ? 'Change the note' : 'Add a note'}</button></div>`);
}
export function openCellNote(at) {
  const e = notedIn(workoutOf(at), at.ex);
  openSmall('trNote', `<form data-form="trCellNote" data-date="${at.date}" data-id="${esc(at.id)}" data-ex="${esc(at.ex)}">${sheetTop('Note', `${esc(exerciseOf(at.ex, state, e.name).name)}, ${day(at.date)}`, '<button class="tr-btn tr-hb">Save</button>')}
    <textarea name="text" aria-label="Note" rows="5" placeholder="How it felt, what to watch for">${esc(e.note)}</textarea></form>`);
}
export function saveCellNote(at, text) { notedIn(workoutOf(at), at.ex).note = text.trim(); save(); }

export function openExport() {
  ui.sheet = 'trExport';
  const line = (act, name, text) => `<button class="tr-row" data-act="${act}"><span class="tr-n"><b>${name}</b><span class="tr-s">${text}</span></span>${I.chev}</button>`;
  openSheet(`${sheetTop('Save a copy', 'Every set saves on this phone as you tick it. Keep a copy somewhere else too.')}${line('trCsv', 'Spreadsheet', 'One row per set. Opens in Google Sheets or Excel.')}${line('trBackup', 'Full kaeji backup', 'Training, food and weight together, to restore on a new phone.')}`, 'tr-sheet');
}

export function sessionPage() {
  const w = pastWorkout();
  return `${head(day(page().date), { sub: esc(w.name), right: '<span class="tr-s">Saves as you go</span>' })}<div class="tr-b">${sumUp(w)}
    ${manyGyms(state) ? `<div class="tr-gym">${placeBtn('trGym', nameIn(state.gyms, gymOf(state, w)), 'Gym', 'data-at="past"')}</div>` : ''}${w.exs.map((e, a) => {
    const x = exerciseOf(e.ex, state, e.name), on = placeOf(state, x, w, e), machine = machinesOf(state, x, on.gym).length > 1 ? placeBtn('trMachine', nameIn(state.machines, on.machine), 'Machine', `data-at="past" data-a="${a}"`) : '';
    const n = esc(x.name), num = e.sets[0].t != null ? 't' : 'r', noted = e.note || page().note === a, u = unitIn(state, w, e);
    return `<section class="tr-past ${e.sets.some(isSplit) ? 'apart' : ''}"><div class="tr-sec-h"><h2>${n}</h2><button class="tr-ib tr-rm" data-act="trPastEx" data-a="${a}" aria-label="Remove ${n}">${I.x}</button></div>${insteadOf(e)}${machine}
      <div class="tr-set tr-cols" aria-hidden="true"><span>Set</span><span>${u === 'none' ? 'Weight' : u}</span><span>${NUMBER[num]}</span><span></span></div>
      ${e.sets.map((set, b) => { const ks = ['L', 'R'].filter((k) => set[k]), rows = (ks.length ? ks : ['']).map((k, i) => { const s = set[k] || set, side = k ? `data-side="${k}"` : '', of = `${n}, set ${b + 1}${k ? `, ${SIDES[k].toLowerCase()}` : ''}`; return `<div class="tr-set mine"><span>${i ? '' : b + 1}${k ? `<em>${SIDES[k]}</em>` : ''}</span><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" ${side} data-f="w" aria-label="Weight, ${of}">${kgText(s.w, u)}</button><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" ${side} data-f="n" aria-label="${NUMBER[num]}, ${of}">${amount(s)}</button>${i ? '<span></span>' : `<button class="tr-ib" data-act="trPastSet" data-a="${a}" data-b="${b}" aria-label="Remove set ${b + 1} of ${n}">${I.minus}</button>`}</div>`; }).join(''); return ks.length ? `<div class="tr-pair">${rows}</div>` : rows; }).join('')}
      <div class="tr-acts"><button class="tr-link" data-act="trPastAdd" data-a="${a}">${I.plus}Add set</button>${noted ? '' : `<button class="tr-link" data-act="trPastNote" data-a="${a}" aria-label="Add a note for ${n}">${I.pen}Add note</button>`}</div>
      ${noted ? `<textarea class="tr-in" data-past-note="${a}" rows="1" aria-label="Note for ${n}" placeholder="How it felt, what to watch for">${esc(e.note)}</textarea>` : ''}</section>`;
  }).join('')}
    <label class="tr-lab" for="trPastHow">How did it go?</label><textarea id="trPastHow" class="tr-in" data-past-note="all" rows="1" placeholder="Nothing written">${esc(w.note)}</textarea>
    <button class="tr-del" data-act="trDelPast">Delete workout</button></div>`;
}
