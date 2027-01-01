// Training cycles: picking one for the logbook, and the page to make or change one. What a cycle is, is in lib/cycles.js.
import { state, save, newId } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as Y from '../../lib/cycles.js';
import { workoutsIn } from '../../lib/training.js';
import { render } from '../../app/render.js';
import { $, esc, toast, ui } from '../../app/state.js';
import { chips, count, go, goBack, goTab, head, page, shortDay } from './pages.js';

// "31 January", with the weekday when asked, and the year when it is far from now.
const longDay = (d, weekday) => new Date(`${d}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(weekday && { weekday: 'long' }), ...(Math.abs(C.daysBetween(d, C.todayKey())) > 180 && { year: 'numeric' }) }).replace(',', '');
const find = (id) => state.trainCycles.find((c) => c.id === id);
const doneIn = (c) => workoutsIn(state, c.start, c.end || '9999');

// The cycle the logbook shows, null for all workouts. Until one is picked, that is the one going on now.
export function cycleAt() {
  const { cycle } = page();
  return cycle === 'all' ? null : find(cycle) || Y.cycleOn(state.trainCycles, C.todayKey());
}
export function cycleSub(c) {
  const today = C.todayKey();
  if (!c) { const first = Object.keys(state.workouts).sort()[0]; return first ? `Since ${longDay(first)}` : ''; }
  if (today < c.start) return `Starts ${longDay(c.start)}${c.end ? `, for ${Y.lengthText(c)}` : ''}`;
  if (!c.end) return `Week ${Y.weekOf(c, today)}, since ${longDay(c.start)}`;
  return today <= c.end ? `Week ${Y.weekOf(c, today)} of ${Y.weeksIn(c)}, until ${longDay(c.end)}` : `${longDay(c.start)} to ${longDay(c.end)}, ${Y.lengthText(c)}`;
}

/* ---------- which one ---------- */
export function cyclesPage() {
  const on = page().on, today = C.todayKey(), all = workoutsIn(state, '', '9999');
  const line = (c) => `${today < c.start ? `Starts ${shortDay(c.start)}` : Y.isIn(c, today) ? `Now, week ${Y.weekOf(c, today)}${c.end ? ` of ${Y.weeksIn(c)}` : ''}` : `${shortDay(c.start)} to ${shortDay(c.end)}`}. ${count(doneIn(c), 'workout')}`;
  const row = (id, name, sub, edit = '') => `<div class="cy-row"><button data-act="trCycle" data-id="${esc(id)}" aria-pressed="${id === on}"><b>${name}${id === on ? I.check : ''}</b><span class="tr-s">${sub}</span></button>${edit}</div>`;
  return `${head('Training cycles')}<div class="tr-b">
    ${state.trainCycles.map((c) => row(c.id, esc(c.name), line(c), `<button class="tr-link" data-act="trCycleEdit" data-id="${esc(c.id)}" aria-label="Edit ${esc(c.name)}">Edit</button>`)).join('')}
    ${row('all', 'All workouts', count(all, 'workout'))}
    <button class="tr-link cy-new" data-act="trCycleNew">${I.plus}New training cycle</button>
    ${state.trainCycles.length ? '' : '<p class="tr-s tr-hint">If you train in blocks, like eight weeks towards a competition, give each one a name and dates. The logbook then shows it by itself.</p>'}</div>`;
}

/* ---------- one of them ---------- */
const KINDS = [['weeks', 'Weeks'], ['date', 'Until a date'], ['open', 'No end date']];
const MAX = 52; // weeks
const when = (d) => longDay(d, true);
const dayPick = (k, label, more = '') => `<label class="cy-v cy-day"><b data-cy="${k}"></b>${I.chevD}<input type="date" data-cy-day="${k}" aria-label="${label}" ${more}></label>`;

export function cyclePage() {
  const { id, kind, d } = page();
  return `${head(id ? 'Edit training cycle' : 'New training cycle')}<div class="tr-b cy">
    <label class="tr-s" for="cyName">Name</label><input id="cyName" class="cy-v" value="${esc(d.name)}" maxlength="40" placeholder="Winter strength" autocomplete="off" enterkeyhint="done">
    <span class="tr-s">Starts</span>${dayPick('start', 'First day')}
    <span class="tr-s">Lasts</span>${chips(KINDS, 'trCycleKind', kind, 'tr-words')}
    ${kind === 'weeks' ? `<div class="cy-v cy-len"><b data-cy="len" aria-live="polite"></b><button data-act="trCycleLen" data-n="-1" aria-label="One week less">${I.minus}</button><button data-act="trCycleLen" data-n="1" aria-label="One week more">${I.plus}</button></div>` : kind === 'date' ? dayPick('end', 'Last day') : ''}
    <span class="cy-end" data-cy="also"></span>
    <div class="cy-foot"><p class="tr-s" data-cy="has"></p><button class="tr-btn" data-act="trCycleSave">Save</button>
    ${id ? '<button class="tr-del" data-act="trCycleDel">Delete training cycle</button>' : ''}</div></div>`;
}
// Fills in the dates. The page itself stays, so the phone's own calendar stays open while days are tried in it.
export function drawCycle() {
  if (page().p !== 'cycle' || !$('.cy')) return;
  const { kind, d } = page(), n = doneIn(d), put = (k, text) => { const el = $(`[data-cy="${k}"]`); if (el) el.textContent = text; };
  put('start', when(d.start)); put('has', `Workouts between these dates join by themselves.${n ? ` ${n} so far.` : ''}`);
  if (d.end) { put('end', when(d.end)); put('len', Y.lengthText(d)); }
  put('also', kind === 'weeks' ? `Ends ${when(d.end)}` : kind === 'date' ? Y.lengthText(d) : 'It goes on until you give it an end or start the next one.');
  for (const el of document.querySelectorAll('[data-cy-day]')) { const k = el.dataset.cyDay; if (el.value !== d[k]) el.value = d[k]; if (k === 'end') el.min = d.start; }
  if (kind === 'weeks') { $('[data-act="trCycleLen"][data-n="-1"]').disabled = Y.weeksIn(d) < 2; $('[data-act="trCycleLen"][data-n="1"]').disabled = Y.weeksIn(d) >= MAX; }
}
const edit = (x) => { Object.assign(page().d, x); page().changed = true; };

// Back to the logbook, on this one.
function show(id) {
  const book = ui.tr.findLast((p) => p.p === 'book');
  if (book) Object.assign(book, { cycle: id, from: 0, upto: 0, y: 0 });
  page().changed = false;
  while (ui.tr.length > 2 && ui.tr.at(-2) !== book) ui.tr.pop();
  goBack();
}
function saveCycle() {
  const { id, d } = page(), name = d.name.trim();
  if (!name) { toast('Give it a name'); $('#cyName').focus(); return; }
  const c = { id: id || newId('c'), name, start: d.start, end: d.end }, ended = Y.putCycle(state.trainCycles, c);
  save(); if (id) { page().changed = false; goBack(); } else show(c.id);
  toast(ended ? `Saved. ${ended.name} now ends ${shortDay(ended.end)}` : 'Saved');
}
function deleteCycle() {
  const c = find(page().id), was = [...state.trainCycles];
  state.trainCycles = was.filter((x) => x !== c); save(); page().changed = false; goBack();
  toast(`${c.name} deleted. Its workouts stay`, () => { state.trainCycles = was; save(); render(); });
}

export const cycleActions = {
  trCycles: () => go({ p: 'cycles', on: cycleAt()?.id || 'all' }),
  trCycle: ({ dataset: { id } }) => (ui.tr.some((p) => p.p === 'book') ? show(id) : goTab('book', { cycle: id })), // from the Gym page there is no logbook to go back to yet
  trCycleNew: () => { // it starts today, or once the one going on now is over
    const now = Y.cycleOn(state.trainCycles, C.todayKey()), start = now?.end ? C.addDays(now.end, 1) : C.todayKey();
    go({ p: 'cycle', kind: 'weeks', d: { name: '', start, end: Y.endAfter(start, 8) } });
  },
  trCycleEdit: (b) => { const { name, start, end } = find(b.dataset.id); go({ p: 'cycle', id: b.dataset.id, kind: Y.endKind({ start, end }), d: { name, start, end } }); },
  trCycleKind: (b) => { const { d } = page(), kind = b.dataset.v; edit({ end: Y.endFor(kind, d, C.todayKey()) }); page().kind = kind; render(); },
  trCycleLen: (b) => { const { d } = page(); edit({ end: Y.endAfter(d.start, Math.min(MAX, Math.max(1, Y.weeksIn(d) + +b.dataset.n))) }); drawCycle(); },
  trCycleSave: () => saveCycle(),
  trCycleDel: () => deleteCycle(),
};
document.addEventListener('input', ({ target: el }) => { if (el.id === 'cyName') edit({ name: el.value }); });
document.addEventListener('change', ({ target: el }) => {
  const k = el.dataset?.cyDay; if (!k) return;
  const { d, kind } = page(); // cleared, it stays as it was
  if (el.value) edit(k === 'start' ? Y.restart(d, el.value, kind) : { end: el.value < d.start ? d.start : el.value });
  drawCycle();
});
