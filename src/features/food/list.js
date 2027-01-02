// The Search tab of the Log food sheet: search the starter food list, tick what was eaten and say how much, and correct a food's numbers.
// The same page also fills a saved meal (ui.toMeal, saved.js), and the same amounts change a logged food.
// The list (src/data/foods.js) is loaded the first time the tab opens, so it never slows down app start. The food database is
// asked too (online.js); its numbers win over the phone's list, as it can be corrected without a release.
import { state } from '../../lib/store.js';
import { isTime, timeText } from '../../lib/eaten.js';
import * as L from '../../lib/foods.js';
import { I } from '../../components/icons.js';
import { $, esc, ui } from '../../app/state.js';
import { eDp, eName, eU, fromEnergy, parseNum, toEnergy, unitAttrs } from '../../app/units.js';
import { kc } from './food.js';
import { drawLog, rowHTML, syncLog, tickFoot, tickOf, ticks } from './log-sheet.js';
import { answerTo, askOnline, isAsking, packsFor } from './online.js';
import { mealFoot } from './saved.js';
import { canScan, mountScan, scanLine, scanMiss, startScan, stopScan } from './scan.js';

let FOODS = null;
export async function loadFoods() {
  if (!FOODS) ({ FOODS } = await import('../../data/foods.js'));
  return FOODS;
}

const HOME = L.homeSource(Intl.DateTimeFormat().resolvedOptions().timeZone); // used on the phone only, never sent
const online = new Map(); // foods from the database, by id
export const foodById = (id) => online.get(id) || FOODS?.find((f) => f.id === id) || past.get(id) || null;
// The food with this user's own numbers on top.
export const myFood = (id) => { const f = foodById(id); return f && L.withEdit(f, state.foodEdits); };

// Foods logged lately, shown before anything is typed. Those that aren't on the list are kept here so they can be picked.
const past = new Map();
function recent() {
  const list = L.recentFoods(state.food, myFood);
  list.forEach((f) => { if (f.id.startsWith('log:')) past.set(f.id, f); });
  return list;
}

// Opens the amount screen on an item logged earlier, so its calories and macros follow the amount.
// A food from the list keeps its servings; anything else, or one changed by hand, scales from its own numbers.
// edit: { date, id } of the item in the day's log.
export async function openAmountOf(x, edit) {
  const sheet = ui.sheet;
  if (x.fid) await loadFoods().catch(() => {});
  if (ui.sheet !== sheet) return; // something else was opened while loading
  let f = x.fid && myFood(x.fid), n = f && L.servingsOf(f, x);
  if (!n) { f = { ...L.loggedAsFood(x), id: 'log:#edit' }; past.set(f.id, f); n = 1; }
  ui.mealLocked = false; ui.draftMeal = x.meal;
  ui.flPick = { id: f.id, n, edit, time: isTime(x.t) ? x.t : '' };
  drawFoodPick();
}

/* ---------- search ---------- */
// Ticks a food. raw: one that isn't on the list, written in or from an AI, as it will be logged.
let made = 0;
export function addTick(id, raw = null) {
  const t = raw ? { id: `log:#${++made}`, n: 1, raw } : { id, n: 1 };
  if (raw) past.set(t.id, { ...L.loggedAsFood(raw), id: t.id });
  ticks().push(t);
  return t;
}
// New numbers for a ticked food that isn't on the list.
export function setTickRaw(t, raw) {
  const src = foodById(t.id)?.src || 'manual', note = t.raw?.note;
  t.id = `log:#${++made}`; t.n = t.at = 1; t.raw = { ...raw, ...(note && { note }), src };
  past.set(t.id, { ...L.loggedAsFood(t.raw), id: t.id });
}

