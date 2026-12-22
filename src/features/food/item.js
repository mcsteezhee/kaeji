// Add or edit one food item by hand.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { eName, eU, unitAttrs } from '../../app/units.js';
import { dayFood, foodTabs, logSub } from './food.js';

/* ---------- add or edit one item by hand ---------- */
// now: the item as it stands on the amount screen, if that is where this was opened from.
export function openFoodItem(date, id, meal, now = null) {
  ui.sheet = 'foodItem';
  const x = id ? { ...dayFood(date).find((i) => i.id === id), ...now } : null;
  const m = x?.meal || meal || ui.draftMeal || F.mealFor();
  const f = (name, label, val, suf, mode = 'decimal') => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="${mode}" value="${val ?? ''}"><span class="suf">${suf}</span></div></label>`;
  openSheet(`<form data-form="food" data-date="${date}" ${x ? `data-id="${x.id}"` : ''} autocomplete="off">
    ${x ? sheetHead('Edit food', C.fmtDate(date, { wd: true, year: true })) : sheetHead('Log food', logSub(date)) + foodTabs('manual')}
    <label class="field"><span class="lab">Food</span><input name="name" value="${esc(x?.name || '')}" placeholder="e.g. Greek yoghurt" ${x ? '' : 'autofocus'}></label>
    <div class="grid2">${f('g', 'Portion', x?.g, 'g')}<label class="field"><span class="lab">${eName()}</span><div class="inp"><input name="kcal" ${unitAttrs('energy', x?.kcal)}><span class="suf">${eU()}</span></div></label></div>
    <div class="grid3">${f('p', 'Protein', x?.p, 'g')}${f('c', 'Carbs', x?.c, 'g')}${f('f', 'Fat', x?.f, 'g')}</div>
    ${!x && ui.mealLocked ? `<input type="hidden" name="meal" value="${m}">` : `<div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([v, l]) => `<label class="mp"><input type="radio" name="meal" value="${v}" ${v === m ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>`}
    <div class="row-btns">
      ${x ? `<button type="button" class="btn danger ghost" data-act="foodDel" data-date="${date}" data-id="${x.id}">${I.trash}</button>` : ''}
      <button class="btn primary big grow" type="submit">${x ? 'Save' : 'Add'}</button>
    </div></form>`);
}
