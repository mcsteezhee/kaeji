// The blob: a small pet that lives in the app. It stands on cards, peeks from behind them, walks along them and naps, and
// when something is logged it cheers from where it is. There is only ever one. What it says is in src/lib/pet.js.
//
// It must never be in the way. Before it goes anywhere it checks that the spot, and the way there, is clear of every
// text, button, bar and chart on screen (see taken()). With no clear spot it stays hidden. It scrolls with the page.
//
// The page being redrawn is no reason for it to react: it carries on with what it was doing, asleep or awake, for as long
// as its edge is still there (see settle()). Only a tap on it, a log or another tab wakes it.
//
// Around the streak it now and then puts on a show (scenes.js), and at 10, 30 and 100 days it gets a new outfit. The
// outfits are a surprise, so nothing in the app may mention them beforehand.
import { state, save } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import * as B from '../../lib/pet.js';
import { SHORTS, drawScene, keepOutfit, stageFor, streakInfo } from '../../lib/streak.js';
import { plusOpen } from '../../app/plus-menu.js';
import { $, D, P, ui } from '../../app/state.js';
import { bed, blob, fire } from './art.js';
import { drawMood, flow } from './motion.js';
import { SCENES, evolve } from './scenes.js';

const W = 36, H = 36, PEEK = 21; // px. Peeking shows only the top of the blob
const recent = []; // lines said lately
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mem = () => state.ui.pet || (state.ui.pet = {});
const BLOB = false; // switched off for everyone since 1.78.1, until it is decided whether it stays. true brings all of it back, with everyone's own On or Off.
export const petOn = () => BLOB && !mem().off;
const mayRoam = () => petOn() && ui.tab === 'home'; // it lives on Home; Settings only has its On/Off card
const wears = (stage) => ({ shades: stage > 0, cape: stage > 1, crown: stage > 2 });
export const outfit = () => wears(mem().stage || 0); // kept until the streak ends, see keepOutfit()
const streak = () => streakInfo(state, C.todayKey(), P().weekStart);
const rand = (a, b) => a + Math.random() * (b - a);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let el = null, at = null; // the element, and its spot: { x, y, kind: 'stand' | 'peek', surface: index } or null when hidden
let busy = false, run = 0, timer = 0, tab = null, mood = '', asleep = false, touched = Date.now(), arrived = Date.now(), pokes = [], bubble = null, bubbleT = 0;
let trip = null, away = 0; // the walk under way: { x0, x1, t0, ms }, and since when it has slept out of view
const lens = {}; // where its sunglasses are, see drawMood()
let show = null; // the stage of the scene being played

/* ---------- where it may go ---------- */
const origin = () => $('#app').getBoundingClientRect();
const box = (r, o) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });

// Everything on screen that must stay visible and tappable, relative to #app. The text and icons inside a button are listed
// on their own, so the empty part of a wide one is treated more lightly: a whole card, like a small icon button, can be
// passed but not stood on (`pass`), and a row with nothing drawn around it is left out. Taps go through the blob there, see `rows` and put().
let rows = [];
function taken() {
  const o = origin(), out = [], app = $('#app');
  const add = (r, pass) => { if (r.width > 0 && r.height > 0) out.push({ ...box(r, o), pass }); };
  const walk = (n) => {
    if (n === el || n === bubble || n.id === 'pet-fx' || n.nodeName === 'NAV') return;
    if (n.nodeType === 3) {
      if (!n.data.trim()) return;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const c of r.getClientRects()) add(c);
      return;
    }
    if (n.nodeType !== 1) return;
    if (n.matches('.pb')) { add(n.parentNode.getBoundingClientRect()); return; } // its canvas is bigger than it looks
    const solid = !n.childNodes.length || n.matches('svg, canvas, button, a, input, select, textarea, label, summary, [data-act], [role="button"]');
    if (solid) {
      const r = n.getBoundingClientRect(), broad = r.width >= 120 && n.matches('button, a, [data-act], [role="button"]');
      if (broad && r.height < 56 && !hasEdge(n)) rows.push(box(r, o)); else add(r, (broad && r.height >= 56) || !!n.closest('.icon-btn'));
      if (n.nodeName === 'svg') return;
    }
    if (n.matches('details:not([open])')) { walk(n.querySelector('summary')); return; } // some browsers give what is folded away a place too
    n.childNodes.forEach(walk);
  };
  rows = []; app.childNodes.forEach(walk);
  return out;
}

