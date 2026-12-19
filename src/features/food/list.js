// The Foods tab of the Log food sheet: search the starter food list, pick a portion, and change a food's calories.
// The list (src/data/foods.js) is loaded the first time the tab opens, so it never slows down app start.
import { state } from '../../lib/store.js';
import * as L from '../../lib/foods.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { parseNum } from '../../app/units.js';
import { foodDay, foodTabs, kc, logSub } from './food.js';

let FOODS = null, CREDIT = null;
async function loadFoods() {
  if (!FOODS) ({ FOODS, CREDIT } = await import('../../data/foods.js'));
  return FOODS;
}

export const foodById = (id) => FOODS?.find((f) => f.id === id) || null;
// The food with this user's own numbers on top.
export const myFood = (id) => { const f = foodById(id); return f && L.withEdit(f, state.foodEdits); };

// Foods picked from the list lately, newest first: shown before anything is typed.
function recent(n = 12) {
  const seen = new Set(), out = [];
  for (const d of Object.keys(state.food || {}).sort().reverse()) {
    for (const x of [...state.food[d]].reverse()) if (x.fid && !seen.has(x.fid)) { seen.add(x.fid); const f = myFood(x.fid); if (f) out.push(f); }
    if (out.length >= n) break;
  }
  return out.slice(0, n);
}

// "1 plate · 480 g", or just "100 g" when the serving already is a weight.
const servingText = (f) => esc(/\d\s*g$/.test(f.serving) || !f.g ? f.serving : `${f.serving} · ${f.g} ${f.u || 'g'}`);
const mealPick = (act) => (ui.mealLocked ? '' : `<div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([m, l]) => `<button class="mp ${ui.draftMeal === m ? 'on' : ''}" data-act="${act}" data-v="${m}" aria-pressed="${ui.draftMeal === m}">${l}</button>`).join('')}</div></div>`);
const credit = () => (CREDIT ? `<p class="fl-credit">${CREDIT.html}</p>` : '');

/* ---------- search ---------- */
export async function openFoodList() {
  ui.sheet = 'foodList';
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  const date = foodDay(), head = `${sheetHead('Log food', logSub(date))}${foodTabs('list')}`;
  if (!FOODS) {
    openSheet(`${head}<p class="muted sm">Loading the food list…</p>`, 'food-ai');
    try { await loadFoods(); } catch { openSheet(`${head}<p class="muted sm">Couldn’t load the food list. Check for updates in Settings, then try again.</p>`, 'food-ai'); return; }
    if (ui.sheet !== 'foodList') return; // closed or switched tab while loading
  }
  openSheet(`${head}${mealPick('flMeal')}
    <label class="field fl-q"><span class="lab">Search ${FOODS.length.toLocaleString('en')} foods</span><input id="flQ" type="search" value="${esc(ui.flQ || '')}" placeholder="e.g. chicken rice, kopi, prata" autocomplete="off" enterkeyhint="search"></label>
    <div id="flRes" class="sv-list fl-res"></div>${credit()}`, 'food-ai');
  drawFoodResults();
  if (!ui.flQ) $('#flQ')?.focus({ preventScroll: true });
}

// Redraws only the results, so the search box keeps focus while typing.
export function drawFoodResults() {
  const box = $('#flRes'); if (!box || !FOODS) return;
  const q = ui.flQ || '';
  const list = q.trim() ? L.searchFoods(FOODS, q).map((f) => L.withEdit(f, state.foodEdits)) : recent();
  const row = (f) => `<div class="sv"><button class="sv-use" data-act="flPick" data-id="${f.id}"><span class="sv-n"><b>${esc(f.name)}</b><small>${servingText(f)}${f.edited ? ' · <i class="fl-ed">your calories</i>' : ''}</small></span><span class="sv-k">${kc(f.kcal)}<small>kcal</small></span></button></div>`;
  box.innerHTML = list.length
    ? `${q.trim() ? '' : '<p class="lab fl-h">Recent</p>'}${list.map(row).join('')}`
    : q.trim() ? `<p class="muted sm">Nothing found for “${esc(q.trim())}”. Try another spelling, or log it under <b>Manually</b>.</p>`
      : '<p class="muted sm">Type a food or drink. Hawker dishes, kopi and teh, snacks and basics are all here.</p>';
}

/* ---------- one food: how much, which meal ---------- */
// ui.flPick: { id, n: servings, grams: what the user typed in grams, or null }
export function openFoodPick(id) {
  const f = myFood(id); if (!f) return;
  ui.sheet = 'foodPick';
  if (ui.flPick?.id !== id) ui.flPick = { id, n: 1, grams: null };
  drawFoodPick();
}

