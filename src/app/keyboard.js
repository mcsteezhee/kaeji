// The phone's keyboard and the bottom sheets. It lies over the page, so an open sheet is fitted into what is left above it.
// iOS only moves a field into view when it was tapped itself, not when a button puts the cursor in it.
import { $ } from './state.js';

// `kb` is on the sheet while the keyboard is up, and `tight` too on a small phone. With a Mac's or Bluetooth keyboard an iPhone only
// shows a thin bar with ✓, and doesn't say so. The sheet then ends above where it is (`bar`).
const BAR = 64, iOS = CSS.supports('-webkit-touch-callout', 'none');
// How far the page behind was scrolled when the sheet opened. iOS moves it to make room for the keyboard, so it is put back.
let pageAt = null, typed = false;
export const keepPage = () => { pageAt = scrollY; typed = false; };
export const pageTop = () => { pageAt = null; scrollTo(0, 0); };
// The sheet closed. Without a keyboard the page never moved, and may go anywhere now.
export const leavePage = () => { if (!typed) pageAt = null; };
const tall = {}; // the tallest the page has been, for each width: less than that is the keyboard
const typing = () => document.activeElement?.matches?.('.sheet :is(input:not([type="date"], [type="time"], [type="checkbox"], [type="radio"], [type="file"], [type="range"]), textarea)');
// settled: long enough after a tap on a field that a full keyboard would have come up.
export function fitKeyboard(settled = $('.sheet')?.classList.contains('bar')) {
  const s = $('.sheet'), v = window.visualViewport, root = document.documentElement.style;
  if (!s || !v) {
    root.removeProperty('--kb');
    if (pageAt != null && !$('#sheets.on')) { scrollTo(0, pageAt); pageAt = null; }
    return;
  }
  const full = tall[innerWidth] = Math.max(tall[innerWidth] || 0, innerHeight);
  const under = Math.max(0, $('#sheets').clientHeight - v.height - v.offsetTop);
  const kb = v.scale < 1.05 && typing() && matchMedia('(pointer: coarse)').matches && full - v.height > 120;
  const bar = !kb && iOS && settled && typing();
  typed ||= !!(kb || bar);
  root.setProperty('--kb', `${kb ? under : bar ? BAR : 0}px`); s.style.setProperty('--pan', `${kb ? v.offsetTop : 0}px`); // --kb also lifts the message (#toast)
  root.setProperty('--kb-y', `${v.pageTop + v.height}px`); s.style.setProperty('--room', `${v.height - (bar ? BAR : 0)}px`);
  s.classList.toggle('bar', !!bar); s.classList.toggle('kb', !!kb); s.classList.toggle('tight', !!kb && v.height < 560);
  // A ticked food stays in view as a whole while its numbers are typed.
  if (kb) (document.activeElement.closest('.lf-row') || document.activeElement).scrollIntoView({ block: 'nearest' }); else if (pageAt != null && scrollY !== pageAt && (bar || !typing())) scrollTo(0, pageAt);
}
for (const e of ['resize', 'scroll']) window.visualViewport?.addEventListener(e, () => fitKeyboard());
window.visualViewport?.addEventListener('resize', () => setTimeout(fitKeyboard, 450, true)); // it can go away with the cursor still there, which leaves the bar
for (const e of ['focusin', 'focusout']) document.addEventListener(e, () => { setTimeout(fitKeyboard, 60); setTimeout(fitKeyboard, 450, true); });
