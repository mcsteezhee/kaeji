// The weekly calorie budget and the week chart.
import { state } from '../../lib/store.js';
import { mountChart } from '../../components/chart.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { theme } from '../../app/metrics.js';
import { $, P, rt } from '../../app/state.js';
import { MAC, dayFood, foodDay, kc, macColor } from './food.js';

/* ---------- the week: budget carried across days, plus a quiet chart ---------- */
export function weekFood(d) {
  const p = P(), g = p.kcalGoal, today = C.todayKey();
  const ws = C.weekStartOf(d, F.calWeekStart(p));
  const days = [...Array(7)].map((_, i) => {
    const day = C.addDays(ws, i), its = dayFood(day);
    return { day, t: F.totals(its), logged: its.length > 0, past: day < today, today: day === today, fut: day > today };
  });
  if (!g) return { ws, days };
  const pastUsed = days.filter((x) => x.past).reduce((a, x) => a + (x.logged ? x.t.kcal : g), 0);
  const left = days.filter((x) => x.today || x.fut).length;
  const todayUsed = days.find((x) => x.today)?.t.kcal || 0;
  const budget = g * 7;
  const carry = days.filter((x) => x.past && x.logged).reduce((a, x) => a + (g - x.t.kcal), 0); // + under, − over
  const eaten = days.reduce((a, x) => a + x.t.kcal, 0); // only what was actually logged
  return { ws, days, g, budget, used: pastUsed + todayUsed, eaten, left, carry, adj: left ? (budget - pastUsed) / left : null, unlogged: days.filter((x) => x.past && !x.logged).length };
}

// Rounded-top bar anchored to the baseline.
export const barPath = (x, y0, w, h) => { const r = Math.min(4, w / 2, h); return h <= 0 ? '' : `M${x} ${y0}V${y0 - h + r}Q${x} ${y0 - h} ${x + r} ${y0 - h}H${x + w - r}Q${x + w} ${y0 - h} ${x + w} ${y0 - h + r}V${y0}Z`; };

// Week chart on the same engine as Trends. Calories alone: kcal with the target as a dashed line.
// With macros on: every line as % of its own daily target (one shared scale; 100% = on target).
export function mountWeek() {
  const el = $('#wkChart'); if (!el) return;
  const p = P(), wk = weekFood(foodDay()), on = state.ui.fMac || [];
  const macs = wk.g ? MAC.filter(([k]) => on.includes(k) && p[k + 'Goal']) : [];
  const pct = macs.length > 0;
  const T = (d) => C.toT(d), logged = wk.days.filter((x) => x.logged);
  const t0 = T(wk.days[0].day), t1 = T(wk.days[6].day);
  const mk = (key, label, short, color, goal, unit) => ({
    key, label, short, color,
    pts: logged.map((x) => { const raw = key === 'kcal' ? x.t.kcal : x.t[key]; return { t: T(x.day), v: pct ? (raw / goal) * 100 : raw, raw }; }),
    tip: (t, q) => `${kc(q.raw)} ${unit}${pct ? ` · ${Math.round(q.v)}%` : ''}`,
    endLabel: (q) => [short, pct ? `${Math.round(q.v)}%` : kc(q.v)],
  });
  const series = [mk('kcal', 'Calories', 'Calories', theme() === 'dark' ? '#f2f2f2' : '#0a0a0a', wk.g, 'kcal'),
    ...macs.map(([k, l]) => mk(k, l, l, macColor(k), p[k + 'Goal'], 'g'))];
  // Target as a dashed volt line (value boxed in volt like ‘Left’), drawn first so the data lines sit on top of it.
  if (wk.g) series.unshift({ key: 'goal', label: 'Target', short: 'Target', color: '#d4ff3a', dash: '4 4', box: '#d4ff3a',
    pts: [{ t: t0, v: pct ? 100 : wk.g }, { t: t1, v: pct ? 100 : wk.g }], tip: () => (pct ? '100%' : `${kc(wk.g)} kcal`),
    endLabel: () => ['Target', pct ? '100%' : kc(wk.g)] });
  rt.disposeChart = mountChart(el, {
    t0, t1, xTicks: wk.days.map((x) => T(x.day)),
    fmtX: (t) => C.DOW[C.dow(C.toKey(new Date(t)))].slice(0, 3),
    fmtTip: (t) => C.fmtDate(C.toKey(new Date(t)), { wd: true }),
    panels: [{ height: 170, floor: 0, fmt: (v) => (pct ? `${Math.round(v)}%` : kc(v)), series }],
  });
}

// Today's target with the week's balance carried in (or the plain daily target on other days).
export function dayGoal(d) {
  const g = P().kcalGoal; if (!g) return null;
  if (d !== C.todayKey()) return g;
  const wk = weekFood(d);
  return wk.adj != null ? Math.max(0, Math.round(wk.adj)) : g;
}

// One line for the Today card: where the week stands.
export function weekLine(d) {
  const wk = weekFood(d);
  if (!wk.g || !wk.days.some((x) => x.today) || wk.carry === 0) return '';
  return `<p class="muted sm adj-note">Week so far: <b class="${wk.carry < 0 ? 'bad-t' : ''}">${kc(Math.abs(wk.carry))} kcal ${wk.carry < 0 ? 'over' : 'under'}</b>, so today’s target is ${kc(Math.max(0, wk.adj))} instead of ${kc(wk.g)}${wk.left > 1 ? ` (and for the next ${wk.left - 1} day${wk.left > 2 ? 's' : ''})` : ''}.${wk.unlogged ? ` ${wk.unlogged} unlogged day${wk.unlogged > 1 ? 's' : ''} counted at target.` : ''}</p>`;
}

export function weekCardHTML() {
  const d = foodDay(), wk = weekFood(d), p = P(), on = state.ui.fMac || [];
  if (!wk.days.some((x) => x.logged)) return '';
  const isThis = wk.days.some((x) => x.today);
  const eaten = wk.g ? wk.eaten : wk.days.reduce((a, x) => a + x.t.kcal, 0);
  const over = wk.g && eaten > wk.budget;
  const sum = `<span class="wk-sum"><b class="${over ? 'over' : wk.g ? 'in' : ''}">${kc(eaten)}</b>${wk.g ? `<span>of ${kc(wk.budget)} kcal</span>` : '<span>kcal</span>'}</span>`;
  return `<section class="card wk">
    <div class="card-h"><h2>${isThis ? 'This week' : 'That week'}</h2>${sum}</div>
    <div id="wkChart" class="chart wk-chart"></div>
    ${wk.g && wk.unlogged ? `<p class="muted sm">${wk.unlogged} day${wk.unlogged > 1 ? 's' : ''} without meals logged ${wk.unlogged > 1 ? 'are' : 'is'} counted at your ${kc(wk.g)} target when working out today’s target.</p>` : ''}
    <div class="mchips wc-macs" role="group" aria-label="Macros on the chart">${MAC.map(([k, l]) => p[k + 'Goal'] && wk.g ? `<button class="mchip ${on.includes(k) ? 'on' : ''}" data-act="fMac" data-k="${k}" aria-pressed="${on.includes(k)}" style="--c:${macColor(k)}"><i></i>${l}</button>` : '').join('')}</div>
  </section>`;
}
