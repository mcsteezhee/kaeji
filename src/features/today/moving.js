// What's moving: the card on Home, and its Edit sheet with the dates and the pins. What shows is worked out in src/lib/moving.js.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { RANGES, MOST, chooseLines, enoughDays, fatGoal, goalDays, hasMore, homeSetup, lastPick, pinAll, proteinDays, scoreOf, shownOf, since, startOf, togglePin, workoutWeeks } from '../../lib/moving.js';
import { save, state } from '../../lib/store.js';
import { weightGoal } from '../../lib/top.js';
import { dayNo } from '../../lib/trends.js';
import { wo } from '../../app/metrics.js';
import { render } from '../../app/render.js';
import { openSheet } from '../../app/sheets.js';
import { $, D, P, esc, measured, toast, ui } from '../../app/state.js';
import { conv, mU, toMass } from '../../app/units.js';
import { spark } from '../trends/chart.js';
import { bodyItems, change, diff, diffText, liftItems, withUnit } from '../trends/items.js';
import { firstDay, say } from '../trends/range.js';

/* ---------- dates ---------- */
const home = () => homeSetup(state.ui.home);
const put = (more) => { state.ui.home = { ...home(), ...more }; save(); };
// The first day with anything on it, food too.
const firstOf = () => [firstDay(), ...Object.keys(state.food || {})].sort()[0];
const startNow = () => startOf(home(), C.todayKey(), firstOf());
// The week the number at the top is compared with, and since when that is: the day that was picked, or that week when it began later.
export const homeWeek = (weeks, cur) => C.baselineWeek(weeks, cur, startNow(), P().weekStart);
export const homeSince = (week) => say([startNow(), week.start].sort()[1]);

