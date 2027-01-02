// The logbook: one routine's exercises with a line for each day, or every workout by day, and one saved workout to change or delete.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { isIn, weekOf } from '../../lib/cycles.js';
import { SIDES, WARM, allOut, amount, byExercise as everyEx, comparable, elsewhereThan, exerciseOf, gymOf, isOut, isSplit, machinesOf, manyGyms, notedIn, placeOf, samePlace, sessionsOf, sideOf, topSession, topSet, timeLine, unitIn } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { gU } from '../../app/units.js';
import { after, count, day, head, insteadOf, inUnit, kgText, nameIn, outRow, outTag, own, page, pastWorkout, placeBtn, runTexts, setText, sheetTop, shortDay, sideLines, unitName } from './pages.js';
import { cycleAt, cycleSub } from './cycles.js';
import { smallLine } from './lift.js';
import { pastButton, timeButton } from './past.js';
import { sumUp } from './finish.js';
import { openSmall } from './sheets.js';
import { NUMBER, tabHead, tabRest, warmName } from './workout.js';

export const LINES = 4; // days of an exercise at a time
const PAGE = 30; // workouts at a time, day by day
const MANY = 20; // exercises at a time, of every routine
const warmOn = () => !!state.ui.warmUps; // are warm-ups shown?
const anyWarm = () => Object.values(state.workouts).some((l) => l.some((w) => w.exs.some((e) => e.warm?.length)));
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
  const { helps } = last, a = topSet(last.sets, helps), b = topSet(first.sets, helps); if ((a.t == null) !== (b.t == null)) return '';
  const dw = +(inUnit(a.w, u) - inUnit(b.w, u)).toFixed(2), dn = amount(a) - amount(b), d = (helps ? -dw : dw) || dn, n = Math.abs(d);
  return `<span class="tr-s tr-gain"><b class="${d > 0 ? 'up' : ''}">${!d ? 'Steady' : helps && dw ? `${n}${after(u)} ${dw < 0 ? 'less' : 'more'} help` : `${d > 0 ? '+' : '−'}${dw ? `${n}${after(u)}` : a.t != null ? `${n} s` : count(n, 'rep')}`}</b> since ${shortDay(first.date)}</span>`;
}
const dot = '<i class="tr-dot"></i>'; // something was written
// The sets of a day: "80 × 8, 8, 7", or each weight by itself. With left and right apart, a line for each.
const run = (t) => `<span class="tr-run">${t}</span>`;
const did = (sets, u, say) => (sets.some(isSplit) ? Object.keys(SIDES).map((k) => [k, sets.map((s) => sideOf(s, k)).filter(Boolean)]).filter(([, l]) => l.length).map(([k, l]) => `<span class="tr-lside"><i>${k}</i>${runTexts(l, u, say).map(run).join(' ')}</span>`).join('') : runTexts(sets, u, say).map(run).join(' '));
const bestMark = '<span class="tr-best"><i></i>Best</span>';
const has = (w, ex) => w.exs.some((e) => e.ex === ex);
const standIns = (w, ex) => w.exs.filter((e) => e.instead?.ex === ex);

