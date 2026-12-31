// One exercise over time: the heaviest weight, an estimate for one rep, or everything lifted that day.
import { state } from '../../lib/store.js';
import { mountChart } from '../../components/chart.js';
import * as C from '../../lib/calc.js';
import { PIECES, amount, comparable, exerciseOf, isSplit, oneRepMax, perOf, runs, timesOf, topSet, volume, withBests } from '../../lib/training.js';
import { $, esc, rt } from '../../app/state.js';
import { gU } from '../../app/units.js';
import { liftPlace, machineName } from './places.js';
import { after, bestTag, chips, count, day, head, inUnit, page, placeBtn, runTexts, shortDay, sideLines } from './pages.js';

const sum = (sets) => sets.reduce((n, s) => n + amount(s), 0);
// What can be shown: [name, the number for a day's sets, what comes behind it, what it means]. u: the unit of a weight.
const WEIGHT = {
  top: ['Heaviest', (sets, u) => inUnit(topSet(sets).w, u), after, 'The heaviest weight you lifted that day.'],
  max: ['Est. 1 rep max', (sets, u) => Math.max(...sets.map((s) => oneRepMax(inUnit(s.w, u), amount(s)))), after, 'What you could lift once, worked out from your best set.'],
  all: ['Total', (sets, u, x) => Math.round(inUnit(volume(sets, timesOf(x)), u)), after, (x, apart) => `Weight times reps, ${timesOf(x) < 2 && !apart ? '' : apart || perOf(x) === 'side' ? 'both sides, ' : PIECES[x.kit] ? `both ${PIECES[x.kit][1]}, ` : 'both hands, '}all sets together.`],
};
const REPS = { top: ['Most reps', (sets) => amount(topSet(sets)), () => ' reps', 'The most reps in one set that day.'], all: ['Total reps', sum, () => ' reps', 'The reps of all sets together.'] };
const TIME = { top: ['Longest', (sets) => Math.max(...sets.map(amount)), () => ' s', 'The longest you held it that day.'], all: ['Total time', sum, () => ' s', 'The time of all sets together.'] };

function lift() {
  const p = page(), x = exerciseOf(p.id, state, p.name), at = liftPlace(x), list = withBests(at.list), sets = list.flatMap((s) => s.sets);
  const ways = sets.some((s) => s.t != null) ? TIME : sets.some((s) => +s.w) ? WEIGHT : REPS, by = ways[p.by] ? p.by : 'top';
  // The chart has the days that can be held against the last one, in the unit they share, else in the gym's.
  const drawn = ways === WEIGHT ? list.filter((s) => comparable(s, list.at(-1))) : list, units = new Set(drawn.map((s) => s.unit));
  return { x, at, list, drawn, u: units.size === 1 ? drawn[0].unit : gU(), ways, by, way: ways[by] };
}
const now = ({ x, at, drawn, way, u }, i) => { const s = drawn[i]; return `<div class="tr-now-n"><b>${way[1](s.sets, u, x).toLocaleString('en')}</b>${way[2](u)}</div><div class="tr-now-d"><b>${day(s.date)}</b>${at.mixed ? `<span class="tr-s">${machineName(s)}</span>` : ''}<span class="tr-s">${sideLines(s.sets, u).join('<br>') || `${count(s.sets.length, 'set')}: ${s.sets.map(amount).join(', ')}`}</span></div>`; };

export function liftPage() {
  const l = lift(), { x, at, list, drawn, ways, by } = l, n = esc(x.name), top = ways.top;
  const line = (s) => `<div class="tr-row tr-line tr-lr"><span class="tr-s">${shortDay(s.date)}</span><b>${top[1](s.sets, s.unit)}${top[2](s.unit)}</b><span class="tr-n">${sideLines(s.sets, s.unit).join('<br>') || (runs(s.sets).length > 1 && ways === WEIGHT ? runTexts(s.sets, s.unit).map((t) => `<span class="tr-run">${t}</span>`).join(' ') : '') || `${s.sets.map(amount).join(', ')}${ways === WEIGHT ? ' reps' : ways === TIME ? ' s' : ''}`}${state.ui.warmUps && s.warm ? `<span class="tr-s tr-both">Warm-up ${runTexts(s.warm, s.unit).join(', ')}</span>` : ''}</span>${s.best ? bestTag : ''}</div>`;
  return `${head(n, { sub: at.name && placeBtn('trLiftAt', esc(at.name), 'Shown'), right: `<button class="tr-link" data-act="trGuide" data-id="${esc(x.id)}" data-name="${n}">Muscles</button>` })}<div class="tr-b">
    ${drawn.length > 1 ? `<div class="tr-now" id="trNow" aria-live="polite">${now(l, drawn.length - 1)}</div>${chips(Object.entries(ways).map(([k, w]) => [k, w[0]]), 'trLiftBy', by, 'tr-wrap')}
    <div id="trChart" class="chart tr-chart"></div><p class="tr-s">${typeof l.way[3] === 'string' ? l.way[3] : l.way[3](x, list.some((s) => s.sets.some(isSplit)))} Tap a point to see it.${drawn.length < list.length ? ` Only days ${drawn[0].unit === 'none' ? 'without' : 'with'} a unit are on the chart.` : ''}</p>` : ''}
    <h2 class="tr-h2">Every session</h2>${[...list].reverse().map(line).join('') || '<p class="tr-s">Not done yet.</p>'}</div>`;
}
export function mountLift() {
  const el = $('#trChart'); if (!el) return;
  const l = lift(), n = l.drawn.length, every = Math.ceil(n / 6), xTicks = l.drawn.map((_, i) => i).filter((i) => (n - 1 - i) % every === 0);
  // Without the year, or the labels run into each other. The number above the chart and the list have the full date.
  rt.disposeChart = mountChart(el, {
    t0: -0.35, t1: n - 0.65, ml: 40, mr: 8, xTicks, fmtX: (i) => C.fmtDate(l.drawn[i].date), at: n - 1, pick: (i) => { $('#trNow').innerHTML = now(l, i); },
    panels: [{ title: '', label: `${l.way[0]}, ${l.x.name}`, height: 180, floor: 0, fmt: String, series: [{ key: 'v', color: 'var(--tx)', pts: l.drawn.map((s, i) => ({ t: i, v: l.way[1](s.sets, l.u, l.x) })) }] }],
  });
}
