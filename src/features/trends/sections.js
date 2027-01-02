// Under the switches on Trends: what follows from the numbers. Lifts first, then the body. Only for what is switched on.
import { state } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import * as T from '../../lib/trends.js';
import { I } from '../../components/icons.js';
import { toUnit } from '../../lib/units.js';
import { M, wo } from '../../app/metrics.js';
import { D, countsHelp, esc } from '../../app/state.js';
import { eU, mU, toEnergy, toMass } from '../../app/units.js';
import { signed } from './items.js';
import { say } from './range.js';

const part = (title, sub, inner = '') => `<section class="an-s"><h2>${title}</h2><p class="an-p">${sub}</p>${inner}</section>`;
const pct = (v) => `${(v * 100).toFixed(1)}%`;

export const sectionsHTML = ({ from, to, body, lifts, all }) => `${lifts.length ? ratio(from, to, lifts, all) + bests(from, to, all) + muscles(from, to) : ''}${body.length ? made(from, to) + pace(from, to) + burn(from, to) : ''}${D.days.length ? `<button class="an-all" data-act="tab" data-tab="history"><h2>All readings</h2><span>${D.weeks.length} week${D.weeks.length === 1 ? '' : 's'}${I.chev}</span></button>` : ''}`;

// Each lift against what was weighed that day, or the nearest day within a month. A weight per hand is left out: it isn't the whole load.
function ratio(from, to, on, all) {
  const w = D.days.filter((d) => C.isNum(d.trend)).map((d) => ({ d: T.dayNo(d.date), v: d.trend })); if (!w.length) return '';
  const of = (x, p) => { const at = T.nearest(w, p.d); return Math.abs(at.d - p.d) > 31 ? null : p.v / toUnit(x.unit, at.v); };
  const rows = [...on, ...all.filter((x) => !on.some((o) => o.key === x.key))].filter((x) => !x.kind && x.unit && x.per === 'total').slice(0, Math.max(5, on.length)).map((x) => { const p = T.within(x.line, from, to); return p.length > 1 ? { x, a: of(x, p[0]), b: of(x, p.at(-1)) } : null; }).filter((r) => r?.a && r.b);
  if (!rows.length) return '';
  const top = Math.max(...rows.flatMap((r) => [r.a, r.b])) * 1.04, low = Math.min(...rows.flatMap((r) => [r.a, r.b])) * 0.9, at = (v) => (v - low) / (top - low), two = (v) => v.toFixed(2), h = rows[0];
  const was = two(h.b) === two(h.a) ? `Same as ${two(h.a)}×` : `${h.b > h.a ? 'Up' : 'Down'} from ${two(h.a)}×`;
  return part(`${esc(h.x.name)} at ${two(h.b)}× your weight`, `${was}. Each lift against what you weighed then. Open circle: the first workout in these dates. Full: the latest.`,
    `<div class="an-rat">${rows.map(({ x, a, b }) => `<div class="${x.name.length > 13 ? 'long' : ''}"><span>${esc(x.name)}</span><i><u style="left:${pct(Math.min(at(a), at(b)))};width:${pct(Math.abs(at(b) - at(a)))}"></u><em style="left:${pct(at(a))}"></em><strong style="left:${pct(at(b))}"></strong></i><b>${two(b)}×</b></div>`).join('')}</div>`);
}

function bests(from, to, all) {
  const list = all.filter((x) => !x.kind).map((x) => ({ x, p: T.bestOf(x.line, to), n: T.within(x.line, 0, to).length })).filter((r) => r.n > 1).sort((a, b) => b.p.d - a.p.d), n = list.filter((r) => r.p.beat && r.p.d >= from).length;
  if (!list.length) return '';
  return part(n ? `${n} of ${list.length} lifts hit a new best` : 'No new bests in these dates', 'Your highest estimated 1-rep max, and the day you first reached it.',
    `<div class="an-best">${list.slice(0, 6).map(({ x, p }) => `<div><span>${esc(x.name)}</span><small>${say(p.d)}</small><b>${x.put(p.v)}${x.unit ? ` ${x.unit}` : ''}</b></div>`).join('')}</div>`);
}

function muscles(from, to) {
  const list = T.weeklySets(state, from, to, countsHelp()).filter((r) => r[1] >= 0.05), [a, b] = list; if (!a) return '';
  const num = (v) => (v >= 10 ? Math.round(v) : +v.toFixed(1));
  return part(b ? `${a[0]} and ${b[0].toLowerCase()} get the most sets` : `${a[0]} gets the most sets`, `Sets in an average week. ${countsHelp() ? 'A set counts half for a muscle that only helps.' : 'Muscles that only help aren’t counted.'}`,
    `<div class="an-mus">${list.map(([g, v]) => `<div><span>${g}</span><i><u style="width:${pct(v / a[1])}"></u></i><b>${num(v)}</b></div>`).join('')}</div>`);
}

