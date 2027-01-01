// Trends: every measurement and every lift on one page. At the top a chart of what is switched on, under it the switches, then what follows from them.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as T from '../../lib/trends.js';
import { $, esc, rt, ui } from '../../app/state.js';
import { makePanel, spark } from './chart.js';
import { openDates, syncDates } from './dates.js';
import { change, diff, diffUnit, setup } from './items.js';
import { CHIPS, cycleNow, cycles, pickDay, pickRange, say, sayLong, span, spanText } from './range.js';
import { sectionsHTML } from './sections.js';
import { render } from '../../app/render.js';

const FIRST = 6; // lifts in the list before the rest is asked for

export const viewSwitch = () => `<div class="seg sm vsw">${[['trends', 'Charts'], ['history', 'History']].map(([t, l]) => `<button class="chip ${ui.tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${l}</button>`).join('')}</div>`;
// The dates, beside the gear at the top.
export function whenHTML() {
  const { name, sub } = spanText();
  return `<button class="an-when" data-act="anDates" aria-label="Change dates, now ${name}${sub ? `, ${sub}` : ''}"><span><b>${name}</b>${I.chevD}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
}
export const trendsHTML = () => '<div id="an"></div>';

let now = null; // what is drawn: { from, to, panels, one }

const colour = (x, c) => (c < 0 ? 'var(--tx2)' : `var(--${x.body ? 'b' : 'l'}${c})`);
const chosen = (list, on) => on.map(([key, c]) => { const x = list.find((q) => q.key === key); return { ...x, c, color: colour(x, c) }; });

function draw() {
  const el = $('#an'); if (!el) return;
  const s = setup(), dates = span(), from = T.dayNo(dates.from), to = T.dayNo(dates.to), W = Math.round(el.clientWidth);
  if (!s.first) { el.innerHTML = '<p class="an-none"><b>Nothing to show yet</b>Log a weigh-in or a workout and it appears here.</p>'; now = null; return; }
  const body = chosen(s.body, s.on.body), lifts = chosen(s.lifts, s.on.lifts), [hp, hk] = ui.anHit || [], ticks = T.dateTicks(from, to, say, !!cycleNow());
  const panel = (id, title, items, wide) => makePanel({ id, title, items, from, to, W, ticks, hit: hp === id ? hk : null, rows: s.on.rows[id], alone: body.length + lifts.length === 1, wide });
  const make = (wide) => [...(body.length ? [panel('body', 'Body', body, wide)] : []), ...(lifts.length ? [panel('lifts', 'Lifts', lifts, wide)] : [])];
  let panels = make(false); if (panels.length > 1 && panels.some((p) => p.over.length)) panels = make(true);
  const one = panels[0].one;
  now = { from, to, panels, one };
  const on = state.ui.range, chip = (k, l) => `<button data-act="anRange" data-v="${k}" aria-pressed="${on === k}"><span>${l}</span></button>`;
  el.innerHTML = `${one ? '<div class="an-hero" id="anHero"></div>' : ''}<div id="anCharts">${panels.map((p) => p.html).join('')}</div>
    <div class="an-chips" role="group" aria-label="Dates">${CHIPS.map(([k, l]) => chip(k, l)).join('')}${cycles().length ? chip('cycle', 'Cycle') : ''}</div>
    <p class="an-p an-note">${noteText(panels, one, from, to)}</p>
    ${s.body.length ? group('body', 'Measurements', s.body, body, s) : ''}${s.lifts.length ? group('lifts', 'Lifts', s.lifts, lifts, s) : ''}
    ${sectionsHTML({ from, to, body, lifts, all: s.lifts })}`;
  read(null);
}

/* ---------- the charts ---------- */
function read(day) {
  if (!now) return;
  const { one, panels, from } = now, root = $('#anCharts');
  for (const p of panels) p.read(root, day);
  if (!one) return;
  const { a, z } = panels[0].hero(day), v = change(one, a.v, z.v), sole = T.within(one.line, from, now.to).length < 2, first = one.line.length < 2;
  const how = one.key === 'w' ? (first ? '' : ', 7-day average') : one.body ? (one.line.some((p) => p.n > 1) ? ', 7-day average' : '') : { '': ', estimated 1-rep max', level: ', machine level', reps: ', most reps', secs: ', longest hold' }[one.kind];
  $('#anHero').innerHTML = `<h2>${day == null ? esc(one.name) + how : sayLong(day)}</h2><div><p><b>${one.put(z.v)}</b><span>${one.unit ?? ''}</span></p>
    <p class="an-d">${sole ? '' : `<b>${diff(one, a.v, z.v)}${diffUnit(one)(v)}</b>`}<small>${first ? (one.body ? 'First reading' : 'First workout') : sole ? `on ${say(a.d)}` : `since ${say(a.d)}`}</small></p></div>`;
}
function noteText(panels, one, from, to) {
  const broke = panels.some((p) => p.broke) ? 'The dotted part is a break: nothing was logged for a while. ' : '', switched = panels.some((p) => p.switched) ? 'The dashed line is where you changed how body fat is measured, so the two sides don’t compare. ' : '';
  const away = panels.flatMap((p) => p.away), over = panels.filter((p) => p.over.length), crowd = panels.find((p) => p.crowd), before = broke + switched;
  if (one && one.line.length < 2) return one.body ? `Your first ${one.key === 'w' ? 'weigh-in' : 'reading'}. Add another day and your line starts here.` : 'Your first workout with this. Do it again and your line starts here.';
  if (one && T.within(one.line, from, to).length < 2) return 'Only one in these dates. Pick a longer stretch to see a line.';
  if (one?.key === 'w') return `${before}Each dot is a weigh-in.${T.within(one.all, from, to).length >= 10 ? ' Four in five land in the shaded band: that is normal day-to-day swing.' : ''}`;
  if (one?.kind === 'level') return `${before}Each dot is a workout. The number above it is your reps.`;
  if (one) return `${before}Drag across the chart to read any day.`;
  if (panels.every((p) => !p.over.length && !p.lanes.length)) return 'Not enough in these dates to draw a line. Pick a longer stretch.';
  if (away.length) return `${before}${away.map((x) => esc(x.name)).join(' and ')} moved so much more that it gets its own row, so the others stay readable.`;
  if (crowd) return `${before}With this many on, each gets a row of its own, so they never tangle. Every row has its own scale.`;
  if (over.length) return `${before}${over.some((p) => p.id === 'body') ? 'The lines show % change since their first reading, so kg and % fit on one chart. ' : ''}${over.some((p) => p.id === 'lifts') ? 'Lifts are the average of your last three workouts. ' : ''}Tap a line or a name to pick it out. Drag to read any day.`;
  return `${before}Each row has its own scale. Compare the shapes, not the heights.`;
}

/* ---------- the switches ---------- */
function row(x, me, { from, to }) {
  const pts = T.within(x.line, from, to), few = pts.length < 2, on = !!me, z = pts.at(-1), long = x.name.length > 22;
  const count = x.line.length ? (pts.length ? (x.body ? '1 reading' : '1 workout') : 'not in these dates') : 'none yet', off = few && !on;
  return `<div class="an-row ${on ? 'on' : ''} ${off ? 'few' : ''} ${long || (few && !pts.length) ? 'long' : ''}" style="--c:${on ? me.color : 'var(--mu)'}"><button class="an-rt" data-act="anOnly" data-p="${x.body ? 'body' : 'lifts'}" data-k="${esc(x.key)}" aria-label="Show only ${esc(x.name)}" ${few ? 'disabled' : ''}>
      <span class="an-rn">${esc(x.name)}${few && (long || !pts.length) ? `<small>${count}</small>` : ''}</span>${long || (few && !pts.length) ? '' : few ? `<small class="an-few">${count}</small>` : spark(pts, from, to, x.least)}
      <span class="an-rv">${z ? `${x.kind === 'level' ? '<small>level </small>' : ''}<b>${x.put(z.v)}</b><small> ${x.unit ?? ''}</small>` : '<b>–</b>'}</span><span class="an-rd">${few ? '' : diff(x, pts[0].v, z.v)}</span></button>
    <button class="an-sw" role="switch" data-act="anSwitch" data-p="${x.body ? 'body' : 'lifts'}" data-k="${esc(x.key)}" aria-checked="${on}" aria-label="${esc(x.name)} on the chart" ${off ? 'disabled' : ''}><i></i></button></div>`;
}
function group(id, title, list, on, s) {
  const total = s.on.body.length + s.on.lifts.length, shown = id === 'body' || ui.anMore ? list : list.filter((x, i) => i < FIRST || on.some((o) => o.key === x.key)), dates = { from: now.from, to: now.to };
  const only = total === 1 && on[0]?.key === s.first.key;
  return `<section class="an-g"><div class="an-gh"><div><h2>${title}</h2><p class="an-p">${on.length ? `${on.length} on. Switch on as many as you like.` : 'None on. Switch any on to add them above.'}</p></div>${on.length && !only ? `<button class="an-link" data-act="anClear" data-k="${id}">Clear</button>` : ''}</div>
    ${shown.map((x) => row(x, on.find((o) => o.key === x.key), dates)).join('')}${list.length > FIRST && id === 'lifts' && (shown.length < list.length || ui.anMore) ? `<button class="an-more" data-act="anMore">${ui.anMore ? 'Show fewer' : `Show all ${list.length} exercises`}</button>` : ''}</section>`;
}

/* ---------- what can be done ---------- */
// Draws it again with a button where it was: switching one on makes the charts above it taller. b: the button that was pressed.
function redraw(b) {
  const find = () => b && [...document.querySelectorAll(`#an [data-act="${b.dataset.act}"]`)].find((e) => e.dataset.k === b.dataset.k && e.dataset.p === b.dataset.p), y = b?.getBoundingClientRect().top;
  save(); draw(); const again = find(); if (!again) return;
  window.scrollBy(0, again.getBoundingClientRect().top - y); again.focus({ preventScroll: true });
}
const own = (id) => (id === 'body' ? 'w' : null);
export const trendsActions = {
  anDates: () => openDates(),
  anRange: (b) => {
    const k = b.dataset.v;
    if (k === 'cycle') { if (cycleNow()) { openDates(); return; } const c = cycles(); pickRange('cycle', (c.find((x) => !x.end || x.end >= C.todayKey()) || c[0]).id); } else pickRange(k);
    save(); again();
  },
  anCycle: (b) => { pickRange('cycle', b.dataset.id); save(); again(); syncDates(); },
  anRows: (b) => { const r = state.ui.trends.rows, k = b.dataset.k; r[k] = !r[k]; redraw(b); },
  anPick: (b) => { pick(b.dataset.p, b.dataset.k); draw(); document.querySelector(`#an [data-act="anPick"][data-k="${CSS.escape(b.dataset.k)}"]`)?.focus({ preventScroll: true }); },
  anMore: (b) => { ui.anMore = !ui.anMore; redraw(b); },
  anOnly: (b) => { const { p, k } = b.dataset; Object.assign(state.ui.trends, { body: [], lifts: [], [p]: T.turnOn([], k, own(p)) }); ui.anHit = null; save(); draw(); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  anSwitch: (b) => { const { p, k } = b.dataset, t = state.ui.trends, on = t[p].some((x) => x[0] === k); t[p] = (on ? T.turnOff : T.turnOn)(t[p], k, own(p)); if (ui.anHit?.[1] === k) ui.anHit = null; redraw(b); },
  anClear: (b) => { state.ui.trends[b.dataset.k] = []; ui.anHit = null; redraw(b); },
};
const pick = (p, k) => { const was = ui.anHit; ui.anHit = k && !(was?.[0] === p && was[1] === k) ? [p, k] : null; };
// The dates changed: the button at the top too.
function again() { const w = $('.an-when'); if (w) w.outerHTML = whenHTML(); draw(); }
export function setDay(el) { if (!el.value) return; pickDay(el.dataset.k, el.value); save(); again(); syncDates(); }
// From a number on Home.
export function openTrend(k) { state.ui.trends = { ...state.ui.trends, lifts: [], body: T.turnOn([], k, 'w') }; ui.anHit = null; save(); ui.tab = 'trends'; render(); window.scrollTo(0, 0); }

/* ---------- a finger on the chart ---------- */
export function mountTrends() {
  ui.anHit = null; draw();
  const el = $('#an'); let down = null, due = 0, last = null;
  const plotAt = (e) => e.target.closest?.('.an-plot'), panelOf = (plot) => now.panels.find((p) => p.id === plot.dataset.plot);
  const show = (day) => { last = day; if (!due) due = requestAnimationFrame(() => { due = 0; read(last); }); };
  const dayOf = (e, plot) => panelOf(plot).dayAt(e.clientX - plot.getBoundingClientRect().left);
  const done = () => { down = null; if (last != null) show(null); };
  el.addEventListener('pointerdown', (e) => { const plot = plotAt(e); if (!plot || (e.pointerType === 'mouse' && e.button)) return; down = { plot, x: e.clientX, y: e.clientY, moved: false }; show(dayOf(e, plot)); });
  el.addEventListener('pointermove', (e) => {
    const plot = down?.plot || (e.pointerType === 'mouse' && plotAt(e)); if (!plot?.isConnected) { if (e.pointerType === 'mouse' && last != null) show(null); return; }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
    show(dayOf(e, plot));
  });
  el.addEventListener('pointerup', (e) => {
    const d = down; if (!d) return; const r = d.plot.getBoundingClientRect(), id = d.plot.dataset.plot, p = panelOf(d.plot); done();
    if (d.moved || p.one) return;
    pick(id, p.near(e.clientX - r.left, e.clientY - r.top)); draw();
  });
  el.addEventListener('pointercancel', done); el.addEventListener('pointerleave', () => { if (!down) done(); });
  window.addEventListener('pointerup', done);
  el.addEventListener('input', (e) => { if (e.target.matches('[data-read]')) show(+e.target.value); });
  el.addEventListener('focusout', (e) => { if (e.target.matches('[data-read]')) show(null); });
  let wide = innerWidth; const size = () => { if (innerWidth !== wide) { wide = innerWidth; draw(); } };
  window.addEventListener('resize', size);
  rt.disposeChart = () => { window.removeEventListener('resize', size); window.removeEventListener('pointerup', done); cancelAnimationFrame(due); now = null; };
}
