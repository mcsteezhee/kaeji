// The scale under a number: slide it, or flick it and it glides on and stops on a line. The lines are drawn on a canvas, so
// only those in view exist and every frame is cheap. The numbers are text, as iOS can't draw the narrow letters on a canvas. The maths is in src/lib/scale.js.
import * as S from '../../lib/scale.js';

export const scaleHTML = '<div class="ws-scale" role="slider" tabindex="0"><canvas></canvas><div aria-hidden="true"></div><svg viewBox="0 0 24 17" aria-hidden="true"><path d="M3 2h18l-9 12.500z"/></svg></div>';
const HEIGHT = [20, 32, 46], calm = matchMedia('(prefers-reduced-motion: reduce)');

// conf(): { dp, range } of the number it is under now. onStep(v): another line passed the triangle. onRest(): it came to a stop.
// onTap(): it was tapped without sliding.
export function mountScale(el, { conf, onStep, onRest, onTap }) {
  const canvas = el.querySelector('canvas'), g = canvas.getContext('2d'), names = el.querySelector('div');
  let v = 0, said = null, held = null, raf = 0;

  function draw() {
    const w = el.clientWidth, h = canvas.clientHeight, r = devicePixelRatio || 1, { dp, range } = conf();
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); }
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    g.fillStyle = getComputedStyle(el).color;
    let n = 0;
    for (const m of S.marks(v, w, dp, range)) {
      const wide = m.size === 2 ? 2.5 : 1.6, edge = Math.min(1, Math.max(0, Math.min(m.x, w - m.x) / (w * 0.22))); // fades out at both sides
      g.globalAlpha = edge * (m.size === 2 ? 1 : 0.45);
      g.fillRect(m.x - wide / 2, 0, wide, HEIGHT[m.size]);
      if (!m.name) continue;
      const s = names.children[n++] || names.appendChild(document.createElement('span'));
      if (s.textContent !== m.name) s.textContent = m.name;
      s.style.transform = `translateX(${m.x - 30}px)`; s.style.opacity = edge;
    }
    while (names.children.length > n) names.lastChild.remove();
  }
  const frame = (fn) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fn); };
  function move(to) {
    v = to;
    const at = S.snap(v, conf().dp);
    if (at !== said) { said = at; onStep(at); }
  }
  function letGo(speed) {
    const { dp, range } = conf(), { to, ms } = S.glide(v, speed, dp, range), from = v, px = S.GAP[dp] * 10 ** dp;
    const end = () => { raf = 0; move(to); draw(); onRest(); };
    if (calm.matches) { end(); return; }
    let t0 = null;
    const step = (t) => {
      t0 ??= t;
      const left = (to - from) * Math.exp(-(t - t0) / ms);
      if (!el.isConnected || Math.abs(left) * px < 0.4) { end(); return; }
      move(to - left); draw(); frame(step);
    };
    frame(step);
  }

  el.addEventListener('pointerdown', (e) => {
    if (e.button || held) return;
    held = { id: e.pointerId, x: e.clientX, v, caught: !!raf, on: false, seen: [] };
    cancelAnimationFrame(raf); raf = 0; el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== held?.id) return;
    if (!held.on) { if (Math.abs(e.clientX - held.x) < 4) return; held.on = true; held.x = e.clientX; said = null; }
    held.seen.push([e.timeStamp, e.clientX]); while (e.timeStamp - held.seen[0][0] > 90) held.seen.shift();
    const { dp, range } = conf();
    move(S.slide(held.v, e.clientX - held.x, dp, range)); frame(() => { raf = 0; draw(); });
  });
  const up = (e) => {
    if (e.pointerId !== held?.id) return;
    const { on, caught, seen } = held; held = null;
    if (!on) { if (caught) letGo(0); else if (e.type === 'pointerup') onTap(); return; }
    const [a, b] = [seen[0], seen.at(-1)], still = e.timeStamp - b[0] > 60; // held still before letting go: no flick
    letGo(still || e.type !== 'pointerup' || b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0]));
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('keydown', (e) => {
    const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (!n) return;
    e.preventDefault(); cancelAnimationFrame(raf); raf = 0;
    const { dp, range } = conf(); said = null; move(S.snap(S.slide(S.snap(v, dp), -n * S.GAP[dp], dp, range), dp)); draw(); onRest();
  });
  new ResizeObserver(draw).observe(el);
  // Puts it at a number that was typed, unless it is moving.
  return { at(to) { if (held || raf) return; v = to; said = null; draw(); }, stop() { cancelAnimationFrame(raf); raf = 0; held = null; } };
}
