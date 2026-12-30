// Unit conversion and number formatting. Which unit is used where is worked out in src/lib/units.js.
import { I } from '../components/icons.js';
import { CM_IN, KG_LB, feetInches, fromUnit, otherUnit, switchHeight, toUnit, unitsOf } from '../lib/units.js';
import { changeTone, parseNum } from '../lib/calc.js';
import { goalDirection } from '../lib/pet.js';
import { M } from './metrics.js';
import { P } from './state.js';

/* ---------- units ---------- */
export { CM_IN, KG_LB };
const U = () => unitsOf(P());
export const imp = () => U().mass === 'lb'; // weight in pounds
export const mU = () => U().mass, lU = () => U().len, gU = () => U().gym, hU = () => U().height;
export const toMass = (kg) => toUnit(mU(), kg), fromMass = (v) => fromUnit(mU(), v);
export const toLen = (cm) => toUnit(lU(), cm), fromLen = (v) => fromUnit(lU(), v);
// Energy: kcal or kJ. A kJ amount is kept to 2 decimals of a kcal, so what was typed comes back as typed.
export const eU = () => U().energy, eName = () => (eU() === 'kJ' ? 'Kilojoules' : 'Calories'), eDp = () => (eU() === 'kJ' ? 2 : 0);
export const toEnergy = (kcal) => toUnit(eU(), kcal), fromEnergy = (v) => fromUnit(eU(), v);
export const toHeight = (cm) => toUnit(hU(), cm), fromHeight = (v) => fromUnit(hU(), v);
export const conv = (k, v) => (v == null ? null : M[k].group === 'mass' ? toMass(v) : M[k].group === 'len' ? toLen(v) : v);
export const unitOf = (k) => (M[k].group === 'mass' ? mU() : M[k].group === 'len' ? lU() : '%');
export const n1 = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));
// Weight, fat/lean mass and body fat % follow the decimal-places setting; tape measures always show 1.
export const dp = () => (P().decimals === 2 ? 2 : 1);
export const nd = (v, d) => n1(v, d ?? dp());
export const dpK = (k) => (M[k].group === 'len' ? 1 : dp());
export const nk = (k, v) => n1(v, dpK(k));
// A single weigh-in shows as entered (83.1, not 83.10); averages and calculated values follow the setting.
export const rawW = (kg) => {
  if (kg == null) return '';
  const x = +toMass(kg).toFixed(2);
  return Math.abs(x * 10 - Math.round(x * 10)) < 1e-6 ? x.toFixed(1) : x.toFixed(2);
};
export const fmtK = (k, v, withUnit = true) => (v == null ? '—' : `${nk(k, conv(k, v))}${withUnit ? (unitOf(k) === '%' ? '%' : ' ' + unitOf(k)) : ''}`);
export const heightText = (cm) => {
  if (!cm) return '—';
  if (hU() === 'cm') return `${n1(cm)} cm`;
  const [ft, inch] = feetInches(cm / CM_IN); return `${ft}′ ${inch}″`;
};
export { parseNum };
export const LIMITS = { w: [20, 400], neck: [15, 80], waist: [35, 260], hip: [40, 260], height: [90, 250], bf: [2, 75] };

export function delta(k, d, { unit = true, sign = false } = {}) {
  if (d == null || !Number.isFinite(d)) return '';
  const v = M[k].group === 'pct' ? d : conv(k, d);
  const d0 = dpK(k);
  const r = +v.toFixed(d0);
  const u = unit ? (unitOf(k) === '%' ? (sign ? ' pts' : '%') : ' ' + unitOf(k)) : '';
  if (r === 0) return `<span class="dl flat">±0${u}</span>`;
  const up = r > 0, cls = changeTone(M[k].good, up, goalDirection(P()) > 0); // gaining: picked in the calorie calculator
  return `<span class="dl ${cls}"><span class="ar">${up ? '▲' : '▼'}</span>${Math.abs(r).toFixed(d0)}${u}</span>`;
}

