// The Calorie calculator screen: countdown ring, macros, logged meals.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { M } from '../../app/metrics.js';
import { openSheet } from '../../app/sheets.js';
import { P, esc, ui } from '../../app/state.js';
import { eName, eU, hU, imp, toEnergy } from '../../app/units.js';
import { burnRows } from './burn.js';
import { dayGoal, weekCardHTML, weekLine } from './week.js';
import { streakChip } from '../streak/streak.js';

/* ============================== food ============================== */

export const foodDay = () => ui.foodDate || C.todayKey();
export const dayFood = (d) => state.food?.[d] || [];
export const MAC = [['p', 'Protein', 'lbm'], ['c', 'Carbs', 'waist'], ['f', 'Fat', 'fm']]; // macro colours reuse validated series hues
export const macColor = (k) => M[MAC.find((m) => m[0] === k)[2]].color;
// A long food name scrolls sideways inside its row (no scrollbar). Fade the edge that has more, so it is discoverable.
export function fadeName(el) {
  const room = el.scrollWidth - el.clientWidth;
  el.classList.toggle('fade-r', room > 1 && el.scrollLeft < room - 1);
  el.classList.toggle('fade-l', room > 1 && el.scrollLeft > 1);
}
export const fadeNames = () => document.querySelectorAll('.fi-t').forEach(fadeName);
// The sheet that logs food has four tabs: through your AI, by searching the food list, by hand, or a saved meal. The last one used is remembered.
export const foodTabs = (active) => `<div class="seg sm food-tabs" role="tablist" aria-label="How to log">${[['ai', I.camera, 'Your AI'], ['list', I.search, 'Search'], ['manual', I.edit, 'Manually'], ['saved', I.list, 'Saved']].map(([v, ic, l]) => `<button type="button" role="tab" aria-selected="${active === v}" class="chip ${active === v ? 'on' : ''}" data-act="foodMode" data-v="${v}">${ic}${l}</button>`).join('')}</div>`;
export const foodSub = (d) => { const t = C.todayKey(); return d === t ? 'Today' : d === C.addDays(t, -1) ? 'Yesterday' : C.fmtDate(d, { wd: true }); };
// Sheet subtitle: the day it logs to, with arrows to change it. Tapping the day opens the phone's calendar. When opened from a meal's + button, it says which meal too.
export const logSub = (d) => `<span class="log-day">${ui.mealLocked ? `<span>${F.MEALS.find((m) => m[0] === ui.draftMeal)[1]} ·</span>` : ''}<button type="button" class="icon-btn sm" data-act="logDay" data-n="-1" aria-label="Previous day">${I.chevL}</button><label class="log-pick"><b id="logDay">${foodSub(d)}</b><input type="date" value="${d}" max="${C.todayKey()}" data-act-change="logPick" aria-label="Pick a day"></label><button type="button" class="icon-btn sm" data-act="logDay" data-n="1" aria-label="Next day" ${d >= C.todayKey() ? 'disabled' : ''}>${I.chev}</button></span>`;
export const whole = (v) => Math.round(v).toLocaleString('en');
// Energy (kcal) as text in the unit picked in Settings, without the unit: eU() is its name.
export const kc = (kcal) => whole(toEnergy(kcal));
// What is left of a goal, or how far over. From the rounded numbers, so goal − eaten = left adds up on screen in kJ too.
export const kcLeft = (goal, eaten) => whole(Math.abs(Math.round(toEnergy(goal)) - Math.round(toEnergy(eaten))));

