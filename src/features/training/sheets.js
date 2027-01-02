// Training's small sheets: a note, the rest time, more for one exercise, and questions with two answers.
import { state } from '../../lib/store.js';
import { figureThumb } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { WHERE, noteOf, placeNote, setNote } from '../../lib/notes.js';
import { allOut, changesOf, clock, exerciseOf, livePlace, machinesOf, nextName, outList, perGym, sessionsOf, standInsFor, timeLine, warmRest } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { sidesHTML } from './exercise.js';
import { OUT, chips, count, day, nameIn, sheetTop, shortDay } from './pages.js';
import { sortRows } from './reorder.js';
import { liveEx } from './workout.js';

export function openSmall(name, html, cls = '') {
  const was = ui.sheet === name && $('.sheet'), y = was ? was.scrollTop : 0;
  ui.sheet = name; openSheet(html, `tr-sheet ${cls}`, ['trNote', 'trReNote'].includes(name) ? 'Note' : '');
  if (['trSwap', 'trChanged'].includes(name)) $('#toast').classList.remove('on'); // it would lie over the choices
  if (was) { const el = $('.sheet'); el.style.animation = 'none'; el.scrollTop = y; } // drawn again after a choice in it: it stays where it was
}

// Where a note shows: today only, in this routine or everywhere.
export const whereHTML = (of, list, day) => `<fieldset class="tr-where"><legend>Where should it show?</legend>${WHERE.filter(([v]) => list.includes(v)).map(([v, name, say]) => `<label class="tr-keep"><span class="tr-n"><b>${name}</b><span class="tr-s">${esc(say(day.trim() || 'this routine'))}</span></span><input type="radio" name="where" value="${v}" ${v === of ? 'checked' : ''}></label>`).join('')}</fieldset>`;
const inRoutine = (e) => state.routines.find((x) => x.id === state.live.routine)?.exs.find((x) => x.ex === e.ex);
// of: which one is open, 'note' for today's, 'keep' for the routine's or 'all' for the one that shows everywhere.
export function openNote(a, of = 'note') {
  const e = state.live.exs[a], x = liveEx(a), old = sessionsOf(state, e.ex).filter((s) => s.note).reverse().slice(0, 12);
  // An exercise that was only added for today has no place in the routine to keep a note.
  const list = ['note', ...(inRoutine(e) || of === 'keep' ? ['keep'] : []), 'all'];
  openSmall('trNote', `<form data-form="trNote" data-a="${a}" data-of="${of}">${sheetTop('Note', esc(x.name), '<button class="tr-btn tr-hb">Save</button>')}
    <textarea name="text" aria-label="Note" rows="5" placeholder="How you do it, what to watch for, how it felt">${esc(of === 'all' ? noteOf(state, e.ex) : e[of])}</textarea>${whereHTML(of, list, state.live.name)}</form>
    ${old.length ? `<div class="tr-old"><b>Earlier</b>${old.map((s) => `<p><span class="tr-s">${shortDay(s.date)}</span><span>${esc(s.note)}</span></p>`).join('')}</div>` : ''}`);
}
export function saveNote(a, of, text, where) {
  const e = state.live.exs[a], r = inRoutine(e);
  const places = {
    note: { get: () => e.note, set: (t) => { e.note = t; } },
    keep: { get: () => e.keep, set: (t) => { e.keep = t; if (r) r.note = t; } },
    all: { get: () => noteOf(state, e.ex), set: (t) => setNote(state, e.ex, t) },
  };
  placeNote(places[of], places[where], text);
}

export const RESTS = [0, 30, 60, 90, 120, 180, 300];
export const restText = (n) => (n ? clock(n) : 'Off');
// warm: the rest after a warm-up.
export function openRest(a, warm = false) {
  const e = state.live.exs[a], rest = warm ? warmRest(e) : e.rest;
  openSmall('trRest', `${sheetTop(warm ? 'Rest after a warm-up' : 'Rest after a set', `${esc(liveEx(a).name)}. Kept for next time`)}${chips(RESTS.map((n) => [n, restText(n)]), 'trRestSet', rest, 'tr-wrap')}
    <div class="tr-own-t"><span class="tr-n">Your own time</span><button data-act="trRestAdd" data-n="-5" aria-label="5 seconds less">${I.minus}</button><b aria-live="polite">${restText(rest)}</b><button data-act="trRestAdd" data-n="5" aria-label="5 seconds more">${I.plus}</button></div>`);
  ui.trA = a; ui.trWarm = warm;
}

