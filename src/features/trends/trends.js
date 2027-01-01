// Trends: every measurement and every lift on one page. At the top a chart of what is switched on, under it the switches, then what follows from them.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as T from '../../lib/trends.js';
import { $, P, esc, measured, rt, ui } from '../../app/state.js';
import { wo } from '../../app/metrics.js';
import { gU, mU, n1 } from '../../app/units.js';
import { makeChart, spark } from './chart.js';
import { openDates, syncDates } from './dates.js';
import { change, diff, diffUnit, isMass, liftItems, readingText, setup } from './items.js';
import { addToHome, notOnHome } from '../today/moving.js';
import { CHIPS, cycleNow, cycles, pickDay, pickRange, say, sayLong, span, spanText } from './range.js';
import { sectionsHTML } from './sections.js';
import { render } from '../../app/render.js';

const FIRST = 8; // lifts in the list before the rest is asked for

export const viewSwitch = () => `<div class="seg sm vsw">${[['trends', 'Charts'], ['history', 'History']].map(([t, l]) => `<button class="chip ${ui.tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${l}</button>`).join('')}</div>`;
// The dates, beside the gear at the top.
export function whenHTML() {
  const { name, sub } = spanText();
  return `<button class="an-when" data-act="anDates" aria-label="Change dates, now ${name}${sub ? `, ${sub}` : ''}"><span><b>${name}</b>${I.chevD}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
}
export const trendsHTML = () => '<div id="an"></div>';

let now = null; // what is drawn: { from, to, chart, one, lifts, on, seen }, on: the lifts that are switched on, seen: those and the measurements

const colour = (x, c) => (c < 0 ? 'var(--tx2)' : `var(--${x.body ? 'b' : 'l'}${c})`);
const chosen = (list, on) => on.map(([key, c]) => { const x = list.find((q) => q.key === key); return { ...x, c, color: colour(x, c) }; });

function draw() {
  const el = $('#an'); if (!el) return;
  const s = setup(), dates = span(), from = T.dayNo(dates.from), to = T.dayNo(dates.to), W = Math.round(el.clientWidth);
  if (!s.first) { el.innerHTML = '<p class="an-none"><b>Nothing to show yet</b>Log a weigh-in or a workout and it appears here.</p>'; now = null; return; }
  const body = chosen(s.body, s.on.body), lifts = chosen(s.lifts, s.on.lifts), tabsAt = $('.an-tabs')?.scrollLeft;
  const ex = !body.length && lifts.every((x) => x.id === lifts[0].id) ? lifts[0] : null, solo = ex && lifts.length > 1 && s.on.solo === ex.id; // one exercise, and nothing else
  const units = new Set(lifts.map((x) => x.unit)), mass = !solo ? mU() : units.size === 1 && isMass(lifts[0]) ? lifts[0].unit : gU();
  const chart = makeChart({ items: [...body, ...lifts], from, to, end: dates.to, W, ticks: T.dateTicks(from, to, say, !!cycleNow()), hit: ui.anHit, rows: s.on.rows, inKg: solo || s.on.kg, mass, solo }), { one } = chart;
  now = { from, to, chart, one, lifts: s.lifts, on: lifts, seen: [...body, ...lifts] };
  const est = (s.on.by || 'max') === 'max' ? s.lifts : liftItems('max'); // what is under the chart is always about the estimate
  const on = state.ui.range, chip = (k, l) => `<button data-act="anRange" data-v="${k}" aria-pressed="${on === k}"><span>${l}</span></button>`;
  el.innerHTML = `${one ? '<div class="an-hero" id="anHero"></div>' : solo ? `<h2 class="an-ex">${esc(ex.title)}</h2>` : ''}<div id="anCharts">${chart.html}</div>
    <div class="an-chips" role="group" aria-label="Dates">${CHIPS.map(([k, l]) => chip(k, l)).join('')}${cycles().length ? chip('cycle', 'Cycle') : ''}</div>
    ${lifts.some((x) => !x.kind) ? byHTML() : ''}<p class="an-p an-note">${noteText(chart, solo, from, to)}</p>${notOnHome([...body, ...lifts]).length ? '<button class="an-link an-home" data-act="anHome">Add to Home</button>' : ''}
    ${ex?.gyms.length ? gymsHTML(ex, s.lifts.filter((x) => x.id === ex.id), from, to) : ''}
    ${s.body.length ? bodyHTML(s, body) : ''}${s.lifts.length ? liftsHTML(s, lifts) : ''}
    ${sectionsHTML({ from, to, body, lifts: lifts.map((x) => est.find((e) => e.key === x.key)).filter(Boolean), all: est })}`;
  slideTabs(tabsAt);
  read(null);
}

/* ---------- the chart ---------- */
function read(day) {
  if (!now) return;
  const { one, chart, from } = now;
  chart.read($('#anCharts'), day);
  if (!one) return;
  const { a, z } = chart.hero(day), v = change(one, a.v, z.v), sole = T.within(one.line, from, now.to).length < 2, first = one.line.length < 2, avg = one.key === 'w' || (one.body && one.line.some((p) => p.n > 1));
  const how = first && one.body ? '' : avg ? ', 7-day average' : one.body ? '' : { '': { top: ', heaviest set', max: ', estimated 1-rep max', all: ', total' }[one.by], level: ', machine level', reps: ', most reps', secs: ', longest hold' }[one.kind];
  // The big number is an average or an estimate, so this says what was weighed or lifted.
  const did = (avg && !first) || (!one.body && ['', 'level'].includes(one.kind)) ? `<h3>${sayLong(z.d)}: <b>${z.sets ? `${z.sets} set${z.sets === 1 ? '' : 's'}` : readingText(one, z)}</b>${z.where ? `, ${esc(z.where)}` : ''}</h3>` : '';
  $('#anHero').innerHTML = `<h2>${day == null ? esc(one.name) + how : sayLong(day)}</h2><div><p><b>${one.put(z.v)}</b><span>${one.unit ?? ''}</span></p>
    <p class="an-d">${sole ? '' : `<b>${diff(one, a.v, z.v)}${diffUnit(one)(v)}</b>`}<small>${first ? (one.body ? 'First reading' : 'First workout') : sole ? `on ${say(a.d)}` : `since ${say(a.d)}`}</small></p></div>${did}`;
}
// What lifts go by. Only for weights: reps, seconds and levels have one number.
const BYS = [['top', 'Heaviest set'], ['max', 'Est. 1RM'], ['all', 'Total']];
function byHTML() {
  const on = state.ui.trends.by || 'max';
  return `<div class="an-by"><b id="anBy">Lifts by</b><div class="seg sm" role="group" aria-labelledby="anBy">${BYS.map(([k, l]) => `<button class="chip ${on === k ? 'on' : ''}" data-act="anBy" data-k="${k}" aria-pressed="${on === k}">${l}</button>`).join('')}</div></div>`;
}
const GOES = { top: 'the heaviest set of each workout', max: 'your estimated 1-rep max', all: 'the total of each workout, weight times reps' };
function noteText(c, solo, from, to) {
  const { one } = c, before = (c.broke ? 'The dotted part is a break: nothing was logged for a while. ' : '') + (c.switched ? 'The dashed line is where you changed how body fat is measured, so the two sides don’t compare. ' : '');
  const less = !solo && [...(one ? [one] : []), ...c.over, ...c.lanes].some((x) => x.net) ? ' An assisted exercise goes by your weight minus the help.' : '';
  if (one && one.line.length < 2) return one.body ? `Your first ${one.key === 'w' ? 'weigh-in' : 'reading'}. Add another day and your line starts here.` : 'Your first workout with this. Do it again and your line starts here.';
  if (one && T.within(one.line, from, to).length < 2) return 'Only one in these dates. Pick a longer stretch to see a line.';
  if (one?.key === 'w') return `${before}Each dot is a weigh-in.${T.within(one.all, from, to).length >= 10 ? ' Four in five land in the shaded band: that is normal day-to-day swing.' : ''}`;
  if (one?.kind === 'level') return `${before}Each dot is a workout. The number above it is your reps.`;
  if (one) return `${before}Drag across the chart to read any day.${less}`;
  if (!c.over.length && !c.lanes.length) return 'Not enough in these dates to draw a line. Pick a longer stretch.';
  const has = (test) => c.over.some(test), lifts = has((x) => !x.body) && !solo, by = GOES[state.ui.trends.by || 'max'], how = lifts && has((x) => x.by) ? ` Lifts use ${by}.` : '';
  if (c.away.length) return `${before}${c.away.map((x) => esc(x.name)).join(' and ')} moved so much more that it gets its own row, so the others stay readable.`;
  if (solo && c.over.length) return `${before}${by[0].toUpperCase()}${by.slice(1)}, in each place. Each dot is a workout. Drag to read any day.`;
  if (c.inMass) return `${before}Small changes look flat here.${how}${less}`;
  if (c.over.length) return `${before}Change in %.${how}${less}`;
  return `${before}Each row has its own scale. Compare the shapes, not the heights.${less}`;
}

// One exercise that was done in more than one gym: a line for each, or one for all, and the last workouts with where they were.
function gymsHTML(ex, its, from, to) {
  const apart = !state.ui.trends.joined.includes(ex.id), g = ex.gyms.map(esc), all = g.length > 2 ? `${g.slice(0, -1).join(', ')} and ${g.at(-1)}` : g.join(' and ');
  const last = its.flatMap((x) => T.within(x.line, from, to).map((p) => [p, p.where || x.place, x])).sort((a, b) => b[0].d - a[0].d).slice(0, 4);
  return `<section class="an-gyms"><div class="an-sep"><div><b id="anSep">Separate for each gym</b><p class="an-p">${apart ? `${all} each have their own line.` : `${all} count as one.`} Only changes Trends.</p></div>
      <div class="seg sm" role="group" aria-labelledby="anSep">${[[1, 'On'], [0, 'Off']].map(([v, l]) => `<button class="chip ${apart === !!v ? 'on' : ''}" data-act="anApart" data-k="${esc(ex.id)}" data-v="${v}" aria-pressed="${apart === !!v}">${l}</button>`).join('')}</div></div>
    ${last.map(([p, where, x]) => `<div class="an-did"><span>${sayLong(p.d)}<small>${esc(where)}</small></span><b>${readingText(x, p)}</b></div>`).join('')}</section>`;
}

/* ---------- the switches ---------- */
const swtch = (x, me, off) => `<button class="an-sw" role="switch" data-act="anSwitch" data-p="${x.body ? 'body' : 'lifts'}" data-k="${esc(x.key)}" aria-checked="${!!me}" aria-label="${esc(x.name)} on the chart" ${off ? 'disabled' : ''}><i></i></button>`;
// Measurements and lifts are closed at first and say what is on. ui.anOpen: { body, lifts }, until the page is opened again.
const top = (id, title, on, clear) => `<div class="an-fold"><h2><button data-act="anFold" data-k="${id}" aria-expanded="${!!ui.anOpen[id]}"><span>${title}<small>${[...new Set(on.map((x) => esc(x.title || x.name)))].join(', ') || 'None on'}</small></span>${I.chevD}</button></h2>${clear && ui.anOpen[id] ? `<button class="an-link" data-act="anClear" data-k="${id}">Clear</button>` : ''}</div>`;
// Whether there is something to clear: not when all that is on is what comes back by itself.
const clears = (s, on) => on.length && !(s.on.body.length + s.on.lifts.length === 1 && on[0].key === s.first.key);
function bodyRow(x, me) {
  const { from, to } = now, pts = T.within(x.line, from, to), few = pts.length < 2, z = pts.at(-1), off = few && !me;
  const count = x.line.length ? (pts.length ? '1 reading' : 'not in these dates') : 'none yet';
  return `<div class="an-row ${me ? 'on' : ''} ${off ? 'few' : ''} ${few && !pts.length ? 'long' : ''}" style="--c:${me ? me.color : 'var(--mu)'}"><button class="an-rt" data-act="anOnly" data-p="body" data-k="${esc(x.key)}" aria-label="Show only ${esc(x.name)}" ${few ? 'disabled' : ''}>
      <span class="an-rn">${esc(x.name)}${few && !pts.length ? `<small>${count}</small>` : ''}</span>${few && !pts.length ? '' : few ? `<small class="an-few">${count}</small>` : spark(pts, from, to, x.least)}
      <span class="an-rv">${z ? `<b>${x.put(z.v)}</b><small> ${x.unit ?? ''}</small>` : '<b>–</b>'}</span><span class="an-rd">${few ? '' : diff(x, pts[0].v, z.v)}</span></button>${swtch(x, me, off)}</div>`;
}
const bodyHTML = (s, on) => `<section class="an-g">${top('body', 'Measurements', on, clears(s, on))}${ui.anOpen.body ? s.body.map((x) => bodyRow(x, on.find((o) => o.key === x.key))).join('') + ffmiRow() : ''}</section>`;
// Worked out from the lean mass and the height, so there is no line for it.
function ffmiRow() {
  const w = measured().findLast((x) => x.lbm != null && T.dayNo(x.start) <= now.to), f = w && !wo() && C.ffmi(w.lbm, w.height || P().height);
  return f ? `<div class="an-ffmi"><span>FFMI<small>Normalised ${n1(f.normal)}</small></span><b>${n1(f.value)}</b></div>` : '';
}

// A lift with its last set in these dates.
function liftRow(x, me) {
  const pts = T.within(x.line, now.from, now.to), few = pts.length < 2, off = few && !me, sub = [x.place && esc(x.place), few && (pts.length ? '1 workout in these dates' : 'Not in these dates')].filter(Boolean).join(', ');
  return `<div class="an-row an-lift ${me ? 'on' : ''} ${off ? 'few' : ''}" style="--c:${me ? me.color : 'var(--mu)'}"><button class="an-rt" data-act="anOnly" data-p="lifts" data-k="${esc(x.key)}" aria-label="Show only ${esc(x.name)}" ${few ? 'disabled' : ''}>
      <span class="an-rn">${esc(x.title)}${sub ? `<small>${sub}</small>` : ''}</span><b class="an-set">${readingText(x, x.all.findLast((p) => p.d <= now.to) || x.all[0])}</b></button>${swtch(x, me, off)}</div>`;
}
// The rows under the search and the routines. What was on when the page opened, or when another routine was picked, comes first. Not right
// when a switch is tapped, or the list would move under the finger.
function rowsHTML() {
  const { lifts, on } = now, q = (ui.anQ || '').trim(), tab = T.routineTabs(state, lifts.map((x) => x.id)).find((t) => t.id === ui.anTab), first = ui.anTop ||= on.map((x) => x.key);
  const all = T.findLifts(tab && !q ? lifts.filter((x) => tab.ids.includes(x.id)) : lifts, q), list = [...all.filter((x) => first.includes(x.key)), ...all.filter((x) => !first.includes(x.key))];
  const cut = !tab && !q && !ui.anMore, shown = cut ? list.filter((x, i) => i < FIRST || on.some((o) => o.key === x.key)) : list;
  return `${tab && !q && T.shortName(tab.name) !== tab.name ? `<p class="an-p an-full">${esc(tab.name)}</p>` : ''}${shown.map((x) => liftRow(x, on.find((o) => o.key === x.key))).join('')}${list.length ? '' : `<p class="an-p an-no">No lift called “${esc(q)}” in your workouts.</p>`}
    ${!tab && !q && (shown.length < list.length || (ui.anMore && list.length > FIRST)) ? `<button class="an-more" data-act="anMore">${ui.anMore ? 'Show fewer' : `Show all ${list.length} lifts`}</button>` : ''}`;
}
function liftsHTML(s, on) {
  const head = top('lifts', 'Lifts', on, clears(s, on)); if (!ui.anOpen.lifts) return `<section class="an-g">${head}</section>`;
  const tabs = T.routineTabs(state, s.lifts.map((x) => x.id)), now = !(ui.anQ || '').trim() && tabs.some((t) => t.id === ui.anTab) ? ui.anTab : '';
  return `<section class="an-g">${head}
    ${s.lifts.length > FIRST || ui.anQ ? `<label class="tr-find an-find">${I.search}<input id="anQ" type="search" aria-label="Search your lifts" placeholder="Search your lifts" value="${esc(ui.anQ || '')}" autocomplete="off" enterkeyhint="search"></label>` : ''}
    ${tabs.length ? `<div class="an-tabs" role="group" aria-label="Routines">${[{ id: '', name: 'All' }, ...tabs].map((t) => `<button data-act="anTab" data-k="${esc(t.id)}" aria-pressed="${t.id === now}" ${T.shortName(t.name) === t.name ? '' : `aria-label="${esc(t.name)}"`}>${esc(T.shortName(t.name))}</button>`).join('')}</div>` : ''}
    <div id="anLifts">${rowsHTML()}</div></section>`;
}
// The routines stay where they were scrolled to, with the picked one in sight.
function slideTabs(at) {
  const el = $('.an-tabs'); if (!el) return; if (at) el.scrollLeft = at;
  const b = el.querySelector('[aria-pressed="true"]'), x = b.offsetLeft - el.offsetLeft, room = el.clientWidth - b.offsetWidth - 48;
  if (x - el.scrollLeft < 18 || x - el.scrollLeft > room) el.scrollTo({ left: x - 48, behavior: at == null || still() ? 'auto' : 'smooth' });
}
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Another search or routine. Only the rows are drawn again, so the keyboard stays up. A search goes through everything.
function findLift(more) {
  Object.assign(ui, more); $('#anLifts').innerHTML = rowsHTML(); const q = (ui.anQ || '').trim();
  for (const b of document.querySelectorAll('.an-tabs button')) b.setAttribute('aria-pressed', b.dataset.k === (q ? '' : ui.anTab || ''));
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
  anBy: (b) => { state.ui.trends.by = b.dataset.k; redraw(b); },
  anHome: () => addToHome(notOnHome(now.seen), () => { if ($('#an')) draw(); else render(); }),
  anRows: (b) => { const t = state.ui.trends; t.rows = !t.rows; redraw(b); },
  anKg: (b) => { const t = state.ui.trends; t.kg = !t.kg; redraw(b); },
  anTab: (b) => { const q = $('#anQ'); if (q) q.value = ''; findLift({ anTab: b.dataset.k, anQ: '', anTop: null }); slideTabs($('.an-tabs').scrollLeft); },
  anApart: (b) => {
    const t = state.ui.trends, id = b.dataset.k, was = now.lifts.filter((x) => x.id === id).map((x) => x.key), joined = t.joined.filter((x) => x !== id);
    if (b.dataset.v === '0') joined.push(id); if (joined.length === t.joined.length) return; t.joined = joined;
    t.lifts = t.lifts.filter((x) => !was.includes(x[0])); ui.anHit = null; allOf(id); redraw(b);
  },
  anPick: (b) => { pick(b.dataset.k); draw(); document.querySelector(`#an [data-act="anPick"][data-k="${CSS.escape(b.dataset.k)}"]`)?.focus({ preventScroll: true }); },
  anFold: (b) => { const k = b.dataset.k; ui.anOpen[k] = !ui.anOpen[k]; if (k === 'lifts') Object.assign(ui, { anTop: null, anQ: '' }); redraw(b); },
  anMore: (b) => { ui.anMore = !ui.anMore; redraw(b); },
  anOnly: (b) => {
    const { p, k } = b.dataset, x = now.lifts.find((y) => p === 'lifts' && y.key === k); Object.assign(state.ui.trends, { body: [], lifts: [] }); ui.anHit = null;
    if (x) allOf(x.id, k); else state.ui.trends.body = T.turnOn([], k, 'w');
    save(); draw(); window.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
  },
  anSwitch: (b) => { const { p, k } = b.dataset, t = state.ui.trends, on = t[p].some((x) => x[0] === k); t[p] = (on ? T.turnOff : T.turnOn)(t[p], k, own(p)); t.solo = null; if (ui.anHit === k) ui.anHit = null; redraw(b); },
  anClear: (b) => { Object.assign(state.ui.trends, { [b.dataset.k]: [], solo: null }); ui.anHit = null; redraw(b); },
};
// Shows one exercise in every place it was done in, as far as there is a line to draw there. key: in any case this one.
function allOf(id, key) {
  const t = state.ui.trends, its = liftItems().filter((x) => x.id === id), { from, to } = now, some = its.filter((x) => x.key === key || T.within(x.line, from, to).length > 1);
  t.lifts = []; for (const x of some.length ? some : its) t.lifts = T.turnOn(t.lifts, x.key); t.solo = id;
}
const pick = (k) => { ui.anHit = k && ui.anHit !== k ? k : null; };
// The dates changed: the button at the top too.
function again() { const w = $('.an-when'); if (w) w.outerHTML = whenHTML(); draw(); }
export function setDay(el) { if (!el.value) return; pickDay(el.dataset.k, el.value); save(); again(); syncDates(); }
// From an exercise in the logbook: its line with the weight. key: in one gym or on one machine, else it is every one it was done on.
export const canCompare = (id) => setup().body.length > 0 && liftItems().some((x) => x.id === id);
export function openCompare(id, key, by) {
  const its = liftItems().filter((x) => x.id === id), one = its.filter((x) => x.key === key); let lifts = [];
  for (const x of one.length ? one : its) lifts = T.turnOn(lifts, x.key);
  state.ui.trends = { ...state.ui.trends, body: T.turnOn([], 'w', 'w'), lifts, by, solo: null }; ui.anHit = null; save(); Object.assign(ui, { tab: 'trends', tr: null }); render(); window.scrollTo(0, 0);
}