// A day another exercise was done in its place. A tap opens how that one went over time.
const swapped = ({ date, w }, ex) => standIns(w, ex).map((e) => {
  const n = esc(exerciseOf(e.ex, state, e.name).name), u = unitIn(state, w, e);
  return `<button class="tr-ln tr-lsw" data-act="trLift" data-id="${esc(e.ex)}" data-name="${n}"><span class="tr-s">${shortDay(date)}</span><span class="tr-ldid"><span class="tr-s">${n}${I.chev}</span>${did(e.sets, u, own(u))}</span></button>`;
}).join('');
// One exercise: its name over a line for each day, the latest first. cols: the days shown, oldest first. all: every one, newest first.
// routine: the one that is shown, null for every routine.
function row(ex, name, cols, all, routine, c, more = '') {
  const x = exerciseOf(ex, state, name), past = sessionsOf(state, ex).filter((s) => !c || isIn(c, s.date)), top = topSession(past), at = cols.map((d) => past.find((s) => s.id === d.w.id)), here = at.filter(Boolean);
  const planned = !routine || routine.exs.some((e) => e.ex === ex), times = all.filter((d) => has(d.w, ex)).length;
  const first = all.findLastIndex((d) => d.w.exs.some((e) => e.ex === ex && !e.instead)); // before that it wasn't part of this day, nor when it only stood in for another
  const stood = cols.flatMap((d) => d.w.exs).find((e) => e.ex === ex && e.instead), why = planned ? '' : stood ? insteadOf(stood) : times === 1 ? '<span class="tr-s tr-inst">Added that day</span>' : '';
  // Done in one other unit all along, the name says so. Else the days that differ do.
  const units = [...new Set(here.filter((s) => s.sets.some((y) => +y.w)).map((s) => s.unit))], one = units.length === 1 ? units[0] : null, tag = one && one !== gU() ? `<small>${unitName(one)}</small>` : '';
  const span = (c ? past : here).filter((s) => !s.out), z = span.at(-1), a = span.find((s) => samePlace(s, z)), same = span.every((s) => s.unit === z.unit); // in a cycle from its first time, also when that is on an earlier page
  const warm = warmOn() && here.some((s) => s.warm), data = (s) => `data-act="trCell" data-date="${s.date}" data-id="${esc(s.id)}" data-ex="${esc(ex)}"`;
  const line = (d, s) => {
    if (s) {
      const said = (sets) => sideLines(sets, s.unit).join('. ') || runTexts(sets, s.unit, after(s.unit)).join(', '), noted = s.note || d.w.note, out = routine === null && elsewhereThan(state.routines, ex, d.w) && `on ${esc(d.w.name)}`, u = one ? '' : own(s.unit);
      const say = [x.name, shortDay(s.date), said(s.sets), warm && s.warm && `warm-up ${said(s.warm)}`, out, s === top && 'your best', s.out && 'excluded', noted && 'has a note'].filter(Boolean).join(', ');
      return `<button class="tr-ln ${s.out ? 'is-out' : ''}" ${data(s)} aria-label="${esc(say)}"><span class="tr-s">${shortDay(s.date)}${noted ? dot : ''}</span>${warm ? `<span class="tr-s">${s.warm ? did(s.warm, s.unit, u) : '–'}</span>` : ''}<span class="tr-ldid">${did(s.sets, s.unit, u)}${!one && s.unit === 'none' && s.sets.some((y) => +y.w) ? '<span class="tr-s">no unit</span>' : ''}${out ? `<span class="tr-s">${out}</span>` : ''}</span>${s === top ? bestMark : s.out ? outTag : ''}</button>`;
    }
    if (standIns(d.w, ex).length) return swapped(d, ex);
    return planned && all.indexOf(d) < first ? `<div class="tr-ln"><span class="tr-s">${shortDay(d.date)}</span><span class="tr-s">skipped</span></div>` : ''; // else it wasn't due
  };
  // A best from another page or another routine is under the name.
  const far = top && !here.includes(top) ? `<button class="tr-far" ${data(top)}>${bestMark}<span class="tr-s">${runTexts([topSet(top.sets, top.helps)], top.unit, own(top.unit))[0]}, ${shortDay(top.date)}</span></button>` : '';
  return `<section class="tr-bk ${warm ? 'warm' : ''}"><div class="tr-bk-h"><h3><button data-act="trLift" data-id="${esc(ex)}" data-name="${esc(x.name)}">${esc(x.name)}${tag}</button></h3>${gain(a, z, z?.unit === 'none' || same ? z?.unit : gU()) || (sessionsOf(state, ex).length === 1 ? '<span class="tr-s">First workout</span>' : '')}${smallLine(x, c)}${I.chev}</div>${why}${far}
    ${warm ? '<div class="tr-ln tr-lcols" aria-hidden="true"><span></span><span>Warm-up</span><span>Sets</span></div>' : ''}${at.map((s, i) => line(cols[i], s)).reverse().join('')}${more}</section>`;
}
// The exercises to show, in the order of the latest day. One that only stood in for another is on that one's line.
function rowsOf(cols, routine) {
  const names = new Map(cols.flatMap((c) => c.w.exs.flatMap((e) => [...(e.instead ? [[e.instead.ex, e.instead.name]] : []), [e.ex, e.name]])));
  const order = [...new Set([...cols].reverse().flatMap((c) => c.w.exs.flatMap((e) => (e.instead ? [e.instead.ex, e.ex] : [e.ex]))))];
  const behind = (ex) => !routine?.exs.some((e) => e.ex === ex) && cols.every(({ w }) => w.exs.every((e) => e.ex !== ex || (e.instead && !has(w, e.instead.ex))));
  return order.filter((ex) => !behind(ex)).map((ex) => [ex, names.get(ex)]);
}

