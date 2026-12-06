// Swipe an empty meal to the right to repeat the same meal from the day before.
// There's no visible hint: a tap or press on the meal makes it peek right to show the option.
// Vertical drags are left to the page so scrolling still works.

const FIRE = 0.38; // share of the row's width to pass before letting go repeats the meal

export function initMealSwipe(onRepeat) {
  let row = null, inner = null, x0 = 0, y0 = 0, dx = 0, mode = null, id = null, w = 1, hold = 0;

  const peek = (r) => {
    r.classList.remove('sw-peek'); void r.offsetWidth; // restart the animation
    r.classList.add('sw-peek');
    r.querySelector('.fg-in').addEventListener('animationend', () => r.classList.remove('sw-peek'), { once: true });
  };

  const reset = (animate) => {
    if (!inner) return;
    inner.style.transition = animate ? 'transform .22s cubic-bezier(.2, .8, .2, 1)' : '';
    inner.style.transform = '';
    row.classList.remove('sw-on', 'sw-go');
    row = inner = null; mode = null; id = null;
  };

  document.addEventListener('pointerdown', (e) => {
    const r = e.target.closest('.fg-sw');
    if (!r || e.button > 0 || e.target.closest('button')) return;
    row = r; inner = r.querySelector('.fg-in'); x0 = e.clientX; y0 = e.clientY; dx = 0; mode = null; id = e.pointerId; w = r.offsetWidth || 1;
    clearTimeout(hold); hold = setTimeout(() => { if (row === r && !mode) { mode = 'peek'; peek(r); } }, 180);
  });

  document.addEventListener('pointermove', (e) => {
    if (!row || e.pointerId !== id) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (mode === 'peek' && Math.abs(mx) > 8 && mx > Math.abs(my)) { row.classList.remove('sw-peek'); mode = null; }
    if (mode === 'peek') return;
    if (!mode) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      clearTimeout(hold);
      mode = Math.abs(mx) > Math.abs(my) && mx > 0 ? 'x' : 'y';
      if (mode === 'y') { row = inner = null; return; }
      row.classList.add('sw-on'); inner.style.transition = '';
      try { row.setPointerCapture(id); } catch { /* not every browser allows it */ }
    }
    dx = Math.max(0, Math.min(mx, w * 0.8));
    inner.style.transform = `translateX(${dx}px)`;
    row.classList.toggle('sw-go', dx > w * FIRE);
  });

  const end = (e) => {
    if (!row || e.pointerId !== id) return;
    clearTimeout(hold);
    if (!mode) peek(row); // a quick tap
    if (mode !== 'x') { row = inner = null; mode = null; return; }
    const go = dx > w * FIRE, { date, meal } = row.dataset;
    // A drag shouldn't also count as a tap on whatever was under the finger.
    const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 350);
    reset(true);
    if (go) { navigator.vibrate?.(10); onRepeat(date, meal); }
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', (e) => { if (row && e.pointerId === id) { clearTimeout(hold); reset(true); } });
}
