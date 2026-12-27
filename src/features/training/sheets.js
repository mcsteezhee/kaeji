// Training's small sheets: a note, the rest time, more for one exercise, and questions with two answers.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { clock, sessionsOf } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { chips, sheetTop, shortDay } from './pages.js';
import { liveEx } from './workout.js';

export const openSmall = (name, html, cls = '') => { ui.sheet = name; openSheet(html, `tr-sheet ${cls}`, name === 'trNote' ? 'Note' : ''); };

export function openNote(a) {
  const e = state.live.exs[a], x = liveEx(a), old = sessionsOf(state, e.ex).filter((s) => s.note).reverse().slice(0, 12), text = e.note || e.keep;
  openSmall('trNote', `<form data-form="trNote" data-a="${a}">${sheetTop('Note', esc(x.name), '<button class="tr-btn tr-hb">Save</button>')}
    <textarea name="text" aria-label="Note" rows="7" placeholder="How you do it, what to watch for, how it felt">${esc(text)}</textarea>
    <label class="tr-keep"><span class="tr-n"><b>Show this every time</b><span class="tr-s">Off keeps it with today’s workout only</span></span><input type="checkbox" name="keep" ${e.note ? '' : 'checked'}></label></form>
    ${old.length ? `<div class="tr-old"><b>Earlier</b>${old.map((s) => `<p><span class="tr-s">${shortDay(s.date)}</span><span>${esc(s.note)}</span></p>`).join('')}</div>` : ''}`);
}
// Puts a note where it belongs. The one that shows every time goes to the routine as well.
export function saveNote(a, text, keep) {
  const e = state.live.exs[a], r = state.routines.find((x) => x.id === state.live.routine)?.exs.find((x) => x.ex === e.ex), was = e.note || e.keep, t = text.trim();
  if (keep) { e.keep = t; e.note = ''; }
  else {
    if (!e.note && (t === was || !t)) e.keep = ''; // it did show every time, and now it shouldn't
    e.note = t;
  }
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
  const e = state.live.exs[a], row = (act, icon, label, off) => `<button class="tr-row tr-line" data-act="${act}" data-a="${a}" ${off ? 'disabled' : ''}>${icon}<span class="tr-n">${label}</span></button>`;
  openSmall('trMore', `${sheetTop(esc(liveEx(a).name))}${row('trExUp', I.chevU, 'Move up', !a)}${row('trExDown', I.chevD, 'Move down', a === state.live.exs.length - 1)}${row('trLessSet', I.minus, 'Remove the last set', e.sets.length < 2)}${row('trExOff', I.x, 'Remove from this workout')}`);
}

// A question. answers: [[action, label], …], the first in black.
export function ask(title, text, answers) {
  openSmall('trAsk', `${sheetTop(title)}<p class="tr-ask">${text}</p><div class="tr-stack">${answers.map(([act, label], i) => `<button class="${i ? 'tr-btn2' : 'tr-btn'}" data-act="${act}">${label}</button>`).join('')}</div>`);
}
