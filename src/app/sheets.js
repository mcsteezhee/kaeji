// Bottom sheets: open, close and the shared sheet header.
import { I } from '../components/icons.js';
import { $, ui } from './state.js';

/* ============================== sheets ============================== */

export function openSheet(html, cls = '') {
  const root = $('#sheets');
  root.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  root.classList.add('on');
  document.body.classList.add('noscroll');
}
export function closeSheet() {
  const root = $('#sheets');
  root.classList.remove('on'); root.innerHTML = '';
  document.body.classList.remove('noscroll');
  ui.sheet = null;
}
export const sheetHead = (title, sub = '') => `<div class="sheet-h"><div><h2>${title}</h2>${sub ? `<p class="muted sm">${sub}</p>` : ''}</div><button class="icon-btn" data-act="closeSheet" aria-label="Close">${I.x}</button></div>`;
