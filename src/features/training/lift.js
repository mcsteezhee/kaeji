// One exercise over time: the heaviest set of each workout, an estimate for one rep, or everything lifted that day, and every session under it.
// The chart is the one on Trends, with a line on its own. page(): { id, name, by, at, range, cycle }. range: which dates, once they are picked.
// cycle: the training cycle the logbook was in, by its id.
import { state } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import * as T from '../../lib/trends.js';
import { PIECES, amount, comparable, counted, exerciseOf, isSplit, oneRepMax, perOf, runs, timesOf, liftsSelf, topSet, volume, withBests } from '../../lib/training.js';
import { I } from '../../components/icons.js';
import { $, esc, rt } from '../../app/state.js';
import { gU, mU } from '../../app/units.js';
import { makeChart, spark } from '../trends/chart.js';
import { CHIPS, cycles, say, sayLong } from '../trends/range.js';
import { canCompare } from '../trends/trends.js';
import { liftPlace, machineName } from './places.js';
import { after, bestTag, count, head, inUnit, outTag, page, placeBtn, runTexts, setText, shortDay, sideLines, sinceTag } from './pages.js';

const sum = (sets) => sets.reduce((n, s) => n + amount(s), 0), most = (sets, of) => sets.reduce((m, s) => (!m || of(s) > of(m) ? s : m), null);
const reckon = (s, u) => oneRepMax(inUnit(s.w, u), amount(s));
// What can be shown: [name, the number for a day's sets, what comes behind it, what it means, the one set it is about].
// u: the unit of a weight.
const WEIGHT = {
  top: ['Heaviest set', (sets, u) => inUnit(topSet(sets).w, u), after, 'The heaviest weight in each workout.', topSet],
  max: ['Est. 1RM', (sets, u) => Math.max(...sets.map((s) => reckon(s, u))), after, 'The most you could likely lift once (1 rep max), estimated from your best set.', (sets, u) => most(sets, (s) => reckon(s, u))],
  all: ['Total', (sets, u, x) => Math.round(inUnit(volume(sets, timesOf(x)), u)), after, (x, apart) => `Weight times reps, ${timesOf(x) < 2 && !apart ? '' : apart || perOf(x) === 'side' ? 'both sides, ' : PIECES[x.kit] ? `both ${PIECES[x.kit][1]}, ` : 'both hands, '}all sets together.`],
};
// Where the weight is help, and less of it is harder. Its numbers are below zero, so the line goes up, and are shown without the minus.
const HELP = {
  top: ['Least help', (sets, u) => -inUnit(topSet(sets, true).w, u), (u) => `${after(u)} help`, 'The least help in each workout. Less help is harder, so the line goes up.', (sets) => topSet(sets, true)],
  net: ['You lifted', (sets, u, x, date) => T.withoutHelp(T.weightOn(state)(date), topSet(sets, true).w, u), after, 'Your weight that day, minus the help.'],
};
const REPS = { top: ['Most reps', (sets) => amount(topSet(sets)), () => ' reps', 'The most reps in one set in each workout.'], all: ['Total reps', sum, () => ' reps', 'The reps of all sets together.'] };
const TIME = { top: ['Longest', (sets) => Math.max(...sets.map(amount)), () => ' s', 'The longest you held it in each workout.'], all: ['Total time', sum, () => ' s', 'The time of all sets together.'] };

// The days that can be held against the last one, in the unit they share, else in the gym's, and what can be shown of them.
function kindOf(list) {
  const sets = list.flatMap((s) => s.sets), ways = sets.some((s) => s.t != null) ? TIME : sets.some((s) => +s.w) ? WEIGHT : REPS;
  const drawn = ways === WEIGHT ? list.filter((s) => comparable(s, list.at(-1))) : list, units = new Set(drawn.map((s) => s.unit));
  if (ways === WEIGHT && list.at(-1).helps) return { ways: { top: HELP.top }, drawn, helps: true, u: units.size === 1 ? drawn[0].unit : gU() };
  return { ways, drawn, u: units.size === 1 ? drawn[0].unit : gU() };
}
const least = (ways, pts) => Math.max(ways === WEIGHT || ways.top === HELP.top ? 1 : ways === TIME ? 20 : 4, Math.abs(pts.at(-1).v) * 0.15); // so a small step isn't drawn as a steep climb
const inside = (pts, { from, to }) => T.within(pts, from, to);

