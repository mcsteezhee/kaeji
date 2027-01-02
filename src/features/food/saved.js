// Saved meals: name a meal you eat often, then add it to any day's breakfast, lunch, dinner or snacks in one tap.
import { state, save } from '../../lib/store.js';
import * as L from '../../lib/foods.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { esc, ui } from '../../app/state.js';
import { addTick, loadFoods, myFood, openFoodList } from './list.js';
import { drawLog, mealTick, rowHTML, tickBox, tickFoot, tickedItems } from './log-sheet.js';

const newId = () => Math.random().toString(36).slice(2, 9);
const plain = (x) => ({ name: x.name, g: x.g ?? null, kcal: x.kcal, p: x.p || 0, c: x.c || 0, f: x.f || 0, ...(x.fid ? { fid: x.fid } : {}) });
export const savedMeals = () => state.meals || (state.meals = []);

/* ---------- the Saved tab of the Log food sheet ---------- */
// One tick adds the whole meal.
export function openSaved() {
  leaveMeal();
  ui.sheet = 'saved'; ui.flPick = null;
  const list = savedMeals();
  const row = (s) => { const on = mealTick(s.id); return `<div class="lf-row sv-row ${on ? 'on' : ''}">${rowHTML({ act: 'savedUse', id: s.id, name: s.name, kcal: F.totals(s.items).kcal, on: on && I.check, bare: true, sub: s.items.map((x) => x.name).join(', ') })}
      <button type="button" class="sv-pen" data-act="savedEdit" data-id="${s.id}" aria-label="Edit ${esc(s.name)}">${I.edit}</button><button type="button" class="lf-off" data-act="savedUse" data-id="${s.id}" tabindex="-1" aria-hidden="true">${tickBox(on && I.check)}</button></div>`; };
  drawLog('saved', { foot: tickFoot(), body: `${list.map(row).join('') || '<p class="lf-note">No saved meals yet. Save one from any meal with <b>Save as meal</b>, or make a new one below.</p>'}
    <button type="button" class="lf-add" data-act="savedNew">${I.plus}<span>New saved meal</span></button>` });
}

/* ---------- make or change one ---------- */
// The same page as Search, with the meal's name on top and its own ticks: what is ticked is what is in it. While it is open,
// ui.toMeal is the meal: { id, back, name, ticks, was, logQ }. id: the saved meal being changed, or null. back: it was opened from
// the Saved tab. was: the meal as it was opened, to tell whether anything changed. logQ: what was being searched for in Log food.
const asText = (d) => JSON.stringify([d.name.trim(), tickedItems().map(plain)]);

function enterMeal(d) {
  ui.toMeal = d; d.logQ = ui.flQ; ui.flQ = ''; ui.flPick = null;
}
export function leaveMeal() {
  if (!ui.toMeal) return;
  ui.flQ = ui.toMeal.logQ; ui.toMeal = null; ui.flPick = null;
}

// items: a logged meal's items to start from. id: an existing saved meal.
export async function openSavedEdit({ id = null, items = [], name = '', back = true } = {}) {
  const sheet = ui.sheet, s = id ? savedMeals().find((m) => m.id === id) : null, list = (s ? s.items : items).map(plain);
  if (list.some((x) => x.fid)) await loadFoods().catch(() => {});
  if (ui.sheet !== sheet) return; // something else was opened while loading
  enterMeal({ id, back, name: s ? s.name : name, ticks: [] });
  for (const x of list) {
    // A food from the list keeps its servings. Anything else, or the same food again, scales from its own numbers.
    const f = x.fid && !ui.toMeal.ticks.some((t) => t.id === x.fid) && myFood(x.fid), n = f && L.servingsOf(f, x);
    Object.assign(n ? addTick(x.fid) : addTick(null, x), { raw: x, n: n || 1, at: n || 1, had: true });
  }
  ui.toMeal.was = asText(ui.toMeal);
  openFoodList();
}

// A new meal that was closed before saving is still there next time (ui.newMeal), until it is saved or discarded.
export function openNewSaved() {
  enterMeal(ui.newMeal || (ui.newMeal = { id: null, back: true, name: '', ticks: [] }));
  openFoodList();
}
// Whether closing it now would lose something.
export const mealChanged = () => { const d = ui.toMeal; return d !== ui.newMeal && asText(d) !== d.was; };

// The top of that page. sub: a food is being written in or corrected; Back at the bottom returns to the meal.
export const mealBar = (sub) => { const d = ui.toMeal; return sub ? '<span></span>' : d.back ? `<button type="button" class="lf-from" data-act="savedBack" aria-label="Back to Saved">${I.chevL}Saved</button>` : '<b class="lf-from">Save as meal</b>'; };
export const mealHead = () => `<div class="lf-head"><div class="sv-name"><input id="svName" value="${esc(ui.toMeal.name)}" maxlength="40" placeholder="Name this meal" aria-label="Name of the meal" autocomplete="off" enterkeyhint="done" data-size="${nameSize(ui.toMeal.name)}"><i class="lf-cur"></i></div><p id="svSum"></p></div>`;
// A long name is written smaller, so more of it shows.
export const nameSize = (s) => (s.length > 24 ? 3 : s.length > 18 ? 2 : 1);
export const mealSum = (items) => {
  const t = F.totals(items), g = (k, l) => `<span>${l} ${Math.round(t[k])} g</span>`;
  return items.length ? `<b>${items.length} ${items.length === 1 ? 'food' : 'foods'}</b>${g('p', 'Protein')}${g('c', 'Carbs')}${g('f', 'Fat')}` : 'Eat it often? Save it, then log it in one tick.';
};
export const mealFoot = () => { const d = ui.toMeal; return `<div class="lf-btns">${d.id || d === ui.newMeal ? `<button type="button" class="lf-del ${d.id ? 'stays' : ''}" data-act="savedDelete">${d.id ? 'Delete' : 'Discard'}</button>` : ''}${tickFoot('savedSave')}</div>`; };

// Returns an error message, or null once saved.
export function commitSavedEdit() {
  const d = ui.toMeal, name = d.name.trim(), items = tickedItems().map(plain);
  if (!name) return 'Give the meal a name';
  if (!items.length) return 'Add at least one food';
  const s = d.id && savedMeals().find((m) => m.id === d.id);
  if (s) Object.assign(s, { name, items }); else savedMeals().push({ id: newId(), name, items });
  save();
  return null;
}

export function deleteSaved(id) {
  state.meals = savedMeals().filter((m) => m.id !== id);
  save();
}