// What it can stand on: the tops of the cards, buttons and controls on this screen, and the ruler under the body fat. Only
// where there is an edge to see: a row that merely holds other things would leave it standing in mid-air.
const seen = (c) => c !== 'transparent' && !/[,/] ?0\)$/.test(c);
function hasEdge(n) {
  const c = getComputedStyle(n);
  return (parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== 'none' && seen(c.borderTopColor)) || (seen(c.backgroundColor) && c.backgroundColor !== getComputedStyle(document.body).backgroundColor);
}
// What an edge is, whatever day or range it shows, to find it again once the page was redrawn.
const nameOf = (n) => { const { act, meal, n: by, v, k } = n.dataset; return [n.nodeName, n.classList[0], n.classList[1] === 'on' ? '' : n.classList[1], act, meal, by, v, k].join(); };
function surfaces() {
  const o = origin(), out = [...document.querySelectorAll('#app main > *, #app main :is(button, select, .seg, .inp)')].map((n) => ({ ...box(n.getBoundingClientRect(), o), edge: !n.disabled && hasEdge(n), name: nameOf(n) }));
  const band = $('#app .band'); if (band?.offsetHeight) { const b = box(band.getBoundingClientRect(), o); out.push({ ...b, y: b.y + b.h, h: 40, edge: true, name: 'band' }); }
  return out.map((s) => ({ ...s, ok: s.edge && s.h >= 24 && s.w >= W - 6 }));
}
const wide = () => (outfit().cape ? 3 : 0); // the cape reaches past its sides
const spotBox = (s, by = wide()) => (s.kind === 'peek' ? { x: s.x - by, y: s.y - PEEK, w: W + by * 2, h: PEEK - 0.5 } : { x: s.x - by, y: s.y - H, w: W + by * 2, h: H - 0.5 });
const safeTop = () => $('.pgt')?.getBoundingClientRect().bottom || parseFloat(getComputedStyle(document.body, '::after').height) || 0; // the names stay at the top while scrolling
function inView(s) {
  const b = spotBox(s), top = b.y + origin().top;
  return top > safeTop() + 2 && top + b.h < innerHeight - 120; // clear of the clock and the names at the top, and of Home, Trends and + at the bottom
}

function spots(block = taken()) {
  const out = [];
  surfaces().forEach((c, surface) => {
    if (!c.ok) return;
    const small = c.w < W + 34, edge = small ? (c.w - W) / 2 : 10;
    for (let x = c.x + edge; x <= c.x + c.w - W - edge + 0.5; x += 14) {
      for (const kind of ['stand', 'peek']) {
        const s = { x, y: c.y, kind, surface, name: c.name };
        if (inView(s) && B.isFree(spotBox(s), block)) { out.push(s); break; }
      }
    }
  });
  return out;
}
const stillGood = (s) => { const c = surfaces()[s.surface]; return c?.ok && s.x >= c.x - 8 && s.x + W <= c.x + c.w + 8 && Math.abs(c.y - s.y) < 1 && B.isFree(spotBox(s), taken()); };

// The same spot after the page changed: on the edge it was on, wherever that is now, or on another one at the same height.
// When something is a little in the way there ("Yesterday" is wider than "Today"), it shuffles aside. Null when there is no room.
function refind(s) {
  const block = taken(), near = surfaces().map((c, surface) => ({ ...c, surface, far: Math.abs(c.y - s.y) }))
    .filter((c) => c.ok && s.x >= c.x - 8 && s.x + W <= c.x + c.w + 8 && (c.name === s.name || c.far < 1)).sort((a, b) => a.far - b.far);
  const c = near.find((n) => n.name === s.name) || near[0]; if (!c) return null;
  for (let by = 0; by <= 40; by += 2) for (const x of by ? [s.x - by, s.x + by] : [s.x]) {
    const to = { ...s, x, y: c.y, surface: c.surface, name: c.name };
    if ((!by || (x >= c.x + 4 && x + W <= c.x + c.w - 4)) && B.isFree(spotBox(to), block)) return to;
  }
  return null;
}

