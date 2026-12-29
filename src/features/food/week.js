// The weekly calorie budget and the week chart.
import { state } from '../../lib/store.js';
import { mountChart } from '../../components/chart.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { theme } from '../../app/metrics.js';
import { $, P, rt } from '../../app/state.js';
import { eU, toEnergy } from '../../app/units.js';
import { I } from '../../components/icons.js';
import { dayBurn } from './burn.js';
import { MAC, dayFood, foodDay, kc, macColor, whole } from './food.js';

/* ---------- the week: total against the weekly budget, plus a quiet chart ---------- */
export function weekFood(d) {
  const p = P(), g = p.kcalGoal, today = C.todayKey();
  const ws = C.weekStartOf(d, F.calWeekStart(p));
  const days = [...Array(7)].map((_, i) => {
    const day = C.addDays(ws, i), its = dayFood(day);
    return { day, t: F.totals(its), logged: its.length > 0, burn: dayBurn(day).reduce((a, x) => a + x.kcal, 0), past: day < today, today: day === today, fut: day > today };
  });
  if (!g) return { ws, days };
  const bal = F.weekBalance(days.map((x) => ({ ...x, kcal: x.t.kcal })), g);
  const eaten = days.reduce((a, x) => a + x.t.kcal, 0); // only what was actually logged
  return { ws, days, g, bal, budget: g * 7 + bal.burn, eaten, unlogged: days.filter((x) => x.past && !x.logged).length };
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
    ...macs.map(([k, l]) => mk(k, l, l, macColor(k), p[k + 'Goal'], 'g')).map((s) => (s.key === 'f' ? { ...s, dash: '1 5' } : s))]; // dotted: fat has the colour of the calories line
  // Goal as a dashed volt line (value boxed in volt like ‘Left’), drawn first so the data lines sit on top of it.
  if (wk.g) series.unshift({ key: 'goal', label: 'Goal', short: 'Goal', color: '#bcff00', dash: '4 4', box: '#bcff00',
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

// Where the bonus comes from, once there is extra burn: food (black when it is over the goal, as burn is orange) and burn, which add up to it.
const splitBar = (food, burn) => `<div class="wk-split" aria-hidden="true"><div>${food ? `<i class="${food < 0 ? 'over' : ''}" style="flex:${Math.abs(food)}"></i>` : ''}<i class="burn" style="flex:${burn}"></i></div>
    <p><span>Food ${food > 0 ? '+' : food < 0 ? '−' : ''}${kc(Math.abs(food))}</span><span>Burn +${kc(burn)}</span></p></div>`;

// One short line under the day's numbers: the week's balance so far, on every day of the current week.
// Tap it to see where it comes from. Beside it, extra burn can be added.
export function weekLine(d) {
  const wk = weekFood(d);
  if (!wk.g || !wk.days.some((x) => x.today)) return '';
  const food = Math.round(wk.bal.food), burn = Math.round(wk.bal.burn), n = food + burn, u = eU();
  const from = [food && `eaten ${kc(Math.abs(food))} ${u} ${food > 0 ? 'less' : 'more'} than your goal`, burn && `burned ${kc(burn)} ${u} extra`].filter(Boolean).join(' and ');
  const why = !from ? 'Eat under your goal, or add extra burn, and it shows here as a bonus for any day this week.'
    : `So far this week you’ve ${from}. ${n > 0 ? `You can use the ${kc(n)} ${u} on any day this week if you want to.` : n < 0 ? 'Eating a little under on another day evens it out.' : 'That evens out.'}`;
  const gap = wk.unlogged ? ` Days with no meals logged aren’t counted.` : '';
  return `<div class="wk-line"><details class="wk-bonus ${n < 0 ? 'over' : n ? '' : 'zero'}"><summary>${n < 0 ? 'Over' : 'Bonus'} <b>${n > 0 ? '+' : ''}${kc(Math.abs(n))} ${u}</b><span class="wk-q" aria-hidden="true">?</span></summary><p>${why} Your daily goal stays ${kc(wk.g)}. Today’s meals count from tomorrow.${gap}</p><p><b class="wk-eb">Extra burn</b> is calories you burned on top of your usual week, like a long run. It adds to your bonus.</p></details>
    <button class="wk-burn ${burn ? 'on' : ''}" data-act="burn" data-date="${d}" aria-label="Add extra burn${burn ? `. ${kc(burn)} ${u} this week` : ''}"><span>Extra burn</span><i>${I.plus}</i></button></div>${burn ? splitBar(food, burn) : ''}`;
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