// The small chart beside a name in the logbook, in the dates the big one opens with. Nothing when there is no line to draw there.
export function smallLine(x, cycle) {
  const list = liftPlace(x).list.filter((s) => !s.out); if (list.length < 2) return '';
  const { ways, drawn, u } = kindOf(list), line = T.liftLine(drawn, (sets) => ways.top[1](sets, u, x)), s = T.liftSpan(line.map((p) => p.d), C.todayKey(), null, cycle), pts = inside(line, s);
  return pts.length < 2 ? '' : spark(pts, pts[0].d, pts.at(-1).d, least(ways, pts));
}

const cycleOf = (p) => cycles().find((c) => c.id === p.cycle) || cycles().find((c) => !c.end || c.end >= C.todayKey()) || cycles()[0] || null;
function lift() {
  const p = page(), x = exerciseOf(p.id, state, p.name), at = liftPlace(x), seen = counted(at.list), { ways: all, drawn: like, u, helps } = kindOf(seen), every = like.filter((s) => !s.out), on = T.weightOn(state);
  const weighed = helps && u !== 'none' && liftsSelf(x) ? every.filter((s) => on(s.date)) : [], ways = weighed.length ? { ...all, net: HELP.net } : all, by = ways[p.by] ? p.by : 'top', way = ways[by], drawn = by === 'net' ? weighed : every;
  const line = T.liftLine(drawn, (sets, date) => way[1](sets, u, x, date)), days = line.map((q) => q.d), cycle = cycleOf(p), from = p.cycle && cycle?.id === p.cycle ? cycle : null;
  const span = T.liftSpan(days, C.todayKey(), p.range, p.range ? cycle : from), named = span.range === 'cycle' ? p.range ? cycle : from : null;
  // In the first month every choice would show the same.
  return { x, at, list: withBests(at.list), drawn, line, pts: inside(line, span), u, helps, skipped: like.length < seen.length, ways, by, way, span, cycle, named, dates: line.length > 1 && (!!from || T.dayNo(C.todayKey()) - days[0] > T.SPANS['1m']) };
}
const num = (v) => v.toLocaleString('en', { maximumFractionDigits: 2 });
// The big number with what was done that day, and how far that is from the first day in these dates.
function hero(l, p) {
  const { at, way, u, by, ways, pts, helps } = l, s = p.list.at(-1), sets = p.list.flatMap((y) => y.sets), d = +(p.v - pts[0].v).toFixed(2);
  const did = by === 'net' ? `${num(+T.withoutHelp(T.weightOn(state)(s.date), 0, u))}${after(u)}, minus ${num(inUnit(topSet(sets, true).w, u))}${after(u)} of help` : sideLines(sets, s.unit).join(', ') || (by === 'top' && ways === WEIGHT ? setText(topSet(sets), s.unit, after(s.unit)) : way[4] ? setText(way[4](sets, u), s.unit, after(s.unit)) : runTexts(sets, s.unit, after(s.unit)).join(', '));
  return `<div><p><b>${num(Math.abs(p.v))}</b><span>${way[2](u).trim()}</span></p><p class="an-d">${l.line.length < 2 ? '<small>First workout</small>' : pts.length < 2 ? '' : `<b>${d && helps && by === 'top' ? `${num(Math.abs(d))}${after(u)} ${d > 0 ? 'less' : 'more'}` : d ? `${d < 0 ? '−' : '+'}${num(Math.abs(d))}${way[2](u)}` : 'Steady'}</b><small>since ${say(pts[0].d)}</small>`}</p></div>
    <h3>${sayLong(p.d)}: <b>${did}</b>${at.mixed ? `, ${machineName(s)}` : ''}</h3>`;
}

