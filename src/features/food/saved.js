// Saved meals: name a meal you eat often, then add it to any day's breakfast, lunch, dinner or snacks in one tap.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { esc, ui } from '../../app/state.js';
import { eName, eU, unitAttrs } from '../../app/units.js';
import { MAC, foodDay, foodTabs, kc, logSub } from './food.js';
import { openAmountOf, openFoodList, openFoodPick } from './list.js';

const newId = () => Math.random().toString(36).slice(2, 9);
const plain = (x) => ({ name: x.name, g: x.g ?? null, kcal: x.kcal, p: x.p || 0, c: x.c || 0, f: x.f || 0, ...(x.fid ? { fid: x.fid } : {}) });
export const savedMeals = () => state.meals || (state.meals = []);

/* ---------- the Saved tab of the Log food sheet ---------- */
export function openSaved() {
  ui.sheet = 'saved';
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  const list = savedMeals(), date = foodDay();
  openSheet(`${sheetHead('Log food', logSub(date))}${foodTabs('saved')}
    ${ui.mealLocked ? '' : `<div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([m, l]) => `<button class="mp ${ui.draftMeal === m ? 'on' : ''}" data-act="savedMeal" data-v="${m}" aria-pressed="${ui.draftMeal === m}">${l}</button>`).join('')}</div></div>`}
    <div class="sv-list">${list.length ? list.map((s) => `<div class="sv">
      <button class="sv-use" data-act="savedUse" data-id="${s.id}"><span class="sv-n"><b>${esc(s.name)}</b><small>${s.items.length} item${s.items.length > 1 ? 's' : ''} · ${s.items.map((x) => esc(x.name)).join(', ')}</small></span><span class="sv-k">${kc(F.totals(s.items).kcal)}<small>${eU()}</small></span></button>
      <button class="icon-btn sm" data-act="savedEdit" data-id="${s.id}" aria-label="Edit ${esc(s.name)}">${I.edit}</button></div>`).join('') : `<p class="muted sm">No saved meals yet. Save one from any meal with <b>Save as meal</b>, or make a new one below.</p>`}</div>
    <button class="btn big" data-act="savedNew">${I.plus} New saved meal</button>`, 'food-ai');
}

/* ---------- create or edit one ---------- */
// ui.savedDraft: { id, back, name, items, at }. id: the saved meal being edited, or null. back: return to the Saved tab
// afterwards. at: the item being changed, or null when adding one.
const draftOf = (d) => ({ id: null, back: true, name: '', at: null, ...d, items: (d.items || []).map(plain) });

// items: a logged meal's items to start from. id: an existing saved meal.
export function openSavedEdit({ id = null, items = [], name = '', back = true } = {}) {
  const s = id ? savedMeals().find((m) => m.id === id) : null;
  ui.savedDraft = draftOf({ id, back, name: s ? s.name : name, items: s ? s.items : items });
  drawSavedEdit();
}

// A new meal that was closed before saving is still there next time (ui.newMeal), until it is saved or discarded.
export function openNewSaved() {
  ui.savedDraft = ui.newMeal || (ui.newMeal = draftOf({}));
  drawSavedEdit();
}

