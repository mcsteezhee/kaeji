// The blob: a small pet that lives in the app. It stands on cards, peeks from behind them, walks, climbs and naps, and
// when something is logged it cheers from where it is. There is only ever one. What it says is in src/lib/pet.js.
//
// It must never be in the way. Before it goes anywhere it checks that the spot, and the way there, is clear of every
// text, button, bar and chart on screen (see taken()). With no clear spot it stays hidden. It scrolls with the page.
import { state, save } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import * as B from '../../lib/pet.js';
import { plusOpen } from '../../app/plus-menu.js';
import { $, D, P, ui } from '../../app/state.js';
import { blob } from './art.js';

const W = 36, H = 36, PEEK = 21; // px. Peeking shows only the top of the blob
const recent = []; // lines said lately
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mem = () => state.ui.pet || (state.ui.pet = {});
export const petOn = () => !mem().off;
const rand = (a, b) => a + Math.random() * (b - a);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let el = null, at = null; // the element, and its spot: { x, y, kind: 'stand' | 'peek', surface: index } or null when hidden
let busy = false, run = 0, timer = 0, tab = null, mood = '', asleep = false, touched = Date.now(), arrived = Date.now(), pokes = [], bubble = null, bubbleT = 0;

/* ---------- where it may go ---------- */
const origin = () => $('#app').getBoundingClientRect();
const box = (r, o) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });

// Everything on screen that must stay visible and tappable, relative to #app.
function taken() {
  const o = origin(), out = [], app = $('#app');
  const add = (r) => { if (r.width > 0 && r.height > 0) out.push(box(r, o)); };
  const walk = (n) => {
    if (n === el || n === bubble || n.nodeName === 'NAV') return;
    if (n.nodeType === 3) {
      if (!n.data.trim()) return;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const c of r.getClientRects()) add(c);
      return;
    }
    if (n.nodeType !== 1) return;
    const solid = !n.childNodes.length || n.matches('svg, canvas, button, a, input, select, textarea, label, summary, [data-act], [role="button"]');
    if (solid) { add(n.getBoundingClientRect()); if (n.nodeName === 'svg') return; }
    n.childNodes.forEach(walk);
  };
  app.childNodes.forEach(walk);
  return out;
}

// What it can stand on: the tops of the cards, buttons and controls on this screen, and the ruler under the header.
function surfaces() {
  const o = origin(), out = [...document.querySelectorAll('#app main > *, #app main :is(button, select, .seg, .inp)')].map((n) => box(n.getBoundingClientRect(), o));
  const band = $('#app .band'); if (band) { const b = box(band.getBoundingClientRect(), o); out.push({ ...b, y: b.y + b.h, h: 40 }); }
  return out.map((s) => ({ ...s, ok: s.h >= 24 && s.w >= W - 6 }));
}
const spotBox = (s) => (s.kind === 'peek' ? { x: s.x, y: s.y - PEEK, w: W, h: PEEK - 0.5 } : { x: s.x, y: s.y - H, w: W, h: H - 0.5 });
const safeTop = () => parseFloat(getComputedStyle(document.body, '::after').height) || 0;
function inView(s) {
  const b = spotBox(s), top = b.y + origin().top;
  return top > safeTop() + 2 && top + b.h < innerHeight - 120; // clear of the status bar, and of the tab bar with its + button
}

function spots(block = taken()) {
  const out = [];
  surfaces().forEach((c, surface) => {
    if (!c.ok) return;
    const small = c.w < W + 34, edge = small ? (c.w - W) / 2 : 10;
    for (let x = c.x + edge; x <= c.x + c.w - W - edge + 0.5; x += 14) {
      for (const kind of ['stand', 'peek']) {
        const s = { x, y: c.y, kind, surface };
        if (inView(s) && B.isFree(spotBox(s), block)) { out.push(s); break; }
      }
    }
  });
  return out;
}
const stillGood = (s) => { const c = surfaces()[s.surface]; return c?.ok && s.x >= c.x - 8 && s.x + W <= c.x + c.w + 8 && Math.abs(c.y - s.y) < 1 && B.isFree(spotBox(s), taken()); };

/* ---------- drawing ---------- */
function look(m) {
  if (!el || m === mood) return;
  mood = m; el.firstElementChild.innerHTML = blob(m);
}
function play(name, ms = 700) { // a one-off move, from the stylesheet
  const b = el?.firstElementChild; if (!b || calm()) return;
  b.className = 'pet-b'; void b.offsetWidth; b.classList.add(`do-${name}`);
  setTimeout(() => b.classList.remove(`do-${name}`), ms);
}
function put(s) {
  el.classList.toggle('peek', s.kind === 'peek');
  el.style.height = `${s.kind === 'peek' ? PEEK : H}px`;
  el.style.transform = `translate(${s.x}px, ${s.y - (s.kind === 'peek' ? PEEK : H)}px)`;
  at = s;
}
const slide = (from, to, ms) => el.firstElementChild.animate([{ transform: `translateY(${from})` }, { transform: `translateY(${to})` }], { duration: ms, easing: to === '0%' ? 'cubic-bezier(.3, 1.5, .5, 1)' : 'ease-in', fill: 'backwards' }).finished.catch(() => {});

