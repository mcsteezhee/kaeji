// The order of the routines: dragged by the handles on Training's first page, or moved with the up and down keys.
// It is the order everywhere: on that page, when picking the next workout, in the logbook and on Trends.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { render } from '../../app/render.js';
import { esc } from '../../app/state.js';

const EDGE = 90, STEP = 8; // near the top or bottom of the screen the page moves along, px a frame
const nameOf = (r) => esc(r.name.trim() || 'Untitled');
export const sortRows = (thumb) => `<div class="tr-sort">${state.routines.map((r, i) => `<div class="tr-row tr-rt tr-so">${thumb(r)}<span class="tr-n"><b>${nameOf(r)}</b></span><button class="tr-grip" data-i="${i}" aria-label="Move ${nameOf(r)}, ${i + 1} of ${state.routines.length}">${I.grip}</button></div>`).join('')}</div>
    <p class="tr-s tr-sort-t">Drag a routine to where you want it.</p>`;

function move(from, to) {
  if (to < 0 || to >= state.routines.length || to === from) return false;
  state.routines.splice(to, 0, ...state.routines.splice(from, 1)); save(); render(); return true;
}

export function initReorder() {
  let d = null;
  // Where the row is now, and the others out of its way.
  const place = () => {
    const by = d.y + window.scrollY - d.y0, mid = d.boxes[d.from].top + d.boxes[d.from].h / 2 + by, { h } = d.boxes[d.from];
    const off = d.boxes.map((b) => Math.abs(b.top + b.h / 2 - mid)); d.to = off.indexOf(Math.min(...off)); // the nearest place
    d.rows.forEach((r, i) => { r.style.transform = `translateY(${i === d.from ? by : i > d.from && i <= d.to ? -h : i < d.from && i >= d.to ? h : 0}px)`; });
  };
  const roll = () => {
    if (!d) return;
    const by = d.y < EDGE ? -STEP : d.y > innerHeight - EDGE ? STEP : 0, was = window.scrollY;
    if (by && d.moved) { window.scrollBy(0, by); if (window.scrollY !== was) place(); }
    d.frame = requestAnimationFrame(roll);
  };
  const end = (keep) => {
    const { rows, from, to, frame, row } = d; d = null; cancelAnimationFrame(frame);
    if (keep && row.isConnected && move(from, to)) return;
    for (const r of rows) r.style.transform = ''; row.classList.remove('on'); row.parentElement?.classList.remove('going');
  };
  document.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest?.('.tr-grip'); if (d) { end(false); return; } // a second finger
    if (!grip || e.button > 0 || !e.isPrimary) return;
    const row = grip.closest('.tr-so'), rows = [...document.querySelectorAll('.tr-so')], from = rows.indexOf(row);
    d = { id: e.pointerId, row, rows, from, to: from, y: e.clientY, y0: e.clientY + window.scrollY, boxes: rows.map((r) => ({ top: r.getBoundingClientRect().top + window.scrollY, h: r.offsetHeight })) };
    row.classList.add('on'); row.parentElement.classList.add('going'); d.frame = requestAnimationFrame(roll);
    try { grip.setPointerCapture(e.pointerId); } catch { /* not every browser allows it */ }
  });
  document.addEventListener('pointermove', (e) => { if (d && e.pointerId === d.id) { d.moved = true; d.y = e.clientY; place(); } });
  document.addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
  document.addEventListener('keydown', (e) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key], grip = by && e.target.closest?.('.tr-grip'); if (!grip) return;
    e.preventDefault(); const i = +grip.dataset.i; if (move(i, i + by)) document.querySelector(`.tr-grip[data-i="${i + by}"]`)?.focus();
  });
}
