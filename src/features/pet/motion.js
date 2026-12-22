// Moves that redraw the blob frame by frame: the twirl it does when it gets its cape, how the cape hangs and flies as it
// moves, its hand taking the sunglasses off and putting them back on, and going to bed. Drawn from numbers (no state), so any moment of them can be drawn on its own.
import { BODY, CANVAS, FACE, K, V, bed, blob, cape, glasses, letsGo, line, mix, takesOff } from './art.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

/* ---------- sunglasses, and going to bed ---------- */
const TAKE = 480, LET_GO = 260; // ms
const TUCK = 1500, UP = 420; // into bed, and out of it
const LATE = { dizzy: 650 }; // it finishes spinning before it reaches for them

// Draws `mood` into `host`. When that means sunglasses off or on, the hand does it. `m` is remembered between calls:
// { k: how far off they are (0 on, 1 off), pose: the mood they were taken off for, bed: how far it is tucked in, run }.
// To sleep it first pushes them up, as for a doze, and then lies down. Waking up, it throws the blanket off first.
export function drawMood(host, mood, wear, m, still = false, then = null) {
  if (mood === 'sleep') {
    if (still) { m.run = (m.run || 0) + 1; m.bed = 1; m.k = wear.shades ? 1 : 0; m.pose = 'doze'; host.innerHTML = bed(1, wear); return; }
    if (!m.bed && wear.shades && m.k !== 1) { drawMood(host, 'doze', wear, m, false, () => drawMood(host, 'sleep', wear, m)); return; }
    m.pose = 'doze'; tuck(host, wear, m, 1, TUCK); return;
  }
  if (m.bed && !still) { tuck(host, wear, m, 0, UP, () => { drawMood(host, mood, wear, m); flow(host); }); return; }
  m.bed = 0;
  const off = wear.shades && takesOff(mood) ? 1 : 0, from = wear.shades ? m.k || 0 : 0, run = m.run = (m.run || 0) + 1;
  if (off) m.pose = mood;
  if (still || from === off) { m.k = off; host.innerHTML = blob(mood, wear); return; }
  m.k = from; host.innerHTML = blob(mood, wear, from, m.pose);
  const hand = host.querySelector('.pb-gl'), begin = performance.now() + (off ? LATE[mood] || 0 : 0), ms = (TAKE + (letsGo(m.pose) ? LET_GO : 0)) * Math.abs(off - from);
  const frame = (now) => {
    if (run !== m.run) return;
    const t = clamp((now - begin) / ms);
    m.k = mix(from, off, t);
    if (t < 1) { hand.innerHTML = glasses(m.k, m.pose); requestAnimationFrame(frame); return; }
    if (off && !letsGo(mood)) hand.innerHTML = glasses(1, m.pose); else host.innerHTML = blob(mood, wear);
    if (then) then();
  };
  requestAnimationFrame(frame);
}
function tuck(host, wear, m, to, ms, then) {
  const run = m.run = (m.run || 0) + 1, from = m.bed || 0, begin = performance.now(), last = ms * Math.abs(to - from);
  const frame = (now) => {
    if (run !== m.run) return;
    const t = last ? clamp((now - begin) / last) : 1;
    m.bed = mix(from, to, t);
    host.innerHTML = bed(m.bed, wear);
    if (t < 1) requestAnimationFrame(frame); else if (then) then();
  };
  frame(begin);
}

/* ---------- the twirl ---------- */
export const TWIRL = 2700; // ms
const CROUCH = 350, SPIN = 1900, TURNS = 3;