const LOADING = '<p class="lf-note">Loading the food list…</p>', FAILED = '<p class="lf-note">Couldn’t load the food list. Check for updates in Settings, then try again.</p>';
export async function openFoodList() {
  if (ui.scan && ui.sheet !== 'foodList') stopScan(); // the sheet was closed meanwhile
  ui.sheet = 'foodList';
  if (!ticks().includes(ui.flPick)) ui.flPick = null;
  const meal = ui.toMeal, find = meal ? 'Add a food' : 'Search foods';
  const box = ui.scan ? scanLine() : `<div class="lf-q">${I.search}<input id="flQ" type="search" aria-label="${find}" value="${esc(ui.flQ || '')}" placeholder="${find}" autocomplete="off" autocapitalize="off" enterkeyhint="search"><button type="button" data-act="lfClear" aria-label="Clear the search">${I.x}</button>${canScan() ? `<button type="button" class="lf-scan" data-act="scanStart" aria-label="Scan a barcode">${I.scan}</button>` : ''}</div>`;
  drawLog('list', { cls: ui.scan?.miss ? 'missed' : '', foot: meal ? mealFoot() : tickFoot(), body: `<div class="lf-find">${box}
      <div class="lf-lab"><span id="lfLab" role="status"></span><button type="button" data-act="lfWrite">Enter manually</button></div></div>
    <div id="scMiss" class="sc-miss" role="status">${scanMiss()}</div>
    <div id="flRes">${FOODS ? '' : LOADING}</div>` });
  mountScan();
  if (!FOODS) {
    await loadFoods().catch(() => {});
    if (ui.sheet !== 'foodList' || ui.toMeal !== meal) return; // closed or switched tab while loading
  }
  drawFoodResults(); syncLog(); showOpen();
}
// The scanner: what it finds is ticked, with its amount open. Scanned again, a ticked one only opens.
export function openScan() {
  document.activeElement?.blur();
  startScan(({ food, raw }, code) => {
    if (food && !tickOf(food.id)) online.set(food.id, food);
    const t = food ? tickOf(food.id) : ticks().find((x) => x.code === code);
    ui.flPick = t || addTick(food?.id, raw); if (raw) ui.flPick.code = code;
    drawFoodResults(); syncLog(); $('.lf-body').scrollTop = 0; showOpen(); // only the list: some browsers stop a camera picture that is moved
  });
  openFoodList();
}
export function closeScan() { stopScan(); openFoodList(); }

const pickedLabel = () => (ui.toMeal ? 'In this meal' : 'Ticked');
// What the list under the search box shows. It stays in view while the list scrolls, so it follows along: "Ticked", then the rest.
export function syncLabel() {
  const lab = $('#lfLab'), more = $('.lf-more'); if (!lab) return;
  const text = more && more.getBoundingClientRect().top > $('.lf-find').getBoundingClientRect().bottom - 8 ? pickedLabel() : more?.textContent || $('#flRes').firstElementChild?.dataset.label || '';
  if (lab.textContent !== text) lab.textContent = text;
}

// Redraws only the results, so the search box keeps focus while typing.
let drawn = ''; // the rows as last drawn
let asked = {}; // the search on screen: its phrase, how many were ticked when it began, and whether the database's matches go below
export function drawFoodResults() {
  const box = $('#flRes'); if (!box) return;
  const q = (ui.flQ || '').trim();
  const phrase = L.norm(q);
  if (asked.phrase !== phrase) asked = { phrase, ticks: ticks().length, below: false };
  askOnline(phrase, gotOnline);
  showRows(box, resultRows(q));
  $('[data-act="lfWrite"]').setAttribute('aria-label', q ? `Enter “${q}” manually` : 'Enter manually'); // what was typed becomes the name
}
function showRows(box, html) { box.innerHTML = drawn = html; syncLabel(); }
function resultRows(q) {
  const phrase = L.norm(q);
  const phone = q && FOODS ? L.searchFoods(FOODS, q) : null, more = answerTo(phrase), packs = packsFor(phrase);
  const found = phone && (asked.below ? [...L.addMatches(phone, more), ...packs] : L.withPacks(L.mixMatches(phone, more, q, HOME), packs, q)).map((f) => myFood(f.id) || f);
  return sheetRows(found, isAsking(phrase));
}
// The database has answered. Redraws only when that changes something, and never while an amount is being typed.
function gotOnline() {
  const q = (ui.flQ || '').trim(), box = $('#flRes');
  for (const f of [...answerTo(L.norm(q)), ...packsFor(L.norm(q))]) if (!tickOf(f.id)) online.set(f.id, f); // a ticked food keeps the numbers it was ticked with
  if (asked.phrase === L.norm(q)) asked.below = ticks().length !== asked.ticks; // someone is ticking already: leave the rows where they are
  if (!box || ui.sheet !== 'foodList' || box.contains(document.activeElement)) return;
  const html = resultRows(q);
  if (html !== drawn) showRows(box, html);
}
const HINT = 'Type a food or drink. Hawker dishes, kopi and teh, snacks and basics are all here.';

