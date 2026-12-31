// Bottom sheets: open, close and the shared sheet header.
import { I } from '../components/icons.js';
import { keepPage, leavePage } from './keyboard.js';
import { $, ui } from './state.js';

/* ============================== sheets ============================== */

// The sheet another one was opened on top of (openOver): its own elements, so what was typed in it stays.
let under = null;

// label: its name for screen readers, for a sheet without a title.
export function openSheet(html, cls = '', label = '') {
  const root = $('#sheets');
  under = null; if (!root.classList.contains('on')) keepPage();
  root.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true" ${label ? `aria-label="${label}"` : ''}>${html}</div>`;
  root.classList.add('on');
  document.body.classList.add('noscroll');
}
export function closeSheet() {
  const root = $('#sheets');
  root.classList.remove('on'); root.innerHTML = '';
  document.body.classList.remove('noscroll');
  ui.sheet = null; ui.sex = null; under = null; leavePage();
}
// What scrolls in the open sheet.
const scrolled = () => [...document.querySelectorAll('.sheet, .sheet .lf-body')];

// Opens a page to read, such as How to measure. When a sheet is already open, closing the page goes back to it (backUnder).
export function openOver(open) {
  const root = $('#sheets'), kept = root.classList.contains('on') && { all: [...root.childNodes], tops: scrolled().map((e) => e.scrollTop), sheet: ui.sheet };
  open();
  if (kept) under = kept;
}
export function backUnder() {
  if (!under) return false;
  const { all, tops, sheet } = under;
  $('#sheets').replaceChildren(...all); $('.sheet').style.animation = 'none'; // it was there all along: it doesn't slide in again
  scrolled().forEach((e, i) => { e.scrollTop = tops[i]; });
  ui.sheet = sheet; under = null;
  return true;
}
export const sheetHead = (title, sub = '') => `<div class="sheet-h"><div><h2>${title}</h2>${sub ? `<p class="muted sm">${sub}</p>` : ''}</div><button class="icon-btn" data-act="closeSheet" aria-label="Close">${I.x}</button></div>`;