export function openMore(a) {
  const e = state.live.exs[a], all = e.sets.every((s) => s.done), row = (act, icon, label, off) => `<button class="tr-row tr-line" data-act="${act}" data-a="${a}" ${off ? 'disabled' : ''}>${icon}<span class="tr-n">${label}</span></button>`;
  const x = liveEx(a), at = livePlace(state, x), machine = !perGym(x) ? '' : machinesOf(state, x, at.gym).length > 1 ? `<button class="tr-row tr-line" data-act="trMachine" data-at="live" data-a="${a}"><span class="tr-n"><b>Machine</b></span><span class="tr-s">${nameIn(state.machines, at.machine)}</span>${I.chev}</button>`
    : row('trMachine', I.plus, `Add another machine<span class="tr-s">If ${at.gym ? 'this' : 'your'} gym has more than one</span>`).replace('data-a=', 'data-at="live" data-a=');
  openSmall('trMore', `${sheetTop(esc(x.name))}${sidesHTML(e.ex)}${machine}${row('trNote', I.pen, e.note ? 'Change today’s note' : 'Add a note for today')}${state.live.exs.length > 1 ? row('trOrder', I.sort, 'Reorder exercises') : ''}${all ? row('trLessSet', I.minus, 'Remove the last set', e.sets.length < 2) : ''}${row('trExOff', I.x, 'Remove from this workout')}`);
  ui.trA = a;
}

// The exercises of the running workout, to drag into another order. The routine only changes when that is chosen at the end.
export function openOrder() {
  const rows = state.live.exs.map((e, a) => { const x = liveEx(a); return { pic: figureThumb(x.main), name: esc(x.name), sub: `${e.sets.filter((s) => s.done).length} of ${count(e.sets.length, 'set')}` }; });
  openSmall('trOrder', `<div class="tr-sh"><div><h2>Reorder exercises</h2></div><button class="tr-btn tr-hb" data-act="closeSheet">Done</button></div>${sortRows('live', rows, 'an exercise')}`);
}

// A day with more than one workout: which one to open.
export function openDay(d) {
  openSmall('trDay', `${sheetTop(day(d), count(state.workouts[d].length, 'workout'))}${state.workouts[d].map((w) => `<button class="tr-row" data-act="trPast" data-date="${d}" data-id="${esc(w.id)}"><span class="tr-n"><b>${esc(w.name)}</b><span class="tr-s">${count(w.exs.reduce((n, e) => n + e.sets.length, 0), 'set')}${timeLine(w) ? `, ${timeLine(w)}` : ''}</span></span>${I.chev}</button>`).join('')}`);
}

// A question. answers: [[action, label], …], the first in black.
export function ask(title, text, answers) {
  openSmall('trAsk', `${sheetTop(title)}<p class="tr-ask">${text}</p><div class="tr-stack">${answers.map(([act, label], i) => `<button class="${i ? 'tr-btn2' : 'tr-btn'}" data-act="${act}">${label}</button>`).join('')}</div>`);
}

