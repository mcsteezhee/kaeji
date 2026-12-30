// The metrics kaeji charts, their colours (per theme) and the theme switch.
import { state } from '../lib/store.js';
import { I } from '../components/icons.js';
import { P } from './state.js';

/* ---------- metrics ---------- */
export const M = {
  bf: { label: 'Body fat %', short: 'Body fat', group: 'pct', good: 'down' },
  fm: { label: 'Fat mass', short: 'Fat', group: 'mass', good: 'down' },
  lbm: { label: 'Lean mass', short: 'Lean', group: 'mass', good: 'up' },
  w: { label: 'Weight', short: 'Weight', group: 'mass', good: 'none' },
  waist: { label: 'Waist', short: 'Waist', group: 'len', good: 'down' },
  neck: { label: 'Neck', short: 'Neck', group: 'len', good: 'none' },
  hip: { label: 'Hip', short: 'Hip', group: 'len', good: 'down', dash: '7 5', female: true },
};
// One categorical set per theme, each validated (lightness band, CVD separation, 3:1 contrast) against its own card surface.
// Fat is white and lean is lime on black; neither shows on a white card, so there they are black and a darker lime.
export const PAL = {
  light: { bf: '#7a68e0', fm: '#111111', lbm: '#6b9400', w: '#00967a', waist: '#b57800', neck: '#d63f80', hip: '#0a9a20' },
  dark: { bf: '#9887ef', fm: '#f3f3f3', lbm: '#bcff00', w: '#00a888', waist: '#d28e05', neck: '#e24d8b', hip: '#0aac23' },
};
// Protein, carbs and fat on Food. Their own colours: never the calories' black, and told apart by colour-blind people too.
const MACROS = {
  light: { p: '#00967a', c: '#c47d00', f: '#7a5af0' },
  dark: { p: '#00a888', c: '#d28e05', f: '#9887ef' },
};
export const macColor = (k) => MACROS[theme()][k];
export const theme = () => (state.ui.theme === 'dark' ? 'dark' : 'light');
for (const k of Object.keys(M)) Object.defineProperty(M[k], 'color', { get: () => PAL[theme()][k], enumerable: true });
export function applyTheme() {
  const t = theme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0c0c0c' : '#111111');
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t);
}
applyTheme();
export const ORDER = ['bf', 'fm', 'lbm', 'w', 'waist', 'neck', 'hip'];
export const wo = () => P().trackMode === 'weight'; // weight-only mode hides tape and body-fat features; data is kept
export const dev = () => P().trackMode === 'device'; // body fat typed in from a scale or scan, not the tape
// What a body-fat reading is called and shown with, in the current mode.
export const measIcon = () => (dev() ? I.bolt : I.tape);
// The first page shows until it is done. Profiles from before 1.70.0 don't have `ready`: having a sex or tracking only the weight says the same.
// Sex and height are asked in the log sheet, the first time body fat is logged.
export const needsSetup = () => { const p = P(); return !p.ready && p.trackMode !== 'weight' && (!p.sex || (!dev() && !p.height)); };
export const metricKeys = () => (wo() ? ['w'] : dev() ? ['bf', 'fm', 'lbm', 'w', 'waist'] : ORDER.filter((k) => !M[k].female || P().sex === 'female'));
export const PRESETS = [
  ['Composition', ['bf', 'fm', 'lbm']],
  ['Scale', ['w', 'fm', 'lbm']],
  ['Tape', ['waist', 'neck', 'hip']],
  ['Fat vs waist', ['bf', 'waist']],
];
