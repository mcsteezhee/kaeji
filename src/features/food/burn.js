// Extra burn: calories burned on top of the usual week (a long run, a match). It adds to the week's bonus, never to the daily goal.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { eName, eU, parseNum, unitAttrs } from '../../app/units.js';
import { kc, logSub } from './food.js';

export const dayBurn = (d) => state.burn?.[d] || [];

// The day's extra burn, under its meals. Tap to edit, swipe left to delete.
export function burnRows(d) {
  const its = dayBurn(d); if (!its.length) return '';
  return `<section class="card fg burn"><div class="fg-in"><div class="fg-h"><h2>Extra burn</h2><span>Adds to your bonus</span></div>
    ${its.map((x) => `<div class="fi-sw"><div class="fi-rev" aria-hidden="true">Delete${I.trash}</div><div class="fi" role="button" tabindex="0" data-act="burn" data-date="${d}" data-id="${x.id}"><span class="fi-n"><span class="fi-t">${esc(x.note || 'Extra burn')}</span></span><span class="fi-g"></span><b class="fi-k">+${kc(x.kcal)}</b></div></div>`).join('')}</div></section>`;
}

// The − and + beside the number: to the next 50 kcal or 200 kJ.
export function stepBurn(n) {
  const el = $('.bn-n input'), by = eU() === 'kJ' ? 200 : 50, v = parseNum(el.value) || 0;
  const next = Math.max(0, n > 0 ? (Math.floor(v / by) + 1) * by : (Math.ceil(v / by) - 1) * by);
  el.value = next || '';
}

export function openBurn(date, id) {
  ui.sheet = 'burn';
  const x = id ? dayBurn(date).find((i) => i.id === id) : null;
  // No autofocus: on iOS the keyboard it opens covers the box. Tapping the box moves the sheet up.
  openSheet(`<form data-form="burn" data-date="${date}" ${x ? `data-id="${x.id}"` : ''} autocomplete="off">
    ${x ? sheetHead('Edit extra burn', C.fmtDate(date, { wd: true, year: true })) : sheetHead('Extra burn', logSub(date))}
    <div class="bn-n"><button type="button" class="bn-s" data-act="burnStep" data-n="-1" aria-label="Less">${I.minus}</button>
      <label><input name="kcal" ${unitAttrs('energy', x?.kcal, { eg: ['0', '0'] })} maxlength="6" aria-label="${eName()} burned"><small>${eU()}</small></label>
      <button type="button" class="bn-s" data-act="burnStep" data-n="1" aria-label="More">${I.plus}</button></div>
    <label class="field"><span class="lab">Notes <small class="muted">(optional)</small></span><input name="note" maxlength="40" value="${esc(x?.note || '')}" placeholder="e.g. Long run"></label>
    <p class="muted sm bn-h">Only what’s on top of your usual week. From a watch, use active calories, not total.</p>
    <div class="row-btns">
      ${x ? `<button type="button" class="btn danger ghost" data-act="burnDel" data-date="${date}" data-id="${x.id}" aria-label="Delete">${I.trash}</button>` : ''}
      <button class="btn primary big grow" type="submit">${x ? 'Save' : 'Add to bonus'}</button>
    </div></form>`);
}
