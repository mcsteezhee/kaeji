// The Search tab of the Log food sheet: search the starter food list, pick a portion, and correct a food's numbers.
// The list (src/data/foods.js) is loaded the first time the tab opens, so it never slows down app start.
import { state } from '../../lib/store.js';
import * as L from '../../lib/foods.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { eDp, eName, eU, fromEnergy, parseNum, toEnergy, unitAttrs } from '../../app/units.js';
import { foodDay, foodTabs, kc, logSub } from './food.js';

let FOODS = null;
export async function loadFoods() {
  if (!FOODS) ({ FOODS } = await import('../../data/foods.js'));
  return FOODS;
}

export const foodById = (id) => FOODS?.find((f) => f.id === id) || past.get(id) || null;
// The food with this user's own numbers on top.
export const myFood = (id) => { const f = foodById(id); return f && L.withEdit(f, state.foodEdits); };

// Foods logged lately, shown before anything is typed. Those that aren't on the list are kept here so they can be picked.
const past = new Map();
function recent() {
  const list = L.recentFoods(state.food, myFood);
  list.forEach((f) => { if (f.id.startsWith('log:')) past.set(f.id, f); });
  return list;
}

// Opens the amount screen on an item logged or saved earlier, so its calories and macros follow the amount.
// A food from the list keeps its servings; anything else, or one changed by hand, scales from its own numbers.
// extra: { edit: { date, id } } when the item is in the day's log.
export async function openAmountOf(x, extra = {}) {
  const sheet = ui.sheet, draft = ui.savedDraft;
  if (x.fid) await loadFoods().catch(() => {});
  if (ui.sheet !== sheet || ui.savedDraft !== draft) return false; // something else was opened while loading
  let f = x.fid && myFood(x.fid), n = f && L.servingsOf(f, x);
  if (!n) { f = { ...L.loggedAsFood(x), id: 'log:#edit' }; past.set(f.id, f); n = 1; }
  ui.flPick = { id: f.id, n, ...extra };
  return f.id;
}

// "1 plate · 480 g", or just "100 g" when the serving already is a weight.
const servingText = (f) => esc(/\d\s*g$/.test(f.serving) || !f.g ? f.serving : `${f.serving} · ${f.g} ${f.u || 'g'}`);
const mealPick = (act) => (ui.mealLocked || ui.toMeal ? '' : `<div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([m, l]) => `<button class="mp ${ui.draftMeal === m ? 'on' : ''}" data-act="${act}" data-v="${m}" aria-pressed="${ui.draftMeal === m}">${l}</button>`).join('')}</div></div>`);

/* ---------- search ---------- */
// ui.toMeal: search and the amount screen are adding to a saved meal being made (saved.js), not to the day's log.
export async function openFoodList() {
  ui.sheet = 'foodList';
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  const head = ui.toMeal ? sheetHead('Add food', `To ${esc(ui.savedDraft.name) || 'your saved meal'}`) : `${sheetHead('Log food', logSub(foodDay()))}${foodTabs('list')}`;
  if (!FOODS) {
    openSheet(`${head}<p class="muted sm">Loading the food list…</p>`, 'food-ai');
    try { await loadFoods(); } catch { openSheet(`${head}<p class="muted sm">Couldn’t load the food list. Check for updates in Settings, then try again.</p>`, 'food-ai'); return; }
    if (ui.sheet !== 'foodList') return; // closed or switched tab while loading
  }
  openSheet(`${head}${mealPick('flMeal')}
    <label class="field fl-q"><input id="flQ" type="search" aria-label="Search foods" value="${esc(ui.flQ || '')}" placeholder="e.g. chicken rice, kopi, prata" autocomplete="off" enterkeyhint="search"></label>
    <div id="flRes" class="sv-list fl-res"></div>
    ${ui.toMeal ? `<p class="fl-hand"><button class="link" data-act="savedByHand">Enter manually</button></p>` : ''}`, 'food-ai');
  drawFoodResults();
  if (!ui.flQ) $('#flQ')?.focus({ preventScroll: true });
}