async function rise(s) { // pops up from behind a card
  if (!el) return;
  put(s); el.hidden = false;
  if (calm()) return;
  el.classList.add('clip'); await slide('105%', '0%', 420); el?.classList.remove('clip');
}
async function duck() { // drops down behind the card
  if (!at || !el) return;
  hush();
  if (!calm()) { el.classList.add('clip'); await slide('0%', '105%', 220); }
  if (el) { el.hidden = true; el.classList.remove('clip'); }
  at = null;
}

/* ---------- getting around ---------- */
async function step(x, y, ms, cls) {
  const to = `translate(${x}px, ${y - H}px)`;
  el.classList.add(cls);
  const there = await el.animate([{ transform: el.style.transform }, { transform: to }], { duration: ms, easing: 'linear' }).finished.then(() => true, () => false);
  if (!el) return;
  if (there) el.style.transform = to;
  el.classList.remove(cls);
}
// Stops a walk or climb where it is.
function halt() {
  const moving = el?.getAnimations({ subtree: true }).filter((a) => !a.animationName) || [];
  if (at?.moving) el.style.transform = getComputedStyle(el).transform;
  moving.forEach((a) => a.cancel());
}

// A way there on foot: along the card, or down the page edge and along the other card. Null when anything is in the way.
function route(a, b, block) {
  if (a.kind !== 'stand' || b.kind !== 'stand') return null;
  const strip = (x1, x2, y) => B.isFree({ x: Math.min(x1, x2), y: y - H, w: Math.abs(x1 - x2) + W, h: H - 0.5 }, block);
  if (a.surface === b.surface) return strip(a.x, b.x, a.y) ? [[b.x, b.y, 'walk']] : null;
  const width = $('#app').clientWidth;
  for (const x of Math.abs(a.x) < width / 2 ? [-6, width - W + 6] : [width - W + 6, -6]) {
    const side = { x: x < 0 ? 0 : width - W + 6, y: Math.min(a.y, b.y) - H, w: W - 6, h: Math.abs(a.y - b.y) + H - 0.5 };
    if (strip(a.x, x, a.y) && B.isFree(side, block) && strip(x, b.x, b.y)) return [[x, a.y, 'walk'], [x, b.y, 'climb'], [b.x, b.y, 'walk']];
  }
  return null;
}

async function move() {
  const me = ++run, block = taken(), list = spots(block).filter((s) => !at || Math.hypot(s.x - at.x, s.y - at.y) > 40);
  if (!list.length) { if (at && !stillGood(at)) await duck(); return; }
  hush();
  const onFoot = at && !calm() ? list.map((s) => [s, route(at, s, block)]).filter((r) => r[1]) : [];
  const climbs = onFoot.filter((r) => r[1].length > 1), pick = any(climbs.length && Math.random() < 0.65 ? climbs : onFoot);
  if (pick && Math.random() < 0.8) {
    const [s, legs] = pick;
    for (const [x, y, how] of legs) {
      if (me !== run || !el) return;
      const [, px, py] = el.style.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px/).map(Number);
      const far = Math.abs(x - px) + Math.abs(y - H - py);
      if (far < 1) continue;
      look(how === 'climb' ? 'climb' : 'look');
      at = { ...at, x, y, moving: true };
      await step(x, y, far * (how === 'climb' ? 16 : 20), how);
    }
    if (me !== run || !el) return;
    put(s); look('idle'); play('land');
    return;
  }
  await duck();
  if (me !== run || !el) return;
  await wait(rand(300, 900));
  if (me !== run || !el || !free()) return;
  const now = spots(); if (!now.length) return;
  const stand = now.filter((s) => s.kind === 'stand');
  look('look'); await rise(any(stand.length && Math.random() < 0.7 ? stand : now)); look('idle');
}

/* ---------- its day ---------- */
const free = () => petOn() && el && !document.hidden && !$('#sheets').classList.contains('on') && !plusOpen();
const night = () => { const h = new Date().getHours(); return h >= 23 || h < 6; };

