// The + button opens a small menu: log food or log weight. Tap + and then an option, or press +, slide your
// thumb onto an option and let go. Letting go anywhere else closes the menu.
// The "Coming soon" options are disabled: they can't be lit or chosen.
let open = false, dragging = false, slid = false, wasOpen = false, sx = 0, sy = 0, hot = null, run = () => {};

export const plusOpen = () => open;

function setHot(el) {
  if (hot === el) return;
  hot?.classList.remove('hot');
  hot = el;
  hot?.classList.add('hot');
}

function setOpen(v) {
  open = v;
  document.querySelector('.nav')?.classList.toggle('pm-on', v);
  document.querySelector('.nav-fab')?.setAttribute('aria-expanded', String(v));
  if (!v) setHot(null);
}

const optionAt = (x, y) => document.elementFromPoint(x, y)?.closest('.pm-o:enabled') || null;

function choose(el) {
  setOpen(false);
  run(el.dataset.pm);
}

// `go(act)` runs the chosen action (from the app's actions table).
export function initPlusMenu(go) {
  run = go;
  document.addEventListener('pointerdown', (e) => {
    const fab = e.target.closest('.nav-fab');
    if (!fab) return;
    e.preventDefault(); // no text selection or long-press callout while the thumb is down
    wasOpen = open; dragging = true; slid = false; sx = e.clientX; sy = e.clientY;
    fab.setPointerCapture?.(e.pointerId);
    setOpen(true);
  });
  document.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) slid = true;
    setHot(optionAt(e.clientX, e.clientY));
  });
  document.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    const el = optionAt(e.clientX, e.clientY);
    if (el) choose(el);
    else if (slid || wasOpen) setOpen(false); // slid off, or tapped + again to close
    else setHot(null); // a plain tap: the menu stays open for a second tap
  });
  document.addEventListener('pointercancel', () => { if (dragging) { dragging = false; setOpen(false); } });
  document.addEventListener('click', (e) => {
    const o = e.target.closest('.pm-o');
    if (o) { e.preventDefault(); if (!o.disabled) choose(o); return; }
    if (e.target.closest('.pm-scrim')) { setOpen(false); return; }
    if (e.target.closest('.nav-fab') && e.detail === 0) setOpen(!open); // keyboard: Enter or Space
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
}