// The rows: the ticked foods first, the last one ticked on top, whatever is being searched for. What a saved meal already had
// (`had`) keeps its order below them. Then what was found, or before
// typing the recent ones.
function sheetRows(found, asking) {
  const all = ticks().filter((t) => t.id), first = [...all.filter((t) => !t.had).reverse(), ...all.filter((t) => t.had)].map((t) => pickedFood(t)).filter(Boolean);
  const has = new Set(first.map((f) => f.id)), names = new Set(first.map((f) => L.norm(f.name))); // one written in isn't offered again as a recent one
  const rest = (found || (FOODS ? recent().filter((f) => !names.has(L.norm(f.name))) : [])).filter((f) => !has.has(f.id)), n = rest.length;
  const label = !found ? (n ? 'Recent' : '') : !n ? '' : found.length < L.LIMIT ? `${n} ${first.length ? 'more ' : ''}${n === 1 ? 'match' : 'matches'}` : first.length ? 'More matches' : `${n}+ matches`;
  const none = !FOODS ? FAILED : n ? '' : found ? (found.length ? '' : asking ? '<p class="lf-note">Looking for more…</p>' : '<p class="lf-note">Not on the list. Try another spelling, or enter it manually.</p>') : first.length ? '' : `<p class="lf-note">${HINT}</p>`;
  return `${first.length ? `<div data-label="${pickedLabel()}">${first.map(foodRow).join('')}</div>${label ? `<p class="lf-more">${label}</p>` : ''}` : ''}<div data-label="${first.length ? '' : label}">${rest.map(foodRow).join('')}${none}</div>`;
}
// While typing on the phone's keyboard there is little room, so what was found is moved up, past the ticked foods.
export function showFound() {
  const body = $('.lf.kb .lf-body'), more = $('.lf-more'); if (!body) return;
  body.scrollTop = 0;
  if (more && ui.flQ.trim()) body.scrollTop = more.getBoundingClientRect().bottom - $('.lf-find').getBoundingClientRect().bottom;
}
function foodRow(f) {
  const t = tickOf(f.id), open = !!t && t === ui.flPick;
  if (!t) return `<div class="lf-row">${rowHTML({ act: 'lfTick', id: f.id, name: f.name, kcal: f.kcal, from: L.asideOf(f, HOME) })}</div>`;
  const now = pickedFood(t);
  return `<div class="lf-row on ${open ? 'open' : ''}">${open ? openRow(now, t) : `<div class="lf-line">${rowHTML({ act: 'lfTick', id: f.id, name: now.name, kcal: L.portion(now, t.n, eDp()).kcal, on: boxMark(t.n), times: timesText(t.n), open: false, off: 'lfOff', pen: now.kcal > 0 })}</div>`}</div>`;
}
// What is in the tick box: a dash while there is no amount, as the food can't be logged yet.
const boxMark = (n) => (n > 0 ? I.check : '–');
// The servings beside the name of a closed row, unless it is just one.
const timesText = (n) => (n > 0 && fmtN(n) !== '1' ? fmtN(n) : '');
// A ticked food with its amount open: servings, calories and grams can each be typed, and the others follow (syncFoodPick).
// A logged food being changed (t.edit) has no box: it is deleted at the bottom instead.
function openRow(f, t) {
  const it = L.portion(f, t.n), v = fieldText(f, t.n), mac = (k, label) => `<span>${label} <b data-tot="${k}">${Math.round(it[k])} g</b></span>`;
  const field = (id, label) => `<input id="${id}" inputmode="decimal" value="${v[id]}" placeholder="0" autocomplete="off" aria-label="${label}" style="${widthOf(v[id])}">`;
  const kcal = f.kcal ? `<label class="lf-kc">${I.edit}${field('flKcal', eName())}</label>` : '<span class="lf-k">0</span>'; // the pencil and the line say it can be typed over
  return `<div class="lf-line">${t.edit ? `<b class="lf-one">${esc(f.name)}</b>${kcal}` : rowHTML({ act: 'lfTick', id: f.id, name: f.name, on: boxMark(t.n), open: true, off: 'lfOff', mid: kcal })}</div>
    <div class="lf-amt" role="group" aria-label="How much?">${f.g ? `<label class="lf-g">${field('flGrams', f.u === 'ml' ? 'Millilitres' : 'Grams')}<span>${f.u || 'g'}</span></label>` : ''}<span id="flUnit">${esc(unitText(f, t.n))}</span>
      <button type="button" class="lf-step" data-act="lfStep" data-d="-1" aria-label="${t.n > 0.5 || t.edit ? 'Less' : 'Take it off'}">${I.minus}</button>${field('flN', 'Servings')}<button type="button" class="lf-step" data-act="lfStep" data-d="1" aria-label="More">${I.plus}</button></div>
    <div class="lf-mac">${mac('p', 'Protein')}${mac('c', 'Carbs')}${mac('f', 'Fat')}<button type="button" data-act="lfFix">Numbers off?</button></div>${f.edited ? `<p class="lf-note">${t.over ? 'Your numbers, for this entry.' : 'Your own numbers.'}</p>` : ''}${f.src === 'ai' ? '<p class="lf-note">From your AI’s reply. Adjust it if it looks off.</p>' : ''}`;
}
// A number in the list is as wide as what it says, so its unit sits right beside it.
const widthOf = (s) => `--w: ${Math.max(1, [...String(s)].reduce((a, c) => a + (/\d/.test(c) ? 1 : 0.5), 0))}`;
// Whether a food comes from the list, so its numbers can be corrected for next time.
export const onList = (id) => !past.has(id);
// Keeps the row that was just opened in view.
export const showOpen = () => {
  const row = $('.lf-row.open'); if (!row) return;
  row.scrollIntoView({ block: 'nearest' });
  const under = ui.scan ? $('.lf-find').getBoundingClientRect().bottom - row.getBoundingClientRect().top : 0;
  if (under > 0) $('.lf-body').scrollTop -= under; // the camera is over the top of the list
};