// By exercise: every routine together, or one of them. Both have up to four days under every exercise.
function byExercise(all, c) {
  const list = kept(all), p = page(), id = list.length < 2 ? list[0][0] : list.some(([x]) => x === p.routine) ? p.routine : '', every = list.length > 1 && !id;
  const names = [['', 'All routines'], ...list], name = esc(names.find(([x]) => x === id)[1]), its = every ? all : all.filter(({ w }) => w.routine === id);
  const pick = list.length < 2 ? `<b class="tr-which">${name}</b>` : `<label class="tr-which"><b>${name}</b>${I.chevD}<select data-tr-book aria-label="Routine">${names.map(([v, n]) => `<option value="${esc(v)}" ${v === id ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const { html, arrows } = every ? everyRoutine(all, c) : oneRoutine(its, id, c);
  return `<div class="tr-range">${pick}${arrows}</div>${html}
    <p class="tr-s tr-hint">Weights are in ${gU()} unless it says otherwise. Best is ${c ? 'your best in this cycle' : 'your best so far'}, and a dot after a date means you wrote something. Tap a name to see it over time, or a day to open it.</p>`;
}
// Each exercise with its own latest days, whichever routine they were in. The one done last comes first. Earlier days are asked for one exercise
// at a time, as each has its own.
function everyRoutine(all, c) {
  const list = everyEx(all), n = page().many || MANY, { early = {} } = page();
  const one = (x) => {
    const to = early[x.ex] || LINES, more = x.days.length > to ? `<button class="tr-link tr-early" data-act="trEarly" data-ex="${esc(x.ex)}" data-n="${to + LINES}" aria-label="Show earlier, ${esc(exerciseOf(x.ex, state, x.name).name)}">Show earlier</button>` : '';
    return row(x.ex, x.name, x.days.slice(0, to).reverse(), all, null, c, more);
  };
  return { arrows: '', html: `<div class="tr-book">${list.slice(0, n).map(one).join('')}</div>
    ${list.length > n ? `<button class="tr-link" data-act="trMoreExs" data-n="${n + MANY}">Show more exercises</button>` : ''}` };
}
// Its workouts four at a time, a line for each under every exercise.
function oneRoutine(its, id, c) {
  const last = Math.max(0, its.length - LINES), from = Math.min(page().from || 0, last), cols = its.slice(from, from + LINES).reverse(), routine = state.routines.find((r) => r.id === id);
  return { html: `<div class="tr-book">${rowsOf(cols, routine).map(([ex, n]) => row(ex, n, cols, its, routine, c)).join('')}</div>`,
    arrows: last ? `<button class="tr-ib" data-act="trOlder" data-n="${from + LINES}" aria-label="Earlier workouts" ${from >= last ? 'disabled' : ''}>${I.chevL}</button><button class="tr-ib" data-act="trOlder" data-n="${Math.max(0, from - LINES)}" aria-label="Later workouts" ${from ? '' : 'disabled'}>${I.chev}</button>` : '' };
}

// Every workout with what was done and written, under the week of the cycle or the month it was in. only: the excluded ones, and of those with some only these exercises, so it needn't be said of each.
function byDay(all, c, only) {
  const upto = page().upto || PAGE, groups = new Map(), year = C.todayKey().slice(0, 4);
  const month = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { month: 'long', ...(d.slice(0, 4) !== year && { year: 'numeric' }) });
  for (const x of all.slice(0, upto)) { const k = c ? `Week ${weekOf(c, x.date)}` : month(x.date); groups.set(k, [...(groups.get(k) || []), x]); }
  const wrote = (t) => (t ? `<span class="tr-wrote">${esc(t)}</span>` : '');
  const line = (w, e) => { const u = unitIn(state, w, e), out = !only && !allOut(w) && e.out; return `<span class="tr-dx ${out ? 'is-out' : ''}"><span>${esc(exerciseOf(e.ex, state, e.name).name)}${out ? outTag : ''}</span><span class="tr-ldid">${did(e.sets, u, own(u))}</span>${wrote(e.note)}</span>`; };
  const one = ({ date, w }) => { const at = timeLine(w); return `<button data-act="trPast" data-date="${date}" data-id="${esc(w.id)}"><span class="tr-days-d">${C.DOW[C.dow(date)].slice(0, 3)} ${+date.slice(8)}</span><span class="tr-n">${!only && allOut(w) ? outTag : ''}<b>${esc(w.name)}</b>${at ? `<span class="tr-s">${at}</span>` : ''}${wrote(w.note)}${w.exs.filter((e) => !only || isOut(w, e)).map((e) => line(w, e)).join('')}</span></button>`; };
  return `${[...groups].map(([k, list]) => `<section class="tr-days"><h2 class="tr-s">${k}</h2>${list.map(one).join('')}</section>`).join('')}
    ${all.length > upto ? `<button class="tr-link" data-act="trMoreDays" data-n="${upto + PAGE}">Show earlier workouts</button>` : ''}`;
}