/* ---------- a finger on the chart ---------- */
export function mountTrends() {
  Object.assign(ui, { anHit: null, anQ: '', anTop: null, anOpen: {} }); draw();
  const el = $('#an'); let down = null, due = 0, last = null;
  const plotAt = (e) => e.target.closest?.('.an-plot');
  const show = (day) => { last = day; if (!due) due = requestAnimationFrame(() => { due = 0; read(last); }); };
  const dayOf = (e, plot) => now.chart.dayAt(e.clientX - plot.getBoundingClientRect().left);
  const done = () => { down = null; if (last != null) show(null); };
  el.addEventListener('pointerdown', (e) => { const plot = plotAt(e); if (!plot || (e.pointerType === 'mouse' && e.button)) return; down = { plot, x: e.clientX, y: e.clientY, moved: false }; show(dayOf(e, plot)); });
  el.addEventListener('pointermove', (e) => {
    const plot = down?.plot || (e.pointerType === 'mouse' && plotAt(e)); if (!plot?.isConnected) { if (e.pointerType === 'mouse' && last != null) show(null); return; }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
    show(dayOf(e, plot));
  });
  el.addEventListener('pointerup', (e) => {
    const d = down; if (!d) return; const r = d.plot.getBoundingClientRect(); done();
    if (d.moved || !now.chart.over.length) return;
    const was = ui.anHit; pick(now.chart.near(e.clientX - r.left, e.clientY - r.top)); if (ui.anHit !== was) draw();
  });
  el.addEventListener('pointercancel', done); el.addEventListener('pointerleave', () => { if (!down) done(); });
  window.addEventListener('pointerup', done);
  el.addEventListener('input', (e) => { if (e.target.matches('[data-read]')) show(+e.target.value); if (e.target.id === 'anQ') findLift({ anQ: e.target.value }); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'anQ') e.target.blur(); });
  el.addEventListener('focusout', (e) => { if (e.target.matches('[data-read]')) show(null); });
  let wide = innerWidth; const size = () => { if (innerWidth !== wide) { wide = innerWidth; draw(); } };
  window.addEventListener('resize', size);
  rt.disposeChart = () => { window.removeEventListener('resize', size); window.removeEventListener('pointerup', done); cancelAnimationFrame(due); now = null; };
}
