// Putting a list in another order: dragged by the handles, or moved with the up and down keys. For the routines on Training's first page,
// the exercises of a routine, and those of a running workout (in a sheet). The order of the routines is the order everywhere: also when
// picking the next workout, in the logbook and on Trends.
import { I } from '../../components/icons.js';

const EDGE = 90, STEP = 8; // near the top or bottom of what scrolls it moves along, px a frame
// kind: which list, for moveIn() in actions.js. rows: [{ pic, name, sub }], name as HTML.
export const sortRows = (kind, rows, what) => `<div class="tr-sort" data-sort="${kind}">${rows.map(({ pic, name, sub }, i) => `<div class="tr-row tr-rt tr-so">${pic}<span class="tr-n"><b>${name}</b>${sub ? `<span class="tr-s">${sub}</span>` : ''}</span><button class="tr-grip" data-i="${i}" aria-label="Move ${name}, ${i + 1} of ${rows.length}">${I.grip}</button></div>`).join('')}</div>
    <p class="tr-s tr-sort-t">Drag ${what} to where you want it.</p>`;

// move(kind, from, to) changes the list and draws it again, or gives back false when there is nothing to change.
export function initReorder(move) {
  let d = null;
  const top = () => (d.sheet ? d.sheet.scrollTop : window.scrollY);
  // Where the row is now, and the others out of its way.
  const place = () => {
    const by = d.y + top() - d.y0, mid = d.boxes[d.from].top + d.boxes[d.from].h / 2 + by, { h } = d.boxes[d.from];
    const off = d.boxes.map((b) => Math.abs(b.top + b.h / 2 - mid)); d.to = off.indexOf(Math.min(...off)); // the nearest place
    d.rows.forEach((r, i) => { r.style.transform = `translateY(${i === d.from ? by : i > d.from && i <= d.to ? -h : i < d.from && i >= d.to ? h : 0}px)`; });
  };
  const roll = () => {
    if (!d) return;
    const from = d.sheet ? d.sheet.getBoundingClientRect().top : 0, by = d.y < from + EDGE ? -STEP : d.y > innerHeight - EDGE ? STEP : 0, was = top();
    if (by && d.moved) { (d.sheet || window).scrollBy(0, by); if (top() !== was) place(); }
    d.frame = requestAnimationFrame(roll);
  };
  const end = (keep) => {
    const { rows, from, to, frame, row, kind } = d; d = null; cancelAnimationFrame(frame);
    if (keep && row.isConnected && move(kind, from, to)) return;
    for (const r of rows) r.style.transform = ''; row.classList.remove('on'); row.parentElement?.classList.remove('going');
  };
  document.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest?.('.tr-grip'); if (d) { end(false); return; } // a second finger
    if (!grip || e.button > 0 || !e.isPrimary) return;
    const row = grip.closest('.tr-so'), list = row.parentElement, rows = [...list.children], from = rows.indexOf(row), sheet = grip.closest('.sheet'), y = sheet ? sheet.scrollTop : window.scrollY;
    d = { sheet, kind: list.dataset.sort, id: e.pointerId, row, rows, from, to: from, y: e.clientY, y0: e.clientY + y, boxes: rows.map((r) => ({ top: r.getBoundingClientRect().top + y, h: r.offsetHeight })) };
    row.classList.add('on'); row.parentElement.classList.add('going'); d.frame = requestAnimationFrame(roll);
    try { grip.setPointerCapture(e.pointerId); } catch { /* not every browser allows it */ }
  });
  document.addEventListener('pointermove', (e) => { if (d && e.pointerId === d.id) { d.moved = true; d.y = e.clientY; place(); } });
  document.addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
  document.addEventListener('keydown', (e) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key], grip = by && e.target.closest?.('.tr-grip'); if (!grip) return;
    e.preventDefault(); const i = +grip.dataset.i, { sort } = grip.closest('.tr-sort').dataset;
    if (move(sort, i, i + by)) document.querySelector(`[data-sort="${sort}"] .tr-grip[data-i="${i + by}"]`)?.focus();
  });
}