export function drawSavedEdit() {
  const d = ui.savedDraft; if (!d) return;
  ui.sheet = 'savedEdit'; ui.toMeal = false; ui.flPick = null; d.at = null;
  const t = F.totals(d.items), isNew = d === ui.newMeal;
  const g = (v) => `${Math.round(v || 0)} g`;
  const row = (x, i) => `<div class="sv"><button class="sv-use" data-act="savedItem" data-i="${i}"><span class="sv-n"><b>${esc(x.name)}</b><small>${x.g ? `${x.g} g · ` : ''}Protein ${g(x.p)} · Carbs ${g(x.c)} · Fat ${g(x.f)}</small></span><span class="sv-k">${kc(x.kcal)}<small>${eU()}</small></span></button>
      <button class="fd-x" data-act="savedDelItem" data-i="${i}" aria-label="Remove ${esc(x.name)}">${I.x}</button></div>`;
  const drop = d.id || (isNew && d.items.length);
  openSheet(`${sheetHead(d.id ? 'Edit saved meal' : isNew ? 'New saved meal' : 'Save as a meal', 'Reuse it any day')}
    <label class="field"><span class="lab">Name</span><input id="svName" value="${esc(d.name)}" maxlength="40" placeholder="e.g. Usual breakfast" autocomplete="off"></label>
    ${d.items.length ? `<div class="sv-list sv-edit">${d.items.map(row).join('')}</div>
    <div class="fl-tot"><span><small>${eName()}</small><b>${kc(t.kcal)}</b></span>${MAC.map(([k, l]) => `<span><small>${l}</small><b>${g(t[k])}</b></span>`).join('')}</div>`
    : '<p class="muted sm sv-none">Search for each food and the calories and macros fill in for you.</p>'}
    <button class="btn big" data-act="savedAddItem">${I.plus} Add food</button>
    <div class="row-btns">${drop ? `<button type="button" class="btn danger ghost" data-act="savedDelete" aria-label="${d.id ? 'Delete saved meal' : 'Discard this meal'}">${I.trash}</button>` : ''}<button class="btn primary big grow" data-act="savedSave">Save</button></div>`, 'food-ai');
}

/* ---------- the foods in it ---------- */
export function addSavedItem() {
  ui.toMeal = true; ui.flQ = '';
  openFoodList();
}

// Opens on the amount, so the calories and macros follow. "Edit by hand" there leads to the plain form.
export async function openSavedItem(i) {
  const d = ui.savedDraft, x = d?.items[i]; if (!x) return;
  const id = await openAmountOf(x); if (!id) return;
  ui.toMeal = true; d.at = i;
  openFoodPick(id);
}

// now: the item as it stands on the amount screen, if that is where this was opened from.
export function openByHand(now = null) {
  const d = ui.savedDraft, x = d.at != null ? now || d.items[d.at] : null;
  ui.sheet = 'savedItem';
  const f = (name, label, suf) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="decimal" value="${x?.[name] ?? ''}"><span class="suf">${suf}</span></div></label>`;
  openSheet(`<form data-form="savedItem" autocomplete="off">${sheetHead(x ? 'Edit food' : 'Enter manually', `${x ? 'In' : 'To'} ${esc(d.name) || 'your saved meal'}`)}
    <label class="field"><span class="lab">Food</span><input name="name" value="${esc(x ? x.name : ui.flQ || '')}" placeholder="e.g. Greek yoghurt"></label>
    <div class="grid2">${f('g', 'Portion', 'g')}<label class="field"><span class="lab">${eName()}</span><div class="inp"><input name="kcal" ${unitAttrs('energy', x?.kcal)}><span class="suf">${eU()}</span></div></label></div>
    <div class="grid3">${f('p', 'Protein', 'g')}${f('c', 'Carbs', 'g')}${f('f', 'Fat', 'g')}</div>
    <div class="row-btns fl-btns"><button type="button" class="btn ghost" data-act="flBack" aria-label="Back">${I.chevL}</button><button class="btn primary grow" type="submit">${x ? 'Save' : 'Add to meal'}</button></div></form>`, 'food-ai');
}

// Puts a finished food into the meal: in place of the one being changed, or at the end.
export function putSavedItem(it) {
  const d = ui.savedDraft;
  if (d.at != null) d.items[d.at] = plain(it); else d.items.push(plain(it));
  ui.flQ = '';
  drawSavedEdit();
}

// Returns an error message, or null once saved.
export function commitSavedEdit() {
  const d = ui.savedDraft, items = d.items;
  d.name = d.name.trim();
  if (!d.name) return 'Give the meal a name';
  if (!items.length) return 'Add at least one food';
  const list = savedMeals();
  if (d.id) { const s = list.find((m) => m.id === d.id); if (s) { s.name = d.name; s.items = items.map(plain); } }
  else list.push({ id: newId(), name: d.name, items: items.map(plain) });
  save();
  return null;
}

export function deleteSaved(id) {
  state.meals = savedMeals().filter((m) => m.id !== id);
  save();
}
