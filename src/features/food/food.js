// The Calorie calculator screen: countdown ring, macros, logged meals.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { M } from '../../app/metrics.js';
import { openSheet } from '../../app/sheets.js';
import { P, esc, ui } from '../../app/state.js';
import { imp } from '../../app/units.js';
import { dayGoal, weekCardHTML, weekLine } from './week.js';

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
// The sheet that logs food has four tabs: through your AI, from the food list, by hand, or a saved meal. The last one used is remembered.
export const foodTabs = (active) => `<div class="seg sm food-tabs" role="tablist" aria-label="How to log">${[['ai', I.camera, 'Your AI'], ['list', I.search, 'Foods'], ['manual', I.edit, 'Manually'], ['saved', I.list, 'Saved']].map(([v, ic, l]) => `<button type="button" role="tab" aria-selected="${active === v}" class="chip ${active === v ? 'on' : ''}" data-act="foodMode" data-v="${v}">${ic}${l}</button>`).join('')}</div>`;
export const foodSub = (d) => (d === C.todayKey() ? 'For today' : `For ${C.fmtDate(d, { wd: true })}`);
// Sheet subtitle: when opened from a meal's + button, say which meal.
export const logSub = (d) => (ui.mealLocked ? `${F.MEALS.find((m) => m[0] === ui.draftMeal)[1]} · ${foodSub(d)}` : foodSub(d));
export const kc = (v) => Math.round(v).toLocaleString('en');