export function kcalRing(eaten, goal, size = 92) {
  const r = 38, L = 2 * Math.PI * r, frac = goal ? Math.min(1, eaten / goal) : 0, over = goal && eaten > goal;
  const big = goal ? kcLeft(goal, eaten) : kc(eaten), small = !goal ? 'eaten' : over ? 'over' : 'left';
  return `<svg class="ring" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="50" cy="50" r="${r}" class="ring-t"/>
    ${goal ? `<circle cx="50" cy="50" r="${r}" class="ring-v ${over ? 'over' : ''}" stroke-dasharray="${(frac * L).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}
    <text x="50" y="52" class="ring-n ${over ? 'over' : ''}" text-anchor="middle">${big}</text><text x="50" y="67" class="ring-u" text-anchor="middle">${small}</text></svg>`;
}

// Eaten − goal = left, spelled out under the ring.
export const budgetLine = (eaten, goal) => goal ? `<div class="budget"><span><small>Goal</small><b>${kc(goal)}</b></span><i>−</i><span><small>Eaten</small><b>${kc(eaten)}</b></span><i>=</i><span class="${eaten > goal ? 'over' : 'left'}"><small>${eaten > goal ? 'Over' : 'Left'}</small><b>${kcLeft(goal, eaten)}</b></span></div>` : '';

export function macroBars(t) {
  const p = P();
  return `<div class="macros">${MAC.map(([k, label]) => {
    const g = p[k + 'Goal'], v = t[k];
    return `<div class="mac"><div class="mac-h"><b>${label}</b><span>${Math.round(v)}${g ? ` / ${g}` : ''} g</span></div>
      <div class="mac-bar"><i style="width:${g ? Math.min(100, (v / g) * 100) : Math.min(100, v / 2)}%;background:${macColor(k)}"></i></div></div>`;
  }).join('')}</div>`;
}

// Today's calories in one slim card on the Today screen. Tap it for the food screen, or to set a goal if there is none.
export function foodTodayHTML() {
  const t = F.totals(dayFood(C.todayKey())), g = dayGoal(), over = g && t.kcal > g;
  // The whole card opens Food; the flame on it opens the streak.
  return `<section class="card kcal-today"><button class="kt-go" data-act="${g ? 'tab' : 'target'}" data-tab="food" aria-label="${g ? 'Open the calorie calculator' : 'Set a calorie goal'}"></button>
    <div class="kt-h"><h2 class="kt-t">${eName()}</h2>${streakChip()}${g
    ? `<span class="kt-s"><span>${kc(t.kcal)} of ${kc(g)}</span></span><span class="kt-n ${over ? 'over' : ''}">${kcLeft(g, t.kcal)}<small>${over ? 'over' : 'left'}</small></span>`
    : `<span class="kt-n">${kc(t.kcal)}<small>eaten</small></span>`}</div>
    ${g ? `<div class="kt-bar">${t.kcal ? `<i class="${over ? 'over' : ''}" style="width:${Math.min(100, (t.kcal / g) * 100)}%"></i>` : ''}</div>` : `<div class="kt-set">Set a calorie goal to see what’s left${I.chev}</div>`}</section>`;
}

// An empty meal can copy the same meal from the day before by swiping it right (see swipe.js).
const prevMeal = (d, m) => dayFood(C.addDays(d, -1)).filter((x) => x.meal === m);
function repeatRow(d, m, lc) {
  const prev = prevMeal(d, m);
  if (!prev.length) return `<p class="fg-empty">Nothing yet</p>`;
  const when = d === C.todayKey() ? 'yesterday' : 'the day before';
  // No visible hint: pressing the meal makes it peek right. Screen readers get a plain button.
  return `<p class="fg-empty">Nothing yet<button class="sr-only" data-act="mealRepeat" data-date="${d}" data-meal="${m}">Repeat ${lc} from ${when}, ${kc(F.totals(prev).kcal)} ${eU()}</button></p>`;
}

export function foodHTML() {
  const d = foodDay(), today = C.todayKey(), items = dayFood(d), t = F.totals(items), p = P();
  // Every day has all four meals, so adding to one needs no "which meal?" question.
  const groups = F.MEALS.map(([m, label]) => {
    const its = items.filter((x) => x.meal === m), lc = label.toLowerCase();
    const rep = !its.length && prevMeal(d, m).length;
    return `<div class="fg ${rep ? 'fg-sw' : ''}" ${rep ? `data-date="${d}" data-meal="${m}"` : ''}>${rep ? `<div class="fg-rev" aria-hidden="true">${I.refresh}<span>Repeat ${d === today ? 'yesterday' : 'the day before'}<small>${kc(F.totals(prevMeal(d, m)).kcal)} ${eU()}</small></span></div>` : ''}<div class="fg-in"><div class="fg-h"><b>${label}</b><span>${its.length ? `${kc(F.totals(its).kcal)} ${eU()}` : ''}</span>
      ${its.length ? `<button class="fg-del" data-act="mealDel" data-date="${d}" data-meal="${m}" aria-label="Delete all of ${lc}">${I.trash}</button>` : ''}
      <button class="fg-more" data-act="mealCopy" data-date="${d}" data-meal="${m}" aria-label="Copy a meal to ${lc}">${I.dots}</button>
      <button class="fg-add" data-act="mealAdd" data-date="${d}" data-meal="${m}" aria-label="Add to ${lc}">${I.plus}</button></div>
      ${its.map((x) => `<div class="fi-sw"><div class="fi-rev" aria-hidden="true">Delete${I.trash}</div><div class="fi" role="button" tabindex="0" data-act="foodEdit" data-date="${d}" data-id="${x.id}"><span class="fi-n"><span class="fi-t">${esc(x.name)}</span>${x.src === 'ai' ? `<i class="fi-ai" title="From your AI">AI</i>` : ''}</span><span class="fi-g">${x.g != null ? `${Math.round(x.g)} g` : ''}</span><b class="fi-k">${kc(x.kcal)}</b></div></div>`).join('')}
      ${its.length ? `<button class="fg-save" data-act="mealSave" data-date="${d}" data-meal="${m}">Save as meal</button>` : repeatRow(d, m, lc)}</div></div>`;
  }).join('');
  return `
    <div class="fd-date">
      <button class="icon-btn sm" data-act="foodShift" data-n="-1" aria-label="Previous day">${I.chevL}</button>
      <button class="fd-d" data-act="calOpen" aria-label="Pick a day"><b>${d === today ? 'Today' : C.fmtDate(d, { wd: true })}</b><small>${C.fmtDate(d, { year: true })} ${I.calendar}</small></button>
      <button class="icon-btn sm" data-act="foodShift" data-n="1" aria-label="Next day" ${d >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    ${!p.kcalGoal ? `<button class="set-target" data-act="target">
      ${I.target}<b>Set a calorie goal</b>${I.chev}</button>` : ''}
    <section class="card">
      <div class="card-h"><h2>${d === today ? 'Today' : C.fmtDate(d, { wd: true })}</h2>${p.kcalGoal ? `<button class="link" data-act="target">Change goal</button>` : ''}</div>
      <div class="ft-row">${kcalRing(t.kcal, dayGoal())}${macroBars(t)}</div>
      ${budgetLine(t.kcal, dayGoal())}
      ${weekLine(d)}
    </section>
    <section class="card logged">
      <div class="card-h"><h2>Logged</h2><span class="muted sm">${items.length ? `${items.length} item${items.length > 1 ? 's' : ''}` : ''}</span></div>
      ${groups}${burnRows(d)}
      <p class="muted sm f-note">Photo estimates can be off, especially oils, sauces and portion sizes. Tap any item to adjust it, or swipe it left to delete it.</p>
    </section>
    ${weekCardHTML()}`;
}

export function openFoodInfo() {
  const p = P();
  const sec = (n, eye, h, body) => `<section class="ln-sec"><span class="eyebrow">${n} · ${eye}</span><h3>${h}</h3>${body}</section>`;
  openSheet(`<div class="learn">
    <div class="ln-hero">
      <button class="icon-btn ln-x" data-act="closeSheet" aria-label="Close">${I.x}</button>
      <span class="eyebrow">How the numbers work</span>
      <h2>Where your calorie goal comes from</h2>
      <p>Three steps from your body to a daily number, then a weekly budget to keep you on track.</p>
      <code class="fi-eq">goal = BMR × activity − deficit</code>
    </div>
    ${sec('01', 'Resting burn', 'What you burn doing nothing', `<p>Your BMR is what your body uses at complete rest. Kaeji uses <b>Mifflin-St Jeor</b> (weight, height, age, sex), generally the most accurate of the standard formulas.</p>
      <code>men: 10·kg + 6.25·cm − 5·age + 5\nwomen: 10·kg + 6.25·cm − 5·age − 161</code>${imp() || hU() === 'in' ? '<p class="muted sm">The formula works in kg and cm. Kaeji converts your units for you.</p>' : ''}${eU() === 'kJ' ? '<p class="muted sm">Both formulas give kcal. Kaeji shows kJ: 1 kcal is 4.184 kJ.</p>' : ''}
      <p>If you track body fat, you can switch to <b>Katch-McArdle</b>, which uses your measured lean mass: <b>370 + 21.6 × lean kg</b>. It’s often better for lean or muscular people.</p>`)}
    ${sec('02', 'Activity', 'The biggest guess in the sum', `<p>Maintenance = BMR × an activity factor, from <b>1.2</b> (desk job) to <b>1.9</b> (physical job plus hard training).</p>
      <p>It counts your <b>whole day</b>, not just workouts. Most people overestimate it, so if you sit most of the day, start at Sedentary even if you train. Or use <b>Ask my AI</b>, which adds your actual workouts on top of a sedentary baseline.</p>`)}
    ${sec('03', 'Deficit', 'Turning a weekly goal into a daily number', `<p>${imp() ? `About <b>${kc(F.KCAL_PER_LB)} ${eU()}</b> of deficit ≈ 1 lb of body weight. Losing 1 lb a week ≈ ${kc(F.KCAL_PER_LB)} ÷ 7 ≈ <b>${kc(500)} ${eU()} a day</b> below maintenance.` : `About <b>${kc(F.KCAL_PER_KG)} ${eU()}</b> of deficit ≈ 1 kg of body weight. Losing 0.5 kg a week ≈ 0.5 × ${kc(F.KCAL_PER_KG)} ÷ 7 ≈ <b>${kc(550)} ${eU()} a day</b> below maintenance.`}</p>
      <p class="muted sm">Real loss is often a little slower than this rule predicts, because the body adapts as you lose.</p>`)}
    ${sec('04', 'Weekly budget', 'It’s not a daily game', `<p>Your daily goal stays the same every day. Your week’s budget is that goal × 7, and the This week card shows how you’re tracking against it.</p>
      <p>Eat under on one day and kaeji shows it as a bonus you can use later in the week if you want. Eat over and it tells you, so you can even it out. Days you didn’t log are left out.</p>
      <p>Did more than your usual training? Add it as <b>extra burn</b> beside your bonus. Leave out workouts your goal already counts, or you’d count them twice.</p>`)}
    ${sec('05', 'Reality check', 'Trust the scale over the formula', `<p>After about 3 weeks of logging food and weighing in, kaeji compares what you ate with what your weight trend actually did, and shows your real maintenance on the calorie goal screen. If it differs from the formula, trust the real number.</p>
      <p class="muted sm">Logged calories are estimates too, especially from photos. Look at weekly trends, not single days.</p>`)}
    <div class="ln-cta"><button class="btn primary big" data-act="target">${I.target} ${p.kcalGoal ? 'Change my goal' : 'Set my goal'}</button></div>
  </div>`, 'full');
}
