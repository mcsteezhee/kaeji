// Moves that redraw the blob frame by frame: the twirl it does when it gets its cape, and its hand taking the sunglasses
// off and putting them back on. Drawn from numbers (no state), so any moment of them can be drawn on its own.
import { BODY, FACE, K, V, blob, glasses, line, takesOff } from './art.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

/* ---------- sunglasses ---------- */
const TAKE = 480; // ms
const LATE = { dizzy: 650 }; // it finishes spinning before it reaches for them

// Draws `mood` into `host`. When that means sunglasses off or on, the hand does it. `m` is remembered between calls:
// { k: how far off they are (0 on, 1 off), pose: the mood they were taken off for, run }.
export function drawMood(host, mood, wear, m, still = false) {
  const off = wear.shades && takesOff(mood) ? 1 : 0, from = wear.shades ? m.k || 0 : 0, run = m.run = (m.run || 0) + 1;
  if (off) m.pose = mood;
  if (still || from === off) { m.k = off; host.innerHTML = blob(mood, wear); return; }
  m.k = from; host.innerHTML = blob(mood, wear, from, m.pose);
  const hand = host.querySelector('.pb-gl'), begin = performance.now() + (off ? LATE[mood] || 0 : 0), ms = TAKE * Math.abs(off - from);
  const frame = (now) => {
    if (run !== m.run) return;
    const t = clamp((now - begin) / ms);
    m.k = mix(from, off, t);
    if (t < 1) { hand.innerHTML = glasses(m.k, m.pose); requestAnimationFrame(frame); return; }
    if (off) hand.innerHTML = glasses(1, m.pose); else host.innerHTML = blob(mood, wear);
  };
  requestAnimationFrame(frame);
}

/* ---------- the twirl ---------- */
export const TWIRL = 2700; // ms
const CROUCH = 350, SPIN = 1900, TURNS = 3;

// flare: how far the hem is thrown out, lean: how far it trails the turn, size: 0 to 1 as it grows out of the spin.
function flying(flare, lean, size, phase, back) {
  const w = mix(20, 53 + flare * 34, size), y = mix(46, 88 - flare * 20, size), l = 50 - w + lean, r = 50 + w + lean, n = 5;
  const hem = Array.from({ length: n + 1 }, (_, i) => [mix(l, r, i / n), y + Math.sin(phase + i * 1.9) * flare * 5 - Math.abs(i / n - 0.5) * flare * 10]);
  let d = `M${back ? 24 : 27} 38C${mix(24, l, 0.45)} ${mix(38, y, 0.28)} ${mix(24, l, 0.78)} ${mix(38, y, 0.66)} ${hem[0]}`;
  for (let i = 1; i <= n; i++) d += `Q${(hem[i - 1][0] + hem[i][0]) / 2} ${(hem[i - 1][1] + hem[i][1]) / 2 + 9 * size} ${hem[i]}`;
  d += `C${mix(76, r, 0.78)} ${mix(38, y, 0.66)} ${mix(76, r, 0.45)} ${mix(38, y, 0.28)} ${back ? 76 : 73} 38${back ? 'Q50 48 24 38' : ''}z`;
  const folds = size < 0.6 ? '' : (back ? [1, 2, 3, 4] : [0.6, 4.4]).map((i) => { const x = mix(l, r, i / n); return line(`M${mix(50, x, 0.72)} ${mix(42, y, 0.62)}L${mix(50, x, 0.93)} ${y - 5}`, 3, '#c43a08'); }).join('');
  return `<path d="${d}" fill="#ff5a1f" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>${folds}`;
}

// The blob `ms` into its twirl: it crouches, jumps and spins three times, and lands with the cape on.
export function twirl(ms) {
  const u = clamp((ms - CROUCH) / SPIN), spinning = u > 0 && u < 1, after = Math.max(0, ms - CROUCH - SPIN) / 1000;
  const turn = (1 - Math.pow(1 - u, 2.2)) * TURNS * 2 * Math.PI, cos = Math.cos(turn), sin = Math.sin(turn);
  const speed = spinning ? Math.pow(1 - u, 1.2) * 2.2 * Math.min(1, u * 8) : 0, size = smooth((u * SPIN - 80) / 500);
  const flare = spinning ? clamp(speed * 0.75 + 0.12 * (1 - u)) : after ? Math.max(0, 0.3 * Math.exp(-after * 4) * Math.sin(after * 11)) : 0;
  const crouch = smooth(ms / 300) * (1 - smooth((ms - CROUCH) / 120)), hop = Math.sin(Math.PI * clamp(u / 0.95)) * 17, land = after ? Math.exp(-after * 6) * Math.cos(after * 16) * 0.16 : 0;
  const back = cos < 0 && size > 0, cape = size ? flying(flare, -sin * (8 + flare * 8) * size, size, turn * 1.5, back) : '';
  const lift = mix(56, 48, speed / 2), arms = spinning ? `M22 58 7 ${lift}M78 58 93 ${lift}` : after ? 'M21 60 10 66 20 74M79 60 90 66 80 74' : 'M21 62 12 73M79 62 88 73';
  const face = spinning && cos <= 0 ? '' : `<g clip-path="url(#pb-body)"><g transform="translate(${50 + sin * 31} 0) scale(${Math.max(0.05, cos)} 1) translate(-50 0)">${FACE(size > 0.3)}</g></g>`;
  let air = '';
  if (spinning) {
    for (let i = 0; i < 14; i++) { const a = turn * 0.9 + i * 2.4, k = (i * 0.37 + ms * 0.0009) % 1, r = 52 + k * 38; air += `<circle cx="${50 + Math.cos(a) * r}" cy="${72 - k * 46 + Math.sin(a) * 12}" r="${2.6 - k * 1.3}" fill="${i % 2 ? V : '#ff7a1a'}" opacity="${1 - k}"/>`; }
    if (speed > 0.5) for (const [rx, ry, y] of [[93, 16, 60], [91, 14, 76]]) air += `<ellipse cx="50" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="#fff" stroke-width="2" opacity="${clamp(speed - 0.5) * 0.45}" stroke-dasharray="70 190" stroke-dashoffset="${-turn * 46}" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 100 98" class="pb" aria-hidden="true"><defs><clipPath id="pb-body"><path d="${BODY}"/></clipPath></defs>
    <g transform="translate(50 ${94 - hop}) rotate(${spinning ? sin * 4 : 0}) scale(${1 + crouch * 0.14 + land * 0.9} ${1 - crouch * 0.2 - land}) translate(-50 -94)">${back ? '' : cape}${line('M38 86v8M62 86v8', 7, 'var(--pet-line)')}${line(arms, 6.5, 'var(--pet-line)')}
    <path d="${BODY}" fill="${V}" stroke="${K}" stroke-width="5"/>${face}${back ? cape : ''}</g>${air}</svg>`;
}
