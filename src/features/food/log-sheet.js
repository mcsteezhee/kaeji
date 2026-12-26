// The Log food sheet that Search, Your AI and Saved share: the tabs, the meal and the day, and what is ticked with its total.
// Ticks live in memory only (ui.ticks). Nothing is saved until they are logged.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { eU, toEnergy } from '../../app/units.js';
import { dayFood, foodDay, foodSub, kc, kcLeft } from './food.js';
import { itemOf } from './list.js';
import { savedMeals } from './saved.js';
import { dayGoal } from './week.js';

/* ---------- what is ticked ---------- */
// A food: { id, n: servings, over? } as on the amount screen (list.js), with `raw` when it was written in or came from an AI:
// the item exactly as it will be logged at one serving. A saved meal: { meal: its id }.
export const ticks = () => ui.ticks || (ui.ticks = []);
export const tickOf = (id) => ticks().find((t) => t.id === id);
export const mealTick = (id) => ticks().find((t) => t.meal === id);
export const untick = (t) => { ui.ticks = ticks().filter((x) => x !== t); if (ui.flPick === t) ui.flPick = null; };
// Everything ticked, as items ready to log.
export function tickedItems() {
  return ticks().flatMap((t) => {
    if (t.meal) return (savedMeals().find((m) => m.id === t.meal)?.items || []).map((x) => ({ ...x, src: 'saved' }));
    return itemOf(t) || [];
  });
}

/* ---------- the frame ---------- */
const mealName = () => F.MEALS.find((m) => m[0] === ui.draftMeal)[1];
export const mealWord = () => mealName().toLowerCase();
// The day inside a sentence: "today", "yesterday", "on Thu, 24 Dec".
export const dayWord = (d) => { const s = foodSub(d); return /^(Today|Yesterday)$/.test(s) ? s.toLowerCase() : `on ${s}`; };
const dayFull = (d) => { const s = foodSub(d), date = C.fmtDate(d, { wd: true }); return s === date ? s : `${s}, ${date.replace(',', '')}`; };
const was = () => (ui.draftMeal === 'snack' ? 'were' : 'was');

