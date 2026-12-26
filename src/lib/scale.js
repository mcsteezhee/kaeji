// The scale a number is slid on: which lines are in view, and where a slide or a flick ends. No DOM.
// dp: decimals. One line is one step: 0.1 with one decimal, 0.01 with two.
export const GAP = { 1: 13, 2: 11 }; // px between two lines
const GLIDE = 325; // ms: how far a flick carries on, about as an iPhone's own lists do

export const snap = (v, dp) => Math.round(v * 10 ** dp) / 10 ** dp;
// The limits as steps that are inside them.
export const inside = (lo, hi, dp) => [Math.ceil(lo * 10 ** dp - 1e-6) / 10 ** dp, Math.floor(hi * 10 ** dp + 1e-6) / 10 ** dp];
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
// The number after the finger moved dx px. Sliding to the left goes up.
export const slide = (v, dx, dp, range) => clamp(v - dx / GAP[dp] / 10 ** dp, range);
// The line it comes to rest on when let go at `speed` (px per ms), and how quickly it gets there.
export function glide(v, speed, dp, range) {
  const s = Math.abs(speed) < 0.05 ? 0 : speed;
  return { to: snap(slide(v, s * GLIDE, dp, range), dp), ms: s ? Math.min(GLIDE, 90 + Math.abs(s) * 500) : 90 };
}
// The lines across `width` px with v in the middle: { x, size: 2 (with its number) | 1 | 0, name }.
export function marks(v, width, dp, [lo, hi]) {
  const k = 10 ** dp, c = v * k, half = width / 2 / GAP[dp], out = [];
  for (let i = Math.max(Math.round(lo * k), Math.ceil(c - half - 2)); i <= Math.min(Math.round(hi * k), Math.floor(c + half + 2)); i++) {
    const size = i % 10 === 0 ? 2 : i % 5 === 0 ? 1 : 0;
    out.push({ x: width / 2 + (i - c) * GAP[dp], size, ...(size === 2 && { name: (i / k).toFixed(dp - 1) }) });
  }
  return out;
}
