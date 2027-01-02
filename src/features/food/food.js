// The Calories page (the tab is still called 'food' in the code): countdown ring, macros, logged meals.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { byTime, timeText } from '../../lib/eaten.js';
import * as F from './model.js';
import { macColor } from '../../app/metrics.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { P, esc, ui } from '../../app/state.js';
import { eName, eU, hU, imp, toEnergy } from '../../app/units.js';
import { burnRows } from './burn.js';
import { dayGoal, weekCardHTML, weekLine } from './week.js';
import { streakChip } from '../streak/streak.js';

/* ============================== food ============================== */

export const foodDay = () => ui.foodDate || C.todayKey();
export const dayFood = (d) => state.food?.[d] || [];
export const MAC = [['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']];
// A long food name scrolls sideways inside its row (no scrollbar). Fade the edge that has more, so it is discoverable.
export function fadeName(el) {
  const room = el.scrollWidth - el.clientWidth;
  el.classList.toggle('fade-r', room > 1 && el.scrollLeft < room - 1);
  el.classList.toggle('fade-l', room > 1 && el.scrollLeft > 1);
}
export const fadeNames = () => document.querySelectorAll('.fi-t').forEach(fadeName);
export const foodSub = (d) => { const t = C.todayKey(); return d === t ? 'Today' : d === C.addDays(t, -1) ? 'Yesterday' : C.fmtDate(d, { wd: true }); };
// Sheet subtitle: the day it logs to, with arrows to change it. Tapping the day opens the phone's calendar.
export const logSub = (d) => `<span class="log-day"><button type="button" class="icon-btn sm" data-act="logDay" data-n="-1" aria-label="Previous day">${I.chevL}</button><label class="log-pick"><b id="logDay">${foodSub(d)}</b><input type="date" value="${d}" max="${C.todayKey()}" data-act-change="logPick" aria-label="Pick a day"></label><button type="button" class="icon-btn sm" data-act="logDay" data-n="1" aria-label="Next day" ${d >= C.todayKey() ? 'disabled' : ''}>${I.chev}</button></span>`;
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

// Protein, carbs and fat under the calories: not for food that only has calories, and before anything is eaten only when there is a goal for one.
function macroRow(t, eaten) {
  const p = P(), goal = (k) => p[`${k}Goal`]; if (!(t.p + t.c + t.f > 0) && (eaten || !MAC.some(([k]) => goal(k)))) return '';
  return `<div class="kt-m">${MAC.map(([k, label]) => `<div><span><i style="background:${macColor(k)}"></i>${label}</span><b>${Math.round(t[k])}<small>${goal(k) ? ` of ${goal(k)}` : ''} g</small></b></div>`).join('')}</div>`;
}
// Today's calories in one slim card on Home. It is the way to the Food page, so it opens it with or without a goal.
export function foodTodayHTML() {
  const its = dayFood(C.todayKey()), t = F.totals(its), g = dayGoal(), over = g && t.kcal > g;
  // The whole card opens Food; the flame on it opens the streak.
  return `<section class="card kcal-today"><button class="kt-go" data-act="tab" data-tab="food" aria-label="Open ${eName()}"></button>
    <div class="kt-h"><h2 class="kt-t">${eName()}</h2>${streakChip()}${g
    ? `<span class="kt-s"><span>${kc(t.kcal)} of ${kc(g)}</span></span><span class="kt-n ${over ? 'over' : ''}">${kcLeft(g, t.kcal)}<small>${eU()} ${over ? 'over' : 'left'}</small></span>`
    : `<span class="kt-n">${kc(t.kcal)}<small>${eU()} eaten</small></span>`}${I.chev}</div>
    ${g ? `<div class="kt-bar">${t.kcal ? `<i class="${over ? 'over' : ''}" style="width:${Math.min(100, (t.kcal / g) * 100)}%"></i>` : ''}</div>` : ''}${macroRow(t, its.length)}</section>`;
}

// With the calories at the top of Today, what was eaten takes the card's place. One line per meal; it opens Food too.
export function eatenTodayHTML() {
  const its = dayFood(C.todayKey()), rows = F.MEALS.map(([m, label]) => [label, its.filter((x) => x.meal === m)]).filter(([, l]) => l.length);
  return `<section class="card kcal-today et"><button class="kt-go" data-act="tab" data-tab="food" aria-label="Open ${eName()}"></button>
    <div class="kt-h"><h2 class="kt-t">Eaten today</h2>${I.chev}</div>${rows.map(([label, l]) => `<div class="et-r"><span><b>${l.map((x) => esc(x.name)).join(', ')}</b><small>${label}</small></span><span class="kt-n">${kc(F.totals(l).kcal)}<small>${eU()}</small></span></div>`).join('') || '<div class="kt-set">Nothing yet today</div>'}</section>`;
}

// An empty meal can copy the same meal from the day before by swiping it right (see swipe.js).
const prevMeal = (d, m) => dayFood(C.addDays(d, -1)).filter((x) => x.meal === m);
function repeatRow(d, m, lc) {
  const prev = prevMeal(d, m), when = d === C.todayKey() ? 'yesterday' : 'the day before';
  // No visible hint: pressing the meal makes it peek right. Screen readers get a plain button.
  return `<p class="sr-only">Nothing yet${prev.length ? `<button data-act="mealRepeat" data-date="${d}" data-meal="${m}">Repeat ${lc} from ${when}, ${kc(F.totals(prev).kcal)} ${eU()}</button>` : ''}</p>`;
}