export function bookPage() {
  const c = cycleAt(), all = shown(c), outs = all.filter(({ w }) => w.exs.some((e) => isOut(w, e))), view = page().view === 'out' && !outs.length ? 'days' : page().view; // the last one may just have been counted again
  if (!Object.keys(state.workouts).length && !state.trainCycles.length) return `${tabHead()}<div class="tr-b"><p class="tr-missed">No workouts yet. Once you have saved one, it shows here beside the ones before it.</p>${pastButton()}</div>${tabRest()}`;
  const views = [['side', 'By exercise'], ['days', 'By day'], ...(outs.length ? [['out', 'Excluded']] : [])].map(([v, n]) => `<button data-act="trView" data-v="${v}" aria-pressed="${v === (view || 'side')}">${n}</button>`).join('');
  return `${tabHead()}<div class="tr-b">
    ${state.trainCycles.length ? `<button class="tr-title" data-act="trCycles" aria-label="${c ? esc(c.name) : 'All workouts'}. Change training cycle"><h2>${c ? esc(c.name) : 'All workouts'}</h2>${I.chevD}</button><p class="tr-s tr-sub">${cycleSub(c)}</p>`
    : `<div class="tr-title"><h2>All workouts</h2></div><div class="tr-cy-new"><span class="tr-s">${cycleSub(c)}</span><button class="tr-link" data-act="trCycleNew">${I.plus}Training cycle</button></div>`}
    ${all.length ? `<div class="tr-views"><div class="tr-chips tr-words">${views}</div>${view === 'days' ? pastButton() : view !== 'out' && anyWarm() ? `<button class="tr-link" data-act="trWarmUps">${warmOn() ? 'Hide' : 'Show'} warm-ups</button>` : ''}</div>${view === 'days' ? byDay(all, c) : view === 'out' ? byDay(outs, c, true) : byExercise(all, c)}
    <button class="tr-link tr-save" data-act="trExport">${I.download}Save a copy</button>` : `<p class="tr-missed">No workouts in these dates yet. The ones you do show up here by themselves.</p>${pastButton()}`}</div>${tabRest()}`;
}

