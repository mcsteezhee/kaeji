// iPhone: swipe from the left edge to go back, on every page with an arrow at the top (Settings, and the pages inside Training).
// The page follows the finger and the one before it shows underneath. It is only a picture until the finger lets go far enough.
// Safari has a swipe of its own and Android its Back button (android.js), so only the iOS app and kaeji on the Home Screen have this one.
import { mountFigures } from '../components/figure.js';
import { turned } from '../lib/pager.js';
import { noTap } from '../features/food/swipe.js';
import { mountLift } from '../features/training/lift.js';
import { atRoot, goBack, mayGoBack, peekBack } from '../features/training/pages.js';
import { holdHero } from '../features/today/top.js';
import { plusOpen } from './plus-menu.js';
import { render, screenHTML } from './render.js';
import { $, rt, ui } from './state.js';
import { topBar, topColour } from './top-bar.js';

const EDGE = 28; // px from the left where it starts
const FIXED = '.tr-foot, .tr-bar, .nav'; // what stays at the bottom of the screen, on pages with an arrow
const LAG = 0.3; // the page underneath comes along from this far to the left, as a share of the width
const here = () => window.Capacitor?.getPlatform?.() === 'ios' || !!navigator.standalone;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const inner = () => ui.tab === 'training' && !atRoot();

let busy = false; // it is finishing by itself

// The page before this one, drawn as it will be. In Training its own way back decides which one that is.
function behind(draw) {
  if (inner()) { peekBack(draw); return; }
  const was = ui.tab; ui.tab = 'home';
  try { draw(0); } finally { ui.tab = was; }
}

function begin() {
  document.activeElement?.blur?.(); // puts the keyboard away
  const app = $('#app'), s = { app, w: innerWidth, x: 0, page: app.querySelector('main'), under: document.createElement('div') };
  s.under.className = 'bk-under'; s.under.inert = true; s.under.setAttribute('aria-hidden', 'true');
  behind((y) => {
    s.under.innerHTML = `<div class="bk-in"><div class="bk-page">${screenHTML()}</div></div>`;
    s.top = s.under.querySelector('.pgt')?.dataset.top || 'page';
    app.after(s.under); // behind #app in the document too, so what looks something up by its id still finds the open page first
    mountFigures();
    if (s.under.querySelector('.hero')) holdHero();
    if (s.under.querySelector('#trChart') && !app.querySelector('#trChart')) { mountLift(); s.chart = true; }
    s.under.firstElementChild.scrollTop = y;
  });
  // Once #app moves, what is fixed inside it counts from #app instead of the screen: put it back where it was.
  s.pins = [...app.querySelectorAll(FIXED)].map((el) => [el, el.getBoundingClientRect()]);
  const root = document.documentElement; root.style.setProperty('--bk-l', topColour(s.top)); root.style.setProperty('--bk-r', topColour('page'));
  root.classList.add('bk'); app.style.translate = '0px';
  for (const [el, r] of s.pins) { el.style.width = `${r.width}px`; const n = el.getBoundingClientRect(); el.style.translate = `${r.left - n.left}px ${r.top - n.top}px`; }
  draw(s, 0);
  return s;
}
function draw(s, x) {
  s.x = x; s.app.style.translate = `${x}px`;
  s.under.style.transform = `translateX(${(x / s.w - 1) * LAG * s.w}px)`; document.documentElement.style.setProperty('--dim', 1 - x / s.w); document.documentElement.style.setProperty('--bk-x', `${x}px`);
  const over = x > s.w / 2; if (over !== !!s.over) { s.over = over; topBar(over ? s.top : 'page'); } // the clock is black or white
}
function undo(s) {
  if (s.chart) { rt.disposeChart?.(); rt.disposeChart = null; }
  s.under.remove(); s.app.style.translate = '';
  for (const [el] of s.pins) el.style.translate = el.style.width = '';
  const root = document.documentElement; root.classList.remove('bk'); for (const k of ['--bk-l', '--bk-r', '--bk-x', '--dim']) root.style.removeProperty(k);
  topBar();
}
function leave() {
  if (inner()) goBack(true); else { ui.tab = 'home'; ui.wkBack = 0; render(); window.scrollTo(0, 0); }
  document.querySelectorAll('.view').forEach((v) => { v.style.animation = 'none'; }); // it is already in sight
}

// Moves the rest of the way by itself: off the screen, or back to where it was.
function finish(s, go) {
  const from = s.x, to = go ? s.w : 0, ms = still() ? 0 : 260, t0 = performance.now();
  busy = true;
  const step = (now) => {
    const k = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1, there = s.page.isConnected; // else something drew the screen meanwhile
    if (k < 1 && there) { draw(s, from + (to - from) * (1 - (1 - k) ** 3)); requestAnimationFrame(step); return; }
    busy = false; undo(s); if (go && there) leave();
  };
  if (ms) requestAnimationFrame(step); else step(t0);
}

export function initSwipeBack() {
  if (here()) document.documentElement.classList.add('can-back');
  let d = null, s = null;
  const drop = () => { if (s) finish(s, false); d = s = null; };
  document.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) { drop(); return; } // a second finger
    if (busy || e.pointerType === 'mouse' || e.clientX > EDGE || !here() || !(inner() || ui.tab === 'settings')) return;
    if (e.target.closest('#sheets, #toast') || plusOpen() || $('#sheets').classList.contains('on')) return;
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (!s) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (mx <= Math.abs(my)) { d = null; return; } // up, down or to the left
      s = begin(); d.x += 8; // no jump when it starts to move
      return;
    }
    if (!s.page.isConnected) { undo(s); d = s = null; return; }
    draw(s, Math.max(0, Math.min(s.w, mx)));
  });
  document.addEventListener('pointerup', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const was = s, { x, t } = d; d = s = null;
    if (!was) return;
    noTap();
    // What isn't saved is asked about first, with the page where the finger left it.
    finish(was, turned(e.clientX - x, e.timeStamp - t, was.w) === -1 && (!inner() || mayGoBack()));
  });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) drop(); });
}
