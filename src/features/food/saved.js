// Saved meals: name a meal you eat often, then add it to any day's breakfast, lunch, dinner or snacks in one tap.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { parseNum } from '../../app/units.js';
import { foodDay, foodTabs, kc, logSub } from './food.js';

const newId = () => Math.random().toString(36).slice(2, 9);
const plain = (x) => ({ name: x.name, g: x.g ?? null, kcal: x.kcal, p: x.p || 0, c: x.c || 0, f: x.f || 0 });
export const savedMeals = () => state.meals || (state.meals = []);

/* ---------- the Saved tab of the Log food sheet ---------- */
export function openSaved() {
  ui.sheet = 'saved';
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  const list = savedMeals(), date = foodDay();
  openSheet(`${sheetHead('Log food', logSub(date))}${foodTabs('saved')}
    ${ui.mealLocked ? '' : `<div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([m, l]) => `<button class="mp ${ui.draftMeal === m ? 'on' : ''}" data-act="savedMeal" data-v="${m}" aria-pressed="${ui.draftMeal === m}">${l}</button>`).join('')}</div></div>`}
    <div class="sv-list">${list.length ? list.map((s) => `<div class="sv">
      <button class="sv-use" data-act="savedUse" data-id="${s.id}"><span class="sv-n"><b>${esc(s.name)}</b><small>${s.items.length} item${s.items.length > 1 ? 's' : ''} · ${s.items.map((x) => esc(x.name)).join(', ')}</small></span><span class="sv-k">${kc(F.totals(s.items).kcal)}<small>kcal</small></span></button>
      <button class="icon-btn sm" data-act="savedEdit" data-id="${s.id}" aria-label="Edit ${esc(s.name)}">${I.edit}</button></div>`).join('') : `<p class="muted sm">No saved meals yet. Save one from any meal with <b>Save as meal</b>, or make a new one below.</p>`}</div>
    <button class="btn big" data-act="savedNew">${I.plus} New saved meal</button>`, 'food-ai');
}

/* ---------- create or edit one ---------- */
// items: the meal's items to start from (or none). id: an existing saved meal. back: return to the Saved tab afterwards.
export function openSavedEdit({ id = null, items = [], name = '', back = true } = {}) {
  const s = id ? savedMeals().find((m) => m.id === id) : null;
  ui.sheet = 'savedEdit';
  ui.savedDraft = { id, back, name: s ? s.name : name, items: (s ? s.items : items).map(plain) };
  if (!ui.savedDraft.items.length) ui.savedDraft.items.push({ name: '', g: null, kcal: null, p: 0, c: 0, f: 0 });
  drawSavedEdit();
}

export function drawSavedEdit() {
  const d = ui.savedDraft; if (!d) return;
  const num = (i, k, v, l) => `<label><small>${l}</small><input data-si="${i}" data-sk="${k}" inputmode="decimal" value="${v ? v : v === 0 && k === 'kcal' ? 0 : ''}"></label>`;
  openSheet(`${sheetHead(d.id ? 'Edit saved meal' : 'Save as a meal', 'Reuse it any day')}
    <label class="field"><span class="lab">Name</span><input id="svName" value="${esc(d.name)}" placeholder="e.g. Usual breakfast" autocomplete="off"></label>
    <div class="fd-rows">${d.items.map((x, i) => `<div class="fd-item">
      <div class="fd-top"><input data-si="${i}" data-sk="name" value="${esc(x.name)}" placeholder="Food" aria-label="Food"><button class="fd-x" data-act="savedDelItem" data-i="${i}" aria-label="Remove">${I.x}</button></div>
      <div class="fd-nums">${num(i, 'g', x.g, 'g')}${num(i, 'kcal', x.kcal, 'kcal')}${num(i, 'p', x.p, 'Prot')}${num(i, 'c', x.c, 'Carb')}${num(i, 'f', x.f, 'Fat')}</div></div>`).join('')}</div>
    <button class="btn" data-act="savedAddItem">${I.plus} Add food</button>
    <div class="row-btns">${d.id ? `<button type="button" class="btn danger ghost" data-act="savedDelete" aria-label="Delete saved meal">${I.trash}</button>` : ''}<button class="btn primary big grow" data-act="savedSave">Save</button></div>`, 'food-ai');
}

export function syncSavedEdit() {
  const d = ui.savedDraft; if (!d) return;
  const nm = $('#svName'); if (nm) d.name = nm.value.trim().slice(0, 40);
  document.querySelectorAll('[data-si]').forEach((el) => {
    const x = d.items[+el.dataset.si]; if (!x) return;
    const k = el.dataset.sk;
    if (k === 'name') x.name = el.value.trim().slice(0, 60);
    else { const n = parseNum(el.value); x[k] = n == null || Number.isNaN(n) ? (k === 'kcal' || k === 'g' ? null : 0) : n; }
  });
}

// Returns an error message, or null once saved.
export function commitSavedEdit() {
  syncSavedEdit();
  const d = ui.savedDraft, items = d.items.filter((x) => x.name && x.kcal != null);
  if (!d.name) return 'Give the meal a name';
  if (!items.length) return 'Add at least one food with calories';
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