/* ---------- drawing ---------- */
function look(m) {
  if (!el) return;
  const wear = outfit();
  if (m === 'cool' && !wear.shades) m = 'flex'; // sunglasses are earned
  if (m === 'flex' && at && !show) { const b = spotBox(at); if (at.kind === 'peek' || !B.isFree({ ...b, x: b.x - 5, w: b.w + 10 }, taken())) m = 'happy'; } // flexing is wider
  el.classList.remove('rest');
  if (m === mood) return;
  mood = m; el.toggleAttribute('data-crown', wear.crown); drawMood(el.firstElementChild, m, wear, lens, calm() || el.hidden); flow(el.firstElementChild);
}
function play(name, ms = 700) { // a one-off move, from the stylesheet
  const b = el?.firstElementChild; if (!b || calm()) return;
  b.className = 'pet-b'; void b.offsetWidth; b.classList.add(`do-${name}`); flow(b);
  setTimeout(() => b.classList.remove(`do-${name}`), ms);
}
function put(s) {
  el.classList.toggle('peek', s.kind === 'peek');
  el.classList.toggle('thru', rows.some((r) => B.hits(r, spotBox(s))));
  el.style.height = `${s.kind === 'peek' ? PEEK : H}px`;
  el.style.transform = `translate(${s.x}px, ${s.y - (s.kind === 'peek' ? PEEK : H)}px)`;
  at = s;
}
const slide = (from, to, ms) => el.firstElementChild.animate([{ transform: `translateY(${from})` }, { transform: `translateY(${to})` }], { duration: ms, easing: to === '0%' ? 'cubic-bezier(.3, 1.5, .5, 1)' : 'ease-in', fill: 'backwards' }).finished.catch(() => {});

