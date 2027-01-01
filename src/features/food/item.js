// Write in a food that isn't on the list, or correct the numbers of one that was written in or logged.
import { I } from '../../components/icons.js';
import { $, esc, ui } from '../../app/state.js';
import { eName, eU, unitAttrs } from '../../app/units.js';
import { itemOf, numField } from './list.js';
import { drawLog, mealWord } from './log-sheet.js';

// t: a ticked food that isn't on the list, or a logged one (ui.flPick with `edit`), to correct its numbers. Otherwise a new one,
// named after what was searched for. code: the barcode it is kept under, for the next scan.
export function openWriteIn(t = null, code = null) {
  ui.sheet = 'writeIn'; ui.writeIn = t; ui.writeCode = code || t?.code || null;
  const x = t && itemOf(t), q = (ui.flQ || '').trim(), name = x ? x.name : q && q[0].toUpperCase() + q.slice(1);
  const f = (k, label, val) => numField(k, label, 'g', `inputmode="decimal" value="${val || ''}" placeholder="0"`);
  drawLog(t?.edit ? 'edit' : 'list', { cls: 'write-in',
    body: `<form data-form="writeIn" id="writeIn" autocomplete="off">
      <input name="name" class="wi-name" value="${esc(name || '')}" maxlength="60" placeholder="What was it?" aria-label="Food">
      <div class="wi-kcal">${numField('kcal', eName(), eU(), unitAttrs('energy', x?.kcal, { eg: ['0', '0'] }))}</div>
      <div class="wi-grid">${f('g', 'Portion', x?.g)}${f('p', 'Protein', x?.p)}${f('c', 'Carbs', x?.c)}${f('f', 'Fat', x?.f)}</div>
      <p class="lf-note">${code ? 'Kept on this phone for your next scan. ' : ''}Only the ${eName().toLowerCase()} are needed. Leave the rest if you don’t know.</p></form>`,
    foot: `<div class="lf-btns"><button type="button" class="lf-back" data-act="${t?.edit ? 'flBack' : 'lfList'}" aria-label="Back">${I.chevL}</button><button class="lf-go" type="submit" form="writeIn" ${t || ui.toMeal ? '' : 'data-to-meal="Add to"'}>${t ? 'Save' : ui.toMeal ? 'Add to meal' : `Add to ${mealWord()}`}</button></div>` });
  if (!t) $(name ? '#writeIn [name="kcal"]' : '#writeIn [name="name"]').focus({ preventScroll: true });
}
