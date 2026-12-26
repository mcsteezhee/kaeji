// Bottom sheets: open, close and the shared sheet header.
import { I } from '../components/icons.js';
import { $, ui } from './state.js';

/* ============================== sheets ============================== */

// label: its name for screen readers, for a sheet without a title.
export function openSheet(html, cls = '', label = '') {
  const root = $('#sheets');
  root.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true" ${label ? `aria-label="${label}"` : ''}>${html}</div>`;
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