async function rise(s) { // pops up from behind a card
  if (!el) return;
  put(s); el.hidden = false;
  if (calm()) return;
  flow(el.firstElementChild); el.classList.add('clip'); await slide('105%', '0%', 420); el?.classList.remove('clip');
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
  trip = { x0: +el.style.transform.match(/translate\((-?[\d.]+)px/)[1], x1: x, t0: performance.now(), ms };
  el.classList.add(cls); flow(el.firstElementChild);
  const there = await el.animate([{ transform: el.style.transform }, { transform: to }], { duration: ms, easing: 'linear' }).finished.then(() => true, () => false);
  if (!el) return;
  if (there) el.style.transform = to;
  el.classList.remove(cls);
}
// Stops a walk where it is. Worked out from the time, as a page that was just redrawn no longer has the blob in it.
function halt() {
  const moving = el?.getAnimations({ subtree: true }).filter((a) => !a.animationName) || [];
  if (at?.moving) {
    const x = trip.x0 + (trip.x1 - trip.x0) * Math.min(1, (performance.now() - trip.t0) / trip.ms);
    at = { ...at, x, moving: false }; el.style.transform = `translate(${x}px, ${at.y - H}px)`;
  }
  moving.forEach((a) => a.cancel());
}
async function walkTo(s, me) {
  look('look'); at = { ...at, x: s.x, moving: true };
  const [, px] = el.style.transform.match(/translate\((-?[\d.]+)px/).map(Number);
  await step(s.x, s.y, Math.abs(s.x - px) * 20, 'walk');
  if (me !== run || !el) return;
  put(s); went(s); look('idle'); play('land');
}

// The page changed around it: it stays on its edge and carries on, or leaves at once when it would be in the way there.
function settle() {
  const to = at.moving ? at.x : null, me = ++run;
  hush(); halt(); el.className = '';
  const goal = to != null && refind({ ...at, x: to }), here = refind(at);
  if (goal && walkable({ ...goal, x: at.x }, goal, taken())) {
    const x = at.x; put({ ...goal, x });
    at = { ...at, x: goal.x, moving: true }; trip = { x0: x, x1: x, t0: 0, ms: 1 }; // it stands still until the walk that was stopped has ended
    setTimeout(() => { if (me === run && el) walkTo(goal, me); }, 30);
  } else if (here) { put(here); look(pose()); } else { el.hidden = true; at = null; }
}

// Whether it can walk from one spot to the other: along the same edge, with nothing in the way.
function walkable(a, b, block) {
  if (a.kind !== 'stand' || b.kind !== 'stand' || a.surface !== b.surface) return false;
  return B.isFree({ x: Math.min(a.x, b.x) - wide(), y: a.y - H, w: Math.abs(a.x - b.x) + W + wide() * 2, h: H - 0.5 }, block.filter((o) => !o.pass));
}

let been = [], walks = 0; // its last few spots on this screen, and how many walks it took in a row
const went = (s) => { been = [...been.slice(-3), { x: s.x, y: s.y }]; };

async function move() {
  const me = ++run, block = taken(), list = spots(block).filter((s) => !at || Math.hypot(s.x - at.x, s.y - at.y) > 40);
  if (!list.length) { if (at && !stillGood(at)) await duck(); return; }
  hush();
  // Mostly it walks along the edge it is on. After two walks in a row, or with no room to walk, it ducks and pops up on
  // another edge. When it had no room to walk, that is one where it does, or it would keep popping up.
  const near = at && !asleep && !calm() && walks < 2 && Math.random() < 0.85 ? list.filter((c) => walkable(at, c, block)) : [];
  if (near.length) {
    const s = B.pickSpot(near, been);
    walks++; await walkTo(s, me);
    return;
  }
  const stuck = !walks; walks = 0;
  const roomy = (c) => list.some((d) => Math.abs(d.x - c.x) > 40 && walkable(c, d, block));
  const only = (all, f) => { const some = all.filter(f); return some.length ? some : all; };
  const s = B.pickSpot(only(only(list, (c) => c.surface !== at?.surface), (c) => !stuck || roomy(c)), been);
  await duck();
  if (me !== run || !el) return;
  await wait(rand(300, 900));
  if (me !== run || !el || !free()) return;
  const now = spots(); if (!now.length) return;
  const to = stillGood(s) && inView(s) ? s : B.pickSpot(now, been);
  went(to); look(asleep ? 'doze' : 'look'); await rise(to); if (me === run) look(pose());
}

/* ---------- its day ---------- */
// The pillow and the blanket reach a little past its sides.
const roomToLie = () => { const c = surfaces()[at.surface]; return at.kind === 'stand' && at.x - 3 >= c.x && at.x + W + 3 <= c.x + c.w && B.isFree(spotBox(at, 3), taken()); };
const pose = () => (!asleep ? 'idle' : roomToLie() ? 'sleep' : 'doze'); // when it isn't doing anything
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
  if (Date.now() - arrived > 800 && showDue()) { perform(); return; }
  if (at && !stillGood(at)) settle();
  if (asleep && at && !inView(at)) { // scrolled away: it sleeps on, and only gets up to come along once nobody has seen it for a while
    away = away || Date.now();
    if (Date.now() - away < 30e3) { next(6000); return; }
    asleep = false;
  }
  away = 0;
  if (!at || !inView(at)) { await move(); next(); return; }
  if (!asleep && Date.now() - arrived > 6000 && praise()) return;
  if (calm()) { look('idle'); next(20000); return; }
  if (asleep) { if (Date.now() - touched > 120e3) { el.classList.add('rest'); next(60000); return; } if (Math.random() < 0.15 && !night()) { asleep = false; look('look'); play('stretch'); } next(9000); return; }
  if (Date.now() - touched > (night() ? 15e3 : 60e3) && Math.random() < 0.5) { asleep = true; look(pose()); next(20000); return; }
  if (Math.random() < 0.55) { await move(); next(); return; }
  const [m, how, ms] = any([['look', 'glance', 1800], ['idle', 'stretch', 900], ['wave', 'wobble', 1100], ['idle', 'hop', 700], ['lift', 'press', 1700], ['wink', 'wobble', 2200], ['flex', 'squash', 2600], ['flex', 'hop', 2600]]);
  const me = ++run;
  look(at.kind === 'peek' ? 'look' : m); play(at.kind === 'peek' ? 'glance' : how, ms);
  if (mood === 'flex' && Math.random() < 0.35) say(B.pickLine('flex', recent), 2400);
  await wait(ms + 200);
  if (me === run) look('idle');
  next();
}

/* ---------- talking ---------- */
function hush() { clearTimeout(bubbleT); bubble?.remove(); bubble = null; }

// Where a bubble of this size fits beside a spot without covering anything, or null.
// `props` are boxes of things around the blob that the bubble has to sit beside too.
function bubbleSpot(at, w, h, block, props = []) {
  const me = spotBox(at), width = $('#app').clientWidth;
  const right = Math.max(me.x + me.w, ...props.map((b) => b.x + b.w)); me.x = Math.min(me.x, ...props.map((b) => b.x)); me.w = right - me.x;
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
function say(text, ms = 2600, props) {
  if (!at) return;
  const t = bubbleSpot(at, ...makeBubble(text), taken(), props);
  if (t) showBubble(t, ms); else hush();
}

function confetti() {
  if (calm() || !el) return;
  const bits = document.createElement('span'); bits.className = 'pet-bits';
  bits.innerHTML = Array.from({ length: 12 }, (_, i) => `<i style="--x:${Math.round(rand(-46, 46))}px;--y:${Math.round(rand(-52, -14))}px;--r:${Math.round(rand(-300, 300))}deg;--d:${(i % 4) * 40}ms" class="c${i % 3}"></i>`).join('');
  el.append(bits); setTimeout(() => bits.remove(), 1700);
}

const MOVE = { flex: ['squash', 500], lift: ['press', 1700], cool: ['wobble', 900], dizzy: ['spin', 900], wink: ['wobble', 900], party: ['hop', 700], happy: ['hop', 700], wow: ['hop', 700], chew: ['squash', 500] };

// taken(), and the message at the bottom while it shows.
function blocked() {
  const block = taken(), msg = $('#toast');
  if (msg.classList.contains('on')) { const b = box(msg.getBoundingClientRect(), origin()); block.push({ x: b.x - 6, y: b.y - 24, w: b.w + 12, h: b.h + 48 }); }
  return block;
}

// The blob on screen reacts: it wakes, comes to a clear spot if it isn't in one, and says its line.
async function cheer(line, m, bits) {
  stopShow();
  const me = ++run; clearTimeout(timer); halt();
  const mine = () => me === run && petOn() && el;
  // wait for the screen to settle, for an open sheet to close, and for a move that was under way to stop
  await wait(450);
  for (let i = 0; i < 100 && mine() && (busy || !free()); i++) await wait(150);
  if (!mine() || busy || !free()) { if (mine()) next(); return; }
  busy = true; asleep = false; touched = Date.now();
  try {
    const [w, h] = makeBubble(line), block = blocked();
    const fits = (s) => inView(s) && B.isFree(spotBox(s), block) && bubbleSpot(s, w, h, block);
    if (!at || at.moving || !fits(at)) {
      const all = spots(block), good = all.filter(fits), stand = good.filter((s) => s.kind === 'stand');
      const to = any(stand.length ? stand : good.length ? good : all);
      if (!to) { hush(); if (at) look('idle'); return; }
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

/* ---------- shows ---------- */
const newOutfit = (s) => s.done && stageFor(s.n) > (mem().stage || 0);

// Is there something to play now? Only once food is logged that day. It waits for Today, where the blob is. Which scene, if any, is drawn once a day.
function showDue() {
  if (show || ui.tab !== 'home') return false;
  const s = streak(), today = C.todayKey(), m = mem();
  if (!s.done) return false;
  if (newOutfit(s)) return !!at || spots().length > 0;
  if (calm()) return false;
  if (m.scene?.d !== today) { m.scene = { d: today, k: s.n > 1 ? drawScene(m) : null }; save(); }
  return !!m.scene.k && !!findPlace(m.scene.k);
}

// Where the scene fits right now: { kind, x, f, c, y }. When it doesn't, one of the short ones may.
function findPlace(kind) {
  const chip = $('#app .stk'), card = chip?.closest('.card'); if (!card) return null;
  const o = origin(), f = box(chip.querySelector('svg').getBoundingClientRect(), o), c = box(card.getBoundingClientRect(), o), g = { f, c, y: c.y }, block = blocked(), width = $('#app').clientWidth;
  if (!inView({ x: c.x, y: c.y, kind: 'stand' })) return null;
  const clear = (x, y, w, h) => x >= 2 && x + w <= width - 2 && y + o.top > safeTop() && B.isFree({ x, y, w, h }, block);
  for (const k of [kind, ...SHORTS.filter((n) => n !== kind)]) { const x = SCENES[k].place(g, clear); if (x != null) return { kind: k, x, ...g }; }
  return null;
}

const STOP = new Error('stopped');
function stopShow() { show?.end(); }

// The stage a scene plays on. Everything it adds goes when it ends, however it ends.
function makeStage(place, n) {
  const me = run, timers = new Set(), over = [], body = el.firstElementChild, on = () => me === run && !!el;
  const fx = document.createElement('div'); fx.id = 'pet-fx'; fx.setAttribute('aria-hidden', 'true'); $('#app').append(fx);
  const s = {
    ...place, body, n, box: (e) => box(e.getBoundingClientRect(), origin()), look, play,
    wait: async (ms) => { await wait(ms); if (!on()) throw STOP; },
    to: async (e, frames, ms, easing = 'ease-out', opt = {}) => {
      const ok = await e.animate(frames, { duration: ms, easing, fill: 'both', ...opt }).finished.then(() => true, () => false);
      if (!on() || !ok) throw STOP;
    },
    go: (e, ...a) => (e ? s.to(e, ...a) : Promise.resolve()).catch(() => {}), // in the background
    every: (ms, f) => { timers.add(setInterval(() => (on() ? f() : s.quiet()), ms)); },
    quiet: () => { timers.forEach(clearInterval); timers.clear(); },
    frames: (ms, draw) => new Promise((ok, no) => { // draw(ms so far) on every frame
      const t0 = performance.now(), f = () => { if (!on()) { no(STOP); return; } const t = Math.min(ms, performance.now() - t0); draw(t); if (t < ms) requestAnimationFrame(f); else ok(); };
      f();
    }),
    still: (e = body) => e.getAnimations().forEach((a) => { if (!a.animationName) a.cancel(); }),
    add: (html, behind = false, into = fx) => {
      const t = document.createElement('template'); t.innerHTML = html.trim(); const e = t.content.firstChild;
      if (behind) fx.style.zIndex = 1;
      into.append(e); return e;
    },
    dot: (x, y, size, into) => s.add(`<i class="pet-spk" style="left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px"></i>`, false, into),
    sparks: (x, y, count, far = 22, size = 4, into = fx) => {
      for (let i = 0; i < count; i++) { const e = s.dot(x, y, size, into), a = rand(0, 6.3), d = rand(far / 2, far); s.go(e, [{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d * 0.7}px) scale(.3)`, opacity: 0 }], rand(400, 800)).then(() => e.remove()); }
    },
    ember: (x, y, dx, dy, ms = 800) => { const e = s.dot(x, y, 3); s.go(e, [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px)`, opacity: 0 }], ms).then(() => e.remove()); },
    spark: async (x1, y1, x2, y2, ms, high) => { // a small flame that jumps from one place to another
      const e = s.add(`<svg class="pet-fly" viewBox="0 0 40 47">${fire}</svg>`), spin = x2 > x1 ? 360 : -360;
      await s.to(e, Array.from({ length: 15 }, (_, i) => { const t = i / 14; return { transform: `translate(${x1 + (x2 - x1) * t - 6}px, ${y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * high - 7}px) rotate(${t * spin}deg)` }; }), ms, 'cubic-bezier(.4, 0, .6, 1)');
      e.remove();
    },
    say: async (key, ms, ...also) => {
      const props = [...fx.children].filter((e) => !e.matches('.pet-spk, .pet-puff')).map(s.box);
      say(B.pickLine(key, recent).replace('{n}', n), ms, [...props, ...also]); await s.wait(ms); hush();
    },
    run: async (x, ms) => { at = { ...at, x, moving: true }; await step(x, at.y, ms, 'run'); if (!on()) throw STOP; put({ ...at, moving: false }); },
    number: () => s.box($('#app .stk b')),
    flare: () => { const c = $('#app .stk'); c.classList.remove('flare'); void c.offsetWidth; c.classList.add('flare'); },
    visible: () => !!at && !el.hidden, here: () => ({ x: at.x, y: spotBox(at).y - (at.kind === 'peek' ? 7 : 0) }), screen: () => (at && !el.hidden ? body.getBoundingClientRect() : null),
    hide: () => { el.style.visibility = 'hidden'; },
    overlay: (html) => { const e = s.add(html, false, document.body); e.setAttribute('aria-hidden', 'true'); e.addEventListener('click', stopShow); over.push(e); return e; },
  };
  s.end = () => {
    if (show !== s) return;
    show = null; busy = false; run++; s.quiet(); hush(); halt(); fx.remove();
    over.forEach((e) => { e.style.pointerEvents = 'none'; e.animate([{ opacity: 1 }, { opacity: 0 }], 200).finished.catch(() => {}).then(() => e.remove()); });
    touched = Date.now();
    if (el) { el.style.visibility = ''; el.classList.remove('walk', 'run', 'clip'); if (at?.moving) at = { ...at, moving: false }; mood = ''; look('idle'); }
    next(5000);
  };
  return s;
}

// Plays what is due. `instead` is the usual reaction, for when there turns out to be no room.
async function perform(instead) {
  stopShow();
  const me = ++run; clearTimeout(timer); halt();
  const mine = () => me === run && petOn() && el;
  await wait(450);
  for (let i = 0; i < 100 && mine() && (busy || !free()); i++) await wait(150);
  if (!mine()) return;
  if (busy || !free() || !showDue()) { if (instead) instead(); else next(); return; }
  const info = streak(), m = mem(), today = C.todayKey();
  if (newOutfit(info)) {
    const from = outfit(), stage = stageFor(info.n), line = () => B.pickLine(`outfit${stage}`, recent);
    const wear = () => { m.stage = stage; m.scene = { d: today, k: null }; save(); mood = ''; };
    if (calm()) { wear(); cheer(line(), 'happy'); return; }
    busy = true; asleep = false;
    if (!at || at.moving || !inView(at) || !stillGood(at)) { const list = spots(); if (list.length) { look('look'); await rise(any(list)); } }
    if (!mine()) { busy = false; return; }
    const chip = $('#app .stk svg'), s = show = makeStage({ f: chip && box(chip.getBoundingClientRect(), origin()) }, info.n);
    await evolve(s, { stage, from, to: wears(stage), count: info.n, caption: 'days in a row', onNew: wear }).catch(stopped);
    if ((m.stage || 0) < stage) wear(); // skipped before the reveal
    if (show === s) s.end();
    if (petOn() && !show) cheer(line(), 'happy');
    return;
  }
  const place = findPlace(m.scene.k), surface = surfaces().findIndex((c) => Math.abs(c.y - place.y) < 1 && Math.abs(c.w - place.c.w) < 1);
  busy = true; asleep = false; m.scene.k = null; save();
  const s = show = makeStage(place, info.n);
  try {
    await goTo({ x: place.x, y: place.y, kind: 'stand', surface }, s);
    await SCENES[place.kind].play(s, info.n, place.x);
  } catch (e) { stopped(e); }
  if (show === s) s.end();
}
function stopped(e) { if (e !== STOP) console.error(e); }

// To its mark: on foot when the way is clear, else down behind the card and up again there.
async function goTo(to, s) {
  if (!at || at.moving || el.hidden || !walkable(at, to, taken())) { if (at) await duck(); await s.wait(150); look('look'); await rise(to); await s.wait(200); return; }
  const far = Math.abs(to.x - at.x);
  if (far >= 1) { look('look'); at = { ...at, x: to.x, moving: true }; await step(to.x, to.y, far * 14, 'walk'); await s.wait(0); }
  put(to);
}

/* ---------- called by the app ---------- */
const news = () => B.weekNews(D.weeks, P(), C.weekStartOf(C.todayKey(), P().weekStart));

// After something was logged. extra: { date, meal }
export function petReact(event, extra = {}) {
  if (!petOn()) return;
  const today = C.todayKey(), date = extra.date || today, p = P(), weekStart = C.weekStartOf(today, p.weekStart);
  const r = B.reaction(event, {
    today, date, meal: extra.meal, meals: (state.food[date] || []).map((x) => x.meal), pick: Math.random(), weekStart, goalW: p.goalW,
    streak: streak().n, news: event === 'weight' ? news() : null, weighIns: D.weeks.find((w) => w.start === weekStart)?.n || 0,
  }, mem());
  if (r.key === 'toward' || r.key === 'goal') mem().praised = today;
  save();
  const reply = () => cheer(B.pickLine(r.key, recent).replace('{n}', r.n), r.mood, r.confetti);
  // A show can take the place of the usual reaction.
  const logged = event === 'food' && date === today;
  if (r.key === 'streak' && !newOutfit(streak())) mem().scene = { d: today, k: null }; // one celebration is enough
  if (logged && (!r.confetti || (r.key === 'streak' && newOutfit(streak()))) && showDue()) perform(reply); else reply();
}

// A good week, brought up by itself on Today: once a day at most. True when it had something to say.
function praise() {
  const today = C.todayKey();
  if (ui.tab !== 'home' || mem().praised === today || !news()) return false;
  mem().praised = today; save();
  cheer(B.pickLine('toward', recent), 'happy', true);
  return true;
}

function poke() {
  if (show) return;
  const now = Date.now(); touched = now; run++;
  pokes = [...pokes.filter((t) => now - t < 3000), now];
  const lots = pokes.length >= 5, was = asleep; asleep = false;
  if (lots) pokes = [];
  const [m, how] = lots ? ['dizzy', 'spin'] : was ? ['wow', 'hop'] : at.kind === 'peek' ? ['wow', 'hop'] : any([['happy', 'hop'], ['wink', 'wobble'], ['cool', 'hop'], ['lift', 'press'], ['wave', 'wobble'], ['happy', 'spin'], ['wow', 'squash']]);
  look(m); play(how, how === 'press' ? 1700 : 900);
  const line = B.pickLine(lots ? 'pokeLots' : was ? 'wake' : 'poke', recent);
  say(line);
  const me = run;
  setTimeout(() => { if (me === run) look('idle'); }, 2600);
  next(4500);
}

// After every render: the screen was redrawn, so put the blob back, or move it if its spot is gone.
export function mountPet() {
  stopShow();
  if (keepOutfit(mem(), streak())) { save(); mood = ''; }
  if (!mayRoam()) { hush(); run++; clearTimeout(timer); el?.remove(); el = null; at = null; tab = ui.tab; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'pet'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="pet-b"></div>'; mood = ''; look('idle');
    // Not 'click': iOS drops a tap on any button if something with a click listener appears at that moment, as the blob does.
    el.addEventListener('pointerup', () => { if (at && !at.moving) poke(); });
  }
  $('#app').append(el);
  if (tab !== ui.tab) { // another screen: it starts afresh there
    run++; hush(); halt(); el.className = ''; el.hidden = true; at = null; asleep = false;
    touched = arrived = Date.now(); been = [];
  } else if (at) settle(); else { run++; hush(); }
  tab = ui.tab;
  next(at ? undefined : 900);
}

// Once a day, a short hello, only if there is room for it.
export function greet() {
  const m = mem(), today = C.todayKey();
  if (!petOn() || m.visit === today) return;
  const away = m.visit ? C.daysBetween(m.visit, today) : 0;
  m.visit = today; save();
  const hello = (tries) => {
    if (!free() || !at || at.moving || asleep) { if (tries) setTimeout(() => hello(tries - 1), 1500); return; }
    look('wave'); play('wobble', 1100); say(B.pickLine(B.greetingKey(new Date().getHours(), away), recent));
    setTimeout(() => { if (mood === 'wave') look('idle'); }, 2400);
  };
  setTimeout(() => hello(6), 4500);
}

export function togglePet(on) { mem().off = !on; save(); }

// The switch, shown on the Settings screen.
export const petCard = () => !BLOB ? '' : `<section class="card pet-set"><div class="pet-set-b">${petOn() ? blob('happy', outfit()) : bed(1, outfit())}</div>
  <div><h2>The blob</h2><p class="muted sm">Hangs around on Home and cheers when you log. It keeps clear of your numbers and buttons.</p></div>
  <div class="seg sm" role="group" aria-label="The blob">${[['1', 'On'], ['', 'Off']].map(([v, l]) => `<button class="chip ${petOn() === !!v ? 'on' : ''}" data-act="pet" data-v="${v}" aria-pressed="${petOn() === !!v}">${l}</button>`).join('')}</div></section>`;

// The phone was turned.
function shifted() {
  if (!at || !el || (!at.moving && stillGood(at))) return;
  stopShow(); settle(); next(at ? undefined : 700);
}
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; shifted(); } }); // not when only Safari's toolbar comes or goes

let scrollT = 0;
addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => {
  if (show && at && !inView(at) && !document.querySelector('.pet-evo')) { stopShow(); at = null; if (el) el.hidden = true; }
  if (free() && !show && !at?.moving && (!at || !inView(at))) next(700);
}, 500); }, { passive: true });