// To swap an exercise: first what the routine asked for, when this one stands in for it, then what was done in its place before.
// False when there is nothing to offer, so the whole list can open right away.
const USUAL = 3, times = (n) => ['Once', 'Twice'][n - 1] || `${n} times`;
export function openSwap(a) {
  const { exs, name } = state.live, e = exs[a], plan = e.instead, free = (x) => !exs.some((y) => y.ex === x.ex);
  const usual = standInsFor(state, plan?.ex || e.ex).filter(free).slice(0, USUAL), back = plan && free(plan) && !exerciseOf(plan.ex, state, plan.name).gone;
  if (!back && !usual.length) return false;
  const row = (s, say) => { const x = exerciseOf(s.ex, state, s.name); return `<button class="tr-row tr-line tr-usual" data-act="trSwapTo" data-a="${a}" data-id="${esc(x.id)}">${figureThumb(x.main)}<span class="tr-n"><b>${esc(x.name)}</b><span class="tr-s">${say}</span></span>${I.swap}</button>`; };
  openSmall('trSwap', `${sheetTop(`Instead of ${esc(liveEx(a).name.toLowerCase())}`, back ? '' : 'What you did before')}
    ${back ? row(plan, `What ${esc(name)} asks for`) : ''}${usual.map((s) => row(s, `${times(s.n)}, ${s.n > 1 ? 'last ' : ''}on ${shortDay(s.last)}`)).join('')}
    <button class="tr-btn2 tr-find-all" data-act="trSwapAll" data-a="${a}">${I.search}Find another exercise</button>`);
  return true;
}

// After a workout that was different: is it only for today, does the routine change, or is it a new routine?
const MOST = 4; // changes said in full
function changesText(r) {
  const called = (e) => esc(exerciseOf(e.ex, state, e.name).name), list = changesOf(r, state.live);
  const say = ({ is, e, of, part, by }) => ({
    swap: () => `${part ? `${count(part, 'set')} of ` : ''}${called(e)} instead of ${called(of)}`, new: () => `${called(e)} added`, out: () => `${called(e)} left out`, order: () => 'another order',
    sets: () => `${Math.abs(by)} ${by > 0 ? 'more' : 'fewer'} ${Math.abs(by) === 1 ? 'set' : 'sets'} of ${called(e)}`,
  })[is]();
  const said = list.slice(0, list.length > MOST ? MOST - 1 : MOST).map(say), more = list.length - said.length;
  return `Today: ${said.join(', ')}${more ? ` and ${count(more, 'more change')}` : ''}.`;
}
export function openChanged(r) {
  const name = esc(r.name.trim() || 'Untitled'), one = (v, b, say) => `<label class="tr-keep"><span class="tr-n"><b>${b}</b><span class="tr-s">${say}</span></span><input type="radio" name="as" value="${v}" ${v === 'today' ? 'checked' : ''}></label>`;
  // Close is outside the form, or Done on the keyboard would press it.
  openSmall('trChanged', `${sheetTop('Keep today’s changes?')}<p class="tr-ask">${changesText(r)}</p><form data-form="trChanged">
    <fieldset class="tr-where"><legend class="sr-only">Keep today’s changes?</legend>${one('today', 'Only today', `${name} stays as it was`)}${one('change', `Change ${name}`, 'Like today from now on')}${one('new', 'Save as a new routine', `${name} stays as it was too`)}</fieldset>
    <div class="tr-newr"><label class="tr-lab" for="trNewName">Name</label><input id="trNewName" name="name" class="tr-in" value="${esc(nextName(state.routines, r.name.trim() || 'Untitled'))}" maxlength="60" autocomplete="off" enterkeyhint="done"></div>
    <button class="tr-btn">Save workout</button></form>`);
}

// Which exercises are excluded from charts and bests, or the whole workout. w: the running one or a saved one.
export function openOut(w) {
  const row = (id, name, cls = '') => `<button class="tr-row tr-xr ${cls}" data-act="trOutPick" ${id ? `data-id="${esc(id)}"` : ''}><span class="tr-n">${name}</span>${I.check}</button>`;
  openSmall('trOut', `${sheetTop(OUT)}${row('', 'Whole workout', 'all')}${outList(w).map((e) => row(e.ex, esc(exerciseOf(e.ex, state, e.name).name))).join('')}<button class="tr-btn" data-act="closeSheet">Done</button>`);
  markOut(w);
}
// Only the ticks change, so the button that was tapped keeps the focus.
export function markOut(w) {
  const list = outList(w), all = allOut(w);
  document.querySelectorAll('.tr-xr').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id ? list.find((e) => e.ex === b.dataset.id).out : all));
}