// The blob `ms` into its twirl: it crouches, jumps and spins three times, and lands with the cape on.
export function twirl(ms) {
  const u = clamp((ms - CROUCH) / SPIN), spinning = u > 0 && u < 1, after = Math.max(0, ms - CROUCH - SPIN) / 1000;
  const turn = (1 - Math.pow(1 - u, 2.2)) * TURNS * 2 * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
  const speed = spinning ? Math.pow(1 - u, 1.2) * 2.2 * Math.min(1, u * 8) : 0, size = smooth((u * SPIN - 80) / 500);
  const flare = spinning ? clamp(speed * 0.75 + 0.12 * (1 - u)) : after ? Math.max(0, 0.3 * Math.exp(-after * 4) * Math.sin(after * 11)) : 0;
  const crouch = smooth(ms / 300) * (1 - smooth((ms - CROUCH) / 120)), hop = Math.sin(Math.PI * clamp(u / 0.95)) * 17, land = after ? Math.exp(-after * 6) * Math.cos(after * 16) * 0.16 : 0;
  const back = cos < 0 && size > 0, cloth = size ? cape(flare, -sin * (8 + flare * 8) * size, size, turn * 1.5, back) : '';
  const lift = mix(56, 48, speed / 2), arms = spinning ? `M22 58 7 ${lift}M78 58 93 ${lift}` : after ? 'M21 60 10 66 20 74M79 60 90 66 80 74' : 'M21 62 12 73M79 62 88 73';
  const face = spinning && cos <= 0 ? '' : `<g clip-path="url(#pb-body)"><g transform="translate(${50 + sin * 31} 0) scale(${Math.max(0.05, cos)} 1) translate(-50 0)">${FACE(size > 0.3)}</g></g>`;
  let air = '';
  if (spinning) {
    for (let i = 0; i < 14; i++) { const a = turn * 0.9 + i * 2.4, k = (i * 0.37 + ms * 0.0009) % 1, r = 52 + k * 38; air += `<circle cx="${50 + Math.cos(a) * r}" cy="${72 - k * 46 + Math.sin(a) * 12}" r="${2.6 - k * 1.3}" fill="${i % 2 ? V : '#ff7a1a'}" opacity="${1 - k}"/>`; }
    if (speed > 0.5) for (const [rx, ry, y] of [[93, 16, 60], [91, 14, 76]]) air += `<ellipse cx="50" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-width="2" opacity="${clamp(speed - 0.5) * 0.45}" stroke-dasharray="70 190" stroke-dashoffset="${-turn * 46}" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="${CANVAS}" class="pb" aria-hidden="true"><defs><clipPath id="pb-body"><path d="${BODY}"/></clipPath></defs>
    <g transform="translate(50 ${94 - hop}) rotate(${spinning ? sin * 4 : 0}) scale(${1 + crouch * 0.14 + land * 0.9} ${1 - crouch * 0.2 - land}) translate(-50 -94)">${back ? '' : cloth}${line('M38 86v8M62 86v8', 7, 'var(--pet-line)')}${line(arms, 6.5, 'var(--pet-line)')}
    <path d="${BODY}" fill="${V}" stroke="${K}" stroke-width="5"/>${face}${back ? cloth : ''}</g>${air}</svg>`;
}

/* ---------- the cape as it moves ---------- */
// One step of the cloth. c: { lean, flare, vl, vf, phase }, updated in place. vx, vy: how fast the blob moves, in its own
// widths a second. It trails behind, flies up when the blob falls, hangs when it rises, and swings past before it settles.
export function swing(c, vx, vy, spinning, dt) {
  const lean = Math.max(-20, Math.min(20, -vx * 7)), flare = spinning ? 0.45 : Math.min(0.3, Math.abs(vx) * 0.07 + Math.max(0, vy) * 0.2);
  for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
    const h = Math.min(left, 0.008);
    c.vl += ((lean - c.lean) * 130 - c.vl * 11) * h; c.lean += c.vl * h;
    c.vf += ((flare - c.flare) * 150 - c.vf * 12) * h; c.flare += c.vf * h;
  }
  c.phase += dt * (3 + Math.min(4, Math.hypot(vx, vy)) * 4);
  return c;
}

const flying = new WeakSet();
// Lets the cape in `host` follow it around. Call it when the blob starts to move; it stops by itself once all is still,
// so nothing runs while the blob just stands there.
export function flow(host) {
  if (flying.has(host) || !host.querySelector('.pb-cape') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  flying.add(host);
  const c = { lean: 0, flare: 0, vl: 0, vf: 0, phase: 0 };
  let was = null, then = performance.now(), calm = 0;
  const frame = (now) => {
    const r = host.getBoundingClientRect(), cloth = host.querySelector('.pb-cape'), dt = (now - then) / 1000;
    if (!host.isConnected) { flying.delete(host); return; }
    if (dt > 0) {
      const at = { x: r.x + r.width / 2, y: r.y + r.height / 2 + scrollY }, wide = host.offsetWidth || 36, far = was && r.width ? [(at.x - was.x) / wide, (at.y - was.y) / wide] : [0, 0];
      const jumped = Math.hypot(...far) > 0.6, vx = jumped ? 0 : far[0] / dt, vy = jumped ? 0 : far[1] / dt; // put somewhere else, not moved there
      swing(c, vx, vy, host.classList.contains('do-spin'), dt);
      was = r.width ? at : null; then = now;
      calm = Math.hypot(vx, vy) < 0.05 && Math.abs(c.lean) < 0.3 && Math.abs(c.flare) < 0.01 && Math.abs(c.vl) < 2 ? calm + dt : 0;
    }
    if (calm > 0.5) { flying.delete(host); if (cloth) cloth.innerHTML = cape(); return; }
    if (cloth) cloth.innerHTML = cape(Math.max(0, c.flare), c.lean, 1, c.phase);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