/* ---------- one number of the logbook ---------- */
const workoutOf = ({ date, id }) => (state.workouts[date] || []).find((w) => w.id === id);
const sideSet = (y, u) => Object.entries(SIDES).filter(([k]) => y[k]).map(([k, name]) => `<span class="tr-s">${name}</span><b class="tr-did-s">${setText(y[k], u)}</b>`).join('');
// What was done of one exercise that day, set by set, and what was written.
export function openCell(at) {
  const w = workoutOf(at), s = sessionsOf(state, at.ex).find((x) => x.date === at.date && x.id === at.id), x = exerciseOf(at.ex, state, s.name), data = `data-date="${at.date}" data-id="${esc(at.id)}" data-ex="${esc(at.ex)}"`;
  const set = (y) => (+y.w ? `<b>${kgText(y.w, s.unit)}<small>${s.unit === 'none' ? '' : s.unit}</small></b><span class="tr-s">${y.t != null ? `${amount(y)} s` : count(amount(y), 'rep')}</span>` : `<b>${amount(y)}</b><span class="tr-s">${y.t != null ? 'seconds' : amount(y) === 1 ? 'rep' : 'reps'}</span>`);
  openSmall('trCell', `${sheetTop(esc(x.name), [day(at.date), esc(w.name), nameIn(state.gyms, s.gym), nameIn(state.machines, s.machine)].filter(Boolean).join(', '))}
    ${warmOn() && s.warm ? `<b class="tr-lab">Warm-up</b><ol class="tr-did tr-dim">${s.warm.map((y) => `<li>${set(y)}</li>`).join('')}</ol><b class="tr-lab">Sets</b>` : ''}<ol class="tr-did">${s.sets.map((y) => `<li>${isSplit(y) ? sideSet(y, s.unit) : set(y)}</li>`).join('')}</ol>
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
  return `${head(day(page().date), { sub: esc(w.name), right: '<span class="tr-s">Saves as you go</span>' })}<div class="tr-b">${sumUp(w, warmOn())}${timeButton(w)}
    ${manyGyms(state) ? `<div class="tr-gym">${placeBtn('trGym', nameIn(state.gyms, gymOf(state, w)), 'Gym', 'data-at="past"')}</div>` : ''}${w.exs.map((e, a) => {
    const x = exerciseOf(e.ex, state, e.name), on = placeOf(state, x, w, e), machine = machinesOf(state, x, on.gym).length > 1 ? placeBtn('trMachine', nameIn(state.machines, on.machine), 'Machine', `data-at="past" data-a="${a}"`) : '';
    const n = esc(x.name), num = e.sets[0].t != null ? 't' : 'r', noted = e.note || page().note === a, u = unitIn(state, w, e);
    return `<section class="tr-past ${e.sets.some(isSplit) ? 'apart' : ''}"><div class="tr-sec-h"><h2>${n}</h2><button class="tr-ib tr-rm" data-act="trPastEx" data-a="${a}" aria-label="Remove ${n}">${I.x}</button></div>${insteadOf(e)}${machine}
      <div class="tr-set tr-cols" aria-hidden="true"><span>Set</span><span>${u === 'none' ? 'Weight' : u}</span><span>${NUMBER[num]}</span><span></span></div>
      ${warmOn() ? (e.warm || []).map((s, b) => { const l = warmName(e, b), of = `${n}, ${l.toLowerCase()}`, at = `data-a="${a}" data-b="${b}" data-side="${WARM}"`; return `<div class="tr-wl">${l}</div><div class="tr-set mine"><span></span><button class="tr-num" data-act="trPad" data-past="1" ${at} data-f="w" aria-label="Weight, ${of}">${kgText(s.w, u)}</button><button class="tr-num" data-act="trPad" data-past="1" ${at} data-f="n" aria-label="${NUMBER[num]}, ${of}">${amount(s)}</button><button class="tr-ib" data-act="trPastSet" ${at} aria-label="Remove ${l.toLowerCase()} of ${n}">${I.minus}</button></div>`; }).join('') : ''}${e.sets.map((set, b) => { const ks = ['L', 'R'].filter((k) => set[k]), rows = (ks.length ? ks : ['']).map((k, i) => { const s = set[k] || set, side = k ? `data-side="${k}"` : '', of = `${n}, set ${b + 1}${k ? `, ${SIDES[k].toLowerCase()}` : ''}`; return `<div class="tr-set mine"><span>${i ? '' : b + 1}${k ? `<em>${SIDES[k]}</em>` : ''}</span><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" ${side} data-f="w" aria-label="Weight, ${of}">${kgText(s.w, u)}</button><button class="tr-num" data-act="trPad" data-past="1" data-a="${a}" data-b="${b}" ${side} data-f="n" aria-label="${NUMBER[num]}, ${of}">${amount(s)}</button>${i ? '<span></span>' : `<button class="tr-ib" data-act="trPastSet" data-a="${a}" data-b="${b}" aria-label="Remove set ${b + 1} of ${n}">${I.minus}</button>`}</div>`; }).join(''); return ks.length ? `<div class="tr-pair">${rows}</div>` : rows; }).join('')}
      <div class="tr-acts"><button class="tr-link" data-act="trPastAdd" data-a="${a}">${I.plus}Add set</button>${noted ? '' : `<button class="tr-link" data-act="trPastNote" data-a="${a}" aria-label="Add a note for ${n}">${I.pen}Add note</button>`}</div>
      ${noted ? `<textarea class="tr-in" data-past-note="${a}" rows="1" aria-label="Note for ${n}" placeholder="How it felt, what to watch for">${esc(e.note)}</textarea>` : ''}</section>`;
  }).join('')}
    <label class="tr-lab" for="trPastHow">How did it go?</label><textarea id="trPastHow" class="tr-in" data-past-note="all" rows="1" placeholder="Nothing written">${esc(w.note)}</textarea>
    ${outRow(w)}<button class="tr-del" data-act="trDelPast">Delete workout</button></div>`;
}
