// Back-fill a whole week at once.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { dev, measIcon, wo } from '../../app/metrics.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { P, ui } from '../../app/state.js';
import { lU, mU, n1, rawW, toLen } from '../../app/units.js';

// The field that marks the week's measurement day: typed-in body fat, or the tape's neck.
export const weekMeasKey = () => (dev() ? 'bf' : 'neck');

/* ---------- a whole week (back-fill) ---------- */
export function openWeek(date) {
  ui.sheet = 'week';
  const p = P();
  const ws = C.weekStartOf(date || C.todayKey(), p.weekStart);
  ui.weekDate = ws;
  const today = C.todayKey();
  const days = [...Array(7)].map((_, i) => C.addDays(ws, i));
  const md = days.find((d) => state.entries[d]?.[weekMeasKey()] != null) || days.find((d) => C.dow(d) === p.measureDay) || days[6];
  const me = state.entries[md] || {};
  const rows = days.map((d) => {
    const e = state.entries[d] || {};
    return `<label class="wrow ${d > today ? 'fut' : ''}"><span><b>${C.DOW[C.dow(d)].slice(0, 3)}</b> <span class="muted">${C.fmtDate(d)}</span></span>
      <span class="inp sm"><input name="w_${d}" inputmode="decimal" value="${rawW(e.w)}" ${d > today ? 'disabled' : ''} placeholder="—"><span class="suf">${mU()}</span></span></label>`;
  }).join('');
  const f = (name, label, val, unit = lU()) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="decimal" value="${val != null ? n1(val) : ''}"><span class="suf">${unit}</span></div></label>`;
  openSheet(`<form data-form="week" autocomplete="off">
    ${sheetHead('Week entry', 'Fill in a whole week at once. Blank fields are left as they are.')}
    <div class="date-row">
      <button type="button" class="icon-btn" data-act="weekShift" data-n="-7" aria-label="Previous week">${I.chevL}</button>
      <div class="wk-t"><b>${C.fmtRange(ws, days[6])}</b><input type="date" value="${ws}" max="${today}" data-act-change="weekDate" aria-label="Pick any day in the week"></div>
      <button type="button" class="icon-btn" data-act="weekShift" data-n="7" aria-label="Next week" ${days[6] >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    <div class="wrows">${rows}</div>
    ${wo() ? '' : `<div class="meas static"><div class="meas-h">${measIcon()}<b>${dev() ? 'Body fat' : 'Tape measurements'}</b>
      <select name="md">${days.filter((d) => d <= today).map((d) => `<option value="${d}" ${d === md ? 'selected' : ''}>${C.fmtDate(d, { wd: true })}</option>`).join('')}</select></div>
      <div class="grid2">${dev()
    ? `${f('bf', 'Body fat', me.bf, '%')}${f('waist', 'Waist <small class="muted">(optional)</small>', toLen(me.waist))}`
    : `${f('neck', 'Neck', toLen(me.neck))}${f('waist', 'Waist', toLen(me.waist))}${p.sex === 'female' ? f('hip', 'Hip', toLen(me.hip)) : ''}`}</div></div>`}
    <button class="btn primary big" type="submit">Save week</button></form>`);
}