/* ---------- what there is ---------- */
// What is never more than chance, by what it is measured in.
const LEAST = { kg: 0.5, lb: 1, '%': 0.5, cm: 1, in: 0.4 }, LEAST_LIFT = { kg: 2.5, lb: 5, level: 0.9, reps: 1, secs: 5 };
const plain = (s) => s.replace(/\.0(?!\d)/, ''); // lifts: 114 kg, not 114.0
const line = (id, kind, name, x, pts, score, last) => {
  const z = pts.at(-1), f = since(pts, startNow(), P().weekStart), tidy = kind === 'lift' ? plain : (s) => s;
  return { id, kind, name, x, z, f, last, tidy, now: tidy(withUnit(x, z.v)), score: f ? score(change(x, f.v, z.v)) : 0 };
};
// The weekly averages, as at the top. Body fat measured in another way isn't held against it.
const bodyLines = () => bodyItems().flatMap((x) => {
  const all = D.weeks.filter((w) => C.isNum(w[x.key])), cur = all.at(-1); if (!cur || !x.all.length) return [];
  const like = ['bf', 'fm', 'lbm'].includes(x.key) ? all.filter((w) => w.src === cur.src) : all;
  return [line(`body:${x.key}`, 'body', x.name, x, like.map((w) => ({ d: dayNo(w.start), v: conv(x.key, w[x.key]) })), (v) => scoreOf(v, x.all, x.line, LEAST[x.unit]), x.all.at(-1).d)];
});
// Each gym apart, whatever is chosen in Trends, as that only changes Trends.
const liftLines = () => liftItems('max', []).map((x) => line(`lift:${x.key}`, 'lift', x.name, x, x.line, (v) => scoreOf(v, x.all, x.calm(0, Infinity), LEAST_LIFT[x.kind || x.unit] ?? 1), x.line.at(-1).d));
function goalLines() {
  const p = P(), MW = wo() ? [] : measured(), lw = D.weeks.filter((w) => w.w != null), cur = MW.at(-1), now = lw.at(-1), num = (v) => String(+v.toFixed(1)), pts = (list, k) => list.map((w) => ({ t: w.t, v: w[k] }));
  const goal = (id, act, text, short, prog, week, list, to, at) => { const days = prog < 1 ? goalDays(list, to) : null; return { id, kind: 'goal', act, text, short, prog, at, score: Infinity, name: `Goal: ${text}`, now: `${Math.round(prog * 100)}% there`, date: days == null ? null : C.addDays(week.end, days) }; };
  return [p.goalBF && cur && goal('goal:bf', 'goal', `${num(p.goalBF)}% body fat`, `${num(p.goalBF)}% fat`, fatGoal(MW[0].bf, cur.bf, p.goalBF), cur, pts(MW, 'bf'), p.goalBF, `${num(cur.bf)}%`),
    p.goalW && now && goal('goal:w', 'goalW', `${num(toMass(p.goalW))} ${mU()}`, '', weightGoal(p.goalWFrom ?? lw[0].w, now.w, p.goalW).prog, now, pts(lw, 'w'), p.goalW, `${num(toMass(now.w))} ${mU()}`)].filter(Boolean);
}
function otherLines() {
  const today = C.todayKey(), eats = Object.values(state.food || {}).some((l) => l.some((x) => +x.p > 0)), out = [];
  if (eats) { const { days, avg } = proteinDays(state.food, today), g = Math.round(avg || 0); out.push({ id: 'food:protein', kind: 'food', name: 'Protein', score: 0, now: avg == null ? '–' : `${g} g a day`, big: avg == null ? '–' : String(g), unit: 'g', by: 'a day', bars: days,
    title: avg == null ? 'Protein' : `Protein: ${g} g a day`, sub: `${avg == null ? 'None in the last 7 days.' : 'Last 7 days.'}${P().pGoal ? ` Your goal is ${P().pGoal} g` : ''}`.replace(/\.$/, '') }); }
  if (Object.keys(state.workouts || {}).length) { const w = workoutWeeks(state.workouts, today, startNow(), P().weekStart); out.push({ id: 'gym:workouts', kind: 'gym', name: 'Workouts', score: 0, now: `${w.now} this week`, big: String(w.now), unit: '', by: 'this week', bars: w.weeks,
    title: `${w.now} workout${w.now === 1 ? '' : 's'} this week`, sub: `${plain(w.avg.toFixed(1))} in an average week` }); }
  return out;
}
const groups = () => [['body', 'Body', [...goalLines(), ...bodyLines()]], ['lift', 'Lifts', liftLines()], ['more', 'Food and gym', otherLines()]];
const allLines = () => groups().flatMap((g) => g[2]);