const row = (s, { ways, helps }) => `<div class="tr-row tr-line tr-lr ${s.out ? 'is-out' : ''}"><span class="tr-s">${shortDay(s.date)}</span><b>${num(Math.abs(ways.top[1](s.sets, s.unit)))}${(helps ? after : ways.top[2])(s.unit)}</b><span class="tr-n">${sideLines(s.sets, s.unit).join('<br>') || (runs(s.sets).length > 1 && (helps || ways === WEIGHT) ? runTexts(s.sets, s.unit).map((t) => `<span class="tr-run">${t}</span>`).join(' ') : '') || `${s.sets.map(amount).join(', ')}${helps || ways === WEIGHT ? ' reps' : ways === TIME ? ' s' : ''}`}${state.ui.warmUps && s.warm ? `<span class="tr-s tr-both">Warm-up ${runTexts(s.warm, s.unit).join(', ')}</span>` : ''}${sinceTag(s.since)}</span>${s.best ? bestTag : s.out ? outTag : ''}</div>`;
export function liftPage() {
  const l = lift(), { x, at, list, drawn, line, pts, ways, by, way, span, skipped } = l, n = esc(x.name), button = (act, v, on, text, cls = '') => `<button class="${cls}" data-act="${act}" data-v="${v}" aria-pressed="${on}">${text}</button>`;
  const its = list.filter((s) => { const d = T.dayNo(s.date); return span.range === 'all' || (d >= span.from && d <= span.to); }), means = typeof way[3] === 'string' ? way[3] : way[3](x, list.some((s) => s.sets.some(isSplit)));
  const note = `${line.length < 2 ? 'Do it again and your line starts here. ' : pts.length === 1 ? 'Only one in these dates. Pick a longer stretch to see a line. ' : pts.some((p, i) => i && p.cut) ? 'The dotted part is a break. ' : ''}${means}${skipped ? ` Only days ${drawn[0].unit === 'none' ? 'without' : 'with'} a unit are on the chart.` : ''}`;
  return `${head(n, { sub: at.name && placeBtn('trLiftAt', esc(at.name), 'Shown'), right: `<button class="tr-link" data-act="trGuide" data-id="${esc(x.id)}" data-name="${n}">Muscles</button>` })}<div class="tr-b">
    ${line.length ? `<div class="tr-lift">${Object.keys(ways).length < 2 ? '' : `<div class="seg" role="group" aria-label="What the chart shows">${Object.entries(ways).map(([k, w]) => button('trLiftBy', k, k === by, w[0], `chip ${k === by ? 'on' : ''}`)).join('')}</div>`}
      ${pts.length ? `<div class="an-hero" id="trNow">${hero(l, pts.at(-1))}</div>` : '<p class="an-none">Not done in these dates.</p>'}${pts.length > 1 ? '<div id="trChart"></div>' : ''}
      ${l.dates ? `<div class="an-chips" role="group" aria-label="Dates">${[...CHIPS, ...(l.cycle ? [['cycle', 'Cycle']] : [])].map(([k, t]) => button('trLiftSpan', k, k === span.range, `<span>${t}</span>`)).join('')}</div>` : ''}
      <p class="an-p an-note">${note}</p>${canCompare(x.id) ? `<button class="tr-cmp" data-act="trCompare">Compare with your weight${I.chev}</button>` : ''}</div>` : ''}
    <h2 class="tr-h2">${l.named ? esc(l.named.name) : 'Every session'}${its.length === list.length ? '' : `, ${count(its.length, 'workout')}`}</h2>${its.reverse().map((s) => row(s, l)).join('') || `<p class="tr-s">${list.length ? 'None in these dates.' : 'Not done yet.'}</p>`}</div>`;
}
// What Trends needs to show the same: the exercise, where it was done and what the chart shows.
export function shownLift() {
  const { x, at, by, ways, helps } = lift(), s = counted(at.list).at(-1); return [x.id, at.mixed ? null : [x.id, s.gym, s.machine].filter(Boolean).join('@'), helps ? 'top' : ways === WEIGHT ? by : state.ui.trends?.by];
}

export function mountLift() {
  const el = $('#trChart'); if (!el) return;
  const l = lift(), { x, way, u, span, pts } = l, unit = way[2](u).trim(); let chart = null, down = false, last = null;
  const item = { key: 'lift', id: x.id, body: false, color: 'var(--l0)', name: `${way[0]}, ${x.name}`, kind: '', unit, all: pts, line: pts, calm: () => pts, least: least(l.ways, pts), flip: l.helps && l.by === 'top', put: (v) => String(Math.abs(+v.toFixed(2))) };
  const show = (d) => { last = d; chart.read(el, d); $('#trNow').innerHTML = hero(l, d == null ? pts.at(-1) : T.nearest(pts, d)); };
  const draw = () => {
    chart = makeChart({ items: [item], from: span.from, to: span.to, end: C.todayKey(), W: Math.round(el.clientWidth), ticks: T.dateTicks(span.from, span.to, say, span.range === 'cycle'), mass: mU() });
    el.innerHTML = chart.html; show(null);
  };
  draw();
  const at = (e) => show(chart.dayAt(e.clientX - el.getBoundingClientRect().left)), up = () => { down = false; if (last != null) show(null); };
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button) return; down = true; at(e); });
  el.addEventListener('pointermove', (e) => { if (down || e.pointerType === 'mouse') at(e); });
  el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { if (!down) up(); }); window.addEventListener('pointerup', up);
  el.addEventListener('input', (e) => show(+e.target.value)); el.addEventListener('focusout', up);
  let wide = innerWidth; const size = () => { if (innerWidth !== wide) { wide = innerWidth; draw(); } }; window.addEventListener('resize', size);
  rt.disposeChart = () => { window.removeEventListener('pointerup', up); window.removeEventListener('resize', size); };
}
