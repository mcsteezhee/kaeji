// Two swipes: a food, an exercise in a routine or one of your own on the list, to the left to delete it (at the end of this file), and an empty meal to the right.
// Swipe an empty meal to the right to repeat the same meal from the day before.
// There's no visible hint: a tap or press on the meal makes it peek right to show the option.
// Vertical drags are left to the page so scrolling still works.

const FIRE = 0.38; // share of the row's width to pass before letting go repeats the meal

// A drag shouldn't also count as a tap on whatever was under the finger. The next touch is a new one, and counts.
export function noTap() {
  const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
  const stop = () => { window.removeEventListener('click', eat, { capture: true }); window.removeEventListener('pointerdown', stop, { capture: true }); };
  window.addEventListener('click', eat, { capture: true, once: true });
  window.addEventListener('pointerdown', stop, { capture: true });
  setTimeout(stop, 350);
}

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
    noTap();
    reset(true);
    if (go) { navigator.vibrate?.(10); onRepeat(date, meal); }
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', (e) => { if (row && e.pointerId === id) { clearTimeout(hold); reset(true); } });
}

// Swipe a row to the left to delete it. onDelete gets what the row is for, from its data. A name too long for its row is moved by the finger first, so it can still be read:
// only a new swipe, once its end is showing, moves the row.
export function initRowSwipe(onDelete) {
  let row = null, inner = null, name = null, from = 0, x0 = 0, y0 = 0, dx = 0, mode = null, id = null, w = 1;

  const slide = (el, x) => { el.style.transition = 'transform .2s cubic-bezier(.2, .8, .2, 1)'; el.style.transform = x; };
  const back = (r, el) => { r.classList.remove('sw-on', 'sw-go'); r.style.removeProperty('--dx'); slide(el, ''); };
  const drop = () => { row = inner = name = null; mode = null; id = null; };

  document.addEventListener('pointerdown', (e) => {
    const r = e.target.closest('.fi-sw');
    if (!r || e.button > 0 || !e.isPrimary || r.classList.contains('gone')) return;
    row = r; inner = r.querySelector('.fi, .tr-re, .tr-pk'); name = e.target.closest('.fi-t'); from = name?.scrollLeft || 0;
    x0 = e.clientX; y0 = e.clientY; dx = 0; mode = null; id = e.pointerId; w = r.offsetWidth || 1;
  });

  document.addEventListener('pointermove', (e) => {
    if (!row || e.pointerId !== id) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!mode) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      if (Math.abs(mx) <= Math.abs(my)) { drop(); return; }
      const more = name && (mx < 0 ? name.scrollWidth - name.clientWidth - from > 1 : from > 0);
      if (!more && mx > 0) { drop(); return; }
      mode = more ? 'name' : 'row';
      if (mode === 'row') { row.classList.add('sw-on'); inner.style.transition = ''; }
      try { row.setPointerCapture(id); } catch { /* not every browser allows it */ }
    }
    if (mode === 'name') { name.scrollLeft = from - mx; return; }
    dx = Math.max(0, Math.min(-mx, w));
    inner.style.transform = `translateX(${-dx}px)`; row.style.setProperty('--dx', `${dx}px`);
    row.classList.toggle('sw-go', dx > w * FIRE);
  });

  document.addEventListener('pointerup', (e) => {
    if (!row || e.pointerId !== id) return;
    const r = row, i = inner, was = mode; drop();
    if (!was) return;
    noTap();
    if (was === 'name') return;
    if (dx <= w * FIRE) { back(r, i); return; }
    navigator.vibrate?.(10);
    const data = { ...i.dataset };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { onDelete(data); return; }
    // It slides out and the rows below close the gap, then it is deleted.
    r.style.height = `${r.offsetHeight}px`; void r.offsetHeight;
    r.classList.remove('sw-on'); r.classList.add('gone'); r.style.setProperty('--dx', `${w + 10}px`); slide(i, 'translateX(-100%)');
    setTimeout(() => onDelete(data), 260);
  });
  document.addEventListener('pointercancel', (e) => {
    if (!row || e.pointerId !== id) return;
    if (mode === 'row') back(row, inner);
    drop();
  });
}
