// A workout from an earlier day, filled in afterwards: which day and routine, then its sets. And when any saved workout was, and how long.
// It is state.ui.past until it is saved (fillWorkout() in lib/training.js), so looking up the numbers in another app loses nothing.
import { state, save, addWorkout, deleteWorkout, newId } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { isTime, timeText } from '../../lib/eaten.js';
import { SIDES, blankSet, exerciseOf, fillWorkout, filled, gymOf, inOrder, isSplit, lastBefore, lastDone, machinesOf, manyGyms, nextUp, placeOf, setAt, sideOf, sidesOf, suggest, syncSides, tickSide, unitIn } from '../../lib/training.js';
import { render } from '../../app/render.js';
import { closeSheet } from '../../app/sheets.js';
import { $, esc, toast } from '../../app/state.js';
import { amountOf, begun, day, go, goBack, head, kgText, nameIn, page, pastWorkout, placeBtn, sheetTop, shortDay, unitOf } from './pages.js';
import { openPad } from './pad.js';
import { openSmall } from './sheets.js';
import { NUMBER } from './workout.js';

const draw = () => { save(); render(); };
const filling = () => page().p === 'past';
const ready = () => state.routines.filter((r) => r.exs.length);
const num = (b, k) => +b.dataset[k];

// In the logbook. One that is half filled in is gone on with first.
export function pastButton() {
  if (begun()) return `<button class="tr-link" data-act="trPastGo">${I.pen}Continue ${shortDay(state.ui.past.date)}</button>`;
  return ready().length ? `<button class="tr-link" data-act="trPastNew">${I.plus}Past workout</button>` : '';
}

/* ---------- when it was ---------- */
export const timeButton = (w) => `<button class="tr-link tr-when" data-act="trTime">${I.pen}${isTime(w.began) ? `Started ${timeText(w.began)}` : 'Add the time'}</button>`;
// The forms say novalidate: Safari finds a time that was emptied not valid, and Save would then do nothing.
// A date or a time in the phone's own picker, over the text that shows it.
const shownAs = (type, v) => (!v ? '–' : type === 'date' ? day(v) : timeText(v));
const picker = (type, name, label, v, more = '') => `<div><span class="tr-lab" aria-hidden="true">${label}</span><label class="tr-pv"><b>${shownAs(type, v)}</b>${I.chevD}<input type="${type}" name="${name}" value="${v || ''}" aria-label="${label}" data-tr-pv ${more}></label></div>`;
const times = (w) => `<div class="tr-two-in">${picker('time', 'began', 'Started', w.began)}<div><label class="tr-lab" for="trMin">Minutes</label><input id="trMin" name="min" class="tr-in" inputmode="numeric" maxlength="4" autocomplete="off" enterkeyhint="done" placeholder="–" value="${w.secs ? Math.max(1, Math.round(w.secs / 60)) : ''}"></div></div>
  <p class="tr-s tr-two-t">Don’t remember? Leave it empty.</p>`;
export function openTime() {
  const w = pastWorkout();
  openSmall('trTime', `${sheetTop('Time', `${day(page().date || w.date)}, ${esc(w.name)}`)}<form data-form="trTime" novalidate>${times(w)}<button class="tr-btn">Save</button></form>`);
}
// What the form says: { began, secs }, or null when the minutes can't be right. was: the seconds it had, kept when the minutes are still the same.
function timesIn(f, was = 0) {
  const text = f.elements.min.value.trim(), min = text ? Number(text) : 0, began = f.elements.began.value;
  if (!Number.isInteger(min) || min < 0 || min > 1440) { toast('Minutes: a whole number, up to 1440'); f.elements.min.focus(); return null; }
  return { began: isTime(began) ? began : null, secs: min && min === Math.round(was / 60) ? was : min * 60 };
}
function saveTime(f) {
  const w = pastWorkout(), t = timesIn(f, w.secs); if (!t) return;
  w.secs = t.secs; if (t.began) w.began = t.began; else delete w.began;
  const { date } = page(); if (!filling()) state.workouts[date] = inOrder(state.workouts[date]);
  closeSheet(); draw();
}

