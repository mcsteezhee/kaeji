// Training's small sheets: a note, the rest time, more for one exercise, and questions with two answers.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { clock, sessionsOf } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { chips, count, day, sheetTop, shortDay } from './pages.js';
import { liveEx } from './workout.js';

export const openSmall = (name, html, cls = '') => { ui.sheet = name; openSheet(html, `tr-sheet ${cls}`, ['trNote', 'trReNote'].includes(name) ? 'Note' : ''); };

// of: which one is open, 'note' for today's or 'keep' for the one that shows every time.
export function openNote(a, of = 'note') {
  const e = state.live.exs[a], x = liveEx(a), old = sessionsOf(state, e.ex).filter((s) => s.note).reverse().slice(0, 12);
  openSmall('trNote', `<form data-form="trNote" data-a="${a}" data-of="${of}">${sheetTop('Note', esc(x.name), '<button class="tr-btn tr-hb">Save</button>')}
    <textarea name="text" aria-label="Note" rows="7" placeholder="How you do it, what to watch for, how it felt">${esc(e[of])}</textarea>
    <label class="tr-keep"><span class="tr-n"><b>Show this every time</b><span class="tr-s">Otherwise it stays with today’s workout</span></span><input type="checkbox" name="keep" ${of === 'keep' ? 'checked' : ''}></label></form>
    ${old.length ? `<div class="tr-old"><b>Earlier</b>${old.map((s) => `<p><span class="tr-s">${shortDay(s.date)}</span><span>${esc(s.note)}</span></p>`).join('')}</div>` : ''}`);
}
// Puts a note where it belongs. The one that shows every time goes to the routine as well.
export function saveNote(a, of, text, keep) {
  const e = state.live.exs[a], r = state.routines.find((x) => x.id === state.live.routine)?.exs.find((x) => x.ex === e.ex), t = text.trim(), to = keep ? 'keep' : 'note';
  // Moved from one to the other, it goes under what is there already.
  if (to === of) e[of] = t; else { e[of] = ''; e[to] = [e[to], t].filter(Boolean).join('\n'); }
  if (r) r.note = e.keep;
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
  // Left and right apart is kept for the exercise, not only for today.
  const sides = liveEx(a).gone ? '' : `<div class="tr-row tr-sides"><span class="tr-n"><b>Log left and right separately</b><span class="tr-s">For when your sides differ</span></span><span class="seg sm" role="group" aria-label="Log left and right separately">${[['1', 'On'], ['', 'Off']].map(([v, l]) => `<button class="chip ${!!v === !!e.sides ? 'on' : ''}" data-act="trSides" data-a="${a}" data-v="${v}" aria-pressed="${!!v === !!e.sides}">${l}</button>`).join('')}</span></div>`;
  openSmall('trMore', `${sheetTop(esc(liveEx(a).name))}${sides}${row('trNote', I.pen, e.note ? 'Change today’s note' : 'Add a note for today')}${row('trExUp', I.chevU, 'Move up', !a)}${row('trExDown', I.chevD, 'Move down', a === state.live.exs.length - 1)}${all ? row('trLessSet', I.minus, 'Remove the last set', e.sets.length < 2) : ''}${row('trExOff', I.x, 'Remove from this workout')}`);
}

// A day with more than one workout: which one to open.
export function openDay(d) {
  openSmall('trDay', `${sheetTop(day(d), count(state.workouts[d].length, 'workout'))}${state.workouts[d].map((w) => `<button class="tr-row" data-act="trPast" data-date="${d}" data-id="${esc(w.id)}"><span class="tr-n"><b>${esc(w.name)}</b><span class="tr-s">${count(w.exs.reduce((n, e) => n + e.sets.length, 0), 'set')}${w.secs >= 60 ? `, ${Math.round(w.secs / 60)} min` : ''}</span></span>${I.chev}</button>`).join('')}`);
}

// A question. answers: [[action, label], …], the first in black.
export function ask(title, text, answers) {
  openSmall('trAsk', `${sheetTop(title)}<p class="tr-ask">${text}</p><div class="tr-stack">${answers.map(([act, label], i) => `<button class="${i ? 'tr-btn2' : 'tr-btn'}" data-act="${act}">${label}</button>`).join('')}</div>`);
}
