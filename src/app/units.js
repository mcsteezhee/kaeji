// Unit conversion and number formatting. Which unit is used where is worked out in src/lib/units.js.
import { I } from '../components/icons.js';
import { CM_IN, KG_LB, fromUnit, otherUnit, toUnit, unitsOf } from '../lib/units.js';
import { M } from './metrics.js';
import { P } from './state.js';

/* ---------- units ---------- */
export { CM_IN, KG_LB };
const U = () => unitsOf(P());
export const imp = () => U().mass === 'lb'; // weight in pounds
export const mU = () => U().mass, lU = () => U().len, hU = () => U().height;
export const toMass = (kg) => toUnit(mU(), kg), fromMass = (v) => fromUnit(mU(), v);
export const toLen = (cm) => toUnit(lU(), cm), fromLen = (v) => fromUnit(lU(), v);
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
  const inch = cm / CM_IN; return `${Math.floor(inch / 12)}′ ${n1(inch % 12)}″`;
};
export { parseNum } from '../lib/calc.js';
export const LIMITS = { w: [20, 400], neck: [15, 80], waist: [35, 260], hip: [40, 260], height: [90, 250], bf: [2, 75] };

export function delta(k, d, { unit = true, sign = false } = {}) {
  if (d == null || !Number.isFinite(d)) return '';
  const v = M[k].group === 'pct' ? d : conv(k, d);
  const d0 = dpK(k);
  const r = +v.toFixed(d0);
  const u = unit ? (unitOf(k) === '%' ? (sign ? ' pts' : '%') : ' ' + unitOf(k)) : '';
  if (r === 0) return `<span class="dl flat">±0${u}</span>`;
  const up = r > 0, g = M[k].good;
  const cls = g === 'none' ? 'flat' : (up && g === 'up') || (!up && g === 'down') ? 'good' : 'bad';
  return `<span class="dl ${cls}"><span class="ar">${up ? '▲' : '▼'}</span>${Math.abs(r).toFixed(d0)}${u}</span>`;
}

/* ---------- fields with a unit you can tap ---------- */
const shown = (g, m, dec) => (g === 'mass' && !dec ? rawW(m) : n1(toUnit(U()[g], m)));
// The attributes of an input that holds a weight, a tape measurement or a height. m: the saved value in kg or cm, ph: one to
// hint at (kg or cm), eg: what to hint at without one, [metric, imperial], dec: always one decimal.
export const unitAttrs = (g, m, { ph, eg = ['', ''], dec } = {}) => `inputmode="decimal" value="${m != null ? shown(g, m, dec) : ''}" placeholder="${ph != null ? shown(g, ph, dec) : eg[['lb', 'in'].includes(U()[g]) ? 1 : 0]}" data-g="${g}" data-m="${m ?? ''}" data-ph="${ph ?? ''}" data-eg="${eg.join('|')}" ${dec ? 'data-dec="1"' : ''}`;
export const unitBtn = (g) => `<button type="button" class="suf ubtn" data-act="unit" data-u="${g}" aria-label="In ${U()[g]}. Switch to ${otherUnit(g, U()[g])}"><span>${U()[g]}</span>${I.swap}</button>`;
export const massText = (kg, dec) => `<span data-kg="${kg}" ${dec ? 'data-dec="1"' : ''}>${dec ? nd(toMass(kg)) : rawW(kg)} ${mU()}</span>`;
const typed = (el) => el.value !== el.defaultValue;
// What a field holds, in kg or cm. An untouched one gives back exactly what was saved, not its rounded self.
export const fieldValue = (el, v) => (el?.dataset.m && !typed(el) ? +el.dataset.m : fromUnit(U()[el?.dataset.g], v));

// Shows everything under `root` in the units picked now, without redrawing it. A saved number is converted. One that was
// just typed stays as it is: whoever types 32 and then taps cm to in means 32 inches.
export function showUnits(root) {
  root.querySelectorAll('input[data-g]').forEach((el) => {
    const { g, m, ph, eg, dec } = el.dataset;
    if (m && !typed(el)) el.value = el.defaultValue = shown(g, +m, dec);
    el.placeholder = ph ? shown(g, +ph, dec) : eg.split('|')[['lb', 'in'].includes(U()[g]) ? 1 : 0];
  });
  root.querySelectorAll('.ubtn').forEach((b) => { b.outerHTML = unitBtn(b.dataset.u); });
  root.querySelectorAll('[data-kg]').forEach((e) => { e.outerHTML = massText(+e.dataset.kg, e.dataset.dec); });
}