/* ---------- which one ---------- */
function openNew() {
  const today = C.todayKey(), last = lastDone(state.workouts), list = ready(), up = (list.find((x) => x.id === nextUp(state)?.id) || list[0]).id;
  openSmall('trPastNew', `${sheetTop('Log a past workout')}<form data-form="trPastNew" novalidate>${picker('date', 'date', 'Day', C.addDays(today, -1), `max="${today}"`)}
    <fieldset class="tr-where"><legend class="tr-lab">Workout</legend>${list.map((r) => `<label class="tr-keep"><span class="tr-n"><b>${esc(r.name.trim() || 'Untitled')}</b><span class="tr-s">${last[r.id] ? `Last done ${shortDay(last[r.id])}` : 'Not done yet'}</span></span><input type="radio" name="routine" value="${esc(r.id)}" ${r.id === up ? 'checked' : ''}></label>`).join('')}</fieldset>
    ${times({})}<button class="tr-btn">Fill in the sets</button></form>`);
}
function begin(f) {
  const date = f.elements.date.value, t = timesIn(f), r = state.routines.find((x) => x.id === f.elements.routine.value); if (!t || !r) return;
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > C.todayKey()) { toast('Pick a day up to today'); return; }
  state.ui.past = fillWorkout(state, r, { date, ...t }, newId('w'));
  save(); closeSheet(); go({ p: 'past' });
}

