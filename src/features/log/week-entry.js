// Back-fill a whole week at once.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { dev, measIcon, wo } from '../../app/metrics.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { P, ui } from '../../app/state.js';
import { n1, unitAttrs, unitBtn } from '../../app/units.js';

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
      <span class="inp sm"><input name="w_${d}" ${unitAttrs('mass', e.w, { eg: ['—', '—'] })} ${d > today ? 'disabled' : ''}>${unitBtn('mass')}</span></label>`;
  }).join('');
  const f = (name, label, val) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" ${unitAttrs('len', val)}>${unitBtn('len')}</div></label>`;
  openSheet(`<form data-form="week" autocomplete="off">
    ${sheetHead('Week entry', 'Fill in a whole week at once. Blank fields are left as they are.')}
    <div class="date-row">
      <button type="button" class="icon-btn" data-act="weekShift" data-n="-7" aria-label="Previous week">${I.chevL}</button>
      <div class="wk-t"><b>${C.fmtRange(ws, days[6])}</b><input type="date" value="${ws}" max="${today}" data-act-change="weekDate" aria-label="Pick any day in the week"></div>
      <button type="button" class="icon-btn" data-act="weekShift" data-n="7" aria-label="Next week" ${days[6] >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    <div class="wrows">${rows}</div>
    ${wo() || !p.sex ? '' : `<div class="meas static"><div class="meas-h">${measIcon()}<b>${dev() ? 'Body fat' : 'Tape measurements'}</b>
      <select name="md">${days.filter((d) => d <= today).map((d) => `<option value="${d}" ${d === md ? 'selected' : ''}>${C.fmtDate(d, { wd: true })}</option>`).join('')}</select></div>
      <div class="grid2">${dev()
    ? `<label class="field"><span class="lab">Body fat</span><div class="inp"><input name="bf" inputmode="decimal" value="${me.bf != null ? n1(me.bf) : ''}"><span class="suf">%</span></div></label>${f('waist', 'Waist <small class="muted">(optional)</small>', me.waist)}`
    : `${f('neck', 'Neck', me.neck)}${f('waist', 'Waist', me.waist)}${p.sex === 'female' ? f('hip', 'Hip', me.hip) : ''}`}</div></div>`}
    <button class="btn primary big" type="submit">Save week</button></form>`);
}