// The foods of a meal, by the time they were eaten. A time is said once, beside the first food it goes for, and changes all of those.
// Without any times there is no room kept for them.
const foodLine = (d, x) => `<div class="fi-sw"><div class="fi-rev" aria-hidden="true">Delete${I.trash}</div><div class="fi" role="button" tabindex="0" data-act="foodEdit" data-date="${d}" data-id="${x.id}"><span class="fi-n"><span class="fi-t">${esc(x.name)}</span></span><span class="fi-g">${x.g != null ? `${Math.round(x.g)} g` : ''}</span><b class="fi-k">${kc(x.kcal)}</b></div></div>`;
function foodLines(d, its) {
  const groups = byTime(its);
  if (!groups.some((g) => g.t)) return its.map((x) => foodLine(d, x)).join('');
  const wide = groups.some((g) => g.t && timeText(g.t).length > 5) ? 'wide' : ''; // AM and PM take more room
  return groups.map(({ t, items }) => `<div class="fi-g1 ${wide}">${timeTap(d, t, items)}${items.map((x) => foodLine(d, x)).join('')}</div>`).join('');
}
const timeTap = (d, t, items) => `<label class="fi-at"><span>${t ? timeText(t) : '–'}</span><input type="time" value="${t || ''}" data-act-change="foodTime" data-date="${d}" data-ids="${items.map((x) => esc(x.id)).join(' ')}" aria-label="Time eaten, ${items.map((x) => esc(x.name)).join(', ')}"></label>`;

// What the ••• of a meal with food in it opens. On an empty one there is only one thing to do, so it goes straight to copying.
export function openMealMore(d, m) {
  const label = F.MEALS.find((x) => x[0] === m)[1], lc = label.toLowerCase(), its = dayFood(d).filter((x) => x.meal === m);
  const row = (act, icon, text, cls = '') => `<button type="button" class="mm-row ${cls}" data-act="${act}" data-date="${d}" data-meal="${m}">${icon}<span>${text}</span></button>`;
  openSheet(`${sheetHead(label, `${foodSub(d)} · ${kc(F.totals(its).kcal)} ${eU()}`)}<div class="mm">${row('mealSave', I.plus, 'Save as meal')}${row('mealCopy', I.copy, `Copy another meal to ${lc}`)}${row('mealDel', I.trash, `Delete all of ${lc}`, 'bad')}</div>`);
  ui.sheet = 'mealMore';
}

function mealCard(d, [m, label]) {
  const its = dayFood(d).filter((x) => x.meal === m), lc = label.toLowerCase(), prev = prevMeal(d, m), rep = !its.length && prev.length;
  const of = `data-date="${d}" data-meal="${m}"`;
  return `<section class="card fg ${its.length ? '' : 'none'} ${rep ? 'fg-sw' : ''}" ${rep ? of : ''}>${rep ? `<div class="fg-rev" aria-hidden="true">${I.refresh}<span>Repeat ${d === C.todayKey() ? 'yesterday' : 'the day before'}<small>${kc(F.totals(prev).kcal)} ${eU()}</small></span></div>` : ''}<div class="fg-in"><div class="fg-h"><h2>${label}</h2>
      ${its.length ? `<span class="kt-n">${kc(F.totals(its).kcal)}<small>${eU()}</small></span>` : ''}
      <button class="fg-more" data-act="${its.length ? 'mealMore' : 'mealCopy'}" ${of} aria-label="${its.length ? `More for ${lc}` : `Copy a meal to ${lc}`}">${I.dots}</button>
      <button class="fg-add" data-act="mealAdd" ${of} aria-label="Add to ${lc}">${I.plus}</button></div>
      ${its.length ? foodLines(d, its) : repeatRow(d, m, lc)}</div></section>`;
}

export function foodHTML() {
  const d = foodDay(), today = C.todayKey(), t = F.totals(dayFood(d)), p = P();
  return `
    <div class="fd-date">
      <button class="icon-btn sm" data-act="foodShift" data-n="-1" aria-label="Previous day">${I.chevL}</button>
      <button class="fd-d" data-act="calOpen" aria-label="${d === today ? 'Today' : C.fmtDate(d, { wd: true, year: true })}. Pick a day"><small>${C.fmtDate(d, { year: true })} ${I.calendar}</small></button>
      <button class="icon-btn sm" data-act="foodShift" data-n="1" aria-label="Next day" ${d >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    ${!p.kcalGoal ? `<button class="set-target" data-act="target">
      ${I.target}<b>Set a calorie goal</b>${I.chev}</button>` : ''}
    <section class="card">
      <div class="card-h"><h2>${p.kcalGoal ? 'Daily goal' : 'Eaten'}</h2>${p.kcalGoal ? '<button class="link" data-act="target" aria-label="Change goal">Change</button>' : ''}</div>
      <div class="ft-row">${kcalRing(t.kcal, dayGoal())}${macroBars(t)}</div>
      ${budgetLine(t.kcal, dayGoal())}
      ${weekLine(d)}
    </section>
    <div class="logged">${F.MEALS.map((m) => mealCard(d, m)).join('')}${burnRows(d)}
      <p class="muted sm f-note">Photo estimates can be off, especially oils, sauces and portion sizes. Tap a food to change it or its time, or swipe it left to delete it.</p></div>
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