// Redraws only the results, so the search box keeps focus while typing.
export function drawFoodResults() {
  const box = $('#flRes'); if (!box || !FOODS) return;
  const q = ui.flQ || '';
  const list = q.trim() ? L.searchFoods(FOODS, q).map((f) => L.withEdit(f, state.foodEdits)) : recent();
  const row = (f) => `<div class="sv"><button class="sv-use" data-act="flPick" data-id="${f.id}"><span class="sv-n"><b>${esc(f.name)}</b><small>${servingText(f)}${f.edited ? ' · <i class="fl-ed">your numbers</i>' : ''}</small></span><span class="sv-k">${kc(f.kcal)}<small>${eU()}</small></span></button></div>`;
  box.innerHTML = list.length
    ? `${q.trim() ? '' : '<p class="lab fl-h">Recent</p>'}${list.map(row).join('')}`
    : q.trim() ? `<p class="muted sm">Nothing found for “${esc(q.trim())}”. Try another spelling, or ${ui.toMeal ? 'enter it manually' : 'log it under <b>Manually</b>'}.</p>`
      : '<p class="muted sm">Type a food or drink. Hawker dishes, kopi and teh, snacks and basics are all here.</p>';
}

/* ---------- one food: how much, which meal ---------- */
// ui.flPick: { id, edit?: { date, id } of the logged item being changed, n: servings (exact, never rounded), over?: { kcal, p, c, f } per serving, for this entry only }
export function openFoodPick(id) {
  const f = myFood(id); if (!f) return;
  ui.sheet = 'foodPick';
  if (ui.flPick?.id !== id) ui.flPick = { id, n: 1 };
  drawFoodPick();
}

// The picked food, with the numbers corrected for this entry if there are any, else the user's remembered ones.
function pickedFood() {
  const s = ui.flPick, base = s && foodById(s.id); if (!base) return null;
  return s.over ? L.withEdit(base, { [s.id]: L.cleanEdit(base, s.over) }) : myFood(s.id);
}

export function drawFoodPick() {
  const s = ui.flPick, f = pickedFood(); if (!f) return;
  ui.sheet = 'foodPick';
  const it = L.portion(f, s.n), v = fieldText(f, s.n);
  const changing = s.edit || (ui.toMeal && ui.savedDraft.at != null);
  const link = changing ? ['flByHand', 'Edit by hand'] : past.has(f.id) ? null : ['flEdit', 'Correct nutrition'];
  const mac = (k, label) => `<span><small>${label}</small><b data-tot="${k}">${Math.round(it[k])} g</b></span>`;
  openSheet(`${sheetHead(esc(f.name), `${servingText(f)} · ${kc(f.kcal)} ${eU()}${f.edited ? (s.over ? ' (this entry)' : ' (your numbers)') : ''}${link ? ` · <button class="link fl-edit" data-act="${link[0]}">${link[1]}</button>` : ''}`)}
    ${mealPick('flPickMeal')}
    <div class="fl-how" role="group" aria-label="How much?">
      <div class="fl-amt"><div class="fl-step"><button class="icon-btn" data-act="flStep" data-d="-1" aria-label="Less">−</button><input id="flN" inputmode="decimal" value="${v.flN}" placeholder="0" autocomplete="off" aria-label="Servings"><button class="icon-btn" data-act="flStep" data-d="1" aria-label="More">${I.plus}</button></div>
      <span class="muted sm">${esc(unitOf(f.serving))}</span>
      ${f.g ? `<label class="inp sm fl-g"><input id="flGrams" inputmode="decimal" value="${v.flGrams}" placeholder="0" autocomplete="off" aria-label="Or ${f.u === 'ml' ? 'millilitres' : 'grams'}"><span class="suf">${f.u || 'g'}</span></label>` : ''}</div></div>
    <div class="fl-tot"><label><small>${eName()}</small>${f.kcal ? `<input id="flKcal" inputmode="decimal" value="${v.flKcal}" placeholder="0" autocomplete="off">` : '<b>0</b>'}</label>${mac('p', 'Protein')}${mac('c', 'Carbs')}${mac('f', 'Fat')}</div>
    ${f.src === 'ai' ? '<p class="muted sm fl-from">From your AI’s reply. Adjust it if it looks off.</p>' : ''}
    <div class="row-btns fl-btns">${s.edit ? `<button class="btn danger ghost" data-act="foodDel" data-date="${s.edit.date}" data-id="${s.edit.id}" aria-label="Delete">${I.trash}</button>` : `<button class="btn ghost" data-act="flBack" aria-label="Back">${I.chevL}</button>`}<button class="btn primary grow" data-act="flAdd">${changing ? 'Save' : ui.toMeal ? 'Add to meal' : 'Add'}</button></div>`, 'food-ai');
}
// Servings, two decimals; tiny amounts keep two figures so they never read as 0.
const fmtN = (n) => String(n < 0.1 ? +n.toPrecision(2) : Math.round(n * 100) / 100);
// What the three linked boxes say for an amount. All are blank when there is no amount.
function fieldText(f, n) {
  if (!(n > 0)) return { flN: '', flGrams: '', flKcal: '' };
  const it = L.portion(f, n, eDp());
  return { flN: fmtN(n), flGrams: String(it.g ?? ''), flKcal: String(Math.round(toEnergy(it.kcal))) };
}
// "1 plate" → "plate", "100 g" → "× 100 g"
const unitOf = (serving) => { const m = String(serving).match(/^1\s+(.+)$/); return m ? m[1] : `× ${serving}`; };

