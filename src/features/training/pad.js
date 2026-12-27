// The number pad for a set: weight, then reps (or seconds). In place of the phone's keyboard, with steps for the plates.
// ui.pad: { a, b: exercise and set, f: 'w' or 'n', w, n: as typed, fresh: the next digit replaces it, past: in a saved workout }
import { state, save } from '../../lib/store.js';
import { exerciseOf, readWeight } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { mU } from '../../app/units.js';
import { I } from '../../components/icons.js';
import { amountOf, kgText, pastWorkout, setText, sheetTop } from './pages.js';
import { NUMBER, lastOf, liveEx, shown } from './workout.js';

const padEx = () => { const p = ui.pad; if (!p.past) return liveEx(p.a); const e = pastWorkout().exs[p.a]; return exerciseOf(e.ex, state, e.name); };
const steps = (p, x) => (p.f === 'w' ? (mU() === 'lb' ? [-10, -5, 5, 10] : [-5, -2.5, 2.5, 5]) : amountOf(x) === 't' ? [-5, 5] : [-1, 1]);

function padHTML() {
  const p = ui.pad, x = padEx(), k = p.past ? p.k : amountOf(x), was = !p.past && lastOf(x)?.sets[p.b], each = x.count === 'side' ? ', each side' : x.kit === 'Dumbbells' ? ', each hand' : '';
  const box = (f, label) => `<button class="tr-box" data-act="padBox" data-f="${f}" aria-pressed="${p.f === f}"><span class="tr-s">${label}</span><b class="${p.fresh && p.f === f ? 'fresh' : ''}">${p[f] || '0'}</b></button>`;
  return `${sheetTop(esc(x.name), `Set ${p.b + 1}${was ? `, last time ${setText(was)}` : ''}`)}
    <div class="tr-boxes" aria-live="polite">${box('w', mU() + each)}${box('n', NUMBER[k])}</div>
    <div class="tr-steps">${steps(p, x).map((n) => `<button data-act="padStep" data-n="${n}" aria-label="${n < 0 ? 'Take off' : 'Add'} ${Math.abs(n)}">${n < 0 ? '−' : '+'}${Math.abs(n)}</button>`).join('')}</div>
    <div class="tr-keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((c) => `<button data-act="padKey" data-k="${c}" ${c === 'del' ? 'aria-label="Delete"' : c === '.' ? `aria-label="Decimal point" ${p.f === 'n' ? 'disabled' : ''}` : ''}>${c === 'del' ? I.del : c}</button>`).join('')}</div>
    <button class="tr-btn" data-act="padGo">${p.f === 'w' ? 'Next' : 'Done'}</button>`;
}
const draw = () => { $('.sheet.tr-pad').innerHTML = padHTML(); };

export function openPad(a, b, f = 'w', past = false) {
  const v = past ? (() => { const s = pastWorkout().exs[a].sets[b], k = s.t != null ? 't' : 'r'; return { w: s.w, n: s[k], k }; })() : shown(a, b);
  ui.pad = { a, b, f, past, k: v.k, w: v.w == null ? '' : kgText(v.w), n: v.n == null ? '' : String(v.n), fresh: true };
  if (!past) { state.live.at = [a, b]; save(); } // if Kaeji is closed here, it opens here
  ui.sheet = 'trPad';
  $('#toast').classList.remove('on'); // it would lie over the keys
  openSheet('', 'tr-pad', 'Enter the set'); draw();
}
export function padBox(f) { ui.pad.f = f; ui.pad.fresh = true; draw(); }
export function padKey(k) {
  const p = ui.pad; let v = p.fresh ? '' : p[p.f];
  if (k === 'del') v = v.slice(0, -1);
  else if (k === '.') { if (p.f === 'n' || v.includes('.')) return; v = `${v || '0'}.`; }
  else if (v.replace('.', '').length < (p.f === 'w' ? 5 : 4) && !/\.\d\d$/.test(v)) v = v === '0' ? k : v + k;
  p[p.f] = v; p.fresh = false; draw();
}
export function padStep(n) {
  const p = ui.pad;
  p[p.f] = String(Math.max(0, +((parseFloat(p[p.f]) || 0) + n).toFixed(2))); p.fresh = true; draw();
}
// What was typed, in kg.
export const padSet = () => { const p = ui.pad; return { w: readWeight(p.w, mU()), n: Math.round(parseFloat(p.n) || 0) }; };