export function kcalRing(eaten, goal, size = 92) {
  const r = 38, L = 2 * Math.PI * r, frac = goal ? Math.min(1, eaten / goal) : 0, over = goal && eaten > goal;
  const big = goal ? kc(Math.abs(goal - eaten)) : kc(eaten), small = !goal ? 'eaten' : over ? 'over' : 'left';
  return `<svg class="ring" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="50" cy="50" r="${r}" class="ring-t"/>
    ${goal ? `<circle cx="50" cy="50" r="${r}" class="ring-v ${over ? 'over' : ''}" stroke-dasharray="${(frac * L).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}
    <text x="50" y="52" class="ring-n ${over ? 'over' : ''}" text-anchor="middle">${big}</text><text x="50" y="67" class="ring-u" text-anchor="middle">${small}</text></svg>`;
}

// Eaten − goal = left, spelled out under the ring.
export const budgetLine = (eaten, goal) => goal ? `<div class="budget"><span><small>Goal</small><b>${kc(goal)}</b></span><i>−</i><span><small>Eaten</small><b>${kc(eaten)}</b></span><i>=</i><span class="${eaten > goal ? 'over' : 'left'}"><small>${eaten > goal ? 'Over' : 'Left'}</small><b>${kc(Math.abs(goal - eaten))}</b></span></div>` : '';

export function macroBars(t, compact = false) {
  const p = P();
  return `<div class="macros ${compact ? 'compact' : ''}">${MAC.map(([k, label]) => {
    const g = p[k + 'Goal'], v = t[k];
    return `<div class="mac"><div class="mac-h"><b>${label}</b><span>${Math.round(v)}${g ? ` / ${g}` : ''} g</span></div>
      <div class="mac-bar"><i style="width:${g ? Math.min(100, (v / g) * 100) : Math.min(100, v / 2)}%;background:${macColor(k)}"></i></div></div>`;
  }).join('')}</div>`;
}

export function foodTodayHTML() {
  const d = C.todayKey(), items = dayFood(d), t = F.totals(items), g = dayGoal();
  if (!items.length) return `<button class="ln-card food-cta" data-act="foodAI">
    <span class="fc-ic">${I.camera}</span>
    <span class="ln-card-t"><span class="eyebrow">Food${g ? ` · ${kc(g)} kcal today` : ''}</span><b>Log with your own AI</b><small>Snap a photo, your AI reads it, kaeji counts it</small></span>${I.chev}</button>`;
  return `<section class="card food-today" data-act="tab" data-tab="food">
    <div class="card-h"><h2>Food today</h2><span class="muted sm">${g ? `${kc(t.kcal)} / ${kc(g)} kcal` : `${items.length} item${items.length > 1 ? 's' : ''}`}</span></div>
    <div class="ft-row">${kcalRing(t.kcal, g, 76)}${macroBars(t, true)}</div>
    <button class="btn ft-add" data-act="foodLog">${I.camera} Log food</button></section>`;
}

// An empty meal can copy the same meal from the day before by swiping it right (see swipe.js).
const prevMeal = (d, m) => dayFood(C.addDays(d, -1)).filter((x) => x.meal === m);
function repeatRow(d, m, lc) {
  const prev = prevMeal(d, m);
  if (!prev.length) return `<p class="fg-empty">Nothing yet</p>`;
  const when = d === C.todayKey() ? 'yesterday' : 'the day before';
  // No visible hint: pressing the meal makes it peek right. Screen readers get a plain button.
  return `<p class="fg-empty">Nothing yet<button class="sr-only" data-act="mealRepeat" data-date="${d}" data-meal="${m}">Repeat ${lc} from ${when}, ${kc(F.totals(prev).kcal)} kcal</button></p>`;
}

export function foodHTML() {
  const d = foodDay(), today = C.todayKey(), items = dayFood(d), t = F.totals(items), p = P();
  // Every day has all four meals, so adding to one needs no "which meal?" question.
  const groups = F.MEALS.map(([m, label]) => {
    const its = items.filter((x) => x.meal === m), lc = label.toLowerCase();
    const rep = !its.length && prevMeal(d, m).length;
    return `<div class="fg ${rep ? 'fg-sw' : ''}" ${rep ? `data-date="${d}" data-meal="${m}"` : ''}>${rep ? `<div class="fg-rev" aria-hidden="true">${I.refresh}<span>Repeat ${d === today ? 'yesterday' : 'the day before'}<small>${kc(F.totals(prevMeal(d, m)).kcal)} kcal</small></span></div>` : ''}<div class="fg-in"><div class="fg-h"><b>${label}</b><span>${its.length ? `${kc(F.totals(its).kcal)} kcal` : ''}</span>
      ${its.length ? `<button class="fg-del" data-act="mealDel" data-date="${d}" data-meal="${m}" aria-label="Delete all of ${lc}">${I.trash}</button>` : ''}
      <button class="fg-add" data-act="mealAdd" data-date="${d}" data-meal="${m}" aria-label="Add to ${lc}">${I.plus}</button></div>
      ${its.map((x) => `<div class="fi" role="button" tabindex="0" data-act="foodEdit" data-date="${d}" data-id="${x.id}"><span class="fi-n"><span class="fi-t">${esc(x.name)}</span>${x.src === 'ai' ? `<i class="fi-ai" title="From your AI">AI</i>` : ''}</span><span class="fi-g">${x.g != null ? `${Math.round(x.g)} g` : ''}</span><b class="fi-k">${kc(x.kcal)}</b></div>`).join('')}
      ${its.length ? `<button class="fg-save" data-act="mealSave" data-date="${d}" data-meal="${m}">Save as meal</button>` : repeatRow(d, m, lc)}</div></div>`;
  }).join('');
  return `
    <div class="fd-date">
      <button class="icon-btn sm" data-act="foodShift" data-n="-1" aria-label="Previous day">${I.chevL}</button>
      <button class="fd-d" data-act="calOpen" aria-label="Pick a day"><b>${d === today ? 'Today' : C.fmtDate(d, { wd: true })}</b><small>${C.fmtDate(d, { year: true })} ${I.calendar}</small></button>
      <button class="icon-btn sm" data-act="foodShift" data-n="1" aria-label="Next day" ${d >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    ${!p.kcalGoal ? `<button class="set-target" data-act="target">
      <span class="st-ic">${I.target}</span>
      <span class="ln-card-t"><b>Set your daily calorie target</b><small>Work it out here, ask your own AI, or type in your number. Kaeji then counts down as you eat.</small></span>${I.chev}</button>` : ''}
    <section class="ai-card">
      <div class="ai-pair">
        <button class="ai-b ai-b-ai" data-act="foodAI"><b>Snap a photo</b><small>Your AI counts it</small></button>
        <button class="ai-b ai-b-man" data-act="foodFind"><b>Find a food</b><small>Hawker, kopi, snacks</small></button>
      </div>
    </section>
    <section class="card">
      <div class="card-h"><h2>${d === today ? 'Today' : C.fmtDate(d, { wd: true })}</h2>${p.kcalGoal ? `<button class="link" data-act="target">Change target</button>` : ''}</div>
      <div class="ft-row">${kcalRing(t.kcal, dayGoal())}${macroBars(t)}</div>
      ${budgetLine(t.kcal, dayGoal())}
      ${weekLine(d)}
    </section>
    <section class="card logged">
      <div class="card-h"><h2>Logged</h2><span class="muted sm">${items.length ? `${items.length} item${items.length > 1 ? 's' : ''}` : ''}</span></div>
      ${groups}
      <p class="muted sm f-note">Photo estimates can be off, especially oils, sauces and portion sizes. Tap any item to adjust it.</p>
    </section>
    ${weekCardHTML()}
    ${foodInfoCard()}`;
}

export const foodInfoCard = () => `<button class="ln-card" data-act="foodInfo">
  <span class="fc-ic">${I.target}</span>
  <span class="ln-card-t"><span class="eyebrow">How the numbers work</span><b>Where your calorie target comes from</b><small>Resting burn, activity, deficit and the weekly budget</small></span>${I.chev}</button>`;

export function openFoodInfo() {
  const p = P();
  const sec = (n, eye, h, body) => `<section class="ln-sec"><span class="eyebrow">${n} · ${eye}</span><h3>${h}</h3>${body}</section>`;
  openSheet(`<div class="learn">
    <div class="ln-hero">
      <button class="icon-btn ln-x" data-act="closeSheet" aria-label="Close">${I.x}</button>
      <span class="eyebrow">How the numbers work</span>
      <h2>Where your calorie target comes from</h2>
      <p>Three steps from your body to a daily number, then a weekly budget to keep you on track.</p>
      <code class="fi-eq">target = BMR × activity − deficit</code>
    </div>
    ${sec('01', 'Resting burn', 'What you burn doing nothing', `<p>Your BMR is what your body uses at complete rest. Kaeji uses <b>Mifflin-St Jeor</b> (weight, height, age, sex), generally the most accurate of the standard formulas.</p>
      <code>men: 10·kg + 6.25·cm − 5·age + 5\nwomen: 10·kg + 6.25·cm − 5·age − 161</code>${imp() ? '<p class="muted sm">The formula works in kg and cm. Kaeji converts your pounds and inches for you.</p>' : ''}
      <p>If you track body fat, you can switch to <b>Katch-McArdle</b>, which uses your measured lean mass: <b>370 + 21.6 × lean kg</b>. It’s often better for lean or muscular people.</p>`)}
    ${sec('02', 'Activity', 'The biggest guess in the sum', `<p>Maintenance = BMR × an activity factor, from <b>1.2</b> (desk job) to <b>1.9</b> (physical job plus hard training).</p>
      <p>It counts your <b>whole day</b>, not just workouts. Most people overestimate it, so if you sit most of the day, start at Sedentary even if you train. Or use <b>Ask my AI</b>, which adds your actual workouts on top of a sedentary baseline.</p>`)}
    ${sec('03', 'Deficit', 'Turning a weekly goal into a daily number', `<p>${imp() ? 'About <b>3,500 kcal</b> of deficit ≈ 1 lb of body weight. Losing 1 lb a week ≈ 3,500 ÷ 7 ≈ <b>500 kcal a day</b> below maintenance.' : 'About <b>7,700 kcal</b> of deficit ≈ 1 kg of body weight. Losing 0.5 kg a week ≈ 0.5 × 7,700 ÷ 7 ≈ <b>550 kcal a day</b> below maintenance.'}</p>
      <p class="muted sm">Real loss is often a little slower than this rule predicts, because the body adapts as you lose.</p>`)}
    ${sec('04', 'Weekly budget', 'It’s not a daily game', `<p>Your daily target stays the same every day. Your week’s budget is that target × 7, and the This week card shows how you’re tracking against it.</p>
      <p>Eat under on one day and kaeji shows it as a bonus you can use later in the week if you want. Eat over and it tells you, so you can even it out. Days you didn’t log are left out.</p>`)}
    ${sec('05', 'Reality check', 'Trust the scale over the formula', `<p>After about 3 weeks of logging food and weighing in, kaeji compares what you ate with what your weight trend actually did, and shows your real maintenance in the target panel. If it differs from the formula, trust the real number.</p>
      <p class="muted sm">Logged calories are estimates too, especially from photos. Look at weekly trends, not single days.</p>`)}
    <div class="ln-cta"><button class="btn primary big" data-act="target">${I.target} ${p.kcalGoal ? 'Change my target' : 'Set my target'}</button></div>
  </div>`, 'full');
}
