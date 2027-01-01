// The black block at the top of Today: one number in the digits of a scale, a pill, two small lines and a thin bar, whatever someone tracks.
// Which number, and the sums, are in src/lib/top.js. The choice is in Settings.
import { digits } from '../../components/digits.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { save, state } from '../../lib/store.js';
import { COUNT, FILL, SETTLE, TOPS, against, count, gymWeek, moves, pickTop, settle, topData, weightGoal } from '../../lib/top.js';
import { nextUp, setsIn } from '../../lib/training.js';
import { wo } from '../../app/metrics.js';
import { render } from '../../app/render.js';
import { $, D, P, esc, measured, toast, ui } from '../../app/state.js';
import { conv, eName, eU, mU, nd, nk, toMass } from '../../app/units.js';
import { dayFood, kc, kcLeft } from '../food/food.js';
import { totals } from '../food/model.js';
import { dayGoal } from '../food/week.js';
import { streakNow } from '../streak/streak.js';
import { rangeBaseline } from '../trends/trends.js';

export const topNow = () => pickTop(P().top, topData(state, D), C.todayKey());
const weighed = () => D.weeks.filter((w) => w.w != null);
const eaten = () => totals(dayFood(C.todayKey())).kcal;
const week = () => gymWeek(state.workouts, C.todayKey(), P().weekStart);
const s = (n) => (n === 1 ? '' : 's');

