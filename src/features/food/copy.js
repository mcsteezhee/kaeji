// Copy a meal from another meal or day: two wheels (which meal, which day), what is in it, and a button.
import { state } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc } from '../../app/state.js';
import { eU } from '../../app/units.js';
import { dayFood, foodSub, kc } from './food.js';

const ROW = 40, BACK = 60; // px, the height of a row (.whl button); and how many days back the wheel goes
let to = null, from = null; // { date, meal }

const mealName = (m) => F.MEALS.find((x) => x[0] === m)[1];
const itemsOf = (x) => dayFood(x.date).filter((i) => i.meal === x.meal);
const self = () => from.date === to.date && from.meal === to.meal;

export function openCopy(date, meal) {
  const today = C.todayKey(), first = C.addDays(date, -BACK);
  to = { date, meal };
  from = F.likelyCopy(state.food, Array.from({ length: 8 }, (_, i) => C.addDays(date, -i)), meal) || { date: C.addDays(date, -1), meal };
  const days = Array.from({ length: C.daysBetween(first, today) + 1 }, (_, i) => C.addDays(first, i));
  const wheel = (key, label, list) => `<div class="whl" data-key="${key}" role="group" aria-label="${label}">${list.map(([v, l]) => `<button type="button" data-act="copyRow" data-v="${v}">${l}</button>`).join('')}</div>`;
  openSheet(`${sheetHead('Copy from', `To ${mealName(meal).toLowerCase()} · ${foodSub(date)}`)}
    <div class="whls">${wheel('meal', 'Meal', F.MEALS)}${wheel('date', 'Day', days.map((d) => [d, foodSub(d)]))}</div>
    <div class="cp-what" id="copyWhat" aria-live="polite"></div>
    <button type="button" class="btn primary big" id="copyGo" data-act="copyUse">Copy</button>`);
  document.querySelectorAll('.whl').forEach((w) => {
    w.scrollTop = [...w.children].findIndex((b) => b.dataset.v === from[w.dataset.key]) * ROW;
    w.addEventListener('scroll', () => {
      const b = w.children[Math.max(0, Math.min(w.children.length - 1, Math.round(w.scrollTop / ROW)))];
      if (b.dataset.v !== from[w.dataset.key]) { from[w.dataset.key] = b.dataset.v; draw(); }
    }, { passive: true });
  });
  draw();
}

// Marks the rows in the middle, and says what is in that meal.
function draw() {
  document.querySelectorAll('.whl').forEach((w) => [...w.children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === from[w.dataset.key])));
  const its = self() ? [] : itemsOf(from);
  $('#copyWhat').innerHTML = its.length ? `<span>${its.map((x) => esc(x.name)).join(', ')}</span><b>${kc(F.totals(its).kcal)} <small>${eU()}</small></b>`
    : `<span class="muted">${self() ? 'This is the meal you are copying to' : 'Nothing logged'}</span>`;
  $('#copyGo').disabled = !its.length;
}

// A tapped row turns to the middle.
export function turnTo(b) {
  const w = b.parentNode, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  w.scrollTo({ top: [...w.children].indexOf(b) * ROW, behavior: still ? 'auto' : 'smooth' });
}

// { date, meal, items } to add, or null when there is nothing to copy.
export function copyPicked() {
  const items = self() ? [] : itemsOf(from);
  return items.length ? { ...to, items: items.map(({ id, ...x }) => ({ ...x, meal: to.meal })) } : null;
}
