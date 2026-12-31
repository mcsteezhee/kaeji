// Training's small sheets: a note, the rest time, more for one exercise, and questions with two answers.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { WHERE, noteOf, placeNote, setNote } from '../../lib/notes.js';
import { clock, livePlace, machinesOf, perGym, sessionsOf } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { sidesHTML } from './exercise.js';
import { chips, count, day, nameIn, sheetTop, shortDay } from './pages.js';
import { liveEx } from './workout.js';

export function openSmall(name, html, cls = '') {
  const was = ui.sheet === name && $('.sheet'), y = was ? was.scrollTop : 0;
  ui.sheet = name; openSheet(html, `tr-sheet ${cls}`, ['trNote', 'trReNote'].includes(name) ? 'Note' : '');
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
export function openRest(a) {
  const { rest } = state.live.exs[a];
  openSmall('trRest', `${sheetTop('Rest after a set', `${esc(liveEx(a).name)}. Kept for next time`)}${chips(RESTS.map((n) => [n, restText(n)]), 'trRestSet', rest, 'tr-wrap')}
    <div class="tr-own-t"><span class="tr-n">Your own time</span><button data-act="trRestAdd" data-n="-5" aria-label="5 seconds less">${I.minus}</button><b aria-live="polite">${restText(rest)}</b><button data-act="trRestAdd" data-n="5" aria-label="5 seconds more">${I.plus}</button></div>`);
  ui.trA = a;
}

export function openMore(a) {
  const e = state.live.exs[a], all = e.sets.every((s) => s.done), row = (act, icon, label, off) => `<button class="tr-row tr-line" data-act="${act}" data-a="${a}" ${off ? 'disabled' : ''}>${icon}<span class="tr-n">${label}</span></button>`;
  const x = liveEx(a), at = livePlace(state, x), machine = !perGym(x) ? '' : machinesOf(state, x, at.gym).length > 1 ? `<button class="tr-row tr-line" data-act="trMachine" data-at="live" data-a="${a}"><span class="tr-n"><b>Machine</b></span><span class="tr-s">${nameIn(state.machines, at.machine)}</span>${I.chev}</button>`
    : row('trMachine', I.plus, `Add another machine<span class="tr-s">If ${at.gym ? 'this' : 'your'} gym has more than one</span>`).replace('data-a=', 'data-at="live" data-a=');
  openSmall('trMore', `${sheetTop(esc(x.name))}${sidesHTML(e.ex)}${machine}${row('trNote', I.pen, e.note ? 'Change today’s note' : 'Add a note for today')}${row('trExUp', I.chevU, 'Move up', !a)}${row('trExDown', I.chevD, 'Move down', a === state.live.exs.length - 1)}${all ? row('trLessSet', I.minus, 'Remove the last set', e.sets.length < 2) : ''}${row('trExOff', I.x, 'Remove from this workout')}`);
  ui.trA = a;
}

// A day with more than one workout: which one to open.
export function openDay(d) {
  openSmall('trDay', `${sheetTop(day(d), count(state.workouts[d].length, 'workout'))}${state.workouts[d].map((w) => `<button class="tr-row" data-act="trPast" data-date="${d}" data-id="${esc(w.id)}"><span class="tr-n"><b>${esc(w.name)}</b><span class="tr-s">${count(w.exs.reduce((n, e) => n + e.sets.length, 0), 'set')}${w.secs >= 60 ? `, ${Math.round(w.secs / 60)} min` : ''}</span></span>${I.chev}</button>`).join('')}`);
}

// A question. answers: [[action, label], …], the first in black.
export function ask(title, text, answers) {
  openSmall('trAsk', `${sheetTop(title)}<p class="tr-ask">${text}</p><div class="tr-stack">${answers.map(([act, label], i) => `<button class="${i ? 'tr-btn2' : 'tr-btn'}" data-act="${act}">${label}</button>`).join('')}</div>`);
}