/* ---------- its parts ---------- */
const MARK = {
  goal: '<svg class="h-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/></svg>',
  plus: '<svg class="h-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg>',
  play: '<svg class="h-ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5v17l14-8.5z"/></svg>',
  flame: (done) => `<svg class="h-ic ${done ? '' : 'out'}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8a7 7 0 0 0 7 7z"/></svg>`,
  level: (at) => `<span class="h-lv" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<i class="${i === at ? 'on' : ''}"></i>`).join('')}</span>`,
};
const pill = (mark, text, act, say) => `<button class="h-pill" ${act} ${say ? `aria-label="${say}"` : ''}>${mark}<span>${text}</span>${I.chev}</button>`;
const parts = (n, [a, b] = ['on', '']) => [[a, n], [b, 1 - n]].map(([k, w]) => (w > 0.001 ? `<i class="${k}" style="flex:${w} 1 0"></i>` : '')).join('');
const bit = (b, text) => `<span><b>${b}</b> ${text}</span>`;
// A change, with an arrow that is never good or bad. d: in what is shown, to `dp` places.
function change(d, text) {
  const r = +d; // from toFixed, so what rounds to nothing is nothing
  return `<span>${r ? `<i class="h-ar ${r > 0 ? 'up' : ''}" role="img" aria-label="${r > 0 ? 'Up' : 'Down'}"></i>` : ''}<b>${r ? d.replace('-', '') : '±0'}</b> ${text}</span>`;
}
// The two changes of a weekly number k: since the one before, and since the first in the range that is picked in Trends.
function changes(k, list, first) {
  const cur = list.at(-1), prev = list.at(-2), by = (w) => nk(k, conv(k, cur[k]) - conv(k, w[k]));
  if (!prev) return `<span class="h-say">First ${k === 'bf' ? 'reading' : 'week'}. Changes show from the next one.</span>`;
  const vs = against(cur, prev, C.todayKey(), P().weekStart), since = (w) => `since ${C.fmtDate(w.start)}`;
  return change(by(prev), vs !== 'week' ? since(prev) : k === 'bf' ? 'this week' : 'vs last week') + (first && first.start < prev.start ? change(by(first), since(first)) : '');
}

/* ---------- what each shows ---------- */
// { num, unit, label, pill, bar, line }, and say when screen readers hear something else than those first three. v: the number to show in place of the real one, while it moves.
const SHOW = {
  bf(v) {
    const MW = measured(), cur = MW.at(-1), bf = v ?? cur.bf, name = C.categoryOf(P().sex, cur.bf);
    return { num: nd(bf), unit: '%', label: 'body fat', bar: parts(Math.min(1, Math.max(0, bf / 100)), ['cf', 'cl']), line: changes('bf', MW, rangeBaseline(MW, cur)),
      pill: pill(MARK.level(C.CATEGORIES[P().sex === 'female' ? 'female' : 'male'].findIndex(([n]) => n === name)), name, 'data-act="bfScale"', `Level: ${name}. See the levels`) };
  },
  weight(v) {
    const lw = weighed(), cur = lw.at(-1), w = v ?? cur.w, goal = P().goalW, unread = !wo() && !measured().length, from = P().goalWFrom ?? lw[0].w;
    const g = goal && !unread && weightGoal(from, cur.w, goal), kg = (x) => `${nd(toMass(x))} ${mU()}`;
    return { num: nd(toMass(w)), unit: mU(), label: 'weekly average', line: changes('w', lw, rangeBaseline(lw, cur)),
      bar: g ? parts(v == null ? g.prog : weightGoal(from, w, goal).prog) : '',
      pill: unread ? pill(MARK.level(-1), 'See your level', 'data-act="log" data-meas="1"')
        : pill(MARK.goal, !g ? 'Set a goal' : g.reached ? 'Goal reached' : `${kg(Math.abs(g.toGo))} to go`, 'data-act="goalW"') };
  },
  food(v) {
    const e = v ?? eaten(), g = dayGoal(), over = g && e > g, st = streakNow(), gym = Object.keys(state.workouts).length > 0, n = week().n, days = `${st.n} day${s(st.n)}`;
    const trained = gym ? bit(n, `workout${s(n)} this week`) : '';
    if (!g) return { num: kc(e), unit: eU(), label: 'eaten today', bar: '', pill: pill(MARK.goal, 'Set a goal', 'data-act="target"'),
      line: (st.n ? `<button class="h-st" data-act="streak">${bit(days, 'in a row')}</button>` : '<span class="h-say">Set a goal to see what’s left.</span>') + trained };
    return { num: kcLeft(g, e), unit: eU(), label: over ? 'over today' : 'left today', bar: parts(Math.min(1, e / g)), line: bit(kc(e), 'eaten') + (trained || bit(kc(g), 'goal')),
      pill: st.n ? pill(MARK.flame(st.done), days, 'data-act="streak"', `Streak: ${days} in a row. ${st.done ? 'Logged today' : 'Not logged yet today'}`) : pill(MARK.plus, 'Add food', 'data-act="foodLog"') };
  },
  gym() {
    const w = week(), today = C.todayKey(), sets = setsIn(state, C.weekStartOf(today, P().weekStart), today), up = w.n - w.last;
    return { num: String(w.n), unit: '', label: `workout${s(w.n)} this week`, pill: state.live ? '' : routinePill(), bar: w.days.map((on) => `<i class="${on ? 'on' : ''}"></i>`).join(''),
      line: bit(sets, `set${s(sets)}`) + (!w.last ? '' : up > 0 ? change(String(up), 'vs last week') : up ? bit(w.last, 'last week') : '<span>Same as last week</span>') }; // early in a week, a drop would mean nothing
  },
};
function routinePill() {
  const r = nextUp(state), name = r && esc(r.name.trim() || 'Untitled');
  if (r?.exs.length) return pill(MARK.play, name, `data-act="trStart" data-id="${esc(r.id)}" data-home="1"`, `Start ${name}`);
  return r ? pill(MARK.plus, 'Add exercises', `data-act="trPick" data-id="${esc(r.id)}"`) : pill(MARK.plus, 'New routine', 'data-act="trNew"');
}
function dayOne() {
  const on = P().picks, first = !on ? 'weight' : on.some((k) => ['weight', 'bf'].includes(k)) ? 'weight' : on.includes('food') ? 'food' : 'gym';
  const add = { weight: () => pill(MARK.plus, 'Add weight', 'data-act="log"'), food: () => pill(MARK.plus, 'Add food', 'data-act="foodLog"'), gym: () => (state.live ? '' : routinePill()) };
  const [num, unit] = { weight: [nd(0), mU()], food: ['0', eU()], gym: ['0', ''] }[first];
  return { num, unit, label: 'Day 1', say: 'Day 1', bar: '', line: '<span>Your numbers show up here.</span>', pill: add[first]() };
}

const numHTML = (m, least) => `${digits(m.num, least)}${m.unit ? `<small>${m.unit}</small>` : ''}`;
const inside = (m) => `<div class="h-two"><h2 class="sr-only">${m.say || `${m.num} ${m.unit} ${m.label}`.trim()}</h2>
    <div class="h-l" aria-hidden="true"><div class="h-num">${numHTML(m)}</div><div class="h-lab">${m.label}</div></div>
    <div class="h-r">${m.pill}<div class="h-line">${m.line}</div></div></div>
    ${m.bar ? `<div class="h-bar" aria-hidden="true">${m.bar}</div>` : ''}`;
const modelOf = (top) => (top ? SHOW[top]() : dayOne());
export const heroHTML = () => `<section class="hero">${inside(modelOf(topNow()))}</section>`;

/* ---------- movement ---------- */
let seen = null; // what the block showed last, to know when something new was logged
let run = null; // the movement that is going on: { top, from, to, t0 }
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const behind = () => !!$('#sheets.on, #splash:not(.gone)'); // nobody sees it yet

function look() {
  const p = P(), top = topNow(), today = C.todayKey(), all = (o) => Object.values(o || {}).reduce((n, l) => n + l.length, 0);
  const v = { bf: () => measured().at(-1).bf, weight: () => weighed().at(-1).w, food: eaten, gym: () => week().n }[top];
  return { top, v: v ? v() : null, day: today, set: JSON.stringify([p.weekStart, p.formula, p.weightBasis, p.height, p.sex, p.trackMode]),
    logs: { bf: D.days.filter((d) => d.bf != null).length, weight: D.days.filter((d) => d.w != null).length, food: all(state.food), gym: all(state.workouts) } };
}
const begun = (a, b) => ({ top: b.top, from: a.top === b.top ? a.v : 0, to: b.v, t0: null });

// The block as it is t seconds into r. The pill stays as it is, so it can be tapped meanwhile.
function paint(hero, r, t) {
  const num = hero?.querySelector('.h-num'), bar = hero?.querySelector('.h-bar'); if (!num) return;
  if (r.top === 'gym') {
    const k = 1 - (1 - Math.min(1, t / FILL)) ** 3, today = bar.children[C.daysBetween(C.weekStartOf(C.todayKey(), P().weekStart), C.todayKey())];
    num.innerHTML = digits(String(k < 0.5 ? r.from : r.to), String(r.to).length);
    if (today?.className) today.style.background = k < 1 && r.from < r.to ? `linear-gradient(90deg, var(--band-tx) ${k * 100}%, var(--h-rest) ${k * 100}%)` : '';
    return;
  }
  const m = SHOW[r.top](r.top === 'food' ? count(r.from, r.to, t) : settle(r.to, r.top === 'bf' ? 1.2 : 0.8, t));
  num.innerHTML = numHTML(m, SHOW[r.top](r.to).num.replace(/\D/g, '').length); if (bar) bar.innerHTML = m.bar;
  if (r.top === 'food') hero.querySelector('.h-line').innerHTML = m.line;
}
const secs = (r) => ({ gym: FILL, food: COUNT }[r.top] || SETTLE);
function step(now) {
  if (!run) return;
  const hero = $('.band .hero');
  if (ui.tab !== 'home' || !hero) { run = null; return; }
  if (behind()) { requestAnimationFrame(step); return; }
  run.t0 ??= now;
  const t = (now - run.t0) / 1000, r = run;
  if (t >= secs(r)) { run = null; if (topNow() === r.top) hero.innerHTML = inside(modelOf(r.top)); return; }
  paint(hero, r, t); requestAnimationFrame(step);
}
// Today is on screen: moves the number when it is a new one, and says so once when body fat takes the top.
export function mountHero() {
  const a = seen, b = look(), going = run; seen = b;
  if (going && (going.top !== b.top || going.to !== b.v)) run = null;
  if (moves(a, b) && !still()) { run = begun(a, b); if (!going) requestAnimationFrame(step); }
  if (run) paint($('.band .hero'), run, run.t0 == null ? 0 : (performance.now() - run.t0) / 1000);
  if (b.top === 'bf' && a?.top && a.top !== 'bf' && !P().top && b.logs.bf > a.logs.bf && !state.ui.topSaid) { state.ui.topSaid = true; save(); tell(); }
}
// While Today slides in beside another page, it still shows the number from before.
export function holdHero() { const b = look(); if (moves(seen, b) && !still()) paint($('.band .hero'), begun(seen, b), 0); }

// After the messages about what was just logged.
function tell() {
  setTimeout(() => {
    if (ui.tab !== 'home' || behind() || $('#toast').classList.contains('on')) { tell(); return; }
    toast('Body fat now shows at the top', () => { ui.tab = 'settings'; render(); window.scrollTo(0, 0); $('.tp input:checked')?.focus({ preventScroll: true }); }, 'Change');
  }, 400);
}

/* ---------- the choice, in Settings ---------- */
export function topCardHTML() {
  const has = topData(state, D), p = P(), g = dayGoal(), n = `${eName()} ${g ? (eaten() > g ? 'over' : 'left') : 'eaten'}`;
  const now = (k) => { const m = SHOW[k](); return `${m.num}${m.unit && k !== 'food' ? `<small>${m.unit}</small>` : ''}`; };
  const names = { bf: ['Body fat', 'Weekly'], weight: ['Weight', 'Weekly average'], food: [n, 'Today'], gym: ['Workouts', 'This week'] };
  const row = (v, name, sub, val, off) => `<label class="tp-r ${off ? 'off' : ''}"><input type="radio" name="top" data-set="top" value="${v}" ${(TOPS.includes(p.top) ? p.top : 'auto') === v ? 'checked' : ''} ${off ? 'disabled' : ''}><span><b>${name}</b><small>${sub}</small></span>${val ? `<span class="tp-v">${val}</span>` : ''}</label>`;
  return `<section class="card set tp">
      <h2 id="tpH">Top of Today</h2><p class="muted sm">The big number at the top of your home page.</p>
      <div class="tp-see" aria-hidden="true" inert>${heroHTML()}</div>
      <div role="radiogroup" aria-labelledby="tpH">${row('auto', 'Automatic', `Body fat first, then weight, ${eName().toLowerCase()}, workouts`)}
      ${TOPS.map((k) => (has[k] ? row(k, names[k][0], names[k][1], now(k)) : row(k, names[k][0], k === 'bf' && wo() ? 'Switched off under Tracking' : 'Not logged yet', '', true))).join('')}</div>
    </section>`;
}