function next(ms = rand(4000, 9000)) { clearTimeout(timer); timer = setTimeout(tick, ms); }
async function tick() {
  if (!petOn()) return;
  if (busy || !free() || at?.moving) { next(2500); return; }
  busy = true;
  try { await live(); } finally { busy = false; }
}
async function live() {
  if (!at || !inView(at) || !stillGood(at)) { asleep = false; await move(); next(); return; }
  if (Date.now() - arrived > 6000 && praise()) return;
  if (calm()) { look('idle'); next(20000); return; }
  if (asleep) { if (Math.random() < 0.15 && !night()) { asleep = false; look('look'); play('stretch'); } next(9000); return; }
  if (Date.now() - touched > (night() ? 15e3 : 60e3) && Math.random() < 0.5) { asleep = true; look('sleep'); next(20000); return; }
  if (Math.random() < 0.55) { await move(); next(); return; }
  const [m, how, ms] = any([['look', 'glance', 1800], ['idle', 'stretch', 900], ['wave', 'wobble', 1100], ['idle', 'hop', 700], ['lift', 'press', 1700], ['wink', 'wobble', 1000]]);
  const me = ++run;
  look(at.kind === 'peek' ? 'look' : m); play(at.kind === 'peek' ? 'glance' : how, ms);
  await wait(ms + 200);
  if (me === run) look('idle');
  next();
}

/* ---------- talking ---------- */
function hush() { clearTimeout(bubbleT); bubble?.remove(); bubble = null; }

// Where a bubble of this size fits beside a spot without covering anything, or null.
function bubbleSpot(at, w, h, block) {
  const me = spotBox(at), width = $('#app').clientWidth;
  for (const y of [me.y + me.h - h - 2, me.y + (me.h - h) / 2, me.y - 2, me.y - h - 4]) {
    for (const x of [me.x - w - 4, me.x + me.w + 4, me.x + (me.w - w) / 2]) {
      const t = { x, y, w, h };
      if (x >= 4 && x + w <= width - 4 && y + origin().top > safeTop() && !B.hits(t, me) && B.isFree(t, block)) return t;
    }
  }
  return null;
}
function makeBubble(text) {
  hush();
  bubble = document.createElement('div'); bubble.className = 'pet-say'; bubble.textContent = text; bubble.setAttribute('aria-hidden', 'true');
  $('#app').append(bubble);
  return [bubble.offsetWidth, bubble.offsetHeight];
}
function showBubble(t, ms) {
  bubble.style.transform = `translate(${t.x}px, ${t.y}px)`; bubble.classList.add('on');
  bubbleT = setTimeout(hush, ms);
}
// Says it from where it is. With no clear space for the bubble it stays quiet.
function say(text, ms = 2600) {
  if (!at) return;
  const t = bubbleSpot(at, ...makeBubble(text), taken());
  if (t) showBubble(t, ms); else hush();
}