// Servings, grams and calories are three ways to say how much. Typing in one sets the amount and updates the
// others in place, so the box being typed in keeps its text and focus.
export function syncFoodPick(el) {
  const s = ui.flPick, f = pickedFood(); if (!f) return;
  const v = parseNum(el.value), ok = v > 0;
  s.n = (ok && (el.id === 'flGrams' ? L.servingsFor(f, v) : el.id === 'flKcal' ? L.servingsForKcal(f, fromEnergy(v)) : v)) || 0;
  const it = L.portion(f, s.n);
  for (const [id, text] of Object.entries(fieldText(f, s.n))) { const box = $(`#${id}`); if (box && box !== el) box.value = text; }
  document.querySelectorAll('[data-tot]').forEach((b) => { b.textContent = `${Math.round(it[b.dataset.tot])} g`; });
}

// The log item for what's on screen, or null.
export function pickedItem() {
  const f = pickedFood();
  if (!f || !(ui.flPick.n > 0)) return null;
  const { fid, ...it } = L.portion(f, ui.flPick.n, eDp());
  return past.has(fid) ? { ...it, src: f.src } : { ...it, fid, src: 'list' }; // an AI estimate logged again is still an AI estimate
}

/* ---------- correct a food's numbers ---------- */
// For a listing that is wrong. Each number is separate here, since a label can be wrong in only one of them.
export function openFoodEdit() {
  const s = ui.flPick, base = s && foodById(s.id); if (!base) return;
  ui.sheet = 'foodEdit';
  const f = pickedFood();
  const fld = (k, label, suf) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${k}" ${k === 'kcal' ? unitAttrs('energy', f.kcal) : `inputmode="decimal" value="${f[k] ?? ''}"`}><span class="suf">${suf}</span></div>${f.edited ? `<small class="muted fl-def">List: ${k === 'kcal' ? kc(base.kcal) : Math.round(base[k] * 10) / 10} ${suf}</small>` : ''}</label>`;
  openSheet(`<form data-form="foodEdit" autocomplete="off">${sheetHead('Correct nutrition', `${esc(base.name)} · per ${esc(base.serving)}`)}
    <p class="muted sm">For when the listed numbers are wrong. If you ate more or less, go back and change the amount instead.</p>
    <div class="grid2">${fld('kcal', eName(), eU())}${fld('p', 'Protein', 'g')}</div>
    <div class="grid2">${fld('c', 'Carbs', 'g')}${fld('f', 'Fat', 'g')}</div>
    <label class="fl-keep"><input type="checkbox" name="keep"><span>Remember for next time<small class="muted">Off: used for this entry only. Days already logged don’t change.</small></span></label>
    <div class="row-btns fl-btns"><button type="button" class="btn ghost" data-act="flEditBack" aria-label="Back">${I.chevL}</button>${f.edited ? '<button type="button" class="btn" data-act="flReset">Reset</button>' : ''}<button class="btn primary grow" type="submit">Save</button></div></form>`, 'food-ai');
}