/* ---------- a logged food: how much, which meal ---------- */
// ui.flPick: the ticked food whose amount is open on the sheet, or the logged one being changed: { id, n: servings (exact, never
// rounded), edit?: { date, id } of the logged item, time?: when that one was eaten ('' for no time), over?: { kcal, p, c, f } per serving, for this entry only }
// The picked food, with the numbers corrected for this entry if there are any, else the user's remembered ones.
function pickedFood(s = ui.flPick) {
  const base = s && foodById(s.id); if (!base) return null;
  return s.over ? L.withEdit(base, { [s.id]: L.cleanEdit(base, s.over) }) : myFood(s.id);
}

const atText = (t) => (t ? timeText(t) : 'Add time');
// A new time for the logged food that is open. Only the words change, so the phone's time picker stays open.
export function setPickTime(v) { ui.flPick.time = isTime(v) ? v : ''; $('#flAt').textContent = atText(ui.flPick.time); }
export function drawFoodPick() {
  const t = ui.flPick, f = pickedFood(); if (!f) return;
  ui.sheet = 'foodPick';
  drawLog('edit', { body: `<div class="lf-row on open one">${openRow(f, t)}</div>
      <label class="lf-at"><span>Time eaten</span><b id="flAt">${atText(t.time)}</b>${I.chevD}<input type="time" value="${t.time}" data-act-change="flTime" aria-label="Time eaten"></label>`,
    foot: `<div class="lf-btns"><button type="button" class="lf-del stays" data-act="foodDel" data-date="${t.edit.date}" data-id="${t.edit.id}">Delete</button>${tickFoot('flAdd')}</div>` });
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
// What one serving is, said after the weight. Left out when it is only a weight itself, as in "100 g".
const unitText = (f, n) => (!f.g ? L.unitFor(unitOf(f.serving), n) : /^[\d.]+\s*(g|ml)$/i.test(f.serving) ? '' : `· ${L.unitFor(unitOf(f.serving), n)}`);

// Servings, grams and calories are three ways to say how much. Typing in one sets the amount and updates the
// others in place, so the box being typed in keeps its text and focus.
export function syncFoodPick(el) {
  const s = ui.flPick, f = pickedFood(); if (!f) return;
  const v = parseNum(el.value), ok = v > 0;
  s.n = (ok && (el.id === 'flGrams' ? L.servingsFor(f, v) : el.id === 'flKcal' ? L.servingsForKcal(f, fromEnergy(v)) : v)) || 0;
  const it = L.portion(f, s.n);
  for (const [id, text] of Object.entries(fieldText(f, s.n))) { const box = $(`#${id}`); if (box && box !== el) box.value = text; }
  document.querySelectorAll('[data-tot]').forEach((b) => { b.textContent = `${Math.round(it[b.dataset.tot])} g`; });
  const tick = $('.lf-row.open .lf-box'); if (tick) tick.innerHTML = boxMark(s.n);
  $('#flUnit').textContent = unitText(f, s.n);
  for (const i of ['flN', 'flGrams', 'flKcal']) { const box = $(`#${i}`); if (box) box.style.cssText = widthOf(box.value); }
  syncLog();
}

// The log item for the food whose amount is open, or null.
export const pickedItem = () => itemOf(ui.flPick);
// The same for a ticked food. One that was written in or came from an AI is logged as it is, until its amount changes.
export function itemOf(s) {
  const f = s && pickedFood(s);
  if (!f || !(s.n > 0)) return null;
  if (s.raw && s.n === (s.at || 1) && !s.over) return { ...s.raw };
  const { fid, ...it } = L.portion(f, s.n, eDp());
  return past.has(fid) ? { ...it, src: f.src } : { ...it, fid, src: 'list' }; // an AI estimate logged again is still an AI estimate
}

/* ---------- correct a food's numbers ---------- */
// For a listing that is wrong. Each number is separate here, since a label can be wrong in only one of them.
export function openFoodEdit() {
  const s = ui.flPick, base = s && foodById(s.id); if (!base) return;
  ui.sheet = 'foodEdit';
  const f = pickedFood();
  const fld = (k, label, suf) => numField(k, label, suf, k === 'kcal' ? unitAttrs('energy', f.kcal) : `inputmode="decimal" value="${f[k] ?? ''}"`, f.edited ? `List: ${k === 'kcal' ? kc(base.kcal) : Math.round(base[k] * 10) / 10}` : '');
  drawLog('list', { cls: 'write-in',
    body: `<form data-form="foodEdit" id="foodEdit" autocomplete="off"><h3 class="wi-title">${esc(base.name)}</h3>
      <p class="lf-note">What’s in ${esc(base.serving)}. If you ate more or less, go back and change the amount instead.</p>
      <div class="wi-kcal">${fld('kcal', eName(), eU())}</div>
      <div class="wi-grid three">${fld('p', 'Protein', 'g')}${fld('c', 'Carbs', 'g')}${fld('f', 'Fat', 'g')}</div>
      <label class="wi-keep"><input type="checkbox" name="keep"><span class="lf-box">${I.check}</span><span>Remember for next time<small>Off: used for this entry only. Days already logged don’t change.</small></span></label></form>`,
    foot: `<div class="lf-btns"><button type="button" class="lf-back" data-act="lfList" aria-label="Back">${I.chevL}</button>${f.edited ? '<button type="button" class="lf-copy" data-act="flReset">Reset</button>' : ''}<button class="lf-go" type="submit" form="foodEdit">Save</button></div>` });
}
// One number of a food, on a line to write on. more: a small line beneath it.
export const numField = (k, label, suf, attrs, more = '') => `<label class="wi-f"><span>${label}</span><span class="wi-i"><input name="${k}" ${attrs} autocomplete="off"><small>${suf}</small></span>${more ? `<small class="wi-more">${more}</small>` : ''}</label>`;
