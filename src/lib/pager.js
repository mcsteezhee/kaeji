// The pages that sit side by side under their names, and where a swipe between them ends. No DOM; see app/pager.js.
export const PAGES = [['home', 'Today'], ['food', 'Calories'], ['training', 'Training']];
export const beside = (tab, dir) => PAGES[PAGES.findIndex(([t]) => t === tab) + dir]?.[0] ?? null;

const FAR = 0.28, FLICK = 0.4, LEAST = 24; // share of the width, px per ms, px

// Did a swipe of dx px, over ms, on a page w px wide turn the page? 1: to the next, -1: to the one before, 0: neither.
export function turned(dx, ms, w) {
  const far = Math.abs(dx), quick = far > LEAST && far / Math.max(1, ms) > FLICK;
  return far > w * FAR || quick ? (dx < 0 ? 1 : -1) : 0;
}

// What moves with the page when the block under the names changes from h0 to h1 px. y: how far the screen was scrolled. t: 0 to 1, how far along.
// h: the block's height. down: how much lower the new page has to be drawn for its top to show under the row of names.
// top: where to scroll once it is there. Once the block is out of sight it stays there; without one, that takes a real scroll (LEAST).
export function glide(y, h0, h1, t) {
  const stuck = y >= Math.max(h0, LEAST), h = stuck ? h0 : h0 + (h1 - h0) * t;
  return { h, down: Math.max(0, y - h), top: stuck ? h1 : Math.min(y, h1) };
}
