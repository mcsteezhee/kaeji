// Edit one logged food by hand, or write in a food that isn't on the list.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { eName, eU, unitAttrs } from '../../app/units.js';
import { dayFood } from './food.js';
import { itemOf } from './list.js';
import { drawLog, mealWord } from './log-sheet.js';

/* ---------- edit a logged item by hand ---------- */
// now: the item as it stands on the amount screen, if that is where this was opened from.
export function openFoodItem(date, id, now = null) {
  ui.sheet = 'foodItem';
  const x = { ...dayFood(date).find((i) => i.id === id), ...now };
  const f = (name, label, val) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="decimal" value="${val ?? ''}"><span class="suf">g</span></div></label>`;
  openSheet(`<form data-form="food" data-date="${date}" data-id="${id}" autocomplete="off">
    ${sheetHead('Edit food', C.fmtDate(date, { wd: true, year: true }))}
    <label class="field"><span class="lab">Food</span><input name="name" value="${esc(x.name || '')}" placeholder="e.g. Greek yoghurt"></label>
    <div class="grid2">${f('g', 'Portion', x.g)}<label class="field"><span class="lab">${eName()}</span><div class="inp"><input name="kcal" ${unitAttrs('energy', x.kcal)}><span class="suf">${eU()}</span></div></label></div>
    <div class="grid3">${f('p', 'Protein', x.p)}${f('c', 'Carbs', x.c)}${f('f', 'Fat', x.f)}</div>
    <div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([v, l]) => `<label class="mp"><input type="radio" name="meal" value="${v}" ${v === x.meal ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
    <div class="row-btns">
      <button type="button" class="btn danger ghost" data-act="foodDel" data-date="${date}" data-id="${id}">${I.trash}</button>
      <button class="btn primary big grow" type="submit">Save</button>
    </div></form>`);
}

/* ---------- write one in, on the Search tab ---------- */
// t: a ticked food that isn't on the list, to correct its numbers. Otherwise a new one, named after what was searched for.
export function openWriteIn(t = null) {
  ui.sheet = 'writeIn'; ui.writeIn = t;
  const x = t && itemOf(t), q = (ui.flQ || '').trim(), name = x ? x.name : q && q[0].toUpperCase() + q.slice(1);
  const f = (k, label, val, attrs, suf = 'g') => `<label class="wi-f"><span>${label}</span><span class="wi-i"><input name="${k}" ${attrs || `inputmode="decimal" value="${val || ''}" placeholder="0"`} autocomplete="off"><small>${suf}</small></span></label>`;
  drawLog('list', { cls: 'write-in',
    body: `<form data-form="writeIn" id="writeIn" autocomplete="off">
      <input name="name" class="wi-name" value="${esc(name || '')}" maxlength="60" placeholder="What was it?" aria-label="Food">
      <div class="wi-kcal">${f('kcal', eName(), null, unitAttrs('energy', x?.kcal, { eg: ['0', '0'] }), eU())}</div>
      <div class="wi-grid">${f('g', 'Portion', x?.g)}${f('p', 'Protein', x?.p)}${f('c', 'Carbs', x?.c)}${f('f', 'Fat', x?.f)}</div>
      <p class="lf-note">Only the ${eName().toLowerCase()} are needed. Leave the rest if you don’t know.</p></form>`,
    foot: `<i class="lf-zig"></i><div class="lf-btns"><button type="button" class="lf-back" data-act="lfList" aria-label="Back">${I.chevL}</button><button class="lf-go" type="submit" form="writeIn" ${t ? '' : 'data-to-meal="Add to"'}>${t ? 'Save' : `Add to ${mealWord()}`}</button></div>` });
  if (!t) $(name ? '#writeIn [name="kcal"]' : '#writeIn [name="name"]').focus({ preventScroll: true });
}