/* ---------- the card ---------- */
const bars = (v) => { const top = Math.max(...v, 1); return `<svg class="mv-g" viewBox="0 0 84 30" aria-hidden="true">${v.map((n, i) => (n > 0 ? `<rect x="${i * 12 + 2}" y="${(30 - (n / top) * 28).toFixed(1)}" width="8" height="${((n / top) * 28).toFixed(1)}"/>` : '')).join('')}</svg>`; };
const RING = 2 * Math.PI * 19;
const ring = (part) => `<svg class="mv-o" viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="19"/>${part > 0 ? `<circle class="on" cx="23" cy="23" r="19" stroke-dasharray="${(part * RING).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 23 23)"/>` : ''}</svg>`;
// A lift goes up and down with every workout, so its small chart is the calmer line that Trends lays over others.
function small(l) {
  if (l.bars) return bars(l.bars);
  const pts = !l.f ? [] : l.kind === 'lift' ? l.x.calm(l.f.pts[0].d, l.z.d) : l.f.pts;
  return pts.length > 1 ? spark(pts, pts[0].d, l.z.d, l.x.least, true) : '';
}
const far = (d) => C.fmtDate(d, { year: d.slice(0, 4) !== C.todayKey().slice(0, 4) && C.daysBetween(C.todayKey(), d) > 180 });
function inWords(l) {
  if (l.kind === 'goal') return l.prog >= 1 ? [`Goal reached: ${l.text}`, `Now ${l.at}`] : [l.date ? `${l.text} around ${far(l.date)}` : l.name, `${l.date ? 'At this pace. ' : ''}${Math.round(l.prog * 100)}% of the way`];
  if (l.title) return [l.title, l.sub];
  if (!l.f) return [`${l.name}: ${l.now}`, `Last on ${say(l.last)}`];
  const d = change(l.x, l.f.v, l.z.v), still = l.score <= 1, by = l.tidy(diffText(l.x, l.f.v, l.z.v)).replace(/^[−+]/, '');
  return [still ? `${l.name} holding steady` : `${l.name} ${d > 0 ? 'up' : 'down'} ${by}`, `${l.f.late ? `Since ${say(l.f.d)}. ` : ''}Now ${l.now}${l.kind === 'lift' && !l.x.kind ? ', 1-rep max' : ''}`];
}
function wide(l) {
  const [a, b] = inWords(l), inner = `<span class="mv-t"><b>${esc(a)}</b><small>${esc(b)}</small></span>${l.kind === 'goal' ? ring(l.prog) : small(l)}`;
  return l.kind === 'goal' ? `<button class="mv-r" data-act="${l.act}">${inner}</button>` : `<div class="mv-r">${inner}</div>`;
}
function slim(l) {
  const row = (name, sub, chart, big, unit, by) => `<span class="mv-n"><b>${esc(name)}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="mv-c">${chart}</span><span class="mv-v"><b>${big}</b>${unit ? `<small>${unit}</small>` : ''}</span><span class="mv-d">${by}</span>`;
  if (l.kind === 'goal') return `<button class="mv-s" data-act="${l.act}">${row(l.short ? `Goal: ${l.short}` : l.name, '', '', Math.round(l.prog * 100), '%', 'there')}</button>`;
  if (l.bars) return `<div class="mv-s">${row(l.name, '', bars(l.bars), l.big, l.unit, l.by)}</div>`;
  return `<div class="mv-s">${row(l.name, l.f?.late ? `since ${say(l.f.d)}` : l.f ? '' : `last on ${say(l.last)}`, small(l), l.tidy(l.x.put(l.z.v)), l.x.kind === 'level' ? 'level' : l.x.unit, l.f ? l.tidy(diff(l.x, l.f.v, l.z.v)) : '–')}</div>`;
}
export function movingHTML() {
  const all = allLines(), { pins } = home(), lines = chooseLines(all, pins), pinned = lines.some((l) => pins.includes(l.id)); if (!all.length || (!pinned && !enoughDays(firstOf(), C.todayKey()))) return '';
  const n = lines.length, shown = lines.slice(0, shownOf(n, ui.mvAll)), steady = all.some((l) => l.f) ? 'Holding steady' : 'Nothing logged in these dates';
  return `<section class="card mv"><div class="mv-h"><h2>What’s moving</h2><span>since ${say(startNow())}</span><button data-act="mvEdit" aria-label="Edit what’s moving"><span>Edit</span></button></div>
    ${shown.map(n > MOST ? slim : wide).join('') || `<p class="mv-no">${steady}</p>`}${hasMore(n) ? `<button class="mv-more" data-act="mvMore">${ui.mvAll ? 'Show fewer' : `Show all ${n}`}</button>` : ''}</section>`;
}

