// Unit conversion and number formatting (metric / imperial).
import { M } from './metrics.js';
import { P } from './state.js';

/* ---------- units ---------- */
export const imp = () => P().units === 'imperial';
export const KG_LB = 2.2046226218, CM_IN = 2.54;
export const mU = () => (imp() ? 'lb' : 'kg');
export const lU = () => (imp() ? 'in' : 'cm');
export const toMass = (kg) => (kg == null ? null : imp() ? kg * KG_LB : kg);
export const fromMass = (v) => (v == null ? null : imp() ? v / KG_LB : v);
export const toLen = (cm) => (cm == null ? null : imp() ? cm / CM_IN : cm);
export const fromLen = (v) => (v == null ? null : imp() ? v * CM_IN : v);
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
  if (!imp()) return `${n1(cm)} cm`;
  const inch = cm / CM_IN; return `${Math.floor(inch / 12)}′ ${n1(inch % 12)}″`;
};
export const parseNum = (v) => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return null; const n = parseFloat(s); return Number.isFinite(n) ? n : NaN; };
export const LIMITS = { w: [20, 400], neck: [15, 80], waist: [35, 260], hip: [40, 260], height: [90, 250] };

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