/* ---------- its sets ---------- */
const exAt = (a) => { const e = state.ui.past.exs[a]; return { e, x: exerciseOf(e.ex, state, e.name) }; };
// What a set shows: its own numbers, or those of the time before in grey. Nothing on other pages, for the pad.
export function offered(a, b, side) {
  if (!filling()) return null;
  const { e, x } = exAt(a), s = setAt(e, b, side), k = amountOf(x), g = suggest(e, b, lastBefore(state, x, state.ui.past, e), x.count, side);
  return { w: s.w ?? g.w, n: s[k] ?? g.n, k };
}
// The same set the time before, for the pad: { was, last }.
export function lastOne(x, { a, b, side }) {
  if (!filling()) return {};
  const last = lastBefore(state, x, state.ui.past, state.ui.past.exs[a]), was = last?.sets[b];
  return { last, was: was && side ? sideOf(was, side) : was };
}
export function putPast(a, b, side, v) {
  const { e } = exAt(a), set = { w: v.w ?? 0, [v.k]: v.n };
  if (side) tickSide(e, b, side, set); else Object.assign(e.sets[b], set, { done: true });
  draw();
}
function tick(a, b, side) {
  const { e } = exAt(a), s = setAt(e, b, side);
  if (s.done) { s.done = false; if (side) syncSides(e.sets[b]); draw(); return; }
  const v = offered(a, b, side); if (v.n) putPast(a, b, side, v); else openPad(a, b, v.w == null ? 'w' : 'n', true, side); // nothing to go by
}
function exercise(a) {
  const w = state.ui.past, { e, x } = exAt(a), n = esc(x.name), u = unitIn(state, w, e), k = amountOf(x), at = placeOf(state, x, w, e);
  const machine = machinesOf(state, x, at.gym).length > 1 ? placeBtn('trMachine', nameIn(state.machines, at.machine), 'Machine', `data-at="past" data-a="${a}"`) : '';
  const line = (b, side, i) => {
    const s = setAt(e, b, side), v = offered(a, b, side), of = `${n}, set ${b + 1}${side ? `, ${SIDES[side].toLowerCase()}` : ''}`, data = `data-a="${a}" data-b="${b}"${side ? ` data-side="${side}"` : ''}`;
    return `<div class="tr-set ${s.done ? 'done' : ''} ${s.done || s.w != null ? 'mine' : ''}"><span>${i ? '' : b + 1}${side ? `<em>${SIDES[side]}</em>` : ''}</span><button class="tr-num" data-act="trPad" data-past="1" ${data} data-f="w" aria-label="Weight, ${of}">${v.w == null ? '–' : kgText(v.w, u)}</button><button class="tr-num" data-act="trPad" data-past="1" ${data} data-f="n" aria-label="${NUMBER[k]}, ${of}">${v.n ?? '–'}</button><button class="tr-done" data-act="trPastTick" ${data} aria-pressed="${!!s.done}" aria-label="Done, ${of}"><span>${I.check}</span></button></div>`;
  };
  return `<section class="tr-past tr-fill ${e.sides ? 'apart' : ''}"><div class="tr-sec-h"><h2>${n}</h2></div>${machine}
    <div class="tr-set tr-cols" aria-hidden="true"><span>Set</span><span>${unitOf(e.sides ? { kit: '' } : x, u)}</span><span>${NUMBER[k]}</span><span></span></div>
    ${e.sets.map((s, b) => (isSplit(s) ? `<div class="tr-pair">${sidesOf(e.sides).map((side, i) => line(b, side, i)).join('')}</div>` : line(b))).join('')}
    <div class="tr-acts"><button class="tr-link" data-act="trPastMore" data-a="${a}">${I.plus}Add set</button></div></section>`;
}
export function pastPage() {
  const w = state.ui.past, some = w.exs.some((e) => lastBefore(state, exerciseOf(e.ex, state, e.name), w, e));
  return `${head(day(w.date), { sub: esc(w.name), right: '<button class="tr-btn tr-hb" data-act="trPastSave">Save</button>' })}<div class="tr-b">
    <p class="tr-s tr-fill-t">${some ? 'Grey is what you did the time before. Tick a set if it was the same, or tap a number to change it.' : 'Tap a number to fill it in.'} Only ticked sets are saved.</p>${timeButton(w)}
    ${manyGyms(state) ? `<div class="tr-gym">${placeBtn('trGym', nameIn(state.gyms, gymOf(state, w)), 'Gym', 'data-at="past"')}</div>` : ''}${w.exs.map((_, a) => exercise(a)).join('')}
    <div class="tr-end"><button class="tr-link" data-act="trPick" data-past="1">${I.plus}Add exercise</button></div>
    <button class="tr-del" data-act="trPastDrop">Discard</button></div>`;
}
function savePast() {
  const d = state.ui.past; if (!begun()) { toast('Tick the sets you did first'); return; }
  const w = filled(d), { date } = d; addWorkout(date, w); state.workouts[date] = inOrder(state.workouts[date]);
  delete state.ui.past; save(); goBack(true);
  toast(`Workout saved on ${day(date)}`, () => { deleteWorkout(date, w.id); if (!begun()) state.ui.past = d; draw(); });
}
function dropPast() {
  const d = state.ui.past, had = begun(); delete state.ui.past; save(); goBack(true);
  if (had) toast('Workout discarded', () => { if (!begun()) { state.ui.past = d; draw(); } });
}

export const pastActions = {
  trPastNew: () => openNew(),
  trPastGo: () => go({ p: 'past' }),
  trTime: () => openTime(),
  trPastTick: (b) => tick(num(b, 'a'), num(b, 'b'), b.dataset.side),
  trPastMore: (b) => { const { e } = exAt(num(b, 'a')); e.sets.push(blankSet(e.sides)); draw(); },
  trPastSave: () => savePast(),
  trPastDrop: () => dropPast(),
};
export function submitPast(kind, f) {
  if (kind === 'trTime') saveTime(f); else if (kind === 'trPastNew') begin(f); else return false;
  return true;
}
document.addEventListener('input', ({ target: el }) => { if (el.dataset?.trPv != null) $('b', el.parentElement).textContent = shownAs(el.type, el.value); });
