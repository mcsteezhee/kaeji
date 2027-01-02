// App-wide state: the profile shortcut, derived data, UI state, toast and update checks.
import { state, save } from '../lib/store.js';
import * as C from '../lib/calc.js';
import { render } from './render.js';

export const APP_VERSION = '1.102.0';
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const P = () => state.profile;
export const countsHelp = () => !state.ui.noHelp; // are sets counted for muscles that only help?

/* ---------- derived data ---------- */
export let D = C.derive(state);
export const recompute = () => { D = C.derive(state); };
export const measured = () => D.weeks.filter((w) => w.bf != null);
export function commit(msg, undo) { save(); recompute(); render(); if (msg) toast(msg, undo); }

/* ---------- ui state ---------- */
export const rt = { disposeChart: null, updateReady: false, manualUpdate: false };
export const ui = { tab: 'home', sheet: null, logDate: null, sex: null, weekDate: null, histOpen: new Set(), importPreview: null, foodDate: null, wkBack: 0, draft: null, draftMeal: null, ticks: [] };

/* ---------- toast ---------- */
export let toastT;
// undo: a function that takes the change back. The message then has an Undo button (or `label`) and stays longer.
// msg: text, or { head, rest } to make its first sentence stand out.
export function toast(msg, undo, label = 'Undo') {
  const t = $('#toast');
  t.textContent = '';
  if (msg.head) {
    const p = document.createElement('span'), b = document.createElement('b');
    b.textContent = msg.head; p.append(b, ` ${msg.rest}`); t.append(p);
  } else t.textContent = msg;
  t.classList.toggle('two', !!msg.head);
  if (undo) {
    const b = document.createElement('button');
    b.textContent = label; b.onclick = () => { t.classList.remove('on'); undo(); };
    t.append(b);
  }
  t.classList.toggle('has-undo', !!undo); t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), undo ? 6000 : 2400);
}

// failed: shows the text, so it can be copied by hand.
export function copyText(text, msg, failed) {
  const no = () => { failed(); toast('Couldn’t copy automatically. Copy the text by hand.'); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast(msg), no); else no();
}

/* ---------- updates ---------- */
export async function checkUpdate(manual) {
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (!reg) { if (manual) location.reload(); return; }
  if (manual) { rt.manualUpdate = true; toast('Checking for updates…'); }
  try { await reg.update(); } catch { if (manual) { rt.manualUpdate = false; toast('Couldn’t check. Are you online?'); } return; }
  if (reg.installing || reg.waiting) { if (manual) toast('Downloading the new version…'); return; }
  if (manual) { rt.manualUpdate = false; toast(`You’re on the latest version (v${APP_VERSION})`); }
}
