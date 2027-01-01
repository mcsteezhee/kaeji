// The Dates sheet: a start and an end, or a training cycle.
import * as C from '../../lib/calc.js';
import { lengthText } from '../../lib/cycles.js';
import { I } from '../../components/icons.js';
import { openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { LEAST, cycleNow, cycleText, cycles, firstDay, say, span } from './range.js';

const box = (k, label) => `<label class="an-date"><span>${label}<b id="anD-${k}"></b></span>${I.calendar}<input type="date" id="anI-${k}" data-act-change="anDay" data-k="${k}" aria-label="${label}"></label>`;
export function openDates() {
  ui.sheet = 'anDates';
  const list = cycles();
  openSheet(`<div class="an-dh"><h2>Dates</h2><button data-act="closeSheet">Done</button></div>
    <div class="an-dates">${box('from', 'Start')}${box('to', 'End')}</div><p class="an-p" id="anLen"></p>
    ${list.length ? `<h3>Training cycles</h3>${list.map((c) => `<button class="an-cy" data-act="anCycle" data-id="${esc(c.id)}"><span><b>${esc(c.name)}</b><small>${cycleText(c)}${c.end && c.end < C.todayKey() ? `, ${lengthText(c)}` : ''}</small></span>${I.check}</button>`).join('')}` : ''}`, 'an-sheet', 'Dates');
  syncDates();
}
// Only the words change: on an iPhone the wheel is still open while a date is being turned to, and a new input would close it.
export function syncDates() {
  if (ui.sheet !== 'anDates') return;
  const { from, to } = span(), today = C.todayKey(), on = cycleNow();
  $('#anD-from').textContent = say(from); $('#anD-to').textContent = to === today ? 'Today' : say(to);
  $('#anLen').textContent = lengthText({ start: from, end: to });
  const put = (k, value, min, max) => { const el = $(`#anI-${k}`); el.min = min; el.max = max; if (el.value !== value) el.value = value; };
  put('from', from, [firstDay(), from].sort()[0], C.addDays(today, 1 - LEAST)); put('to', to, [firstDay(), to].sort()[0], today);
  document.querySelectorAll('.an-cy').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === on?.id));
}
