// The number pad for a set: weight, then reps (or seconds). In place of the phone's keyboard, with steps for the plates.
// ui.pad: { a, b: exercise and set, side: 'L' or 'R' when they are apart, or WARM for a warm-up, f: 'w' or 'n', w, n: as typed, fresh: the next digit replaces it, past: in a saved workout, menu: its units are open }
import { state, save } from '../../lib/store.js';
import { PIECES, byPiece, SIDES, exerciseOf, isWarm, perOf, readWeight, setAt, switchUnit, unitIn } from '../../lib/training.js';
import { openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { I } from '../../components/icons.js';
import { after, eachOf, kgText, liveUnit, pastWorkout, setText, sheetTop } from './pages.js';
import { setPer } from './exercise.js';
import { lastOne, offered } from './past.js';
import { NUMBER, before, liveEx, shown, warmName } from './workout.js';

const padEx = () => { const p = ui.pad; if (!p.past) return liveEx(p.a); const e = pastWorkout().exs[p.a]; return exerciseOf(e.ex, state, e.name); };
const padUnit = (p) => { if (!p.past) return liveUnit(p.a); const w = pastWorkout(); return unitIn(state, w, w.exs[p.a]); };
const UNITS = [['kg', 'kg'], ['lb', 'lb'], ['none', 'No unit']];
const STEPS = { kg: [1.25, 2.5, 5], lb: [2.5, 5, 10], none: [1, 2] }, both = (l) => [...l.map((n) => -n).reverse(), ...l];
const howMany = (x) => byPiece(x) && !x.gone && (!ui.pad.side || isWarm(ui.pad.side)) && PIECES[x.kit]; // how many dumbbells, kettlebells or cables can be asked: what one is called, and two
const steps = (p) => (p.f === 'w' ? both(STEPS[padUnit(p)]) : p.k === 't' ? [-5, 5] : [-1, 1]);

function padHTML() {
  const p = ui.pad, x = padEx(), many = howMany(x), { k } = p, { was, last } = p.past ? lastOne(x, p) : before(x, p.b, p.side), warm = isWarm(p.side) && warmName((p.past ? pastWorkout() : state.live).exs[p.a], p.b), u = padUnit(p), unit = (u === 'none' ? 'No unit' : u) + (many ? { total: u === 'none' ? '' : `, one ${many[0]}`, hand: ', each hand', side: ', each side' }[perOf(x)] : p.side && !warm ? '' : eachOf(x)), moves = steps(p);
  const box = (f, label, cls = '') => `<button class="tr-box" data-act="padBox" data-f="${f}" aria-pressed="${p.f === f}"><span class="tr-s ${cls}">${label}</span><b class="${p.fresh && p.f === f ? 'fresh' : ''}">${p[f] || '0'}</b></button>`;
  return `${sheetTop(esc(x.name), `${warm || `Set ${p.b + 1}${p.side ? `, ${SIDES[p.side].toLowerCase()}` : ''}`}${was ? `, last time ${setText(was, last.unit, last.unit === u ? '' : after(last.unit))}` : ''}`)}
    <div class="tr-boxes" aria-live="polite"><div class="tr-bw">${box('w', `Weight, ${unit}`, 'tr-under')}<button class="tr-ub" data-act="padMenu" aria-expanded="${!!p.menu}" aria-label="${unit}. Change the unit"><span>${unit}</span>${I.chevD}</button>${p.menu ? `<div class="tr-um" role="group" aria-label="${many ? `Unit and ${many[1]}` : 'Unit'}">${UNITS.map(([v, l]) => `<button data-act="padUnit" data-v="${v}" aria-pressed="${v === u}">${l}${v === u ? I.check : ''}</button>`).join('')}${many ? `<i></i>${[['total', `One ${many[0]}`], ['hand', `Two ${many[1]}`], ['side', 'One, each side']].map(([v, l]) => `<button data-act="padPer" data-v="${v}" aria-pressed="${v === perOf(x)}">${l}${v === perOf(x) ? I.check : ''}</button>`).join('')}` : ''}</div>` : ''}</div>${box('n', NUMBER[k])}</div>
    ${p.menu ? '<div class="tr-uo" data-act="padMenu"></div>' : ''}
    <div class="tr-steps ${moves.length > 4 ? 'six' : ''}">${moves.map((n) => `<button data-act="padStep" data-n="${n}" aria-label="${n < 0 ? 'Take off' : 'Add'} ${Math.abs(n)}">${n < 0 ? '−' : '+'}${Math.abs(n)}</button>`).join('')}</div>
    <div class="tr-keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((c) => `<button data-act="padKey" data-k="${c}" ${c === 'del' ? 'aria-label="Delete"' : c === '.' ? `aria-label="Decimal point" ${p.f === 'n' ? 'disabled' : ''}` : ''}>${c === 'del' ? I.del : c}</button>`).join('')}</div>
    <button class="tr-btn" data-act="padGo">${p.f === 'w' ? 'Next' : 'Done'}</button>`;
}
const draw = () => { $('.sheet.tr-pad').innerHTML = padHTML(); };

export function openPad(a, b, f = 'w', past = false, side = undefined) {
  const v = past ? offered(a, b, side) || (() => { const s = setAt(pastWorkout().exs[a], b, side), k = s.t != null ? 't' : 'r'; return { w: s.w, n: s[k], k }; })() : shown(a, b, side);
  ui.pad = { a, b, side, f, past, k: v.k, w: v.w == null ? '' : kgText(v.w, past ? unitIn(state, pastWorkout(), pastWorkout().exs[a]) : liveUnit(a)), n: v.n == null ? '' : String(v.n), fresh: true };
  if (!past) { state.live.at = side ? [a, b, side] : [a, b]; save(); } // if Kaeji is closed here, it opens here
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
export function padMenu() { ui.pad.menu = !ui.pad.menu; draw(); $('.tr-um [aria-pressed="true"]')?.focus({ preventScroll: true }); }
// Another unit for this exercise in this workout. The number that is typed stays.
export function setPadUnit(unit) {
  const p = ui.pad, w = p.past ? pastWorkout() : state.live;
  if (unit !== padUnit(p)) switchUnit(state, w, w.exs[p.a].ex, unit);
  Object.assign(p, { menu: false, f: 'w', fresh: true }); draw(); $('.tr-ub').focus({ preventScroll: true });
}
// One dumbbell, kettlebell or cable, or two, for this exercise from now on and in what was done before.
export function setPadPer(per) {
  setPer(padEx().id, per); Object.assign(ui.pad, { menu: false }); draw(); $('.tr-ub').focus({ preventScroll: true });
}
// What was typed, the weight in kg (or as it is, without a unit).
export const padSet = () => { const p = ui.pad; return { w: readWeight(p.w, padUnit(p)), n: Math.round(parseFloat(p.n) || 0) }; };