// The meal's name with an invisible native picker over it, or just the name when the sheet was opened from that meal's own +.
const mealPick = (arrow) => (ui.mealLocked ? `<span class="lf-pick"><span data-meal>${mealName()}</span></span>`
  : `<label class="lf-pick can"><span data-meal>${mealName()}</span>${arrow ? I.chevD : ''}<select data-act-change="lfMeal" aria-label="Which meal?">${F.MEALS.map(([m, l]) => `<option value="${m}" ${m === ui.draftMeal ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`);
const dayPick = (text) => { const d = foodDay(); return `<label class="log-pick"><b id="logDay">${text(d)}</b><input type="date" value="${d}" max="${C.todayKey()}" data-act-change="logPick" aria-label="Pick a day"></label>`; };
const dayStep = (n, label, icon) => `<button type="button" class="icon-btn sm" data-act="logDay" data-n="${n}" aria-label="${label}" ${n > 0 && foodDay() >= C.todayKey() ? 'disabled' : ''}>${icon}</button>`;

const listHead = () => `<div class="lf-head"><h2 class="lf-meal">${mealPick(true)}</h2>
  <div class="lf-when"><span class="log-day">${dayStep(-1, 'Previous day', I.chevL)}${dayPick(dayFull)}${dayStep(1, 'Next day', I.chev)}</span><span id="lfLeft"></span></div></div>`;
// The same words as plain text, for the AI.
export const sentence = () => `${mealName()} ${dayWord(foodDay())} ${was()}`;
// "Lunch today was", the start of the sentence on the Your AI tab.
export const sentenceHead = () => `${mealPick()} ${dayPick(dayWord)} <span id="lfWas">${was()}</span>`;

const TABS = [['list', 'Search'], ['ai', 'Your AI'], ['saved', 'Saved']];
// Draws the sheet. When it is already open only its insides change, so it doesn't slide in again.
// head: the meal and day above the list. foot: what stays in view at the bottom.
export function drawLog(tab, { body, foot, head = true, cls = '' }) {
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  const html = `<div class="lf-top"><div class="lf-tabs" role="tablist" aria-label="How to log">${TABS.map(([v, l]) => `<button type="button" role="tab" aria-selected="${tab === v}" data-act="foodMode" data-v="${v}">${l}</button>`).join('')}</div>
      <button type="button" class="lf-x" data-act="closeSheet" aria-label="Close">${I.x}</button></div>
    ${head ? listHead() : ''}<div class="lf-body">${body}</div><div class="lf-foot">${foot}</div>`;
  const now = $('#sheets.on .sheet.lf');
  if (now) {
    const same = $('.lf-tabs [aria-selected="true"]').dataset.v === tab, top = $('.lf-body').scrollTop;
    now.className = `sheet lf ${cls}`; now.innerHTML = html;
    if (same) $('.lf-body').scrollTop = top;
  } else { if (!$('#sheets.on')) pageAt = scrollY; openSheet(html, `lf ${cls}`, 'Log food'); }
  syncLog(); fitKeyboard();
}

export const tickFoot = () => `<div class="lf-total"><span>Total</span><small id="lfCount"></small><b id="lfTotal"></b></div><i class="lf-zig"></i>
  <button type="button" class="lf-go" data-act="lfLog" id="lfGo"></button>`;

// Brings the numbers and names around the list up to date, without touching what is being typed.
export function syncLog() {
  if (!$('.sheet.lf')) return;
  const items = tickedItems(), sum = F.totals(items).kcal, d = foodDay(), g = dayGoal();
  document.querySelectorAll('.lf [data-meal]').forEach((e) => { e.textContent = mealName(); });
  const put = (id, text) => { const e = $(id); if (e) e.textContent = text; };
  put('#lfWas', was());
  put('#lfTotal', kc(sum));
  put('#lfCount', items.length > 1 ? `${items.length} foods` : '');
  const go = $('#lfGo'); if (go) { go.disabled = !items.length; go.textContent = items.length ? `Log ${mealWord()}` : 'Tick what you ate'; }
  document.querySelectorAll('.lf [data-to-meal]').forEach((e) => { e.textContent = `${e.dataset.toMeal} ${mealWord()}`; });
  const left = $('#lfLeft'); if (!left) return;
  const all = F.totals(dayFood(d)).kcal + sum, over = g && Math.round(toEnergy(all)) > Math.round(toEnergy(g));
  left.textContent = g ? `${kcLeft(g, all)} ${eU()} ${over ? 'over' : 'left'}` : '';
  left.classList.toggle('over', !!over);
}
// The day was changed from inside the sheet (setLogDay in events.js).
export const dayLabel = (d) => ($('.lf-when') ? dayFull(d) : $('.lf') ? dayWord(d) : foodSub(d));

/* ---------- the message after logging ---------- */
// had: the meal already had food before this.
export function loggedMessage(date, meal, had) {
  const day = dayFood(date), g = dayGoal(), eaten = F.totals(day).kcal;
  return F.loggedText({ meal, had, total: kc(F.totals(day.filter((x) => x.meal === meal)).kcal), day: dayWord(date), eaten: kc(eaten),
    left: g ? kcLeft(g, eaten) : null, over: !!g && Math.round(toEnergy(eaten)) > Math.round(toEnergy(g)) });
}

/* ---------- rows ---------- */
// One line of the order sheet: a box, the name, dots and the calories. `on`: what is in the box when ticked.
// times: how many servings, said after the name.
// off: the action of the box itself, for a row where tapping the name does something else than untick.
export const rowHTML = ({ act, id, name, kcal, on, times, open, sub, off, cls = '' }) => `${off ? `<button type="button" class="lf-off" data-act="${off}" data-id="${esc(id)}" aria-label="Take off ${esc(name)}"><span class="lf-box">${on}</span></button>` : ''}<button type="button" class="lf-tap ${cls}" data-act="${act}" data-id="${esc(id)}" ${off ? '' : `aria-pressed="${on != null}"`} ${open != null ? `aria-expanded="${open}"` : ''}>
    ${off ? '' : `<span class="lf-box">${on ?? ''}</span>`}<span class="lf-n"><span class="lf-l"><b>${esc(name)}</b>${times ? `<span class="lf-times">× ${times}</span>` : ''}<i class="lf-dots"></i>${kcal != null ? `<span class="lf-k">${kc(kcal)}</span>` : ''}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;

/* ---------- the keyboard ---------- */
// The phone's keyboard lies over the page, so the sheet is fitted into what is left above it. `kb` hides what would be in the way,
// and `tight` (a small phone) the meal and the day too. With a Mac's or Bluetooth keyboard an iPhone only shows a thin bar with ✓,
// and doesn't say so. The sheet then ends above where it is (`bar`).
const BAR = 64, iOS = CSS.supports('-webkit-touch-callout', 'none');
// How far the page behind was scrolled when the sheet opened. iOS moves it to make room for the keyboard, so it is put back.
let pageAt = null;
export const pageTop = () => { pageAt = null; scrollTo(0, 0); };
const tall = {}; // the tallest the page has been, for each width: less than that is the keyboard
const typing = () => document.activeElement?.matches?.('.lf :is(input:not([type="date"]), textarea)');
// settled: long enough after a tap on a field that a full keyboard would have come up.
export function fitKeyboard(settled = $('.sheet.lf')?.classList.contains('bar')) {
  const s = $('.sheet.lf'), v = window.visualViewport, root = document.documentElement.style;
  if (!s || !v) {
    root.removeProperty('--kb');
    if (pageAt != null && !$('#sheets.on')) { scrollTo(0, pageAt); pageAt = null; }
    return;
  }
  const full = tall[innerWidth] = Math.max(tall[innerWidth] || 0, innerHeight);
  const under = Math.max(0, $('#sheets').clientHeight - v.height - v.offsetTop);
  const kb = v.scale < 1.05 && typing() && matchMedia('(pointer: coarse)').matches && full - v.height > 120;
  const bar = !kb && iOS && settled && typing();
  root.setProperty('--kb', `${kb ? under : bar ? BAR : 0}px`); s.style.setProperty('--pan', `${kb ? v.offsetTop : 0}px`); // --kb also lifts the message (#toast)
  s.classList.toggle('bar', !!bar); s.classList.toggle('kb', !!kb); s.classList.toggle('tight', !!kb && v.height < 560);
  if (kb) document.activeElement.scrollIntoView({ block: 'nearest' }); else if (scrollY !== pageAt && (bar || !typing())) scrollTo(0, pageAt);
}
for (const e of ['resize', 'scroll']) window.visualViewport?.addEventListener(e, () => fitKeyboard());
for (const e of ['focusin', 'focusout']) document.addEventListener(e, () => { setTimeout(fitKeyboard, 60); setTimeout(fitKeyboard, 450, true); });