/* ---------- fields with a unit you can tap ---------- */
const shown = (g, m, dec) => (g === 'energy' ? String(+toEnergy(m).toFixed(eU() === 'kJ' ? 0 : 1)) : g === 'mass' && !dec ? rawW(m) : n1(toUnit(U()[g], m)));
// The attributes of an input that holds a weight, a tape measurement, a height or energy. m: the saved value in kg, cm or kcal, ph: one to
// hint at (kg or cm), eg: what to hint at without one, [metric, imperial], dec: always one decimal.
export const unitAttrs = (g, m, { ph, eg = ['', ''], dec } = {}) => `inputmode="decimal" value="${m != null ? shown(g, m, dec) : ''}" placeholder="${ph != null ? shown(g, ph, dec) : eg[['lb', 'in', 'kJ'].includes(U()[g]) ? 1 : 0]}" data-g="${g}" data-m="${m ?? ''}" data-ph="${ph ?? ''}" data-eg="${eg.join('|')}" ${dec ? 'data-dec="1"' : ''}`;
const called = (g, u) => (g === 'height' && u === 'in' ? 'ft' : u);
export const unitBtn = (g) => `<button type="button" class="suf ubtn" data-act="unit" data-u="${g}" aria-label="In ${called(g, U()[g])}. Switch to ${called(g, otherUnit(g, U()[g]))}"><span>${called(g, U()[g])}</span>${I.swap}</button>`;
// A height. In cm it is one input. In feet that input is hidden and keeps the total in inches, so forms read it the same
// way, and two small ones for feet and inches are typed in instead (see syncHeight).
const parts = (v) => (v === '' || !Number.isFinite(+v) ? ['', ''] : feetInches(+v));
export function heightField(name, cm, cls = '') {
  const [ft, inch] = parts(cm != null && hU() === 'in' ? shown('height', cm) : '');
  const part = (id, label, v, eg) => `<span class="hpt"><input data-part="${id}" inputmode="decimal" value="${v}" placeholder="${eg}" aria-label="Height, ${label}"><span class="suf">${id}</span></span>`;
  return `<div class="inp hgt ${cls} ${hU() === 'in' ? 'ft' : ''}"><input ${name} ${unitAttrs('height', cm, { eg: ['178', '70'] })}>${part('ft', 'feet', ft, 5)}${part('in', 'inches', inch, 10)}${unitBtn('height')}</div>`;
}
// Feet or inches were typed: puts the total in the hidden input.
export function syncHeight(box) {
  const [ft, inch] = ['ft', 'in'].map((k) => parseNum(box.querySelector(`[data-part="${k}"]`).value));
  box.querySelector('[data-g]').value = ft == null && inch == null ? '' : String((ft || 0) * 12 + (inch || 0));
  if (Number.isNaN(ft) || Number.isNaN(inch)) box.querySelector('[data-g]').value = '?';
}
export const massText = (kg, dec) => `<span data-kg="${kg}" ${dec ? 'data-dec="1"' : ''}>${dec ? nd(toMass(kg)) : rawW(kg)} ${mU()}</span>`;
const typed = (el) => el.value !== el.defaultValue;
// What a field holds, in kg, cm or kcal. An untouched one gives back exactly what was saved, not its rounded self.
export const fieldValue = (el, v) => (el?.dataset.m && !typed(el) ? +el.dataset.m : fromUnit(U()[el?.dataset.g], v));
// The same for energy, rounded when it was just typed.
export function readEnergy(el, v) {
  const k = fieldValue(el, v), by = eU() === 'kJ' ? 100 : 10;
  return !Number.isFinite(k) || (el.dataset.m && !typed(el)) ? k : Math.round(k * by) / by;
}

// Shows everything under `root` in the units picked now, without redrawing it. A saved number is converted. One that was
// just typed stays as it is: whoever types 32 and then taps cm to in means 32 inches.
export function showUnits(root) {
  root.querySelectorAll('input[data-g]').forEach((el) => {
    const { g, m, ph, eg, dec } = el.dataset;
    if (m && !typed(el)) el.value = el.defaultValue = shown(g, +m, dec);
    const box = el.closest('.hgt');
    if (box && box.classList.contains('ft') !== (hU() === 'in')) {
      if (typed(el)) { const v = switchHeight(parseNum(el.value) ?? NaN, hU()); el.value = v == null ? '' : String(Math.round(v * 10) / 10); }
      box.classList.toggle('ft', hU() === 'in');
      const v = parts(hU() === 'in' ? el.value : ''); ['ft', 'in'].forEach((k, i) => { box.querySelector(`[data-part="${k}"]`).value = v[i]; });
    }
    el.placeholder = ph ? shown(g, +ph, dec) : eg.split('|')[['lb', 'in', 'kJ'].includes(U()[g]) ? 1 : 0];
  });
  root.querySelectorAll('.ubtn').forEach((b) => { b.outerHTML = unitBtn(b.dataset.u); });
  root.querySelectorAll('[data-kg]').forEach((e) => { e.outerHTML = massText(+e.dataset.kg, e.dataset.dec); });
}
