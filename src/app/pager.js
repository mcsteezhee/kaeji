// Today, Calories and Training side by side: swipe left for the next one and right to go back, or tap a name at the top.
// Only the open page exists. The one beside it is drawn when a swipe starts, slides in with it, and once it is there the
// screen is rendered as usual. Rows and charts with a swipe of their own keep it, and so does anything that scrolls sideways.
import { mountFigures } from '../components/figure.js';
import { PAGES, beside, glide, turned } from '../lib/pager.js';
import { plusOpen } from './plus-menu.js';
import { pageHTML, render, topOf } from './render.js';
import { $, ui } from './state.js';
import { topBar } from './top-bar.js';
import { noTap } from '../features/food/swipe.js';
import { heroHTML, holdHero } from '../features/today/top.js';

const OWN = '.tr-grip, .fi-sw, .fg-sw, .chart, input, textarea, select, #pet, .nav';
const EDGE = 24; // px along the sides that Safari keeps for its own back and forward. The apps have the whole width.
const inApp = () => !!window.Capacitor || !!navigator.standalone;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const index = (tab) => PAGES.findIndex(([t]) => t === tab);

let slide = null; // the two pages that are moving, or null
let busy = false; // they are finishing by themselves

// Gets the page `to` ready beside the open one. Null when there is none, as at both ends.
function begin(to) {
  const app = $('#app'), box = $('.pgs'), main = box?.querySelector('main'); if (!main) return null;
  const s = { from: ui.tab, to, dir: to ? Math.sign(index(to) - index(ui.tab)) : 0, app, box, main, w: app.offsetWidth, y: window.scrollY };
  app.classList.add('pg-on');
  if (!to) return s;
  mountFigures();
  box.insertAdjacentHTML('beforeend', pageHTML(to));
  s.next = box.lastElementChild; s.next.classList.add('pg-next'); s.next.inert = true;
  // Under the names, Today has a black block with one number. The others have nothing there.
  const band = $('.band'), row = $('.pgt'), h0 = band.offsetHeight;
  if (to === 'home') band.insertAdjacentHTML('beforeend', heroHTML());
  s.band = band; s.hero = band.querySelector('.hero'); s.h0 = h0;
  s.hero?.toggleAttribute('hidden', to !== 'home');
  s.h1 = band.offsetHeight;
  s.hero?.removeAttribute('hidden');
  if (to === 'home') { s.added = s.hero; holdHero(); }
  s.lead = box.getBoundingClientRect().top + s.y - row.offsetHeight - parseFloat(getComputedStyle(row).top) - h0; // the update bar, if there is one
  app.style.minHeight = `${app.offsetHeight + Math.max(0, h0 - s.h1)}px`; // a shorter header must not scroll the page
  return s;
}

// Puts the pages x px from where they were.
function draw(s, x) {
  s.x = x;
  if (!s.to) { s.main.style.transform = `translateX(${x}px)`; return; }
  const t = Math.min(1, Math.abs(x) / s.w), y = s.y - s.lead, at = glide(y, s.h0, s.h1, t), over = t > 0.5 ? s.to : s.from;
  s.band.style.height = `${at.h}px`; s.band.style.overflow = 'hidden';
  if (s.hero) s.hero.style.opacity = s.to === 'home' ? t : Math.max(0, 1 - t * 1.6);
  s.main.style.transform = `translate(${x}px, ${at.down - Math.max(0, y - s.h0)}px)`;
  s.next.style.transform = `translate(${x + s.dir * s.w}px, ${at.down}px)`;
  light(over, over === s.from ? s.main : s.next);
}
function light(tab, main) {
  document.querySelectorAll('.pgt nav button').forEach((b) => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const row = $('.pgt'), at = topOf(tab, $('.band .hero'), main.querySelector('.tr-hero'));
  row.dataset.on = tab; if (row.dataset.top !== at) { row.dataset.top = at; topBar(); }
}

// Back to one page, as it was before the swipe.
function undo(s) {
  s.app.classList.remove('pg-on'); s.app.style.minHeight = ''; s.main.style.transform = '';
  if (!s.to || !s.main.isConnected) return;
  light(s.from, s.main); s.next.remove(); s.added?.remove();
  s.band.style.height = s.band.style.overflow = ''; if (s.hero) s.hero.style.opacity = '';
}
function arrive(s, focus) {
  const { top } = glide(s.y - s.lead, s.h0, s.h1, 1);
  undo(s);
  ui.tab = s.to; ui.wkBack = 0; ui.tr = null;
  render();
  $('.pgs main').style.animation = 'none'; // it is already in sight
  window.scrollTo(0, s.y > 0 ? top + s.lead : 0);
  if (focus) $('.pgt [aria-current]')?.focus({ preventScroll: true });
}

// Moves the rest of the way by itself: to the new page, or back.
function finish(s, go, focus) {
  const from = s.x || 0, to = go ? -s.dir * s.w : 0, ms = still() ? 0 : 260, t0 = performance.now();
  busy = true;
  const step = (now) => {
    if (!s.main.isConnected) { busy = false; undo(s); return; } // something else drew the screen meanwhile
    const k = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1;
    if (k < 1) { draw(s, from + (to - from) * (1 - (1 - k) ** 3)); requestAnimationFrame(step); return; }
    busy = false;
    if (go) arrive(s, focus); else undo(s);
  };
  if (ms) requestAnimationFrame(step); else step(t0);
}

// A tap on one of the names. On the page that is open it goes back to the top.
export function turnTo(tab, focus) {
  if (busy) return;
  if (tab === ui.tab) { window.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); return; }
  const s = begin(tab); if (s) finish(s, true, focus);
}

// Is what is under the finger free to move the page?
function free(el) {
  if (!el.closest('#app') || el.closest(OWN)) return false;
  for (let n = el; n && n.id !== 'app'; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return false;
  return true;
}

export function initPager() {
  let d = null;
  const drop = () => { if (slide) { const s = slide; slide = null; finish(s, false); } d = null; };
  document.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) { drop(); return; } // a second finger
    if (busy || e.pointerType === 'mouse' || !$('.pgs') || plusOpen() || $('#sheets').classList.contains('on') || !free(e.target)) return;
    if (!inApp() && (e.clientX < EDGE || e.clientX > innerWidth - EDGE)) return;
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const mx = e.clientX - d.x, my = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(mx) <= Math.abs(my)) { d = null; return; }
      d.on = true; d.x += Math.sign(mx) * 8; // no jump when it starts to move
      return;
    }
    if (slide && !slide.main.isConnected) { undo(slide); slide = null; d = null; return; }
    const to = beside(ui.tab, mx < 0 ? 1 : -1);
    if (mx && (!slide || slide.to !== to)) { if (slide) undo(slide); slide = begin(to); }
    if (slide) draw(slide, slide.to ? Math.max(-slide.w, Math.min(slide.w, mx)) : mx * 0.25); // at the ends it only gives a little
  });
  document.addEventListener('pointerup', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const s = slide, { on, x, t } = d, dx = e.clientX - x; slide = null; d = null;
    if (on) noTap();
    if (s) finish(s, !!s.to && turned(dx, e.timeStamp - t, s.w) === s.dir);
  });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) drop(); });
}