const went = (v, zero) => (+v.toFixed(1) === 0 ? zero : `${v < 0 ? 'fell' : 'rose'} ${Math.abs(v).toFixed(1)} ${mU()}`);
function made(from, to) {
  if (wo()) return '';
  const m = T.madeOf(D.weeks, from, to); if (!m) return D.days.some((d) => d.bf != null) ? part('Fat and lean need two weeks', 'Measure your body fat in two different weeks to see what your change was made of. Pick a longer range if you have.') : '';
  const r = (v) => +toMass(v).toFixed(1), w = r(m.weight), fat = r(m.fat), lean = +(w - fat).toFixed(1); // as they are shown, so they add up
  const lo = Math.min(0, w, fat, lean), sp = Math.max(0, w, fat, lean) - lo || 1, bar = (name, v, c) => `<div><span>${name}</span><i><u class="${v < 0 ? 'neg' : ''}" style="left:${pct((Math.min(0, v) - lo) / sp)};width:${pct(Math.abs(v) / sp)};background:${c}"></u><em style="left:${pct(-lo / sp)}"></em></i><b>${signed(v, 1)} ${mU()}</b></div>`;
  return part(`Weight ${went(w, 'stayed the same')}, fat ${went(fat, 'stayed the same')}`, `The week to ${say(m.a.end)} against ${m.z.end >= C.todayKey() ? 'this week' : `the week to ${say(m.z.end)}`}, both as weekly averages.`, `<div class="an-made">${bar('Fat', fat, M.fm.color)}${bar('Lean', lean, M.lbm.color)}${bar('Weight', w, 'var(--mu)')}</div>`);
}

function pace(from, to) {
  const list = T.weekChanges(D.weeks, from, to), n = list.length; if (n < 2) return '';
  const v = list.map((x) => toMass(x.v)), avg = v.reduce((a, x) => a + x, 0) / n, up = Math.max(0.05, ...v), dn = Math.min(-0.05, ...v), Y = (x) => 4 + ((up - x) / (up - dn)) * 108, slot = 354 / n, bw = Math.max(1, Math.min(18, slot - 2)), f = (x) => x.toFixed(1);
  const col = (x, i) => { const px = slot * i + (slot - bw) / 2, a = Y(0), b = Y(x), r = Math.min(3, bw / 2, Math.abs(b - a)), d = x < 0 ? -1 : 1; return `M${f(px)} ${f(a)}V${f(b + d * r)}q0 ${f(-d * r)} ${f(r)} ${f(-d * r)}h${f(bw - 2 * r)}q${f(r)} 0 ${f(r)} ${f(d * r)}V${f(a)}Z`; };
  const end = list.at(-1).week, down = v.filter((x) => x < 0).length, live = end.end >= C.todayKey(), still = Math.abs(avg) < 0.005;
  return part(still ? 'Your weight is steady' : `${avg < 0 ? 'Losing' : 'Gaining'} ${Math.abs(avg).toFixed(2)} ${mU()} in an average week`, `${avg < 0 ? `Down in ${down}` : `Up in ${v.filter((x) => x > 0).length}`} of ${n} weeks. Each bar is one week against the week before. The dashed line is the average.`,
    `<svg class="an-pace" viewBox="0 0 354 116" aria-hidden="true"><path class="bars" d="${v.slice(0, -1).map(col).join('')}"/><path class="last" d="${col(v.at(-1), n - 1)}"/><path class="base" d="M0 ${f(Y(0))}H354"/><path class="avg" d="M0 ${f(Y(avg))}H354"/></svg>
    <div class="an-pf"><span>Week to ${say(list[0].week.end)}</span><span>${live ? 'This week' : `Week to ${say(end.end)}`}: ${signed(v.at(-1), 1)} ${mU()}</span></div>`);
}

function burn(from, to) {
  if (!Object.keys(state.food || {}).length) return '';
  const b = T.burned(state, from, to, C.todayKey()), ten = (v) => Math.round(toEnergy(v) / 10) * 10, count = (v) => Math.abs(v).toLocaleString('en');
  if (b.why) return part('What you burn a day', { days: 'Needs at least 4 weeks. Pick a longer range.', food: `Food is logged on ${b.logged} of these ${b.days} days. This needs 7 days in 10.`, weight: 'Needs at least 8 weigh-ins spread over 3 weeks.' }[b.why]);
  const ate = ten(b.ate), body = ten(b.body), total = ate + body, num = (l, v, c = '') => `<div><span>${l}</span><b class="${c}">${count(v)}</b></div>`;
  return part(`You burn about ${count(total)} ${eU()} a day`, 'Worked out from what you ate and how your weight moved, not from a formula.', `<div class="an-burn">${num('Eaten', ate)}<i>${body < 0 ? '−' : '+'}</i>${num(body < 0 ? 'Stored' : 'From your body', body)}<i>=</i>${num('Burned a day', total, 'volt')}</div>
    <p class="an-p">Food logged on ${b.logged} of ${b.days} days. Meals you didn’t log make this too low. Counts 1 kg as 7,700 kcal.</p>`);
}