function confetti() {
  if (calm() || !el) return;
  const bits = document.createElement('span'); bits.className = 'pet-bits';
  bits.innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="--x:${Math.round(rand(-46, 46))}px;--y:${Math.round(rand(-52, -14))}px;--r:${Math.round(rand(-300, 300))}deg;--d:${(i % 4) * 40}ms" class="c${i % 3}"></i>`).join('');
  el.append(bits); setTimeout(() => bits.remove(), 1700);
}

const MOVE = { lift: ['press', 1700], cool: ['wobble', 900], dizzy: ['spin', 900], wink: ['wobble', 900], party: ['hop', 700], happy: ['hop', 700], wow: ['hop', 700], chew: ['squash', 500] };

// The blob on screen reacts: it wakes, comes to a clear spot if it isn't in one, and says its line.
async function cheer(line, m, bits) {
  const me = ++run; clearTimeout(timer); halt();
  const mine = () => me === run && petOn() && el;
  // wait for the screen to settle, for an open sheet to close, and for a move that was under way to stop
  await wait(450);
  for (let i = 0; i < 100 && mine() && (busy || !free()); i++) await wait(150);
  if (!mine() || busy || !free()) { if (mine()) next(); return; }
  busy = true; asleep = false; touched = Date.now();
  try {
    const [w, h] = makeBubble(line), block = taken(), o = origin(), msg = $('#toast');
    if (msg.classList.contains('on')) { const b = box(msg.getBoundingClientRect(), o); block.push({ x: b.x - 6, y: b.y - 24, w: b.w + 12, h: b.h + 48 }); }
    const fits = (s) => inView(s) && B.isFree(spotBox(s), block) && bubbleSpot(s, w, h, block);
    if (!at || at.moving || !fits(at)) {
      const all = spots(block), good = all.filter(fits), stand = good.filter((s) => s.kind === 'stand');
      const to = any(stand.length ? stand : good.length ? good : all);
      if (!to) { hush(); return; }
      if (at) { const b = bubble; bubble = null; await duck(); bubble = b; }
      if (!mine()) return;
      look('look'); await rise(to);
      if (!mine()) return;
    }
    look(m); play(...(MOVE[m] || MOVE.happy));
    const t = bubbleSpot(at, w, h, block);
    if (t && bubble) showBubble(t, 3600); else hush();
    if (bits) confetti();
    if (MOVE[m] && !calm()) setTimeout(() => { if (mine()) play(...MOVE[m]); }, 1900);
    setTimeout(() => { if (mine()) look('idle'); }, 3800);
  } finally { busy = false; next(6500); }
}

/* ---------- called by the app ---------- */
const news = () => B.weekNews(D.weeks, P(), C.weekStartOf(C.todayKey(), P().weekStart));

// After something was logged. extra: { date, meal }
export function petReact(event, extra = {}) {
  if (!petOn()) return;
  const today = C.todayKey(), date = extra.date || today, p = P(), weekStart = C.weekStartOf(today, p.weekStart);
  const r = B.reaction(event, {
    today, date, meal: extra.meal, meals: (state.food[date] || []).map((x) => x.meal), pick: Math.random(), weekStart, goalW: p.goalW,
    streak: B.streak(state, today), news: event === 'weight' ? news() : null, weighIns: D.weeks.find((w) => w.start === weekStart)?.n || 0,
  }, mem());
  if (r.key === 'toward' || r.key === 'goal') mem().praised = today;
  save();
  cheer(B.pickLine(r.key, recent).replace('{n}', r.n), r.mood, r.confetti);
}

// A good week, brought up by itself on Today or Trends: once a day at most. True when it had something to say.
function praise() {
  const today = C.todayKey();
  if (!['home', 'trends'].includes(ui.tab) || mem().praised === today || !news()) return false;
  mem().praised = today; save();
  cheer(B.pickLine('toward', recent), 'happy', true);
  return true;
}

function poke() {
  const now = Date.now(); touched = now; run++;
  pokes = [...pokes.filter((t) => now - t < 3000), now];
  const lots = pokes.length >= 5, was = asleep; asleep = false;
  if (lots) pokes = [];
  const [m, how] = lots ? ['dizzy', 'spin'] : was ? ['wow', 'hop'] : at.kind === 'peek' ? ['wow', 'hop'] : any([['happy', 'hop'], ['wink', 'wobble'], ['cool', 'hop'], ['lift', 'press'], ['wave', 'wobble'], ['happy', 'spin'], ['wow', 'squash']]);
  look(m); play(how, how === 'press' ? 1700 : 900);
  const line = B.pickLine(lots ? 'pokeLots' : was ? 'wake' : 'poke', recent);
  say(line);
  const me = run;
  setTimeout(() => { if (me === run) look('idle'); }, 2200);
  next(4500);
}

// After every render: the screen was redrawn, so put the blob back, or move it if its spot is gone.
export function mountPet() {
  if (!petOn()) { hush(); run++; clearTimeout(timer); el?.remove(); el = null; at = null; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'pet'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="pet-b"></div>'; mood = ''; look('idle');
    el.addEventListener('click', () => { if (at && !at.moving) poke(); });
  }
  run++; hush(); halt(); el.className = '';
  $('#app').append(el);
  if (at && (tab !== ui.tab || at.moving || !stillGood(at))) { at = null; el.hidden = true; }
  if (tab !== ui.tab) touched = arrived = Date.now();
  tab = ui.tab;
  if (at) put(at);
  next(at ? undefined : 900);
}

// Once a day, a short hello, only if there is room for it.
export function greet() {
  const m = mem(), today = C.todayKey();
  if (!petOn() || m.visit === today) return;
  const away = m.visit ? C.daysBetween(m.visit, today) : 0;
  m.visit = today; save();
  const hello = (tries) => {
    if (!free() || !at || at.moving) { if (tries) setTimeout(() => hello(tries - 1), 1500); return; }
    look('wave'); play('wobble', 1100); say(B.pickLine(B.greetingKey(new Date().getHours(), away), recent));
    setTimeout(() => { if (mood === 'wave') look('idle'); }, 2400);
  };
  setTimeout(() => hello(6), 4500);
}

export function togglePet(on) { mem().off = !on; save(); }

// The switch, shown on the Settings screen.
export const petCard = () => `<section class="card pet-set"><div class="pet-set-b">${blob(petOn() ? 'happy' : 'sleep')}</div>
  <div><h2>The blob</h2><p class="muted sm">Hangs around the app and cheers when you log. It keeps clear of your numbers and buttons.</p></div>
  <div class="seg sm" role="group" aria-label="The blob">${[['1', 'On'], ['', 'Off']].map(([v, l]) => `<button class="chip ${petOn() === !!v ? 'on' : ''}" data-act="pet" data-v="${v}" aria-pressed="${petOn() === !!v}">${l}</button>`).join('')}</div></section>`;

let scrollT = 0;
addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => { if (free() && !at?.moving && (!at || !inView(at))) next(700); }, 500); }, { passive: true });
