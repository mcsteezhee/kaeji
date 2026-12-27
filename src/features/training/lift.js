// One exercise over time: the heaviest weight, an estimate for one rep, or everything lifted that day.
import { state } from '../../lib/store.js';
import { mountChart } from '../../components/chart.js';
import * as C from '../../lib/calc.js';
import { amount, exerciseOf, oneRepMax, sessionsOf, topSet, volume, withBests } from '../../lib/training.js';
import { $, esc, rt } from '../../app/state.js';
import { mU, toMass } from '../../app/units.js';
import { bestTag, chips, count, day, head, page, shortDay } from './pages.js';

const r2 = (n) => +n.toFixed(2), sum = (sets) => sets.reduce((n, s) => n + amount(s), 0);
// What can be shown: [name, the number for a day's sets, its unit, what it means]
const WEIGHT = {
  top: ['Heaviest', (sets) => r2(toMass(+topSet(sets).w || 0)), () => mU(), 'The heaviest weight you lifted that day.'],
  max: ['Est. 1 rep max', (sets) => Math.max(...sets.map((s) => oneRepMax(r2(toMass(+s.w || 0)), amount(s)))), () => mU(), 'What you could lift once, worked out from your best set.'],
  all: ['Total', (sets) => Math.round(toMass(volume(sets))), () => mU(), 'Weight times reps, all sets together.'],
};
const REPS = { top: ['Most reps', (sets) => amount(topSet(sets)), () => 'reps', 'The most reps in one set that day.'], all: ['Total reps', sum, () => 'reps', 'The reps of all sets together.'] };
const TIME = { top: ['Longest', (sets) => Math.max(...sets.map(amount)), () => 's', 'The longest you held it that day.'], all: ['Total time', sum, () => 's', 'The time of all sets together.'] };

function lift() {
  const p = page(), x = exerciseOf(p.id, state, p.name), list = withBests(sessionsOf(state, p.id), x), sets = list.flatMap((s) => s.sets);
  const ways = sets.some((s) => s.t != null) ? TIME : sets.some((s) => +s.w) ? WEIGHT : REPS, by = ways[p.by] ? p.by : 'top';
  return { x, list, ways, by, way: ways[by] };
}
const now = ({ list, way }, i) => { const s = list[i]; return `<div class="tr-now-n"><b>${way[1](s.sets).toLocaleString('en')}</b> ${way[2]()}</div><div class="tr-now-d"><b>${day(s.date)}</b><span class="tr-s">${count(s.sets.length, 'set')}: ${s.sets.map(amount).join(', ')}</span></div>`; };

export function liftPage() {
  const l = lift(), { x, list, ways, by } = l, n = esc(x.name), top = ways.top;
  const line = (s) => `<div class="tr-row tr-line tr-lr"><span class="tr-s">${shortDay(s.date)}</span><b>${top[1](s.sets)} ${top[2]()}</b><span class="tr-n">${s.sets.map(amount).join(', ')}${ways === WEIGHT ? ' reps' : ways === TIME ? ' s' : ''}</span>${s.best ? bestTag : ''}</div>`;
  return `${head(n, { right: `<button class="tr-link" data-act="trGuide" data-id="${esc(x.id)}" data-name="${n}">Muscles</button>` })}<div class="tr-b">
    ${list.length > 1 ? `<div class="tr-now" id="trNow" aria-live="polite">${now(l, list.length - 1)}</div>${chips(Object.entries(ways).map(([k, w]) => [k, w[0]]), 'trLiftBy', by, 'tr-wrap')}
    <div id="trChart" class="chart tr-chart"></div><p class="tr-s">${l.way[3]} Tap a point to see it.</p>` : ''}
    <h2 class="tr-h2">Every session</h2>${[...list].reverse().map(line).join('') || '<p class="tr-s">Not done yet.</p>'}</div>`;
}
export function mountLift() {
  const el = $('#trChart'); if (!el) return;
  const l = lift(), n = l.list.length, every = Math.ceil(n / 6), xTicks = l.list.map((_, i) => i).filter((i) => (n - 1 - i) % every === 0);
  // Without the year, or the labels run into each other. The number above the chart and the list have the full date.
  rt.disposeChart = mountChart(el, {
    t0: -0.35, t1: n - 0.65, ml: 40, mr: 8, xTicks, fmtX: (i) => C.fmtDate(l.list[i].date), at: n - 1, pick: (i) => { $('#trNow').innerHTML = now(l, i); },
    panels: [{ title: '', label: `${l.way[0]}, ${l.x.name}`, height: 180, floor: 0, fmt: String, series: [{ key: 'v', color: 'var(--tx)', pts: l.list.map((s, i) => ({ t: i, v: l.way[1](s.sets) })) }] }],
  });
}
