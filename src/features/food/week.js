// The weekly calorie budget and the week chart.
import { state } from '../../lib/store.js';
import { mountChart } from '../../components/chart.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { theme } from '../../app/metrics.js';
import { $, P, rt } from '../../app/state.js';
import { eU, toEnergy } from '../../app/units.js';
import { MAC, dayFood, foodDay, kc, macColor, whole } from './food.js';

/* ---------- the week: total against the weekly budget, plus a quiet chart ---------- */
export function weekFood(d) {
  const p = P(), g = p.kcalGoal, today = C.todayKey();
  const ws = C.weekStartOf(d, F.calWeekStart(p));
  const days = [...Array(7)].map((_, i) => {
    const day = C.addDays(ws, i), its = dayFood(day);
    return { day, t: F.totals(its), logged: its.length > 0, past: day < today, today: day === today, fut: day > today };
  });
  if (!g) return { ws, days };
  const budget = g * 7;
  const carry = days.filter((x) => x.past && x.logged).reduce((a, x) => a + (g - x.t.kcal), 0); // + under, − over
  const eaten = days.reduce((a, x) => a + x.t.kcal, 0); // only what was actually logged
  return { ws, days, g, budget, eaten, carry, unlogged: days.filter((x) => x.past && !x.logged).length };
}

// Rounded-top bar anchored to the baseline.
export const barPath = (x, y0, w, h) => { const r = Math.min(4, w / 2, h); return h <= 0 ? '' : `M${x} ${y0}V${y0 - h + r}Q${x} ${y0 - h} ${x + r} ${y0 - h}H${x + w - r}Q${x + w} ${y0 - h} ${x + w} ${y0 - h + r}V${y0}Z`; };

// Week chart on the same engine as Trends. Calories alone: kcal or kJ, with the goal as a dashed line.
// With macros on: every line as % of its own daily goal (one shared scale; 100% = on goal).
export function mountWeek() {
  const el = $('#wkChart'); if (!el) return;
  const p = P(), wk = weekFood(foodDay()), on = state.ui.fMac || [];
  const macs = wk.g ? MAC.filter(([k]) => on.includes(k) && p[k + 'Goal']) : [];
  const pct = macs.length > 0;
  const T = (d) => C.toT(d), logged = wk.days.filter((x) => x.logged);
  const t0 = T(wk.days[0].day), t1 = T(wk.days[6].day);
  const mk = (key, label, short, color, goal, unit) => ({
    key, label, short, color,
    pts: logged.map((x) => { const raw = key === 'kcal' ? toEnergy(x.t.kcal) : x.t[key]; return { t: T(x.day), v: pct ? (raw / goal) * 100 : raw, raw }; }),
    tip: (t, q) => `${whole(q.raw)} ${unit}${pct ? ` · ${Math.round(q.v)}%` : ''}`,
    endLabel: (q) => [short, pct ? `${Math.round(q.v)}%` : whole(q.v)],
  });
  const name = eU() === 'kJ' ? 'Energy' : 'Calories';
  const series = [mk('kcal', name, name, theme() === 'dark' ? '#f2f2f2' : '#0a0a0a', toEnergy(wk.g), eU()),
    ...macs.map(([k, l]) => mk(k, l, l, macColor(k), p[k + 'Goal'], 'g'))];
  // Goal as a dashed volt line (value boxed in volt like ‘Left’), drawn first so the data lines sit on top of it.
  if (wk.g) series.unshift({ key: 'goal', label: 'Goal', short: 'Goal', color: '#d4ff3a', dash: '4 4', box: '#d4ff3a',
    pts: [{ t: t0, v: pct ? 100 : toEnergy(wk.g) }, { t: t1, v: pct ? 100 : toEnergy(wk.g) }], tip: () => (pct ? '100%' : `${kc(wk.g)} ${eU()}`),
    endLabel: () => ['Goal', pct ? '100%' : kc(wk.g)] });
  rt.disposeChart = mountChart(el, {
    t0, t1, xTicks: wk.days.map((x) => T(x.day)),
    fmtX: (t) => C.DOW[C.dow(C.toKey(new Date(t)))].slice(0, 3),
    fmtTip: (t) => C.fmtDate(C.toKey(new Date(t)), { wd: true }),
    panels: [{ height: 170, floor: 0, fmt: (v) => (pct ? `${Math.round(v)}%` : whole(v)), series }],
  });
}

// The daily goal is the same every day. The week's balance never changes it.
export function dayGoal() {
  return P().kcalGoal || null;
}

// One short line under the day's numbers: the week's balance so far, on every day of the current week.
// Tap it to see what it means.
export function weekLine(d) {
  const wk = weekFood(d);
  if (!wk.g || !wk.days.some((x) => x.today)) return '';
  const n = Math.round(wk.carry);
  if (n === 0) return '';
  const under = n > 0, v = kc(Math.abs(n)), g = kc(wk.g);
  const why = under
    ? `So far this week you’ve eaten ${v} ${eU()} less than your goal. You can use it on any day this week if you want to. Your daily goal stays ${g}.`
    : `So far this week you’ve eaten ${v} ${eU()} more than your goal. Eating a little under on another day evens it out. Your daily goal stays ${g}.`;
  const gap = wk.unlogged ? ` Days with no meals logged aren’t counted.` : '';
  return `<details class="wk-bonus ${under ? '' : 'over'}"><summary>${under ? 'Bonus' : 'Over'} <b>${under ? '+' : ''}${v} ${eU()}</b><span class="wk-q" aria-hidden="true">?</span></summary><p>${why} Today’s meals count from tomorrow.${gap}</p></details>`;
}

export function weekCardHTML() {
  const d = foodDay(), wk = weekFood(d), p = P(), on = state.ui.fMac || [];
  if (!wk.days.some((x) => x.logged)) return '';
  const isThis = wk.days.some((x) => x.today);
  const eaten = wk.g ? wk.eaten : wk.days.reduce((a, x) => a + x.t.kcal, 0);
  const over = wk.g && eaten > wk.budget;
  const sum = `<span class="wk-sum"><b class="${over ? 'over' : wk.g ? 'in' : ''}">${kc(eaten)}</b>${wk.g ? `<span>of ${kc(wk.budget)} ${eU()}</span>` : `<span>${eU()}</span>`}</span>`;
  return `<section class="card wk">
    <div class="card-h"><h2>${isThis ? 'This week' : 'That week'}</h2>${sum}</div>
    <div id="wkChart" class="chart wk-chart"></div>
    ${wk.g && wk.unlogged ? `<p class="muted sm">${wk.unlogged} day${wk.unlogged > 1 ? 's' : ''} without meals logged ${wk.unlogged > 1 ? 'are' : 'is'} left out of the week’s balance.</p>` : ''}
    <div class="mchips wc-macs" role="group" aria-label="Macros on the chart">${MAC.map(([k, l]) => p[k + 'Goal'] && wk.g ? `<button class="mchip ${on.includes(k) ? 'on' : ''}" data-act="fMac" data-k="${k}" aria-pressed="${on.includes(k)}" style="--c:${macColor(k)}"><i></i>${l}</button>` : '').join('')}</div>
  </section>`;
}