export function drawFoodPick() {
  const s = ui.flPick, f = s && myFood(s.id); if (!f) return;
  const it = L.portion(f, amount(f));
  openSheet(`${sheetHead(esc(f.name), `${servingText(f)} · ${kc(f.kcal)} kcal${f.edited ? ' (your calories)' : ''}`)}
    ${mealPick('flPickMeal')}
    <div class="field"><span class="lab">How much?</span>
      <div class="fl-amt"><div class="fl-step"><button class="icon-btn" data-act="flStep" data-d="-0.5" aria-label="Less">−</button><b id="flN">${s.grams != null ? '–' : fmtN(s.n)}</b><button class="icon-btn" data-act="flStep" data-d="0.5" aria-label="More">${I.plus}</button></div>
      <span class="muted sm">${esc(unitOf(f.serving))}</span>
      ${f.g ? `<label class="inp sm fl-g"><input id="flGrams" inputmode="decimal" value="${s.grams ?? ''}" placeholder="${Math.round(f.g * s.n)}" aria-label="Or ${f.u === 'ml' ? 'millilitres' : 'grams'}"><span class="suf">${f.u || 'g'}</span></label>` : ''}</div></div>
    <div class="fl-tot" id="flTot">${totHTML(it)}</div>
    <div class="row-btns"><button class="btn ghost" data-act="flBack" aria-label="Back to search">${I.chevL}</button><button class="btn" data-act="flEdit">${I.edit} Edit calories</button><button class="btn primary big grow" data-act="flAdd">Add</button></div>`, 'food-ai');
}
const totHTML = (it) => [['Calories', kc(it.kcal)], ['Protein', `${Math.round(it.p)} g`], ['Carbs', `${Math.round(it.c)} g`], ['Fat', `${Math.round(it.f)} g`]].map(([l, v]) => `<span><small>${l}</small><b>${v}</b></span>`).join('');
// Servings on screen: from the grams box when it has a number, otherwise the stepper.
const amount = (f) => (ui.flPick.grams != null ? L.servingsFor(f, ui.flPick.grams) ?? 0 : ui.flPick.n);
const fmtN = (n) => (Math.round(n * 100) / 100).toString();
// "1 plate" → "plate", "100 g" → "× 100 g"
const unitOf = (serving) => { const m = String(serving).match(/^1\s+(.+)$/); return m ? m[1] : `× ${serving}`; };

// Reads the grams box and updates the totals in place, so the box keeps focus while typing.
export function syncFoodPick() {
  const s = ui.flPick, el = $('#flGrams'), f = s && myFood(s.id); if (!f || !el) return;
  const g = parseNum(el.value); s.grams = g > 0 ? g : null;
  $('#flTot').innerHTML = totHTML(L.portion(f, amount(f)));
  $('#flN').textContent = s.grams != null ? '–' : fmtN(s.n);
}

// The log item for what's on screen, or null.
export function pickedItem() {
  const f = ui.flPick && myFood(ui.flPick.id); if (!f) return null;
  const n = amount(f);
  return n > 0 ? L.portion(f, n) : null;
}

/* ---------- change a food's numbers ---------- */
export function openFoodEdit() {
  const s = ui.flPick, base = s && foodById(s.id); if (!base) return;
  ui.sheet = 'foodEdit';
  const f = L.withEdit(base, state.foodEdits);
  const fld = (k, label, suf) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${k}" inputmode="decimal" value="${f[k] ?? ''}"><span class="suf">${suf}</span></div><small class="muted fl-def">List: ${Math.round(base[k] * 10) / 10} ${suf}</small></label>`;
  openSheet(`<form data-form="foodEdit" autocomplete="off">${sheetHead('Edit calories', `${esc(base.name)} · per ${esc(base.serving)}`)}
    <p class="muted sm">Your numbers replace the list’s for this food from now on. Days you already logged stay as they are.</p>
    <div class="grid2">${fld('kcal', 'Calories', 'kcal')}${fld('p', 'Protein', 'g')}</div>
    <div class="grid2">${fld('c', 'Carbs', 'g')}${fld('f', 'Fat', 'g')}</div>
    <div class="row-btns"><button type="button" class="btn ghost" data-act="flEditBack" aria-label="Back">${I.chevL}</button>${f.edited ? '<button type="button" class="btn" data-act="flReset">Reset to list</button>' : ''}<button class="btn primary big grow" type="submit">Save</button></div></form>`, 'food-ai');
}