/* ---------- Edit ---------- */
const pinIcon = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><g transform="rotate(40 12 12)"><path d="M8.5 3h7l-.9 1.6v5.2l3.4 3.7v1.7H6v-1.7l3.4-3.7V4.6z"/><path d="M12 15.2V22" fill="none"/></g></svg>';
function listHTML() {
  const { pins, fold } = home();
  return groups().filter((g) => g[2].length).map(([k, name, list]) => {
    const shut = fold.includes(k), every = list.every((l) => pins.includes(l.id));
    return `<section><div class="mv-gh"><h3><button data-act="mvFold" data-k="${k}" aria-expanded="${!shut}">${name} <span>${list.length}</span>${shut ? I.chev : I.chevD}</button></h3><button data-act="mvAll" data-k="${k}" aria-label="${every ? 'Unpin' : 'Pin'} all: ${name}">${every ? 'Unpin all' : 'Pin all'}</button></div>
      ${shut ? '' : list.map((l) => `<button class="mv-p" data-act="mvPin" data-k="${esc(l.id)}" aria-pressed="${pins.includes(l.id)}"><span>${esc(l.name)}</span><small>${esc(l.now)}</small>${pinIcon}</button>`).join('')}</section>`;
  }).join('');
}
function openMoving() {
  ui.sheet = 'moving';
  openSheet(`<div class="mv-top"><div class="mv-sh"><h2>What’s moving</h2><button data-act="closeSheet">Done</button></div>
    <div class="an-chips" role="group" aria-label="Since">${RANGES.map(([k, l]) => `<button data-act="mvRange" data-v="${k}"><span>${l}</span></button>`).join('')}
      <label class="mv-day"><span id="mvDay"></span>${I.calendar}<input type="date" id="mvDate" data-act-change="mvDay" aria-label="Since a date"></label></div></div><div id="mvList">${listHTML()}</div>`, 'mv-sheet', 'What’s moving');
  syncDay();
}
// Only the words change: on an iPhone the calendar is still open while a date is picked, and a new input would close it.
function syncDay() {
  const { range } = home(), el = $('#mvDate'), day = startNow(), on = range === 'custom', today = C.todayKey(), first = firstOf(), last = lastPick(today);
  document.querySelectorAll('.mv-top [data-act="mvRange"]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === range));
  $('#mvDay').textContent = on ? say(day) : ''; $('.mv-day').classList.toggle('on', on);
  el.min = first; el.max = last > first ? last : first; if (el.value !== day) el.value = day;
}
// Home is behind the sheet. Only the rows are drawn again, with the focus where it was.
function relist(b) {
  $('#mvList').innerHTML = listHTML(); render();
  [...document.querySelectorAll(`#mvList [data-act="${b.dataset.act}"]`)].find((e) => e.dataset.k === b.dataset.k)?.focus({ preventScroll: true });
}
export const movingActions = {
  mvEdit: () => openMoving(),
  mvMore: () => { ui.mvAll = !ui.mvAll; const y = window.scrollY; render(); window.scrollTo(0, y); $('.mv-more')?.focus({ preventScroll: true }); },
  mvRange: (b) => { put({ range: b.dataset.v, from: null }); syncDay(); render(); },
  mvPin: (b) => { put({ pins: togglePin(home().pins, b.dataset.k) }); relist(b); },
  mvAll: (b) => { put({ pins: pinAll(home().pins, groups().find((g) => g[0] === b.dataset.k)[2].map((l) => l.id)) }); relist(b); },
  mvFold: (b) => { const { fold } = home(), k = b.dataset.k; put({ fold: fold.includes(k) ? fold.filter((x) => x !== k) : [...fold, k] }); relist(b); },
};
export function setHomeDay(el) { if (!el.value) return syncDay(); put({ range: 'custom', from: [el.value, lastPick(C.todayKey())].sort()[0] }); syncDay(); render(); }

/* ---------- from Trends ---------- */
// What is on the chart and not on Home yet, as ids. An exercise that is one line there is pinned for every gym it was done in.
export function notOnHome(items) {
  const { pins } = home(), lifts = items.some((x) => !x.body) ? liftItems('max', []) : [], body = items.some((x) => x.body) ? bodyLines().map((l) => l.id) : [];
  const ids = items.flatMap((x) => (x.body ? [`body:${x.key}`].filter((id) => body.includes(id)) : lifts.filter((l) => l.key === x.key || (x.key === x.id && l.id === x.id)).map((l) => `lift:${l.key}`)));
  return [...new Set(ids)].filter((id) => !pins.includes(id));
}
export function addToHome(ids, redraw) {
  const was = home().pins; put({ pins: [...was, ...ids] }); redraw();
  toast('Added to Home', () => { put({ pins: was }); redraw(); });
}
