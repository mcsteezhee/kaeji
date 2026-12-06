// Kaeji · body composition tracker. Offline PWA; all data stays in this browser.
import { state, save, setEntry, deleteEntry, replaceAll, eraseAll, addFood, updateFood, deleteFood } from './store.js';
import * as F from './food.js';
import * as C from './calc.js';
import { mountChart, sparkline } from './chart.js';
import { I, NAV } from './icons.js';

const APP_VERSION = '1.14.0';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => state.profile;

/* ---------- metrics ---------- */
const M = {
  bf: { label: 'Body fat %', short: 'Body fat', group: 'pct', good: 'down' },
  fm: { label: 'Fat mass', short: 'Fat', group: 'mass', good: 'down' },
  lbm: { label: 'Lean mass', short: 'Lean', group: 'mass', good: 'up' },
  w: { label: 'Weight', short: 'Weight', group: 'mass', good: 'none' },
  waist: { label: 'Waist', short: 'Waist', group: 'len', good: 'down' },
  neck: { label: 'Neck', short: 'Neck', group: 'len', good: 'none' },
  hip: { label: 'Hip', short: 'Hip', group: 'len', good: 'down', dash: '7 5', female: true },
};
// One categorical set per theme, each validated (lightness band, CVD separation, 3:1 contrast) against its own card surface.
const PAL = {
  light: { bf: '#7a68e0', fm: '#e05a1a', lbm: '#2a7de1', w: '#00967a', waist: '#b57800', neck: '#d63f80', hip: '#0a9a20' },
  dark: { bf: '#9887ef', fm: '#e76624', lbm: '#338ced', w: '#00a888', waist: '#d28e05', neck: '#e24d8b', hip: '#0aac23' },
};
const theme = () => (state.ui.theme === 'dark' ? 'dark' : 'light');
for (const k of Object.keys(M)) Object.defineProperty(M[k], 'color', { get: () => PAL[theme()][k], enumerable: true });
function applyTheme() {
  const t = theme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#000000' : '#d4ff3a');
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', t);
}
applyTheme();
const ORDER = ['bf', 'fm', 'lbm', 'w', 'waist', 'neck', 'hip'];
const wo = () => P().trackMode === 'weight'; // weight-only mode hides tape and body-fat features; data is kept
const metricKeys = () => (wo() ? ['w'] : ORDER.filter((k) => !M[k].female || P().sex === 'female'));
const PRESETS = [
  ['Composition', ['bf', 'fm', 'lbm']],
  ['Scale', ['w', 'fm', 'lbm']],
  ['Tape', ['waist', 'neck', 'hip']],
  ['Fat vs waist', ['bf', 'waist']],
];

/* ---------- units ---------- */
const imp = () => P().units === 'imperial';
const KG_LB = 2.2046226218, CM_IN = 2.54;
const mU = () => (imp() ? 'lb' : 'kg');
const lU = () => (imp() ? 'in' : 'cm');
const toMass = (kg) => (kg == null ? null : imp() ? kg * KG_LB : kg);
const fromMass = (v) => (v == null ? null : imp() ? v / KG_LB : v);
const toLen = (cm) => (cm == null ? null : imp() ? cm / CM_IN : cm);
const fromLen = (v) => (v == null ? null : imp() ? v * CM_IN : v);
const conv = (k, v) => (v == null ? null : M[k].group === 'mass' ? toMass(v) : M[k].group === 'len' ? toLen(v) : v);
const unitOf = (k) => (M[k].group === 'mass' ? mU() : M[k].group === 'len' ? lU() : '%');
const n1 = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));
// Weight, fat/lean mass and body fat % follow the decimal-places setting; tape measures always show 1.
const dp = () => (P().decimals === 2 ? 2 : 1);
const nd = (v, d) => n1(v, d ?? dp());
const dpK = (k) => (M[k].group === 'len' ? 1 : dp());
const nk = (k, v) => n1(v, dpK(k));
// A single weigh-in shows as entered (83.1, not 83.10); averages and calculated values follow the setting.
const rawW = (kg) => {
  if (kg == null) return '';
  const x = +toMass(kg).toFixed(2);
  return Math.abs(x * 10 - Math.round(x * 10)) < 1e-6 ? x.toFixed(1) : x.toFixed(2);
};
const fmtK = (k, v, withUnit = true) => (v == null ? '—' : `${nk(k, conv(k, v))}${withUnit ? (unitOf(k) === '%' ? '%' : ' ' + unitOf(k)) : ''}`);
const heightText = (cm) => {
  if (!cm) return '—';
  if (!imp()) return `${n1(cm)} cm`;
  const inch = cm / CM_IN; return `${Math.floor(inch / 12)}′ ${n1(inch % 12)}″`;
};
const parseNum = (v) => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return null; const n = parseFloat(s); return Number.isFinite(n) ? n : NaN; };
const LIMITS = { w: [20, 400], neck: [15, 80], waist: [35, 260], hip: [40, 260], height: [90, 250] };

function delta(k, d, { unit = true, sign = false } = {}) {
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

/* ---------- derived data ---------- */
let D = C.derive(state);
const recompute = () => { D = C.derive(state); };
const measured = () => D.weeks.filter((w) => w.bf != null);
function commit(msg) { save(); recompute(); render(); if (msg) toast(msg); }

/* ---------- ui state ---------- */
const ui = { tab: 'home', sheet: null, logDate: null, weekDate: null, histOpen: new Set(), importPreview: null, foodDate: null, draft: null, draftMeal: null };
let disposeChart = null;

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400);
}

/* ---------- updates ---------- */
let updateReady = false, manualUpdate = false;
async function checkUpdate(manual) {
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (!reg) { if (manual) location.reload(); return; }
  if (manual) { manualUpdate = true; toast('Checking for updates…'); spin(true); }
  try { await reg.update(); } catch { if (manual) { manualUpdate = false; spin(false); toast('Couldn’t check. Are you online?'); } return; }
  if (reg.installing || reg.waiting) { if (manual) toast('Downloading the new version…'); return; }
  if (manual) { manualUpdate = false; spin(false); toast(`You’re on the latest version (v${APP_VERSION})`); }
}
const spin = (on) => document.querySelectorAll('[data-act="refresh"]').forEach((b) => b.classList.toggle('spin', on));

/* ============================== render ============================== */

function render() {
  if (disposeChart) { disposeChart(); disposeChart = null; }
  const app = $('#app');
  if (!wo() && (!P().sex || !P().height)) { app.innerHTML = onboardingHTML(); return; }
  const body = { home: homeHTML, trends: trendsHTML, history: historyHTML, food: foodHTML, settings: settingsHTML }[ui.tab]();
  const titles = { home: '', trends: 'Trends', history: 'History', food: 'Calorie calculator', settings: 'Settings' };
  app.innerHTML = `
    ${updateReady ? `<button class="update-bar" data-act="applyUpdate">${I.refresh} New version ready · tap to refresh</button>` : ''}
    <div class="band ${ui.tab === 'home' ? 'band-home' : ''}">
      <header class="top">
        <div class="brand">${wordmark()}${titles[ui.tab] ? `<span class="crumb">${titles[ui.tab]}</span>` : `<span class="hdate">${C.fmtDate(C.todayKey(), { wd: true })}</span>`}</div>
        <div class="top-r">
          <button class="icon-btn" data-act="theme" aria-label="${theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}">${theme() === 'dark' ? I.sun : I.moon}</button>
          <button class="icon-btn" data-act="refresh" aria-label="Refresh and check for updates">${I.refresh}</button>
        </div>
      </header>
      ${ui.tab === 'home' ? bandHero() : ''}
    </div>
    <main class="view view-${ui.tab}">${body}</main>
    ${navHTML()}`;
  if (ui.tab === 'trends') mountTrends();
  if (ui.tab === 'food') mountWeek();
}

// The app-icon mark, used on the onboarding screen.
const logo = (inv) => `<svg class="logo ${inv ? 'inv' : ''}" viewBox="0 0 96 96" aria-hidden="true"><rect width="96" height="96" rx="26" fill="${inv ? '#0a0a0a' : '#d4ff3a'}"/><path d="M21 17V71M21 52 41 36M30 48 43 71M76 35V65a14 14 0 0 1-14 14H57" stroke="${inv ? '#d4ff3a' : '#0a0a0a'}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="64" cy="47" r="12" stroke="${inv ? '#d4ff3a' : '#0a0a0a'}" stroke-width="7" fill="none"/></svg>`;
const wordmark = (cls = '') => `<span class="wm ${cls}">kaeji<sup class="tm">kg</sup></span>`;

function navHTML() {
  // History lives under Trends now, so Trends stays lit on both.
  const on = (t) => ui.tab === t || (t === 'trends' && ui.tab === 'history');
  const b = (t, ic, label) => `<button class="nav-b ${on(t) ? 'on' : ''}" data-act="tab" data-tab="${t}" aria-label="${label}" aria-current="${on(t) ? 'page' : 'false'}" title="${label}">${ic}</button>`;
  const food = ui.tab === 'food';
  return `<nav class="nav">${b('home', NAV.today, 'Today')}${b('trends', NAV.trends, 'Trends')}
    <button class="nav-fab" data-act="${food ? 'foodAI' : 'log'}" aria-label="${food ? 'Log food' : 'Log weight or measurements'}">${I.plus}</button>
    ${b('food', NAV.food, 'Calorie calculator')}${b('settings', NAV.settings, 'Settings')}</nav>`;
}

/* ---------- onboarding ---------- */
function onboardingHTML() {
  const p = P();
  const seg = (name, opts, cur) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label class="seg-o"><input type="radio" name="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  return `<div class="onb">
    <div class="onb-hero">${logo()}<h1>${wordmark("wm-xl")}</h1><p>Track your weight, or go further with body fat, fat mass and lean mass from the US Navy tape method. Your data stays on this device.</p></div>
    <form class="card form ${p.trackMode === 'weight' ? 'wo' : ''}" data-form="onboard">
      <div class="field"><span class="lab">What do you want to track?</span>${seg('trackMode', [['weight', 'Weight only'], ['full', 'Weight + body fat']], p.trackMode)}
        <span class="hint">Body fat needs a tape measure (neck, waist) once a week. You can switch any time in Settings.</span>
        <button type="button" class="link" data-act="guide">${I.info} What’s the US Navy method?</button></div>
      <div class="field fo"><span class="lab">Sex</span>${seg('sex', [['male', 'Male'], ['female', 'Female']], p.sex || 'male')}
        <span class="hint">Women also measure the hip. The Navy formula differs by sex.</span></div>
      <div class="field"><span class="lab">Units</span>${seg('units', [['metric', 'kg · cm'], ['imperial', 'lb · in']], p.units)}</div>
      <label class="field fo"><span class="lab">Height</span>
        <div class="inp"><input name="height" inputmode="decimal" placeholder="${imp() ? '70' : '178'}" value="${p.height ? n1(toLen(p.height)) : ''}"><span class="suf" data-unit="len">${lU()}</span></div>
        <span class="hint">You only enter this once. Change it in Settings if needed.</span></label>
      <div class="field"><span class="lab">How often do you weigh in?</span>${seg('weighFreq', [['daily', 'Every day'], ['weekly', 'Once a week']], p.weighFreq)}</div>
      <div class="field fo"><span class="lab">How often do you take tape measurements?</span>${seg('measureFreq', [['weekly', 'Once a week'], ['daily', 'Every day']], p.measureFreq)}</div>
      <label class="field fo"><span class="lab">Measurement day</span>
        <select name="measureDay">${C.DOW.map((d, i) => `<option value="${i}" ${p.measureDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="field"><span class="lab">Weeks start on</span>
        <select name="weekStart">${C.DOW.map((d, i) => `<option value="${i}" ${p.weekStart === i ? 'selected' : ''}>${d}</option>`).join('')}</select>
        <span class="hint">Your weekly average weight runs over this 7-day week.</span></label>
      <button class="btn primary big" type="submit">Start tracking</button>
      <button class="btn ghost" type="button" data-act="import">Import existing data (CSV)</button>
    </form></div>`;
}

/* ---------- home ---------- */
function homeHTML() {
  const p = P(), today = C.todayKey();
  const MW = measured(), cur = MW.at(-1), prev = MW.at(-2), first = MW[0];
  const hasAny = D.days.length > 0;
  if (wo()) return homeWeightHTML(today);
  let h = measureCTA(today);
  if (!hasAny) {
    return h + `<section class="card empty">
      <div class="empty-ic">${I.scale}</div><h2>Log your first weigh-in</h2>
      <p class="muted">Weigh in each morning after the bathroom, before food. On ${C.DOW[p.measureDay]}s add neck and waist${p.sex === 'female' ? ' and hip' : ''} to calculate body fat.</p>
      <div class="row-btns"><button class="btn primary" data-act="log">${I.plus} Log today</button><button class="btn" data-act="week">${I.calendar} Back-fill a week</button></div>
      <button class="btn ghost" data-act="import">${I.upload} Import from a spreadsheet</button></section>` + methodCard();
  }
  h += weekStripHTML(today);
  h += foodTodayHTML();
  h += tilesHTML(cur, prev);
  if (cur) h += progressHTML(cur, first);
  if (cur) h += goalHTML(cur, MW);
  return h + methodCard() + brandFoot();
}

/* ---------- weight-only mode ---------- */
const weightWeeks = () => D.weeks.filter((w) => w.w != null);

function homeWeightHTML(today) {
  if (!D.days.length) {
    return `<section class="card empty">
      <div class="empty-ic">${I.scale}</div><h2>Log your first weigh-in</h2>
      <p class="muted">Weigh in each morning after the bathroom, before food. Kaeji shows your weekly average, which smooths out daily ups and downs.</p>
      <div class="row-btns"><button class="btn primary" data-act="log">${I.plus} Log today</button><button class="btn" data-act="week">${I.calendar} Back-fill a week</button></div>
      <button class="btn ghost" data-act="import">${I.upload} Import from a spreadsheet</button></section>`;
  }
  const lw = weightWeeks();
  return weekStripHTML(today) + foodTodayHTML() + tilesHTML() + (lw.length ? weightProgressHTML(lw) + weightGoalHTML(lw) : '') + methodCard() + brandFoot();
}

function weightHeroHTML() {
  const lw = weightWeeks(), cur = lw.at(-1), prev = lw.at(-2), first = lw[0];
  if (!cur) return '';
  return `<section class="hero">
    <div class="hero-top">
      <div><span class="eyebrow">Weekly average weight</span>
        <div class="big">${nd(toMass(cur.w))}<small>${mU()}</small></div>
        <div class="chips">${prev ? `${delta('w', cur.w - prev.w)}<span class="muted sm">vs prev week</span>` : ''}</div>
        ${first && first !== cur ? `<div class="chips">${delta('w', cur.w - first.w)}<span class="muted sm">since week of ${C.fmtDate(first.start)}</span></div>` : ''}
      </div>
      <div class="hero-r"><span class="muted sm">Week ending ${C.fmtDate(cur.end)}</span></div>
    </div></section>`;
}

function weightProgressHTML(lw) {
  const cur = lw.at(-1), first = lw[0];
  const weeks = Math.max(1, Math.round(C.daysBetween(first.end, cur.end) / 7));
  const slope = C.slopePerDay(lw.slice(-5).map((w) => ({ t: w.t, v: w.w })));
  const perWk = slope != null ? slope * 7 : null;
  const pctBW = perWk != null && cur.w ? (perWk / cur.w) * 100 : null;
  const dW = cur.w - first.w;
  const lo = Math.min(...lw.map((w) => w.w)), hi = Math.max(...lw.map((w) => w.w));
  return `<section class="card">
    <div class="card-h"><h2>Progress</h2><span class="muted sm">${weeks} week${weeks > 1 ? 's' : ''} since week of ${C.fmtDate(first.start)}</span></div>
    <div class="plist"><div class="prow"><span><i style="background:${M.w.color}"></i>${M.w.label}</span><span class="pv">${nd(toMass(first.w))} → <b>${nd(toMass(cur.w))}</b> ${mU()}</span>${delta('w', dW)}</div></div>
    <div class="stats3">
      <div><span class="eyebrow">Weekly pace</span><b class="mid">${perWk != null ? `${perWk > 0 ? '+' : ''}${nd(toMass(perWk), 2)} <small>${mU()}/wk</small>` : '—'}</b><span class="muted sm">${pctBW != null ? `${pctBW > 0 ? '+' : ''}${n1(pctBW, 2)}% of body weight` : 'needs 2+ weeks'}</span></div>
      <div><span class="eyebrow">Lowest · highest</span><b class="mid">${nd(toMass(lo))}<small> · ${nd(toMass(hi))}</small></b><span class="muted sm">weekly averages</span></div>
      <div><span class="eyebrow">Weigh-ins</span><b class="mid">${D.days.filter((d) => d.w != null).length}</b><span class="muted sm">${lw.length} week${lw.length === 1 ? '' : 's'}</span></div>
    </div></section>`;
}

function weightGoalHTML(lw) {
  const g = P().goalW;
  if (!g) return `<button class="cta subtle" data-act="goalW"><span class="cta-ic">${I.target}</span><span><b>Set a goal weight</b><span class="muted">See how far to go and an estimated date</span></span>${I.chev}</button>`;
  const cur = lw.at(-1), first = lw[0];
  const span = first.w - g; // positive when losing
  const toGo = cur.w - g;
  const reached = span > 0 ? cur.w <= g : span < 0 ? cur.w >= g : true;
  const prog = reached ? 1 : span === 0 ? 0 : Math.max(0, Math.min(1, (first.w - cur.w) / span));
  const recent = lw.slice(-8).map((w) => ({ t: w.t, v: w.w }));
  const s = C.slopePerDay(recent);
  let eta = '';
  if (reached) eta = 'Goal reached. Set a new one in Settings.';
  else if (s != null && recent.length >= 3 && ((toGo > 0 && s < -0.0005) || (toGo < 0 && s > 0.0005))) {
    const days = Math.abs(toGo / s);
    eta = `At your recent pace (${s * 7 > 0 ? '+' : ''}${nd(toMass(s * 7), 2)} ${mU()}/week) you’d reach it around <b>${C.fmtDate(C.addDays(cur.end, Math.round(days)), { year: true })}</b> · ~${Math.ceil(days / 7)} weeks.`;
  } else eta = recent.length < 3 ? 'An estimated date appears after 3 weeks of weigh-ins.' : 'Your weight isn’t moving toward the goal lately, so there’s no date estimate yet.';
  return `<section class="card goal">
    <div class="card-h"><h2>${I.target} Goal: ${nd(toMass(g))} ${mU()}</h2><button class="link" data-act="goalW">Edit</button></div>
    <div class="gbar"><i style="width:${prog * 100}%"></i></div>
    <div class="gbar-l"><span>${nd(toMass(first.w))}</span><span>${Math.round(prog * 100)}% there</span><span>${nd(toMass(g))}</span></div>
    <div class="stats3">
      <div><span class="eyebrow">Now</span><b class="mid">${nd(toMass(cur.w))} <small>${mU()}</small></b><span class="muted sm">weekly average</span></div>
      <div><span class="eyebrow">${toGo >= 0 ? 'To lose' : 'To gain'}</span><b class="mid">${reached ? '0' : nd(toMass(Math.abs(toGo)))} <small>${mU()}</small></b></div>
      <div><span class="eyebrow">Goal</span><b class="mid">${nd(toMass(g))} <small>${mU()}</small></b></div>
    </div>
    <p class="muted sm eta">${eta}</p></section>`;
}

const brandFoot = () => `<footer class="brand-foot">${wordmark()}<span class="muted sm">Say it “kay-gee”. Your data stays on this device.</span><span class="fb-links"><a class="link" href="${feedbackHref('problem')}">Report a problem</a><span class="muted">·</span><a class="link" href="${feedbackHref('idea')}">Suggest an idea</a></span></footer>`;

function bandHero() {
  if (!D.days.length) return '';
  if (wo()) return weightHeroHTML();
  const MW = measured();
  return heroHTML(MW.at(-1), MW.at(-2), MW[0]);
}

function measureCTA(today) {
  const p = P();
  const due = p.measureFreq === 'daily' || C.dow(today) === p.measureDay;
  if (!due || D.byDate.get(today)?.meas) return '';
  return `<button class="cta" data-act="log" data-date="${today}" data-meas="1">
    <span class="cta-ic">${I.tape}</span><span><b>${p.measureFreq === 'daily' ? 'Take today’s measurements' : 'It’s measurement day'}</b>
    <span class="muted">Log neck and waist${p.sex === 'female' ? ' and hip' : ''} to update your body fat</span></span>${I.chev}</button>`;
}

function heroHTML(cur, prev, first) {
  const p = P();
  if (!cur) {
    const lw = D.weeks.filter((w) => w.w != null).at(-1);
    return `<section class="hero">
      <div class="hero-l"><span class="eyebrow">Weekly average weight</span>
      <div class="big">${nd(toMass(lw?.w))}<small>${mU()}</small></div>
      <p class="muted">Body fat appears after your first tape measurement.</p></div>
      <button class="btn primary" data-act="log" data-meas="1">${I.tape} Add measurements</button></section>`;
  }
  const sexKey = p.sex === 'female' ? 'female' : 'male';
  const cats = C.CATEGORIES[sexKey], max = sexKey === 'female' ? 45 : 40, min = cats[0][1];
  const pos = Math.max(0, Math.min(1, (cur.bf - min) / (max - min))) * 100;
  const gauge = cats.map(([n, lo], i) => {
    const hi = cats[i + 1]?.[1] ?? max;
    return `<div class="gseg ${C.categoryOf(p.sex, cur.bf) === n ? 'on' : ''}" style="flex:${hi - lo}"><span>${n}</span></div>`;
  }).join('');
  const fatPct = cur.bf;
  return `<section class="hero">
    <div class="hero-top">
      <div><span class="eyebrow">Body fat</span>
        <div class="big">${nd(cur.bf)}<small>%</small></div>
        <div class="chips">${prev ? `${delta('bf', cur.bf - prev.bf, { sign: true })}<span class="muted sm">vs prev week</span>` : ''}</div>
        ${first && first !== cur ? `<div class="chips">${delta('bf', cur.bf - first.bf, { sign: true })}<span class="muted sm">since week of ${C.fmtDate(first.start)}</span></div>` : ''}
      </div>
      <div class="hero-r"><button class="pill" data-act="bfScale">${esc(C.categoryOf(p.sex, cur.bf))}</button><span class="muted sm">Week ending ${C.fmtDate(cur.end)}</span></div>
    </div>
    <button class="gauge" data-act="bfScale" aria-label="Body-fat categories: tap for details">${gauge}<i class="gmark" style="left:${pos}%"></i><span class="g-hint">${I.info}</span></button>
    ${cur.fm != null ? `<div class="comp">
      <div class="comp-bar"><i class="cf" style="flex:${fatPct}"></i><i class="cl" style="flex:${100 - fatPct}"></i></div>
      <div class="comp-legend">
        <span><i class="cf"></i>Fat mass <b>${fmtK('fm', cur.fm)}</b></span>
        <span><i class="cl"></i>Lean mass <b>${fmtK('lbm', cur.lbm)}</b></span>
      </div></div>` : ''}
  </section>`;
}

function weekStripHTML(today) {
  const p = P();
  const ws = C.weekStartOf(today, p.weekStart);
  const wk = D.weeks.find((w) => w.start === ws);
  const lastWk = D.weeks.filter((w) => w.start < ws && w.w != null).at(-1);
  let cells = '';
  for (let i = 0; i < 7; i++) {
    const d = C.addDays(ws, i), e = D.byDate.get(d), fut = d > today;
    const mday = p.measureFreq === 'weekly' && C.dow(d) === p.measureDay;
    cells += `<button class="day ${e?.w != null ? 'has' : ''} ${d === today ? 'today' : ''} ${e?.meas ? 'meas' : ''}" ${fut ? 'disabled' : ''} data-act="log" data-date="${d}">
      <span class="dw">${C.DOW[C.dow(d)][0]}</span><span class="dn">${C.toDate(d).getUTCDate()}</span>
      <span class="dv">${e?.w != null ? rawW(e.w) : fut ? '' : '+'}</span>
      ${mday || e?.meas ? `<span class="dm ${e?.meas ? 'done' : ''}" title="Measurement day">${I.tape}</span>` : ''}</button>`;
  }
  const avg = wk?.w;
  return `<section class="card week">
    <div class="card-h"><h2>This week</h2><span class="muted sm">${C.fmtRange(ws, C.addDays(ws, 6))}</span></div>
    <div class="days">${cells}</div>
    <div class="week-sum">
      <div><span class="eyebrow">Avg so far</span><b class="mid">${avg != null ? `${nd(toMass(avg))} <small>${mU()}</small>` : '—'}</b></div>
      <div><span class="eyebrow">Weigh-ins</span><b class="mid">${wk?.n || 0}<small>/7</small></b></div>
      <div><span class="eyebrow">vs last week</span><b class="mid">${avg != null && lastWk ? delta('w', avg - lastWk.w) : '—'}</b></div>
    </div></section>`;
}

function tilesHTML(cur, prev) {
  const MW = measured();
  const recent = D.weeks.slice(-12);
  const recentM = MW.slice(-12);
  const lw = D.weeks.filter((w) => w.w != null);
  const tile = (k, val, d, spark, sub) => `<button class="tile" data-act="trendOf" data-k="${k}">
      <span class="tl"><i style="background:${M[k].color}"></i>${M[k].label}</span>
      <span class="tv">${val}</span><span class="td">${d || '<span class="muted sm">—</span>'}${sub ? `<span class="muted sm">${sub}</span>` : ''}</span>${spark}</button>`;
  const v = (k, x) => (x == null ? '—' : `${nk(k, conv(k, x))}<small>${unitOf(k)}</small>`);
  const wNow = lw.at(-1), wPrev = lw.at(-2);
  if (wo()) return `<section class="tiles one">${tile('w', v('w', wNow?.w), wNow && wPrev ? delta('w', wNow.w - wPrev.w) : '', sparkline(recent.map((w) => toMass(w.w)), M.w.color), 'week avg')}</section>`;
  return `<section class="tiles">
    ${tile('w', v('w', wNow?.w), wNow && wPrev ? delta('w', wNow.w - wPrev.w) : '', sparkline(recent.map((w) => toMass(w.w)), M.w.color), 'week avg')}
    ${tile('fm', v('fm', cur?.fm), cur && prev ? delta('fm', cur.fm - prev.fm) : '', sparkline(recentM.map((w) => w.fm), M.fm.color))}
    ${tile('lbm', v('lbm', cur?.lbm), cur && prev ? delta('lbm', cur.lbm - prev.lbm) : '', sparkline(recentM.map((w) => w.lbm), M.lbm.color))}
    ${tile('waist', v('waist', cur?.waist), cur && prev ? delta('waist', cur.waist - prev.waist) : '', sparkline(recentM.map((w) => w.waist), M.waist.color))}
  </section>`;
}

function progressHTML(cur, first) {
  const p = P();
  const weeks = Math.max(1, Math.round(C.daysBetween(first.end, cur.end) / 7));
  const dW = cur.w - first.w, dF = cur.fm - first.fm, dL = cur.lbm - first.lbm;
  let insight = '';
  if (first !== cur && Number.isFinite(dW) && Number.isFinite(dF)) {
    if (dW < -0.2 && dF < 0) {
      const share = Math.round((dF / dW) * 100);
      insight = dL >= 0
        ? `Recomposition: you lost <b>${fmtK('fm', -dF)}</b> of fat while lean mass went <b>up ${fmtK('lbm', dL)}</b>.`
        : `<b>${Math.min(100, share)}%</b> of the weight you’ve lost was fat.`;
    } else if (dF < 0 && dL > 0) insight = `Recomposition: fat <b>down ${fmtK('fm', -dF)}</b>, lean <b>up ${fmtK('lbm', dL)}</b>.`;
    else if (dW > 0.2 && dL > 0) insight = `<b>${Math.round(Math.max(0, (dL / dW) * 100))}%</b> of the weight you’ve gained is lean mass.`;
  }
  // pace: slope of weekly average weight over the last 4 weeks with data
  const lw = D.weeks.filter((w) => w.w != null).slice(-5);
  const slope = C.slopePerDay(lw.map((w) => ({ t: w.t, v: w.w })));
  const perWk = slope != null ? slope * 7 : null;
  const pctBW = perWk != null && lw.at(-1)?.w ? (perWk / lw.at(-1).w) * 100 : null;
  const hM = (cur.height || p.height) / 100;
  const ffmi = cur.lbm != null ? cur.lbm / (hM * hM) : null;
  const ffmiN = ffmi != null ? ffmi + 6.1 * (1.8 - hM) : null;
  const row = (k, d, extra = '') => `<div class="prow"><span><i style="background:${M[k].color}"></i>${M[k].label}</span><span class="pv">${fmtK(k, first[k])} → <b>${fmtK(k, cur[k])}</b></span>${delta(k, d, { sign: true })}${extra}</div>`;
  return `<section class="card">
    <div class="card-h"><h2>Progress</h2><span class="muted sm">${weeks} week${weeks > 1 ? 's' : ''} since week of ${C.fmtDate(first.start)}</span></div>
    ${insight ? `<p class="insight">${I.bolt}<span>${insight}</span></p>` : ''}
    <div class="plist">${row('bf', cur.bf - first.bf)}${row('w', dW)}${row('fm', dF)}${row('lbm', dL)}${row('waist', cur.waist - first.waist)}</div>
    <div class="stats3">
      <div><span class="eyebrow">Weekly pace</span><b class="mid">${perWk != null ? `${perWk > 0 ? '+' : ''}${nd(toMass(perWk), 2)} <small>${mU()}/wk</small>` : '—'}</b><span class="muted sm">${pctBW != null ? `${pctBW > 0 ? '+' : ''}${n1(pctBW, 2)}% of body weight` : 'needs 2+ weeks'}</span></div>
      <div><span class="eyebrow">FFMI</span><b class="mid">${n1(ffmi)}</b><span class="muted sm">${ffmiN != null ? `normalised ${n1(ffmiN)}` : ''}</span></div>
      <div><span class="eyebrow">Measured</span><b class="mid">${measured().length}</b><span class="muted sm">${D.days.filter((d) => d.w != null).length} weigh-ins</span></div>
    </div></section>`;
}

function goalHTML(cur, MW) {
  const g = P().goalBF;
  if (!g) return `<button class="cta subtle" data-act="goal"><span class="cta-ic">${I.target}</span><span><b>Set a body-fat goal</b><span class="muted">See your goal weight and an estimated date</span></span>${I.chev}</button>`;
  const first = MW[0];
  const targetW = cur.lbm != null ? cur.lbm / (1 - g / 100) : null;
  const toLose = targetW != null ? cur.w - targetW : null;
  const span = first.bf - g;
  const prog = span > 0 ? Math.max(0, Math.min(1, (first.bf - cur.bf) / span)) : cur.bf <= g ? 1 : 0;
  const recent = MW.slice(-8).map((w) => ({ t: w.t, v: w.bf }));
  const s = C.slopePerDay(recent);
  let eta = '';
  if (cur.bf <= g) eta = 'Goal reached. Set a new one in Settings.';
  else if (s != null && s < -0.0005 && recent.length >= 3) {
    const days = (cur.bf - g) / -s;
    const when = C.addDays(cur.end, Math.round(days));
    eta = `At your recent pace (${n1(s * 7, 2)} pts/week) you’d reach it around <b>${C.fmtDate(when, { year: true })}</b> · ~${Math.ceil(days / 7)} weeks.`;
  } else eta = recent.length < 3 ? 'An estimated date appears after 3 measured weeks.' : 'Body fat is flat or rising lately, so there’s no date estimate yet.';
  return `<section class="card goal">
    <div class="card-h"><h2>${I.target} Goal: ${n1(g)}% body fat</h2><button class="link" data-act="goal">Edit</button></div>
    <div class="gbar"><i style="width:${prog * 100}%"></i></div>
    <div class="gbar-l"><span>${nd(first.bf)}%</span><span>${Math.round(prog * 100)}% there</span><span>${n1(g)}%</span></div>
    <div class="stats3">
      <div><span class="eyebrow">Goal weight</span><b class="mid">${targetW != null ? `${nd(toMass(targetW))} <small>${mU()}</small>` : '—'}</b><span class="muted sm">if lean mass holds</span></div>
      <div><span class="eyebrow">Fat to lose</span><b class="mid">${toLose != null ? `${nd(toMass(Math.max(0, toLose)))} <small>${mU()}</small>` : '—'}</b></div>
      <div><span class="eyebrow">To go</span><b class="mid">${nd(Math.max(0, cur.bf - g))} <small>pts</small></b></div>
    </div>
    <p class="muted sm eta">${eta}</p></section>`;
}

/* ---------- trends ---------- */
const RANGES = [['1w', '1W', 7], ['2w', '2W', 14], ['3w', '3W', 21], ['1m', '1M', 31], ['3m', '3M', 92], ['6m', '6M', 183], ['ytd', 'YTD', null], ['1y', '1Y', 366], ['all', 'All', null], ['custom', 'Custom', null]];
const SHORT = ['1w', '2w', '3w']; // too few weeks for a weekly line, so these always draw daily
const effView = () => (SHORT.includes(state.ui.range) ? 'daily' : state.ui.view);
// Start of a preset range, counted back from today (YTD = 1 January this year).
function rangeStart(r, today = C.todayKey()) {
  if (r === 'ytd') return today.slice(0, 4) + '-01-01';
  const d = RANGES.find((x) => x[0] === r)?.[2];
  return d ? C.addDays(today, -(d - 1)) : null;
}
const dataSpan = () => (D.days.length ? [D.days[0].date, D.days.at(-1).date] : [C.todayKey(), C.todayKey()]);

const viewSwitch = () => `<div class="seg sm vsw">${[['trends', 'Charts'], ['history', 'History']].map(([t, l]) => `<button class="chip ${ui.tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${l}</button>`).join('')}</div>`;

function trendsHTML() {
  const u = state.ui;
  const keys = metricKeys();
  u.metrics = u.metrics.filter((k) => keys.includes(k));
  if (wo() && !u.metrics.length) u.metrics = ['w'];
  const chip = (act, val, cur, label) => `<button class="chip ${cur === val ? 'on' : ''}" data-act="${act}" data-v="${val}">${label}</button>`;
  const presetOn = (ks) => { const a = ks.filter((k) => keys.includes(k)); return a.length === u.metrics.length && a.every((k) => u.metrics.includes(k)); };
  return viewSwitch() + `
    <div class="controls">
      <div class="seg sm">${SHORT.includes(u.range) ? `<button class="chip" disabled title="Short ranges show every day">Weekly</button><button class="chip on" disabled>Daily</button>` : chip('view', 'weekly', u.view, 'Weekly') + chip('view', 'daily', u.view, 'Daily')}</div>
    </div>
    <div class="rbar" role="group" aria-label="Date range">${RANGES.filter(([v]) => v !== 'custom').map(([v, l]) => `<button class="rb ${u.range === v ? 'on' : ''}" data-act="range" data-v="${v}" aria-pressed="${u.range === v}">${l}</button>`).join('')}<button class="rb rb-cal ${u.range === 'custom' ? 'on' : ''}" data-act="range" data-v="custom" aria-label="Custom dates" aria-pressed="${u.range === 'custom'}">${I.calendar}</button></div>
    ${u.range === 'custom' ? (() => {
      const lo = dataSpan()[0], today = C.todayKey(), now = u.to === 'now';
      return `<div class="custom-range">
        <label class="cr-pill"><small>From</small><b>${C.fmtDate(u.from, { year: true })}</b><input type="date" value="${u.from}" min="${lo}" max="${today}" data-act-change="rangeFrom" aria-label="From date"></label>
        <span class="cr-arrow">→</span>
        <label class="cr-pill"><small>To</small><b>${now ? 'Now' : C.fmtDate(u.to, { year: true })}</b><input type="date" value="${now ? today : u.to}" min="${lo}" max="${today}" data-act-change="rangeTo" aria-label="To date"></label>
      </div>
      <div class="cr-quick"><span>Jump to</span>
        <button class="link ${u.from === lo ? 'on' : ''}" data-act="rangeStart">First entry</button>
        <button class="link ${now ? 'on' : ''}" data-act="rangeNow">Today</button></div>`;
    })() : ''}
    ${wo() ? '' : `<div class="presets">${PRESETS.map(([n, ks], i) => `<button class="preset ${presetOn(ks) ? 'on' : ''}" data-act="preset" data-i="${i}">${n}</button>`).join('')}</div>
    <div class="mchips" role="group" aria-label="Metrics on the chart">${keys.map((k) => `<button class="mchip ${u.metrics.includes(k) ? 'on' : ''}" data-act="metric" data-k="${k}" aria-pressed="${u.metrics.includes(k)}" style="--c:${M[k].color}"><i></i>${M[k].label}</button>`).join('')}</div>`}
    <section class="card chart-card">
      <div class="card-h"><div class="seg sm">${chip('mode', 'values', u.mode, 'Values')}${chip('mode', 'change', u.mode, 'Change %')}</div>
        <button class="icon-btn sm ${u.table ? 'on' : ''}" data-act="table" aria-label="Show data table">${I.table}</button></div>
      <div id="chart" class="chart"></div>
      <p class="muted sm chart-note" id="chartNote"></p>
    </section>
    <div id="dtable"></div>`;
}

function seriesFor(k, view, t0, t1) {
  const inR = (t) => t >= t0 && t <= t1;
  if (view === 'weekly') {
    const rows = D.weeks.filter((w) => w[k] != null && inR(w.t));
    return { pts: rows.map((w) => ({ t: w.t, v: conv(k, w[k]), row: w })), dots: [] };
  }
  if (k === 'w') {
    const rows = D.days.filter((d) => d.w != null && inR(d.t));
    return { pts: rows.map((d) => ({ t: d.t, v: toMass(d.trend), row: d })), dots: rows.map((d) => ({ t: d.t, v: toMass(d.w), row: d, raw: true })) };
  }
  const rows = D.days.filter((d) => d[k] != null && inR(d.t));
  return { pts: rows.map((d) => ({ t: d.t, v: conv(k, d[k]), row: d })), dots: [] };
}

function mountTrends() {
  const u = state.ui;
  const el = $('#chart'), note = $('#chartNote');
  const view = effView();
  const src = view === 'weekly' ? D.weeks : D.days;
  const allT = src.map((r) => r.t);
  if (!u.metrics.length) { el.innerHTML = `<div class="chart-empty">Pick at least one metric above.</div>`; note.textContent = ''; renderTable([], 0, 0); return; }
  if (!allT.length) { el.innerHTML = `<div class="chart-empty">No data yet. Log a weigh-in to start your chart.</div>`; return; }
  const tMax = Math.max(...allT);
  // weekly points sit on the week's last day, so start the axis at the first week's first day
  const tMin = view === 'weekly' ? Math.min(...D.weeks.map((w) => C.toT(w.start))) : Math.min(...allT);
  const today = C.todayKey(), rs = rangeStart(u.range, today);
  // Presets count back from today. Weekly points sit on a week's last day, so a weekly range runs to the end of this week.
  let t0 = rs ? C.toT(view === 'weekly' ? C.weekStartOf(rs, P().weekStart) : rs) : tMin;
  let t1 = rs ? Math.max(C.toT(today), view === 'weekly' ? Math.min(tMax, C.toT(C.addDays(C.weekStartOf(today, P().weekStart), 6))) : 0) : tMax;
  if (u.range === 'all') t1 = Math.max(tMax, view === 'weekly' ? tMax : C.toT(today));
  if (u.range === 'custom' && u.from && u.to) {
    const to = u.to === 'now' ? C.todayKey() : u.to; // "Now" always means today, so it keeps moving forward
    t0 = C.toT(u.from);
    // weekly points sit on the week's last day, so stretch the end to cover the week that contains "To"
    t1 = view === 'weekly' ? C.toT(C.addDays(C.weekStartOf(to, P().weekStart), 6)) : C.toT(to);
    if (view === 'weekly') t0 = C.toT(C.weekStartOf(u.from, P().weekStart));
  }
  if (t1 - t0 < 6 * C.DAY) { t0 -= 3 * C.DAY; t1 += 3 * C.DAY; }

  const series = u.metrics.map((k) => ({ k, ...seriesFor(k, view, t0, t1) }));
  const fmtDec = (k, v) => `${nk(k, v)}${unitOf(k) === '%' ? '%' : ' ' + unitOf(k)}`;
const sgn = (v, d = 1) => `${v > 0 ? '+' : ''}${n1(v, d)}`;
  const tipFor = (k) => (t, q) => {
    const r = q.row;
    let s = fmtDec(k, q.raw ? toMass(r.w) : conv(k, view === 'weekly' ? r[k] : k === 'w' ? r.w : r[k]));
    if (k === 'w' && view === 'weekly') s += ` · ${r.n} weigh-in${r.n === 1 ? '' : 's'}`;
    if (k === 'w' && view === 'daily') s += ` · 7-day ${nd(toMass(r.trend))}`;
    if (q.chg != null) s += k === 'bf' ? ` · ${sgn(q.pts, dp())} pts (${sgn(q.chg)}%)` : ` (${sgn(q.chg)}%)`;
    return s;
  };
  let panels;
  if (u.mode === 'change') {
    const base = Math.min(...series.filter((s) => s.pts.length).map((s) => s.pts[0].t));
    const sr = series.map((s) => {
      const b = s.pts[0]?.v;
      const ch = (q) => ({ ...q, v: ((q.v / b) - 1) * 100, chg: ((q.v / b) - 1) * 100, pts: q.v - b });
      // Body fat is itself a percentage, so its label speaks in points; the line still sits at its relative change.
      const endLabel = s.k === 'bf' ? (q) => [`Body fat ${sgn(q.chg, 0)}%`, `${sgn(q.pts, dp())} pts`] : null;
      return { key: s.k, label: M[s.k].label, short: M[s.k].short, color: M[s.k].color, dash: M[s.k].dash, pts: b ? s.pts.map(ch) : [], dots: b ? s.dots.map(ch) : [], tip: tipFor(s.k), endLabel };
    });
    panels = [{ title: 'Relative change', sub: Number.isFinite(base) ? (view === 'weekly' ? `since week of ${C.fmtDate(C.toKey(new Date(base - 6 * C.DAY)))}` : `since ${C.fmtDate(C.toKey(new Date(base)))}`) : '', zero: true, height: 300, fmt: (v) => `${v > 0 ? '+' : ''}${n1(v)}%`, series: sr }];
  } else {
    const groups = [['pct', 'Body fat', '%'], ['mass', 'Mass', mU()], ['len', 'Tape', lU()]];
    const used = groups.filter(([g]) => series.some((s) => M[s.k].group === g));
    // Same unit, but very different levels (e.g. lean 66 kg vs fat 16 kg) would flatten both lines on one scale,
    // so such series get their own panel. Series whose ranges sit close together share one.
    const toS = (s) => ({ key: s.k, label: M[s.k].label, short: M[s.k].short, color: M[s.k].color, dash: M[s.k].dash, pts: s.pts, dots: s.dots, tip: tipFor(s.k) });
    const ext = (s) => { const v = [...s.pts, ...s.dots].map((q) => q.v); return v.length ? [Math.min(...v), Math.max(...v)] : null; };
    panels = [];
    for (const [g, title, unit] of used) {
      const clusters = [];
      for (const s of series.filter((x) => M[x.k].group === g)) {
        const e = ext(s);
        const fit = e && clusters.find((c) => {
          const lo = Math.min(c.lo, e[0]), hi = Math.max(c.hi, e[1]);
          return hi - lo <= 2.5 * Math.max(c.span, e[1] - e[0], 0.8);
        });
        if (fit) { fit.lo = Math.min(fit.lo, e[0]); fit.hi = Math.max(fit.hi, e[1]); fit.span = Math.max(fit.span, e[1] - e[0]); fit.s.push(s); }
        else clusters.push({ lo: e ? e[0] : 0, hi: e ? e[1] : 0, span: e ? e[1] - e[0] : 0, s: [s] });
      }
      for (const c of clusters) panels.push({
        title: c.s.length === 1 && clusters.length > 1 ? M[c.s[0].k].label : title, sub: unit,
        fmt: (v) => `${n1(v, g === 'len' ? 1 : dp())}${unit === '%' ? '%' : ''}`, series: c.s.map(toS),
      });
    }
    const hEach = [0, 290, 220, 180, 160][panels.length] || 140;
    panels.forEach((p) => { p.height = hEach; });
  }
  // Ticks on real calendar points: days for short ranges, week starts for a few months, month starts beyond that.
  const spanD = (t1 - t0) / C.DAY, k0 = C.toKey(new Date(t0)), xt = [];
  let fmtX;
  if (spanD <= 24) {
    const step = Math.ceil((spanD + 1) / 7);
    for (let d = k0; C.toT(d) <= t1; d = C.addDays(d, step)) xt.push(C.toT(d));
    fmtX = spanD <= 8 ? (t) => C.DOW[C.dow(C.toKey(new Date(t)))].slice(0, 3) : (t) => C.fmtDate(C.toKey(new Date(t)));
  } else if (spanD <= 120) {
    const step = 7 * Math.ceil(spanD / 7 / 5);
    for (let d = C.weekStartOf(C.addDays(k0, 6), P().weekStart); C.toT(d) <= t1; d = C.addDays(d, step)) xt.push(C.toT(d));
    fmtX = (t) => C.fmtDate(C.toKey(new Date(t)));
  } else {
    const months = Math.round(spanD / 30.4), step = [1, 2, 3, 4, 6, 12, 24].find((m) => months / m <= 5) || 24;
    let y = +k0.slice(0, 4), m = +k0.slice(5, 7); // first month start after t0
    if (k0.slice(8) !== '01') m += 1;
    for (;;) { if (m > 12) { y += Math.floor((m - 1) / 12); m = ((m - 1) % 12) + 1; } const t = Date.UTC(y, m - 1, 1); if (t > t1) break; xt.push(t); m += step; }
    const yrs = new Set(xt.map((t) => new Date(t).getUTCFullYear())).size > 1;
    fmtX = (t) => { const d = new Date(t); return d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }) + (yrs && d.getUTCMonth() === 0 ? ` ’${String(d.getUTCFullYear()).slice(2)}` : ''); };
  }
  const fmtTip = (t) => {
    const k = C.toKey(new Date(t));
    if (view === 'weekly') { const w = D.weeks.find((x) => x.t === t); return w ? `Week ${C.fmtRange(w.start, w.end)}` : C.fmtDate(k, { year: true }); }
    return C.fmtDate(k, { wd: true, year: true });
  };
  disposeChart = mountChart(el, { t0, t1, fmtX, fmtTip, panels, xTicks: xt.length >= 2 ? xt : null, mr: u.mode === 'change' && u.metrics.includes('bf') ? 96 : 84 });
  const basis = { week: 'that week’s average weight', trail7: 'the 7-day average weight', day: 'that day’s weight' }[P().weightBasis];
  const chgNote = u.mode === 'change'
    ? ` Lines show relative change, so kg, cm and % can be compared on one chart.${u.metrics.includes('bf') ? ' Body fat is labelled in percentage points (20% → 15% is −5 pts), with its relative change beside it.' : ''}` : '';
  note.innerHTML = (view === 'weekly'
    ? `Each point is one ${C.DOW[P().weekStart]}–${C.DOW[(P().weekStart + 6) % 7]} week: average weight${wo() ? '' : ', plus tape measures averaged over the week'}. Drag across the chart to read values.`
    : `Dots are single weigh-ins; the weight line is a 7-day average. Fat and lean mass use ${basis}. Drag across the chart to read values.`) + chgNote
    + (SHORT.includes(u.range) && !wo() && P().measureFreq === 'weekly' ? ' You measure the tape weekly, so short ranges show one body-fat reading per week.' : '');
  renderTable(series, t0, t1);
}

function renderTable(series, t0, t1) {
  const box = $('#dtable');
  if (!box) return;
  if (!state.ui.table) { box.innerHTML = ''; return; }
  const u = state.ui;
  const ks = metricKeys();
  const rows = (effView() === 'weekly' ? D.weeks : D.days).filter((r) => r.t >= t0 && r.t <= t1).slice().reverse();
  const head = `<tr><th>${effView() === 'weekly' ? 'Week' : 'Date'}</th>${ks.map((k) => `<th><i style="background:${M[k].color}"></i>${M[k].short}<small>${unitOf(k)}</small></th>`).join('')}</tr>`;
  const body = rows.map((r) => `<tr><td>${effView() === 'weekly' ? C.fmtRange(r.start, r.end) : C.fmtDate(r.date, { wd: true })}</td>${ks.map((k) => `<td>${r[k] != null ? nk(k, conv(k, r[k])) : '<span class="muted">·</span>'}${k === 'w' && effView() === 'weekly' && r.n ? `<small> ×${r.n}</small>` : ''}</td>`).join('')}</tr>`).join('');
  box.innerHTML = `<section class="card tbl-card"><div class="tbl-wrap"><table class="tbl"><thead>${head}</thead><tbody>${body || `<tr><td colspan="9" class="muted">No rows in this range</td></tr>`}</tbody></table></div></section>`;
}

/* ---------- history ---------- */
function historyHTML() {
  const weeks = D.weeks.slice().reverse();
  const top = viewSwitch() + `<div class="row-btns"><button class="btn primary" data-act="log">${I.plus} Add a day</button><button class="btn" data-act="week">${I.calendar} Add a full week</button></div>`;
  if (!weeks.length) return top + `<section class="card empty"><p class="muted">Nothing logged yet. Use <b>Add a full week</b> to back-fill past weeks quickly.</p></section>`;
  return top + weeks.map((w, i) => {
    const open = ui.histOpen.has(w.start) || (i === 0 && !ui.histOpen.has('_closed' + w.start));
    const days = w.days.slice().reverse().map((d) => `<button class="hday" data-act="log" data-date="${d.date}">
        <span class="hd-d">${C.fmtDate(d.date, { wd: true })}</span>
        <span class="hd-w">${d.w != null ? `${rawW(d.w)} <small>${mU()}</small>` : '<span class="muted">—</span>'}</span>
        <span class="hd-m">${d.meas && !wo() ? `${I.tape} ${n1(toLen(d.neck))} / ${n1(toLen(d.waist))}${d.hip != null && P().sex === 'female' ? ' / ' + n1(toLen(d.hip)) : ''}` : ''}${d.note ? `<span class="hd-note">${esc(d.note)}</span>` : ''}</span>
        ${I.chev}</button>`).join('');
    return `<section class="card hweek ${open ? 'open' : ''}">
      <button class="hweek-h" data-act="hist" data-s="${w.start}">
        <span class="hw-t"><b>${C.fmtRange(w.start, w.end)}</b><span class="muted sm">${C.toDate(w.end).getUTCFullYear()} · ${w.n} weigh-in${w.n === 1 ? '' : 's'}${w.nMeas && !wo() ? ' · measured' : ''}</span></span>
        <span class="hw-s">
          <span><small>Avg</small>${w.w != null ? nd(toMass(w.w)) : '—'}</span>
          ${wo() ? '' : `<span style="--c:${M.bf.color}"><small>BF</small>${w.bf != null ? nd(w.bf) + '%' : '—'}</span>
          <span><small>Fat</small>${w.fm != null ? nd(toMass(w.fm)) : '—'}</span>
          <span><small>Lean</small>${w.lbm != null ? nd(toMass(w.lbm)) : '—'}</span>`}
        </span></button>
      <div class="hdays">${days}<button class="link pad" data-act="week" data-date="${w.start}">${I.edit} Edit this week</button></div></section>`;
  }).join('');
}

/* ---------- settings ---------- */
function settingsHTML() {
  const p = P();
  const sel = (name, opts, cur) => `<select data-set="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const dows = C.DOW.map((d, i) => [i, d]);
  return `
    <section class="card set">
      <h2>${I.scale} Tracking</h2>
      <label class="srow col"><span>What to track</span>${sel('trackMode', [['full', 'Weight + body fat (tape measurements)'], ['weight', 'Weight only']], p.trackMode)}</label>
      <p class="muted sm">${wo() ? 'Tape measurements and body fat are hidden. Switch back any time: nothing you logged is deleted.' : 'Switch to weight only to hide tape measurements and body fat. Your logged data is kept.'}</p>
    </section>
    <section class="card set">
      <h2>${I.user} Profile</h2>
      ${wo() ? '' : `<label class="srow"><span>Sex</span>${sel('sex', [['male', 'Male'], ['female', 'Female']], p.sex)}</label>
      <label class="srow"><span>Height <small class="muted">${heightText(p.height)}</small></span><span class="inp sm"><input data-set="height" inputmode="decimal" value="${p.height ? n1(toLen(p.height)) : ''}"><span class="suf">${lU()}</span></span></label>`}
      <label class="srow"><span>Decimal places <small class="muted">e.g. 72.4 or 72.42</small></span>${sel('decimals', [[1, '1'], [2, '2']], dp())}</label>
      <div class="srow"><span>Appearance</span><div class="seg sm">${['light', 'dark'].map((t) => `<button class="chip ${theme() === t ? 'on' : ''}" data-act="theme" data-v="${t}">${t === 'light' ? 'Light' : 'Dark'}</button>`).join('')}</div></div>
      <label class="srow"><span>Units</span>${sel('units', [['metric', 'Metric (kg, cm)'], ['imperial', 'Imperial (lb, in)']], p.units)}</label>
    </section>
    <section class="card set">
      <h2>${I.calendar} Routine</h2>
      <label class="srow"><span>Weigh-ins</span>${sel('weighFreq', [['daily', 'Every day'], ['weekly', 'Once a week']], p.weighFreq)}</label>
      ${wo() ? '' : `<label class="srow"><span>Tape measurements</span>${sel('measureFreq', [['weekly', 'Once a week'], ['daily', 'Every day']], p.measureFreq)}</label>`}
      ${!wo() && p.measureFreq === 'weekly' ? `<label class="srow"><span>Measurement day</span>${sel('measureDay', dows, p.measureDay)}</label>` : ''}
      <label class="srow"><span>Week starts on</span>${sel('weekStart', dows, p.weekStart)}</label>
    </section>
    <section class="card set">
      <h2>${I.flame} ${wo() ? 'Goal' : 'Calculation'}</h2>
      ${wo() ? `<label class="srow"><span>Goal weight</span><span class="inp sm"><input data-set="goalW" inputmode="decimal" value="${p.goalW ? rawW(p.goalW) : ''}" placeholder="${imp() ? 'e.g. 170' : 'e.g. 75'}"><span class="suf">${mU()}</span></span></label>` : `
      <label class="srow col"><span>Weight used for fat and lean mass</span>${sel('weightBasis', [['week', 'Average of that week (recommended)'], ['trail7', '7-day rolling average'], ['day', 'Weight on the measurement day']], p.weightBasis)}</label>
      <label class="srow col"><span>US Navy formula</span>${sel('formula', [['metric', 'Metric form (Hodgdon & Beckett)'], ['imperial', 'Imperial form (DoD tape test)']], p.formula)}</label>
      <label class="srow"><span>Body-fat goal</span><span class="inp sm"><input data-set="goalBF" inputmode="decimal" value="${p.goalBF ?? ''}" placeholder="e.g. 15"><span class="suf">%</span></span></label>
      <button class="link" data-act="guide">${I.info} The US Navy method: how to measure, and the maths</button>`}
    </section>
    <section class="card set">
      <h2>${I.flame} Food</h2>
      <label class="srow"><span>Daily calories</span><span class="inp sm"><input data-set="kcalGoal" inputmode="numeric" value="${p.kcalGoal ?? ''}" placeholder="e.g. 1900"><span class="suf">kcal</span></span></label>
      <button class="link" data-act="target">${I.target} Work out my calorie target</button>
      <label class="srow"><span>Protein</span><span class="inp sm"><input data-set="pGoal" inputmode="numeric" value="${p.pGoal ?? ''}" placeholder="—"><span class="suf">g</span></span></label>
      <label class="srow"><span>Carbs</span><span class="inp sm"><input data-set="cGoal" inputmode="numeric" value="${p.cGoal ?? ''}" placeholder="—"><span class="suf">g</span></span></label>
      <label class="srow"><span>Fat</span><span class="inp sm"><input data-set="fGoal" inputmode="numeric" value="${p.fGoal ?? ''}" placeholder="—"><span class="suf">g</span></span></label>
      <label class="srow"><span>Your AI app</span>${sel('ai', F.AIS.map((a) => [a.id, a.name]), p.ai)}</label>
      <p class="muted sm">All optional. A common protein target is about 1.6 g per kg of body weight${D.days.length ? ` (${Math.round(1.6 * (D.weeks.filter((w) => w.w != null).at(-1)?.w || 0))} g for you)` : ''}.</p>
    </section>
    <section class="card set">
      <h2>${I.download} Your data</h2>
      <p class="muted sm">Stored only in this browser on this device. Export a backup now and then.</p>
      <div class="row-btns wrap">
        <button class="btn" data-act="exportCSV">${I.download} Export CSV</button>
        <button class="btn" data-act="exportJSON">${I.download} Full backup</button>
        <button class="btn" data-act="import">${I.upload} Import / restore</button>
      </div>
      <p class="muted sm">${D.days.length} days logged${wo() ? '' : ` · ${measured().length} measured weeks`}</p>
      <button class="btn danger ghost" data-act="erase">${I.trash} Erase all data</button>
    </section>
    <section class="card set">
      <h2>${I.refresh} App</h2>
      <button class="srow btnrow" data-act="refresh"><span>Check for updates</span><span class="muted">v${APP_VERSION}</span></button>
      <p class="muted sm">The refresh button at the top does the same. Updates install without re-adding the app to your home screen.</p>
    </section>
    <section class="card set">
      <h2>${I.mail} Feedback</h2>
      <p class="muted sm">Found something broken, or have an idea? It opens your email app with the details filled in.</p>
      <div class="row-btns stack">
        <a class="btn" href="${feedbackHref('problem')}">${I.alert} Report a problem</a>
        <a class="btn" href="${feedbackHref('idea')}">${I.bulb} Suggest an idea</a>
      </div>
    </section>`;
}

// Opens the user's email app. Only the app version and device type are included, never any logged data.
const FEEDBACK_TO = 'mcsteezhee@outlook.com';
function feedbackHref(kind) {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Other';
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'home-screen app' : 'browser';
  const subject = kind === 'problem' ? 'kaeji: problem report' : 'kaeji: suggestion';
  const body = (kind === 'problem'
    ? 'What happened?\n\n\nWhat did you expect instead?\n\n\nSteps to make it happen again (if you know them):\n\n'
    : 'What would you like kaeji to do?\n\n\nWhy would it help you?\n\n')
    + `\n---\nkaeji v${APP_VERSION} · ${device} · ${installed} · ${theme()} mode`;
  return `mailto:${FEEDBACK_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/* ============================== food ============================== */

const foodDay = () => ui.foodDate || C.todayKey();
const dayFood = (d) => state.food?.[d] || [];
const MAC = [['p', 'Protein', 'lbm'], ['c', 'Carbs', 'waist'], ['f', 'Fat', 'fm']]; // macro colours reuse validated series hues
const macColor = (k) => M[MAC.find((m) => m[0] === k)[2]].color;
const kc = (v) => Math.round(v).toLocaleString('en');

function kcalRing(eaten, goal, size = 92) {
  const r = 38, L = 2 * Math.PI * r, frac = goal ? Math.min(1, eaten / goal) : 0, over = goal && eaten > goal;
  const big = goal ? kc(Math.abs(goal - eaten)) : kc(eaten), small = !goal ? 'eaten' : over ? 'over' : 'left';
  return `<svg class="ring" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="50" cy="50" r="${r}" class="ring-t"/>
    ${goal ? `<circle cx="50" cy="50" r="${r}" class="ring-v ${over ? 'over' : ''}" stroke-dasharray="${(frac * L).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 50 50)"/>` : ''}
    <text x="50" y="52" class="ring-n ${over ? 'over' : ''}" text-anchor="middle">${big}</text><text x="50" y="67" class="ring-u" text-anchor="middle">${small}</text></svg>`;
}

// Eaten − goal = left, spelled out under the ring.
const budgetLine = (eaten, goal) => goal ? `<div class="budget"><span><small>Goal</small><b>${kc(goal)}</b></span><i>−</i><span><small>Eaten</small><b>${kc(eaten)}</b></span><i>=</i><span class="${eaten > goal ? 'over' : 'left'}"><small>${eaten > goal ? 'Over' : 'Left'}</small><b>${kc(Math.abs(goal - eaten))}</b></span></div>` : '';

function macroBars(t, compact = false) {
  const p = P();
  return `<div class="macros ${compact ? 'compact' : ''}">${MAC.map(([k, label]) => {
    const g = p[k + 'Goal'], v = t[k];
    return `<div class="mac"><div class="mac-h"><b>${label}</b><span>${Math.round(v)}${g ? ` / ${g}` : ''} g</span></div>
      <div class="mac-bar"><i style="width:${g ? Math.min(100, (v / g) * 100) : Math.min(100, v / 2)}%;background:${macColor(k)}"></i></div></div>`;
  }).join('')}</div>`;
}

function foodTodayHTML() {
  const d = C.todayKey(), items = dayFood(d), t = F.totals(items), g = dayGoal(d);
  if (!items.length) return `<button class="ln-card food-cta" data-act="foodAI">
    <span class="fc-ic">${I.camera}</span>
    <span class="ln-card-t"><span class="eyebrow">Food${g ? ` · ${kc(g)} kcal today` : ''}</span><b>Log with your own AI</b><small>Snap a photo, your AI reads it, kaeji counts it</small></span>${I.chev}</button>`;
  return `<section class="card food-today" data-act="tab" data-tab="food">
    <div class="card-h"><h2>Food today</h2><span class="muted sm">${g ? `${kc(t.kcal)} / ${kc(g)} kcal` : `${items.length} item${items.length > 1 ? 's' : ''}`}</span></div>
    <div class="ft-row">${kcalRing(t.kcal, g, 76)}${macroBars(t, true)}</div>
    <button class="btn ft-add" data-act="foodAI">${I.camera} Log food</button></section>`;
}

function foodHTML() {
  const d = foodDay(), today = C.todayKey(), items = dayFood(d), t = F.totals(items), p = P();
  const groups = F.MEALS.map(([m, label]) => {
    const its = items.filter((x) => x.meal === m);
    if (!its.length) return '';
    return `<div class="fg"><div class="fg-h"><b>${label}</b><span>${kc(F.totals(its).kcal)} kcal</span><button class="fg-del" data-act="mealDel" data-date="${d}" data-meal="${m}" aria-label="Delete all of ${label.toLowerCase()}">${I.trash}</button></div>
      ${its.map((x) => `<button class="fi" data-act="foodEdit" data-date="${d}" data-id="${x.id}"><span class="fi-n">${esc(x.name)}${x.src === 'ai' ? `<i class="fi-ai" title="From your AI">AI</i>` : ''}</span><span class="fi-g">${x.g != null ? `${Math.round(x.g)} g` : ''}</span><b class="fi-k">${kc(x.kcal)}</b></button>`).join('')}</div>`;
  }).join('');
  return `
    <div class="fd-date">
      <button class="icon-btn sm" data-act="foodShift" data-n="-1" aria-label="Previous day">${I.chevL}</button>
      <button class="fd-d" data-act="foodToday"><b>${d === today ? 'Today' : C.fmtDate(d, { wd: true })}</b><small>${C.fmtDate(d, { year: true })}</small></button>
      <button class="icon-btn sm" data-act="foodShift" data-n="1" aria-label="Next day" ${d >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    ${!p.kcalGoal ? `<button class="set-target" data-act="target">
      <span class="st-ic">${I.target}</span>
      <span class="ln-card-t"><b>Set your daily calorie target</b><small>Work it out here, ask your own AI, or type in your number. Kaeji then counts down as you eat.</small></span>${I.chev}</button>` : ''}
    <section class="ai-card">
      <span class="eyebrow">Photo → your AI → kaeji</span>
      <h2>Snap it with your AI</h2>
      <p>The AI app you already use (ChatGPT, Claude, Gemini) reads the photo. Kaeji logs it. No extra subscription.</p>
      <button class="btn primary big ai-go" data-act="foodAI">${I.camera} Log with your own AI</button>
      <button class="ai-man" data-act="foodAdd" data-date="${d}">or add it manually</button>
    </section>
    <section class="card">
      <div class="card-h"><h2>${d === today ? 'Today' : C.fmtDate(d, { wd: true })}</h2>${p.kcalGoal ? `<button class="link" data-act="target">Change target</button>` : ''}</div>
      <div class="ft-row">${kcalRing(t.kcal, dayGoal(d))}${macroBars(t)}</div>
      ${budgetLine(t.kcal, dayGoal(d))}
      ${weekLine(d)}
    </section>
    <section class="card logged">
      <div class="card-h"><h2>Logged</h2><span class="muted sm">${items.length ? `${items.length} item${items.length > 1 ? 's' : ''}` : ''}</span></div>
      ${groups || `<p class="muted sm">Nothing logged ${d === today ? 'yet today' : 'on this day'}. Tap <b>+</b> to snap a meal.</p>`}
      <p class="muted sm f-note">Photo estimates can be off, especially oils, sauces and portion sizes. Tap any item to adjust it.</p>
    </section>
    ${weekCardHTML()}
    ${foodInfoCard()}`;
}

const foodInfoCard = () => `<button class="ln-card" data-act="foodInfo">
  <span class="fc-ic">${I.target}</span>
  <span class="ln-card-t"><span class="eyebrow">How the numbers work</span><b>Where your calorie target comes from</b><small>Resting burn, activity, deficit and the weekly budget</small></span>${I.chev}</button>`;

function openFoodInfo() {
  const p = P();
  const sec = (n, eye, h, body) => `<section class="ln-sec"><span class="eyebrow">${n} · ${eye}</span><h3>${h}</h3>${body}</section>`;
  openSheet(`<div class="learn">
    <div class="ln-hero">
      <button class="icon-btn ln-x" data-act="closeSheet" aria-label="Close">${I.x}</button>
      <span class="eyebrow">How the numbers work</span>
      <h2>Where your calorie target comes from</h2>
      <p>Three steps from your body to a daily number, then a weekly budget to keep you on track.</p>
      <code class="fi-eq">target = BMR × activity − deficit</code>
    </div>
    ${sec('01', 'Resting burn', 'What you burn doing nothing', `<p>Your BMR is what your body uses at complete rest. Kaeji uses <b>Mifflin-St Jeor</b> (weight, height, age, sex), generally the most accurate of the standard formulas.</p>
      <code>men: 10·kg + 6.25·cm − 5·age + 5\nwomen: 10·kg + 6.25·cm − 5·age − 161</code>
      <p>If you track body fat, you can switch to <b>Katch-McArdle</b>, which uses your measured lean mass: <b>370 + 21.6 × lean kg</b>. It’s often better for lean or muscular people.</p>`)}
    ${sec('02', 'Activity', 'The biggest guess in the sum', `<p>Maintenance = BMR × an activity factor, from <b>1.2</b> (desk job) to <b>1.9</b> (physical job plus hard training).</p>
      <p>It counts your <b>whole day</b>, not just workouts. Most people overestimate it, so if you sit most of the day, start at Sedentary even if you train. Or use <b>Ask my AI</b>, which adds your actual workouts on top of a sedentary baseline.</p>`)}
    ${sec('03', 'Deficit', 'Turning a weekly goal into a daily number', `<p>About <b>7,700 kcal</b> of deficit ≈ 1 kg of body weight. Losing 0.5 kg a week ≈ 0.5 × 7,700 ÷ 7 ≈ <b>550 kcal a day</b> below maintenance.</p>
      <p class="muted sm">Real loss is often a little slower than this rule predicts, because the body adapts as you lose.</p>`)}
    ${sec('04', 'Weekly budget', 'It’s not a daily game', `<p>Your week’s budget is your daily target × 7. Every day you log is saved. Eat over one day and kaeji lowers what’s left for the rest of the week; eat under and you get it back.</p>
      <p>Days you didn’t log are counted at your target, so a gap doesn’t hand you free calories.</p>`)}
    ${sec('05', 'Reality check', 'Trust the scale over the formula', `<p>After about 3 weeks of logging food and weighing in, kaeji compares what you ate with what your weight trend actually did, and shows your real maintenance in the target panel. If it differs from the formula, trust the real number.</p>
      <p class="muted sm">Logged calories are estimates too, especially from photos. Look at weekly trends, not single days.</p>`)}
    <div class="ln-cta"><button class="btn primary big" data-act="target">${I.target} ${p.kcalGoal ? 'Change my target' : 'Set my target'}</button></div>
  </div>`, 'full');
}

/* ---------- the week: budget carried across days, plus a quiet chart ---------- */
function weekFood(d) {
  const p = P(), g = p.kcalGoal, today = C.todayKey();
  const ws = C.weekStartOf(d, p.weekStart);
  const days = [...Array(7)].map((_, i) => {
    const day = C.addDays(ws, i), its = dayFood(day);
    return { day, t: F.totals(its), logged: its.length > 0, past: day < today, today: day === today, fut: day > today };
  });
  if (!g) return { ws, days };
  const pastUsed = days.filter((x) => x.past).reduce((a, x) => a + (x.logged ? x.t.kcal : g), 0);
  const left = days.filter((x) => x.today || x.fut).length;
  const todayUsed = days.find((x) => x.today)?.t.kcal || 0;
  const budget = g * 7;
  const carry = days.filter((x) => x.past && x.logged).reduce((a, x) => a + (g - x.t.kcal), 0); // + under, − over
  return { ws, days, g, budget, used: pastUsed + todayUsed, left, carry, adj: left ? (budget - pastUsed) / left : null, unlogged: days.filter((x) => x.past && !x.logged).length };
}

// Rounded-top bar anchored to the baseline.
const barPath = (x, y0, w, h) => { const r = Math.min(4, w / 2, h); return h <= 0 ? '' : `M${x} ${y0}V${y0 - h + r}Q${x} ${y0 - h} ${x + r} ${y0 - h}H${x + w - r}Q${x + w} ${y0 - h} ${x + w} ${y0 - h + r}V${y0}Z`; };

// Week chart on the same engine as Trends. Calories alone: kcal with the target as a dashed line.
// With macros on: every line as % of its own daily target (one shared scale; 100% = on target).
function mountWeek() {
  const el = $('#wkChart'); if (!el) return;
  const p = P(), wk = weekFood(foodDay()), on = state.ui.fMac || [];
  const macs = wk.g ? MAC.filter(([k]) => on.includes(k) && p[k + 'Goal']) : [];
  const pct = macs.length > 0;
  const T = (d) => C.toT(d), logged = wk.days.filter((x) => x.logged);
  const t0 = T(wk.days[0].day), t1 = T(wk.days[6].day);
  const mk = (key, label, short, color, goal, unit) => ({
    key, label, short, color,
    pts: logged.map((x) => { const raw = key === 'kcal' ? x.t.kcal : x.t[key]; return { t: T(x.day), v: pct ? (raw / goal) * 100 : raw, raw }; }),
    tip: (t, q) => `${kc(q.raw)} ${unit}${pct ? ` · ${Math.round(q.v)}%` : ''}`,
    endLabel: (q) => [short, pct ? `${Math.round(q.v)}%` : kc(q.v)],
  });
  const series = [mk('kcal', 'Calories', 'Calories', theme() === 'dark' ? '#f2f2f2' : '#0a0a0a', wk.g, 'kcal'),
    ...macs.map(([k, l]) => mk(k, l, l, macColor(k), p[k + 'Goal'], 'g'))];
  // Target as a dashed volt line (value boxed in volt like ‘Left’), drawn first so the data lines sit on top of it.
  if (wk.g) series.unshift({ key: 'goal', label: 'Target', short: 'Target', color: '#d4ff3a', dash: '4 4', box: '#d4ff3a',
    pts: [{ t: t0, v: pct ? 100 : wk.g }, { t: t1, v: pct ? 100 : wk.g }], tip: () => (pct ? '100%' : `${kc(wk.g)} kcal`),
    endLabel: () => ['Target', pct ? '100%' : kc(wk.g)] });
  disposeChart = mountChart(el, {
    t0, t1, xTicks: wk.days.map((x) => T(x.day)),
    fmtX: (t) => C.DOW[C.dow(C.toKey(new Date(t)))].slice(0, 3),
    fmtTip: (t) => C.fmtDate(C.toKey(new Date(t)), { wd: true }),
    panels: [{ height: 170, floor: 0, fmt: (v) => (pct ? `${Math.round(v)}%` : kc(v)), series }],
  });
}

// Today's target with the week's balance carried in (or the plain daily target on other days).
function dayGoal(d) {
  const g = P().kcalGoal; if (!g) return null;
  if (d !== C.todayKey()) return g;
  const wk = weekFood(d);
  return wk.adj != null ? Math.max(0, Math.round(wk.adj)) : g;
}

// One line for the Today card: where the week stands.
function weekLine(d) {
  const wk = weekFood(d);
  if (!wk.g || !wk.days.some((x) => x.today) || wk.carry === 0) return '';
  return `<p class="muted sm adj-note">Week so far: <b class="${wk.carry < 0 ? 'bad-t' : ''}">${kc(Math.abs(wk.carry))} kcal ${wk.carry < 0 ? 'over' : 'under'}</b>, so today’s target is ${kc(Math.max(0, wk.adj))} instead of ${kc(wk.g)}${wk.left > 1 ? ` (and for the next ${wk.left - 1} day${wk.left > 2 ? 's' : ''})` : ''}.${wk.unlogged ? ` ${wk.unlogged} unlogged day${wk.unlogged > 1 ? 's' : ''} counted at target.` : ''}</p>`;
}

function weekCardHTML() {
  const d = foodDay(), wk = weekFood(d), p = P(), on = state.ui.fMac || [];
  if (!wk.days.some((x) => x.logged)) return '';
  const isThis = wk.days.some((x) => x.today);
  const over = wk.g && wk.used > wk.budget;
  const sum = `<span class="wk-sum"><b class="${over ? 'over' : wk.g ? 'in' : ''}">${kc(wk.used)}</b>${wk.g ? `<span>of ${kc(wk.budget)} kcal</span>` : '<span>kcal</span>'}</span>`;
  return `<section class="card wk">
    <div class="card-h"><h2>${isThis ? 'This week' : 'That week'}</h2>${sum}</div>
    <div id="wkChart" class="chart wk-chart"></div>
    <div class="mchips wc-macs" role="group" aria-label="Macros on the chart">${MAC.map(([k, l]) => p[k + 'Goal'] && wk.g ? `<button class="mchip ${on.includes(k) ? 'on' : ''}" data-act="fMac" data-k="${k}" aria-pressed="${on.includes(k)}" style="--c:${macColor(k)}"><i></i>${l}</button>` : '').join('')}</div>
  </section>`;
}

/* ---------- the AI flow: pick → copy & open → paste → check → save ---------- */
function openFoodAI() {
  ui.sheet = 'foodAI';
  const p = P(), ai = F.AIS.find((a) => a.id === p.ai) || F.AIS[0];
  const back = !!state.ui.aiPendingAt;
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  openSheet(`${sheetHead('Log with your own AI', `For ${foodDay() === C.todayKey() ? 'today' : C.fmtDate(foodDay(), { wd: true })}`)}
    <ol class="ai-steps">
      <li class="${back ? 'done' : ''}">
        <div class="as-h"><b>Pick your AI</b></div>
        <div class="seg sm ai-pick">${F.AIS.map((a) => `<button class="chip ${a.id === ai.id ? 'on' : ''}" data-act="aiPick" data-v="${a.id}">${a.chip || a.name}</button>`).join('')}</div>
      </li>
      <li class="${back ? 'done' : ''}">
        <div class="as-h"><b>${ai.url ? `Copy the instructions and open ${ai.name}` : 'Copy the instructions into your AI'}</b></div>
        ${ai.url ? `<a class="btn primary big" data-act="aiGo" href="${ai.url}" target="_blank" rel="noopener">${I.copy} Copy &amp; open ${ai.name}</a>` : `<button class="btn primary big" data-act="aiGo">${I.copy} Copy instructions</button>`}
        <p class="muted sm">In ${ai.name}, paste, attach your photo and send. Tip: save the instructions ${ai.id === 'gemini' ? 'in a Gem' : ai.url ? 'in a Project' : 'as a custom instruction or project'} and next time just send the photo.</p>
        <details class="ai-prompt" id="aiPrompt"><summary>See the instructions</summary><div class="ap-box"><button class="ap-copy" data-act="aiGo" aria-label="Copy instructions" title="Copy">${I.copy}</button><pre>${esc(F.PROMPT)}</pre></div></details>
      </li>
      <li class="${back ? 'now' : ''}">
        <div class="as-h"><b>Tap copy on the code block at the end of the reply, then paste it here</b></div>
        <p class="muted sm as-sub">Or copy the whole reply. Either works.</p>
        <button class="btn ${back ? 'primary' : ''} big" data-act="aiPaste">${I.download} Paste reply</button>
        <textarea id="aiReply" rows="3" placeholder="…or long-press here and paste"></textarea>
        <div id="aiOut"></div>
      </li>
    </ol>`, 'food-ai');
  if (ui.draft) drawDraft();
}

function readReply(text) {
  const r = F.parseReply(text);
  const out = $('#aiOut');
  if (!out) return;
  if (!r.items.length) { ui.draft = null; out.innerHTML = text.trim() ? `<p class="warn sm">${r.error}</p>` : ''; return; }
  ui.draft = r.items;
  drawDraft();
}

function drawDraft() {
  const out = $('#aiOut');
  if (!out || !ui.draft) return;
  const t = F.totals(ui.draft);
  const num = (i, k, v, l) => `<label><small>${l}</small><input data-i="${i}" data-k="${k}" inputmode="decimal" value="${v ?? ''}"></label>`;
  out.innerHTML = `<div class="draft">
    <div class="d-tot"><span class="eyebrow">Check it, then save</span><b>${kc(t.kcal)} <small>kcal</small></b>
      <span class="d-mac">${MAC.map(([k, l]) => `<span><i style="background:${macColor(k)}"></i>${l} ${Math.round(t[k])} g</span>`).join('')}</span></div>
    <div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([m, l]) => `<button class="mp ${ui.draftMeal === m ? 'on' : ''}" data-act="draftMeal" data-v="${m}" aria-pressed="${ui.draftMeal === m}">${l}</button>`).join('')}</div></div>
    <div class="fd-rows">
      ${ui.draft.map((x, i) => `<div class="fd-item">
        <div class="fd-top"><input data-i="${i}" data-k="name" value="${esc(x.name)}" aria-label="Food"><button class="fd-x" data-act="draftDel" data-i="${i}" aria-label="Remove">${I.x}</button></div>
        <div class="fd-nums">${num(i, 'g', x.g, 'g')}${num(i, 'kcal', x.kcal, 'kcal')}${num(i, 'p', x.p, 'Prot')}${num(i, 'c', x.c, 'Carb')}${num(i, 'f', x.f, 'Fat')}</div></div>`).join('')}
    </div>
    <button class="btn primary big" data-act="draftSave">Add to ${F.MEALS.find((m) => m[0] === ui.draftMeal)[1].toLowerCase()}</button>
  </div>`;
}

function syncDraft() {
  if (!ui.draft) return;
  document.querySelectorAll('.fd-rows input').forEach((el) => {
    const x = ui.draft[+el.dataset.i]; if (!x) return;
    const k = el.dataset.k;
    if (k === 'name') x.name = el.value.trim();
    else { const n = parseNum(el.value); x[k] = n == null || Number.isNaN(n) ? (k === 'kcal' || k === 'g' ? null : 0) : n; }
  });
  const t = F.totals(ui.draft), b = $('.d-tot b');
  if (b) b.innerHTML = `${kc(t.kcal)} <small>kcal</small>`;
}

/* ---------- daily calorie target ---------- */
const latestW = () => D.weeks.filter((w) => w.w != null).at(-1)?.w ?? null;
const latestLBM = () => (wo() ? null : measured().at(-1)?.lbm ?? null);

function openTarget(mode) {
  ui.sheet = 'target';
  ui.targetMode = mode || ui.targetMode || 'calc';
  const p = P(), w = latestW(), lbm = latestLBM(), m = ui.targetMode;
  const radio = (name, v, cur, label, sub = '') => `<label class="opt"><input type="radio" name="${name}" value="${v}" ${String(v) === String(cur) ? 'checked' : ''}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const tabs = `<div class="seg sm t-modes">${[['calc', 'Work it out'], ['ai', 'Ask my AI'], ['manual', 'Type it in']].map(([v, l]) => `<button type="button" class="chip ${m === v ? 'on' : ''}" data-act="targetMode" data-v="${v}">${l}</button>`).join('')}</div>`;
  const rateSel = `<label class="field"><span class="lab">Goal</span><select name="rate">${F.RATES.map(([v, l]) => `<option value="${v}" ${v === p.rate ? 'selected' : ''}>${l}${v ? ` (${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * F.KCAL_PER_KG / 7)} kcal/day)` : ''}</option>`).join('')}</select></label>`;
  const stats = `<div class="grid2">
      ${!p.sex ? `<label class="field"><span class="lab">Sex</span><select name="sex"><option value="male">Male</option><option value="female">Female</option></select></label>` : ''}
      <label class="field"><span class="lab">Age</span><div class="inp"><input name="age" inputmode="numeric" value="${p.age ?? ''}" placeholder="30"><span class="suf">yrs</span></div></label>
      <label class="field"><span class="lab">Weight</span><div class="inp"><input name="w" inputmode="decimal" value="${w != null ? n1(toMass(w)) : ''}" placeholder="${imp() ? '180' : '80'}"><span class="suf">${mU()}</span></div></label>
      ${!p.height ? `<label class="field"><span class="lab">Height</span><div class="inp"><input name="h" inputmode="decimal" placeholder="${imp() ? '70' : '178'}"><span class="suf">${lU()}</span></div></label>` : ''}
    </div>`;
  let body = '';
  if (m === 'calc') body = `${stats}
    ${w != null ? `<p class="hint t-hint">Weight is your latest weekly average.</p>` : ''}
    <div class="field"><span class="lab">How active is your day?</span>
      <div class="opts">${F.ACTIVITY.map(([v, l, d]) => radio('act', v, p.act, l, d)).join('')}</div>
      <span class="hint">Counted for the whole day, not just workouts. Most people overestimate this, so if you sit most of the day, start at Sedentary.</span></div>
    ${rateSel}
    ${lbm != null ? `<div class="field"><span class="lab">Formula</span>
      <div class="opts">${radio('method', 'mifflin', p.bmrMethod, 'Mifflin-St Jeor', 'Age, height and weight. The standard choice.')}${radio('method', 'katch', p.bmrMethod, 'Katch-McArdle', `Uses your measured lean mass (${nd(toMass(lbm))} ${mU()}). Often better if you’re lean or muscular.`)}</div></div>` : ''}
    <div id="tOut"></div>`;
  if (m === 'ai') {
    const ai = F.AIS.find((a) => a.id === p.ai) || F.AIS[0];
    body = `<p class="muted sm t-lead">Your AI can work out a sedentary baseline and add your actual workouts on top, so activity isn’t counted twice. Fill in what you do, and kaeji writes the prompt.</p>
    ${stats}
    <label class="field"><span class="lab">Steps a day outside workouts</span><select name="steps">${['under 5,000', '5,000–7,500', '7,500–10,000', 'over 10,000'].map((v) => `<option ${v === (p.tSteps || '5,000–7,500') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field"><span class="lab">Your weekly exercise</span><textarea name="ex" rows="3" placeholder="e.g. 3 runs, about 25 km in total (mostly easy, one speed session). 2 gym sessions of full-body strength, ~60 min each.">${esc(p.tEx || '')}</textarea></label>
    ${rateSel}
    <div class="seg sm ai-pick">${F.AIS.map((a) => `<button type="button" class="chip ${a.id === ai.id ? 'on' : ''}" data-act="aiPickT" data-v="${a.id}">${a.chip || a.name}</button>`).join('')}</div>
    ${ai.url ? `<a class="btn primary big" data-act="targetAsk" href="${ai.url}" target="_blank" rel="noopener">${I.copy} Copy prompt &amp; open ${ai.name}</a>` : `<button type="button" class="btn primary big" data-act="targetAsk">${I.copy} Copy prompt</button>`}
    <details class="ai-prompt" id="tPrompt"><summary>See the prompt</summary><div class="ap-box"><button type="button" class="ap-copy" data-act="targetAsk" aria-label="Copy prompt" title="Copy">${I.copy}</button><pre id="tPromptText"></pre></div></details>
    <div class="field"><span class="lab">Then copy the code block at the end of the reply and paste it here</span>
      <button type="button" class="btn" data-act="targetPaste">${I.download} Paste reply</button>
      <textarea id="tReply" rows="2" placeholder="…or long-press here and paste"></textarea></div>
    <div id="tAIOut"></div>`;
  }
  if (m === 'manual') body = `<p class="muted sm t-lead">Already know your number, from a coach, a dietitian or your own maths? Put it in here.</p>
    <div class="grid2">
      <label class="field"><span class="lab">Calories a day</span><div class="inp"><input name="kcal" inputmode="numeric" value="${p.kcalGoal ?? ''}" placeholder="1900" autofocus><span class="suf">kcal</span></div></label>
      <label class="field"><span class="lab">Protein (optional)</span><div class="inp"><input name="prot" inputmode="numeric" value="${p.pGoal ?? ''}" placeholder="150"><span class="suf">g</span></div></label>
    </div>
    <button type="button" class="btn primary big" data-act="targetManual">Save target</button>
    ${p.kcalGoal ? `<button type="button" class="btn ghost" data-act="targetClear">Remove target</button>` : ''}`;
  openSheet(`<form data-form="target" autocomplete="off">
    ${sheetHead('Daily calorie target', 'Pick how you want to set it')}
    ${tabs}${body}</form>`);
  if (m === 'calc') drawTarget();
  if (m === 'ai') drawTargetPrompt();
}

// The prompt for the user's own AI: sedentary baseline + their real workouts, ending in a line kaeji can read.
function keepTargetForm() {
  const f = $('form[data-form="target"]'); if (!f) return;
  const fd = new FormData(f), p = P();
  const age = parseNum(fd.get('age')); if (age >= 14 && age <= 100) p.age = Math.round(age);
  if (fd.get('steps')) p.tSteps = fd.get('steps');
  if (fd.get('ex') != null) p.tEx = String(fd.get('ex')).slice(0, 400);
  if (fd.get('rate') != null) p.rate = +fd.get('rate');
  save();
}

function targetPromptText() {
  const f = $('form[data-form="target"]'); if (!f) return '';
  const fd = new FormData(f), p = P();
  const sex = p.sex || fd.get('sex') || 'male';
  const age = fd.get('age') || '[age]';
  const wv = parseNum(fd.get('w')), cm = p.height || fromLen(parseNum(fd.get('h')));
  const bf = wo() ? null : measured().at(-1)?.bf;
  const rate = +fd.get('rate'), ex = String(fd.get('ex') || '').trim();
  const goal = rate < 0 ? `lose about ${Math.abs(rate)} kg a week` : rate > 0 ? `gain about ${rate} kg a week` : 'maintain my weight';
  return `Calculate my daily calorie and protein targets. Don't use a generic "moderately/very active" multiplier: work out my sedentary baseline first, then add the net calories from my actual weekly workouts, so activity isn't counted twice.

Me:
- Sex / age: ${sex === 'female' ? 'Female' : 'Male'}, ${age}
- Height / current weight: ${cm ? `${Math.round(cm)} cm` : '[height]'}, ${Number.isFinite(wv) ? `${n1(fromMass(wv))} kg` : '[weight]'}
- Body fat: ${bf != null ? `about ${n1(bf)}% (US Navy tape method)` : 'unknown'}

Daily life (not exercise):
- Mostly ${p.act > 1.3 ? 'on my feet' : 'sitting / desk-based'}, about ${fd.get('steps') || '[steps]'} steps a day outside workouts.

Weekly exercise:
- ${ex || '[e.g. 3 runs, 25 km in total; 2 gym sessions of strength training, 60 min each]'}

Goal: ${goal}, keeping as much muscle as possible${/run|cycl|swim/i.test(ex) ? ' and recovering well for my training' : ''}.

Please give me:
1. Estimated BMR and non-exercise daily burn.
2. Estimated net exercise burn per week, averaged per day.
3. Total average daily burn (TDEE).
4. One fixed daily calorie target and a daily protein minimum in grams.

Finish with a code block (so I can tap its copy button) containing exactly this one line, with your numbers:
\`\`\`
KAEJI {"kcal":1900,"protein":150}
\`\`\``;
}

function drawTargetPrompt() {
  const pre = $('#tPromptText'); if (pre) pre.textContent = targetPromptText();
}

function readTargetReply(text) {
  const out = $('#tAIOut'); if (!out) return;
  const r = F.parseTarget(text);
  if (!r) { out.innerHTML = text.trim() ? `<p class="warn sm">Couldn’t find the kaeji line. Copy the whole reply, including the line that starts with KAEJI.</p>` : ''; ui.aiTarget = null; return; }
  ui.aiTarget = r;
  out.innerHTML = `<div class="tcalc"><div class="t-res"><span class="eyebrow">Your AI suggests</span><b>${kc(r.kcal)} <small>kcal</small></b></div>
    ${r.protein ? `<div class="t-row"><span>Protein minimum</span><b>${Math.round(r.protein)} g</b></div>` : ''}
    <button type="button" class="btn primary big" data-act="targetUseAI">Use ${kc(r.kcal)} kcal a day</button></div>`;
}

function readTarget() {
  const f = $('form[data-form="target"]'); if (!f) return null;
  const fd = new FormData(f), p = P();
  const age = parseNum(fd.get('age')), wv = parseNum(fd.get('w'));
  const cm = p.height || fromLen(parseNum(fd.get('h')));
  const sex = p.sex || fd.get('sex') || 'male';
  const kg = fromMass(wv), lbm = latestLBM();
  const method = fd.get('method') === 'katch' && lbm != null ? 'katch' : 'mifflin';
  if (!(age >= 14 && age <= 100) || !(kg >= LIMITS.w[0] && kg <= LIMITS.w[1]) || !(cm >= LIMITS.height[0] && cm <= LIMITS.height[1])) return null;
  const bmr = method === 'katch' ? F.bmrKatch(lbm) : F.bmrMifflin(sex, kg, cm, age);
  const act = +fd.get('act') || 1.2, rate = +fd.get('rate');
  return { age: Math.round(age), sex, cm, kg, method, bmr, act, rate, ...F.target({ bmr, act, rate }) };
}

function drawTarget() {
  const out = $('#tOut'); if (!out) return;
  const r = readTarget();
  if (!r) { out.innerHTML = `<p class="muted sm">Enter your age${latestW() == null ? ' and weight' : ''} to see your target.</p>`; return; }
  const low = r.kcal < r.bmr;
  // Reality check from what you actually ate and what the scale did.
  const trend = D.days.filter((d) => d.trend != null).map((d) => ({ t: d.t, v: d.trend }));
  const obs = F.observed(state.food || {}, trend, 21, C.todayKey());
  out.innerHTML = `<div class="tcalc">
    <div class="t-row"><span>Resting burn (BMR)<small>${r.method === 'katch' ? 'Katch-McArdle' : 'Mifflin-St Jeor'}</small></span><b>${kc(r.bmr)}</b></div>
    <div class="t-row"><span>× ${r.act} activity<small>${F.ACTIVITY.find((a) => a[0] === r.act)?.[1] || ''}</small></span><b>${kc(r.tdee)}</b></div>
    <div class="t-row"><span>Maintenance<small>Eat this to stay the same weight</small></span><b>${kc(r.tdee)}</b></div>
    ${r.rate ? `<div class="t-row"><span>${r.rate < 0 ? 'Deficit' : 'Surplus'}<small>${Math.abs(r.rate)} kg/week × 7,700 kcal ÷ 7</small></span><b>${r.delta > 0 ? '+' : '−'}${kc(Math.abs(r.delta))}</b></div>` : ''}
    <div class="t-res"><span class="eyebrow">Your daily target</span><b>${kc(r.kcal)} <small>kcal</small></b></div>
    ${low ? `<p class="muted sm t-low">This is below your resting burn, which is common with a desk job. If it feels hard to stick to, try a slower rate.</p>` : ''}
    <button type="button" class="btn primary big" data-act="targetUse">Use ${kc(r.kcal)} kcal a day</button>
  </div>
  <div class="reality">
    <span class="eyebrow">Reality check</span>
    ${obs.ok
      ? `<p>Over the last 3 weeks you ate about <b>${kc(obs.intake)} kcal</b> a day and your weight trend moved <b>${obs.perWeek > 0 ? '+' : ''}${nd(toMass(obs.perWeek), 2)} ${mU()}/week</b>. That puts your real maintenance near <b>${kc(obs.tdee)} kcal</b>${Math.abs(obs.tdee - r.tdee) > 150 ? `, ${obs.tdee > r.tdee ? 'higher' : 'lower'} than the formula. Trust your real number, or adjust your activity level.` : ', close to the formula.'}</p>`
      : `<p>Formulas are a starting point: activity level is the biggest guess. Log food on 10 of the next 21 days with your daily weigh-ins, and kaeji will show your <b>real</b> maintenance from what the scale does. <span class="muted">(${obs.logged}/10 days so far)</span></p>`}
    <p class="muted sm">Uses about 7,700 kcal per kg of body weight. Real loss is often a bit slower than this rule predicts as your body adapts, which is why the reality check matters.</p>
  </div>`;
}

/* ---------- add or edit one item by hand ---------- */
function openFoodItem(date, id, meal) {
  ui.sheet = 'foodItem';
  const x = id ? dayFood(date).find((i) => i.id === id) : null;
  const m = x?.meal || meal || F.mealFor();
  const f = (name, label, val, suf, mode = 'decimal') => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="${mode}" value="${val ?? ''}"><span class="suf">${suf}</span></div></label>`;
  openSheet(`<form data-form="food" data-date="${date}" ${x ? `data-id="${x.id}"` : ''} autocomplete="off">
    ${sheetHead(x ? 'Edit food' : 'Add food', C.fmtDate(date, { wd: true, year: true }))}
    <label class="field"><span class="lab">Food</span><input name="name" value="${esc(x?.name || '')}" placeholder="e.g. Greek yoghurt" ${x ? '' : 'autofocus'}></label>
    <div class="grid2">${f('g', 'Portion', x?.g, 'g')}${f('kcal', 'Calories', x?.kcal, 'kcal')}</div>
    <div class="grid3">${f('p', 'Protein', x?.p, 'g')}${f('c', 'Carbs', x?.c, 'g')}${f('f', 'Fat', x?.f, 'g')}</div>
    <div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([v, l]) => `<label class="mp"><input type="radio" name="meal" value="${v}" ${v === m ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
    <div class="row-btns">
      ${x ? `<button type="button" class="btn danger ghost" data-act="foodDel" data-date="${date}" data-id="${x.id}">${I.trash}</button>` : ''}
      <button class="btn primary big grow" type="submit">${x ? 'Save' : 'Add'}</button>
    </div></form>`);
}

/* ============================== sheets ============================== */

function openSheet(html, cls = '') {
  const root = $('#sheets');
  root.innerHTML = `<div class="scrim" data-act="closeSheet"></div><div class="sheet ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  root.classList.add('on');
  document.body.classList.add('noscroll');
}
function closeSheet() {
  const root = $('#sheets');
  root.classList.remove('on'); root.innerHTML = '';
  document.body.classList.remove('noscroll');
  ui.sheet = null;
}
const sheetHead = (title, sub = '') => `<div class="sheet-h"><div><h2>${title}</h2>${sub ? `<p class="muted sm">${sub}</p>` : ''}</div><button class="icon-btn" data-act="closeSheet" aria-label="Close">${I.x}</button></div>`;

/* ---------- log a day ---------- */
function openLog(date, forceMeas) {
  ui.sheet = 'log';
  ui.logDate = date || C.todayKey();
  const p = P(), d = ui.logDate, e = state.entries[d] || {};
  const lastW = D.days.filter((x) => x.w != null && x.date !== d).at(-1);
  const lastM = D.days.filter((x) => x.meas && x.date !== d).at(-1);
  const due = p.measureFreq === 'daily' || C.dow(d) === p.measureDay;
  const openMeas = !wo() && (forceMeas || due || e.neck != null || e.waist != null);
  const f = (name, label, val, ph, unit, extra = '') => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="decimal" value="${val != null ? n1(val) : ''}" placeholder="${ph != null ? n1(ph) : ''}" ${extra}><span class="suf">${unit}</span></div></label>`;
  openSheet(`<form data-form="log" autocomplete="off">
    ${sheetHead(state.entries[d] ? 'Edit entry' : 'Log', `${C.fmtDate(d, { wd: true, year: true })}${d === C.todayKey() ? ' · today' : ''}`)}
    <div class="date-row">
      <button type="button" class="icon-btn" data-act="logShift" data-n="-1" aria-label="Previous day">${I.chevL}</button>
      <input type="date" name="date" value="${d}" max="${C.todayKey()}" data-act-change="logDate">
      <button type="button" class="icon-btn" data-act="logShift" data-n="1" aria-label="Next day" ${d >= C.todayKey() ? 'disabled' : ''}>${I.chev}</button>
    </div>
    <label class="field hero-field"><span class="lab">${I.scale} Weight</span>
      <div class="inp xl"><input name="w" inputmode="decimal" value="${rawW(e.w)}" placeholder="${lastW ? rawW(lastW.w) : imp() ? '180.0' : '80.0'}" ${!openMeas ? 'autofocus' : ''}><span class="suf">${mU()}</span></div>
      ${lastW ? `<span class="hint">Last: ${rawW(lastW.w)} ${mU()} on ${C.fmtDate(lastW.date, { wd: true })}</span>` : ''}</label>
    ${wo() ? '' : `<details class="meas" ${openMeas ? 'open' : ''}>
      <summary>${I.tape}<span><b>Tape measurements</b><small class="muted">${due ? 'Due today' : 'Optional'} · neck, waist${p.sex === 'female' ? ', hip' : ''}</small></span></summary>
      <div class="grid2">
        ${f('neck', 'Neck', toLen(e.neck), toLen(lastM?.neck), lU())}
        ${f('waist', p.sex === 'female' ? 'Waist (narrowest)' : 'Waist (at navel)', toLen(e.waist), toLen(lastM?.waist), lU())}
        ${p.sex === 'female' ? f('hip', 'Hip (widest)', toLen(e.hip), toLen(lastM?.hip), lU()) : ''}
        ${f('height', 'Height', toLen(e.height ?? p.height), null, lU())}
      </div>
      <button type="button" class="link" data-act="guide">${I.info} How to measure</button>
    </details>`}
    <div class="preview" id="preview"></div>
    <label class="field"><span class="lab">Note</span><input name="note" value="${esc(e.note || '')}" placeholder="Optional, e.g. late dinner, travel"></label>
    <div class="row-btns">
      ${state.entries[d] ? `<button type="button" class="btn danger ghost" data-act="delEntry">${I.trash}</button>` : ''}
      <button class="btn primary big grow" type="submit">Save</button>
    </div></form>`);
  updatePreview();
}

function readLogForm(form) {
  const fd = new FormData(form);
  const get = (k) => parseNum(fd.get(k));
  const out = { w: get('w'), neck: form.neck ? get('neck') : undefined, waist: form.waist ? get('waist') : undefined, hip: form.hip ? get('hip') : undefined, height: form.height ? get('height') : undefined, note: (fd.get('note') || '').trim() };
  const errs = [];
  const chk = (k, v, from) => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    if (Number.isNaN(v)) { errs.push(`${M[k]?.label || 'Height'} isn’t a number`); return undefined; }
    const m = from(v);
    const [lo, hi] = LIMITS[k];
    if (m < lo || m > hi) { errs.push(`${M[k]?.label || 'Height'} looks off (${n1(v)})`); return undefined; }
    return Math.round(m * 1000) / 1000;
  };
  const r = { w: chk('w', out.w, fromMass), neck: chk('neck', out.neck, fromLen), waist: chk('waist', out.waist, fromLen), hip: chk('hip', out.hip, fromLen), height: chk('height', out.height, fromLen), note: out.note || null };
  if (r.height != null && P().height && Math.abs(r.height - P().height) < 0.05) r.height = null; // same as profile: don't store
  return { r, errs };
}

function updatePreview() {
  const form = $('form[data-form="log"]'), box = $('#preview');
  if (!form || !box) return;
  if (wo()) { box.innerHTML = ''; return; }
  const { r } = readLogForm(form);
  const d = ui.logDate, p = P();
  const tmp = { profile: p, entries: { ...state.entries, [d]: { ...(state.entries[d] || {}) } } };
  for (const [k, v] of Object.entries(r)) { if (v === undefined) continue; if (v === null) delete tmp.entries[d][k]; else tmp.entries[d][k] = v; }
  const x = C.derive(tmp).byDate.get(d);
  if (!x?.meas) {
    const need = p.sex === 'female' ? 'neck, waist and hip' : 'neck and waist';
    box.innerHTML = form.neck.value || form.waist.value ? `<p class="muted sm">Enter ${need} to see body fat.</p>` : '';
    return;
  }
  if (x.bf == null) { box.innerHTML = `<p class="warn sm">These measurements don’t give a valid result. Check that waist is larger than neck.</p>`; return; }
  const basis = { week: 'this week’s average', trail7: '7-day average', day: 'today’s weight' }[p.weightBasis];
  box.innerHTML = `<div class="pv-grid">
    <div style="--c:${M.bf.color}"><small>Body fat</small><b>${nd(x.bf)}%</b></div>
    <div style="--c:${M.fm.color}"><small>Fat mass</small><b>${x.fm != null ? nd(toMass(x.fm)) : '—'}</b></div>
    <div style="--c:${M.lbm.color}"><small>Lean mass</small><b>${x.lbm != null ? nd(toMass(x.lbm)) : '—'}</b></div></div>
    <p class="muted sm">${x.basisW != null ? `Using ${basis}: ${nd(toMass(x.basisW))} ${mU()}` : 'Add a weigh-in this week to get fat and lean mass.'}</p>`;
}

/* ---------- a whole week (back-fill) ---------- */
function openWeek(date) {
  ui.sheet = 'week';
  const p = P();
  const ws = C.weekStartOf(date || C.todayKey(), p.weekStart);
  ui.weekDate = ws;
  const today = C.todayKey();
  const days = [...Array(7)].map((_, i) => C.addDays(ws, i));
  const md = days.find((d) => state.entries[d]?.neck != null) || days.find((d) => C.dow(d) === p.measureDay) || days[6];
  const me = state.entries[md] || {};
  const rows = days.map((d) => {
    const e = state.entries[d] || {};
    return `<label class="wrow ${d > today ? 'fut' : ''}"><span><b>${C.DOW[C.dow(d)].slice(0, 3)}</b> <span class="muted">${C.fmtDate(d)}</span></span>
      <span class="inp sm"><input name="w_${d}" inputmode="decimal" value="${rawW(e.w)}" ${d > today ? 'disabled' : ''} placeholder="—"><span class="suf">${mU()}</span></span></label>`;
  }).join('');
  const f = (name, label, val) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" inputmode="decimal" value="${val != null ? n1(val) : ''}"><span class="suf">${lU()}</span></div></label>`;
  openSheet(`<form data-form="week" autocomplete="off">
    ${sheetHead('Week entry', 'Fill in a whole week at once. Blank fields are left as they are.')}
    <div class="date-row">
      <button type="button" class="icon-btn" data-act="weekShift" data-n="-7" aria-label="Previous week">${I.chevL}</button>
      <div class="wk-t"><b>${C.fmtRange(ws, days[6])}</b><input type="date" value="${ws}" max="${today}" data-act-change="weekDate" aria-label="Pick any day in the week"></div>
      <button type="button" class="icon-btn" data-act="weekShift" data-n="7" aria-label="Next week" ${days[6] >= today ? 'disabled' : ''}>${I.chev}</button>
    </div>
    <div class="wrows">${rows}</div>
    ${wo() ? '' : `<div class="meas static"><div class="meas-h">${I.tape}<b>Tape measurements</b>
      <select name="md">${days.filter((d) => d <= today).map((d) => `<option value="${d}" ${d === md ? 'selected' : ''}>${C.fmtDate(d, { wd: true })}</option>`).join('')}</select></div>
      <div class="grid2">${f('neck', 'Neck', toLen(me.neck))}${f('waist', 'Waist', toLen(me.waist))}${p.sex === 'female' ? f('hip', 'Hip', toLen(me.hip)) : ''}</div></div>`}
    <button class="btn primary big" type="submit">Save week</button></form>`);
}

/* ---------- import ---------- */
function openImport() {
  ui.sheet = 'import'; ui.importPreview = null;
  openSheet(`${sheetHead('Import data', 'From a spreadsheet (CSV) or a Kaeji backup')}
    <div class="form">
      <label class="btn file">${I.upload} Choose a file<input type="file" accept=".csv,.txt,.json,text/csv,application/json" data-act-change="importFile" hidden></label>
      <label class="field"><span class="lab">…or paste rows</span><textarea id="impText" rows="7" placeholder="date,weight,neck,waist,hip,height
2025-11-30,82.4,39.5,88.0,,178"></textarea></label>
      <label class="field"><span class="lab">Units in the data</span><select id="impUnits"><option value="metric">kg and cm</option><option value="imperial">lb and in</option></select></label>
      <p class="muted sm">Needs a header row with a <b>date</b> column and any of: <b>weight</b>, <b>neck</b>, <b>waist</b>, <b>hip</b>, <b>height</b>, <b>note</b>. Dates like 2025-11-30, 30/11/2025 or 30 Nov 2025 all work. Existing days are updated, never deleted.</p>
      <button class="btn" data-act="importPreview">Check data</button>
      <div id="impOut"></div></div>`);
}

function parseCSV(text) {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (!lines.length) return { rows: [], errors: ['Nothing to import'] };
  const delim = [',', '\t', ';'].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const split = (l) => {
    const out = []; let cur = '', q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === delim && !q) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out.map((s) => s.trim());
  };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const find = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const col = { date: find('date', 'day'), w: find('weight', 'wt', 'kg', 'lb'), neck: find('neck'), waist: find('waist', 'abdom', 'belly'), hip: find('hip'), height: find('height'), note: find('note', 'comment') };
  if (col.date < 0) return { rows: [], errors: ['No “date” column in the header row'] };
  const rows = [], errors = [];
  lines.slice(1).forEach((l, i) => {
    const c = split(l);
    const date = C.parseDate(c[col.date]);
    if (!date) { if (c.some((x) => x)) errors.push(`Line ${i + 2}: can’t read date “${c[col.date] || ''}”`); return; }
    const r = { date };
    for (const k of ['w', 'neck', 'waist', 'hip', 'height']) {
      if (col[k] < 0) continue;
      const v = parseNum((c[col[k]] || '').replace(/[^\d.,-]/g, ''));
      if (v != null && !Number.isNaN(v) && v > 0) r[k] = v;
    }
    if (col.note >= 0 && c[col.note]) r.note = c[col.note];
    if (Object.keys(r).length > 1) rows.push(r);
  });
  return { rows, errors };
}

function importPreview(text) {
  const out = $('#impOut');
  text = text.trim();
  if (text.startsWith('{')) {
    try {
      const j = JSON.parse(text);
      if (!j.entries) throw new Error();
      ui.importPreview = { json: j };
      out.innerHTML = `<div class="ok-box">Kaeji backup with <b>${Object.keys(j.entries).length}</b> days. Restoring replaces everything on this device.</div><button class="btn primary big" data-act="importGo">Restore backup</button>`;
    } catch { out.innerHTML = `<p class="warn sm">That isn’t a valid Kaeji backup.</p>`; }
    return;
  }
  const units = $('#impUnits').value;
  const { rows, errors } = parseCSV(text);
  const conv1 = (k, v) => (units === 'imperial' ? (k === 'w' ? v / KG_LB : v * CM_IN) : v);
  const clean = rows.map((r) => { const o = { date: r.date }; for (const k of ['w', 'neck', 'waist', 'hip', 'height']) if (r[k] != null) { const m = conv1(k, r[k]); if (m >= LIMITS[k][0] && m <= LIMITS[k][1]) o[k] = Math.round(m * 1000) / 1000; else errors.push(`${C.fmtDate(r.date, { year: true })}: ${k} ${r[k]} is out of range, skipped`); } if (r.note) o.note = r.note; return o; });
  ui.importPreview = { rows: clean };
  const dates = clean.map((r) => r.date).sort();
  const nW = clean.filter((r) => r.w != null).length, nM = clean.filter((r) => r.waist != null).length;
  out.innerHTML = clean.length
    ? `<div class="ok-box"><b>${clean.length}</b> days from ${C.fmtDate(dates[0], { year: true })} to ${C.fmtDate(dates.at(-1), { year: true })} · ${nW} weigh-ins · ${nM} with tape measures</div>
       ${errors.length ? `<details class="errs"><summary>${errors.length} line${errors.length > 1 ? 's' : ''} skipped</summary>${errors.slice(0, 30).map((e) => `<div>${esc(e)}</div>`).join('')}</details>` : ''}
       <button class="btn primary big" data-act="importGo">Import ${clean.length} days</button>`
    : `<p class="warn sm">${esc(errors[0] || 'No rows found')}</p>`;
}

/* ---------- guide ---------- */
// Body figure for the method page: neck, waist and (dashed) hip bands cut out of a solid silhouette.
function navyFigure(withLabels = true) {
  const fem = P().sex === 'female';
  // Athletic figure, double-biceps flex, about 8 heads tall: V-taper torso, arms up.
  const arm = (m) => { const X = (x) => (m ? 140 - x : x); return `
    <path d="M${X(32)} 70 L${X(3)} 78 L${X(7)} 40" class="nf-l"/>
    <ellipse cx="${X(16)}" cy="68" rx="12.5" ry="9.5" transform="rotate(${m ? 18 : -18} ${X(16)} 68)" class="nf-b"/>
    <circle cx="${X(8)}" cy="36" r="8" class="nf-b"/>`; };
  return `<svg class="nf" viewBox="-12 0 ${withLabels ? 252 : 164} 262" aria-hidden="true">
    <circle cx="70" cy="27" r="16" class="nf-b"/>
    <path d="M62 40h16l3 16H59z" class="nf-b"/>
    <path d="M30 63C40 56 55 54 70 54S100 56 110 63C116 68 116 76 113 83L106 102C103 112 100 122 99 132L98 140H42L41 132C40 122 37 112 34 102L27 83C24 76 24 68 30 63Z" class="nf-b"/>
    <circle cx="32" cy="70" r="11" class="nf-b"/><circle cx="108" cy="70" r="11" class="nf-b"/>
    ${arm(false)}${arm(true)}
    <path d="M42 138H98L103 158L99 178H41L37 158Z" class="nf-b"/>
    <path d="M41 176H68L67 212L64 256H50L45 212ZM72 176H99L95 212L90 256H76L73 212Z" class="nf-b"/>
    <line x1="57" x2="83" y1="49" y2="49" class="nf-cut"/>
    <line x1="38" x2="102" y1="128" y2="128" class="nf-cut"/>
    <line x1="34" x2="106" y1="158" y2="158" class="nf-cut nf-dash ${fem ? 'on' : ''}"/>
    ${withLabels ? `<text x="166" y="55" class="nf-t">Neck</text><text x="166" y="134" class="nf-t">Waist</text><text x="166" y="164" class="nf-t ${fem ? '' : 'nf-dim'}">Hip</text><text x="166" y="180" class="nf-s ${fem ? '' : 'nf-dim'}">women</text>` : ''}
  </svg>`;
}

function openGuide() {
  const p = P(), fem = p.sex === 'female';
  const cost = [
    ['DEXA scan', 'Clinic visit, paid for each scan', '$$$'],
    ['Bod Pod or underwater weighing', 'Lab visit, paid for each test', '$$$'],
    ['Smart scale', 'Buy a device; readings move with how hydrated you are', '$$'],
    ['Skinfold calipers', 'Cheap tool, but needs a practised hand', '$'],
  ];
  const steps = [
    ['Height', 'Once, standing straight without shoes. Kaeji remembers it.'],
    ['Neck', 'Just below the Adam’s apple, tape sloping slightly down towards the front.'],
    ['Waist', fem ? 'At the narrowest point, usually just above the navel. Relaxed, at the end of a normal breath out.' : 'Level with the navel. Relaxed, at the end of a normal breath out. Don’t suck in.'],
    ...(fem ? [['Hip', 'Around the widest part of the buttocks, feet together.']] : []),
  ];
  const cta = !p.sex || !p.height ? `<button class="btn primary big" data-act="closeSheet">Got it</button>` : wo()
    ? `<button class="btn primary big" data-act="enableBF">${I.tape} Turn on body-fat tracking</button>`
    : `<button class="btn primary big" data-act="log" data-meas="1">${I.tape} Log measurements</button>`;
  openSheet(`<div class="learn">
    <div class="ln-hero">
      <button class="icon-btn ln-x" data-act="closeSheet" aria-label="Close">${I.x}</button>
      <div class="ln-hero-g">
        <div>
          <span class="eyebrow">Free body-fat estimate</span>
          <h2>The US Navy method</h2>
          <p>Measure neck and waist${fem ? ' and hip' : ' (plus hip for women)'} with a tape.</p>
          <p>Kaeji works out body fat %, fat mass and lean mass.</p>
          <p>Free and done at home, with no special device.</p>
        </div>
        ${navyFigure()}
      </div>
      <p class="ln-note">It’s an estimate, so track the trend rather than one reading.</p>
    </div>

    <section class="ln-sec">
      <span class="eyebrow">01 · Why a tape</span>
      <h3>The cheapest way to estimate body fat</h3>
      <p>Most methods need a clinic, a lab or a gadget. This one needs a tape measure, which costs a few dollars if you don’t already own one. Kaeji does the maths.</p>
      <div class="ln-cmp">
        ${cost.map(([n, d, c]) => `<div class="ln-row"><span><b>${n}</b><small>${d}</small></span><em>${c}</em></div>`).join('')}
        <div class="ln-row ln-win"><span><b>US Navy tape method</b><small>A tape measure and kaeji</small></span><em>Free</em></div>
      </div>
      <p class="muted sm">Lab scans are more precise for a single reading. The tape wins on cost and convenience, and measured the same way each week it shows clearly whether you’re losing fat.</p>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">02 · What to measure</span>
      <h3>${fem ? 'Four' : 'Three'} numbers, two minutes</h3>
      <ol class="ln-steps">${steps.map(([n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join('')}</ol>
      <p class="muted sm">${fem ? 'Women measure the hip as well because the formula for women uses waist + hip − neck.' : 'Women also measure the hip, because their formula uses waist + hip − neck.'}</p>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">03 · Get consistent readings</span>
      <h3>Same tape, same time, same spot</h3>
      <ul class="ln-tips">
        <li>Measure in the morning, after the bathroom and before eating, on the same day each week${p.measureFreq === 'weekly' ? ` (yours is ${C.DOW[p.measureDay]})` : ''}.</li>
        <li>Tape snug on bare skin, level, without pressing in.</li>
        <li>Measure 2–3 times and use the average.</li>
        <li>Weigh in every morning too: Kaeji uses your weekly average weight for fat and lean mass.</li>
      </ul>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">04 · How accurate it is</span>
      <h3>Good for trends, rough for a single number</h3>
      <p>For one person, tape methods are typically within about <b>±3–4 percentage points</b> of lab methods. The error tends to stay the same week to week, so the <b>direction</b> of your line is more reliable than any one reading.</p>
      <p class="muted sm">It can read less accurately for very muscular or very lean people, and for people who carry fat in an unusual pattern.</p>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">05 · The maths</span>
      <h3>Where it comes from</h3>
      <p>Developed by Hodgdon and Beckett at the US Naval Health Research Center in the 1980s, and used by the US military for body-composition standards. Kaeji uses the metric form${p.formula === 'imperial' ? ' by default (you’ve chosen the imperial form in Settings)' : ''}:</p>
      <code>${fem ? 'BF% = 495 / (1.29579 − 0.35004·log₁₀(waist + hip − neck) + 0.22100·log₁₀(height)) − 450' : 'BF% = 495 / (1.0324 − 0.19077·log₁₀(waist − neck) + 0.15456·log₁₀(height)) − 450'}</code>
      <p>Fat mass = weight × BF% · Lean mass = weight − fat mass.</p>
      <p class="muted sm">FFMI = lean mass ÷ height² (m). The “normalised” figure adjusts it to a 1.8 m height so people of different heights can compare.</p>
    </section>
    <div class="ln-cta">${cta}</div>
  </div>`, 'full');
}

// Small teaser card that opens the method page.
const methodCard = () => `<button class="ln-card" data-act="guide">
  <span class="ln-card-f">${navyFigure(false)}</span>
  <span class="ln-card-t"><span class="eyebrow">${wo() ? 'Body fat, for free' : 'How kaeji measures body fat'}</span><b>The US Navy method</b><small>${wo() ? 'Add a tape measure to see fat and lean mass' : 'Why a tape is the cheapest way, and how to measure'}</small></span>${I.chev}</button>`;

function openScale() {
  const p = P(), cur = measured().at(-1);
  const sex = p.sex === 'female' ? 'female' : 'male';
  const cats = C.CATEGORIES[sex], max = sex === 'female' ? 45 : 40, min = cats[0][1];
  const bf = cur?.bf;
  const idx = bf == null ? -1 : cats.findIndex(([n]) => n === C.categoryOf(p.sex, bf));
  const pos = bf == null ? null : Math.max(0, Math.min(1, (bf - min) / (max - min))) * 100;
  const rows = cats.map(([n, lo], i) => {
    const hi = cats[i + 1]?.[1];
    return `<div class="sc-row ${i === idx ? 'on' : ''}"><span>${n}${i === cats.length - 1 ? '<small> (ACE: “Obese”)</small>' : ''}</span><b>${hi ? `${lo}–${hi - 1}%` : `${lo}%+`}</b>${i === idx ? '<em>You</em>' : '<em></em>'}</div>`;
  }).join('');
  let near = '';
  if (idx >= 0) {
    const lo = cats[idx][1], up = cats[idx + 1]?.[1];
    const parts = [];
    if (idx > 0) parts.push(`<b>${nd(bf - lo)}</b> pts to <b>${cats[idx - 1][0]}</b> (under ${lo}%)`);
    if (up) parts.push(`<b>${nd(up - bf)}</b> pts above you is <b>${cats[idx + 1][0]}</b> (${up}%)`);
    near = `<p class="sc-near">You’re at <b>${nd(bf)}%</b>, in <b>${cats[idx][0]}</b>. ${parts.join(' · ')}.</p>`;
  }
  openSheet(`${sheetHead('Body-fat categories', `American Council on Exercise (ACE) · ${sex === 'female' ? 'women' : 'men'}`)}
    ${near}
    ${pos != null ? `<div class="sc-gauge">${cats.map(([n, lo], i) => `<div class="gseg ${i === idx ? 'on' : ''}" style="flex:${(cats[i + 1]?.[1] ?? max) - lo}"></div>`).join('')}<i class="gmark" style="left:${pos}%"></i></div>` : ''}
    <div class="sc-table">${rows}</div>
    <div class="guide"><p class="muted sm">These are general ranges, the same at every age. The tape method is typically within about ±3–4 points for one person, so near a boundary you could be in either band. Your trend over weeks matters more than the label.</p></div>`);
}

function openGoal() {
  openSheet(`<form data-form="goal">${sheetHead('Body-fat goal')}
    <label class="field"><span class="lab">Target body fat</span><div class="inp xl"><input name="g" inputmode="decimal" value="${P().goalBF ?? ''}" placeholder="${P().sex === 'female' ? '22' : '15'}" autofocus><span class="suf">%</span></div>
    <span class="hint">Your goal weight is worked out from your current lean mass.</span></label>
    <div class="row-btns">${P().goalBF ? '<button type="button" class="btn ghost" data-act="clearGoal">Remove goal</button>' : ''}<button class="btn primary big grow" type="submit">Save goal</button></div></form>`);
}

function openGoalW() {
  const g = P().goalW;
  openSheet(`<form data-form="goalW">${sheetHead('Goal weight')}
    <label class="field"><span class="lab">Target weight</span><div class="inp xl"><input name="g" inputmode="decimal" value="${g ? rawW(g) : ''}" placeholder="${imp() ? '170' : '75'}" autofocus><span class="suf">${mU()}</span></div>
    <span class="hint">Progress and the estimated date use your weekly average weight.</span></label>
    <div class="row-btns">${g ? '<button type="button" class="btn ghost" data-act="clearGoalW">Remove goal</button>' : ''}<button class="btn primary big grow" type="submit">Save goal</button></div></form>`);
}

/* ============================== export ============================== */

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function csvText() {
  const r3 = (v) => (v == null ? '' : +v.toFixed(2));
  const lines = ['date,weight_kg,neck_cm,waist_cm,hip_cm,height_cm,body_fat_pct,fat_mass_kg,lean_mass_kg,note'];
  for (const d of D.days) lines.push([d.date, r3(d.w), r3(d.neck), r3(d.waist), r3(d.hip), state.entries[d.date].height ?? '', r3(d.bf), r3(d.fm), r3(d.lbm), d.note ? `"${d.note.replace(/"/g, "'")}"` : ''].join(','));
  return lines.join('\n');
}

/* ============================== events ============================== */

const actions = {
  tab: (b) => { ui.tab = b.dataset.tab; render(); window.scrollTo(0, 0); },
  log: (b) => openLog(b.dataset.date, !!b.dataset.meas),
  foodAI: () => openFoodAI(),
  target: () => openTarget(),
  foodInfo: () => openFoodInfo(),
  foodGo: (b) => { ui.foodDate = b.dataset.date > C.todayKey() ? C.todayKey() : b.dataset.date; render(); },
  fMac: (b) => { const on = new Set(state.ui.fMac || []), k = b.dataset.k; on.has(k) ? on.delete(k) : on.add(k); state.ui.fMac = [...on]; save(); render(); },
  targetMode: (b) => { keepTargetForm(); openTarget(b.dataset.v); },
  aiPickT: (b) => { P().ai = b.dataset.v; save(); keepTargetForm(); openTarget('ai'); },
  targetAsk: () => {
    keepTargetForm(); state.ui.tPendingAt = Date.now(); save();
    const ai = F.AIS.find((a) => a.id === P().ai) || F.AIS[0];
    navigator.clipboard?.writeText(targetPromptText()).then(
      () => toast(`Prompt copied. Paste it in ${ai.name} and send.`),
      () => { const d = $('#tPrompt'); if (d) d.open = true; toast('Couldn’t copy automatically. Copy the prompt below.'); });
  },
  targetPaste: async () => {
    try { const t = await navigator.clipboard.readText(); $('#tReply').value = t; readTargetReply(t); }
    catch { toast('Paste into the box with a long-press instead'); $('#tReply')?.focus(); }
  },
  targetUseAI: () => {
    const r = ui.aiTarget; if (!r) return;
    const p = P(); p.kcalGoal = Math.round(r.kcal); if (r.protein) p.pGoal = Math.round(r.protein); state.ui.tPendingAt = null;
    closeSheet(); commit(`Daily target set to ${kc(p.kcalGoal)} kcal`);
  },
  targetManual: () => {
    const fd = new FormData($('form[data-form="target"]'));
    const k = parseNum(fd.get('kcal')), pr = parseNum(fd.get('prot'));
    if (!(k >= 800 && k <= 6000)) { toast('Enter a daily target between 800 and 6,000 kcal'); return; }
    const p = P(); p.kcalGoal = Math.round(k); if (pr > 0 && pr < 500) p.pGoal = Math.round(pr);
    closeSheet(); commit(`Daily target set to ${kc(p.kcalGoal)} kcal`);
  },
  targetClear: () => { P().kcalGoal = null; closeSheet(); commit('Target removed'); },
  targetUse: () => {
    const r = readTarget(); if (!r) return;
    const p = P();
    Object.assign(p, { age: r.age, act: r.act, rate: r.rate, bmrMethod: r.method, kcalGoal: r.kcal });
    if (!p.sex) p.sex = r.sex;
    if (!p.height) p.height = r.cm;
    closeSheet(); commit(`Daily target set to ${kc(r.kcal)} kcal`);
  },
  foodAdd: (b) => openFoodItem(b.dataset.date || foodDay(), null, b.dataset.meal),
  foodEdit: (b) => openFoodItem(b.dataset.date, b.dataset.id),
  foodShift: (b) => { const n = C.addDays(foodDay(), +b.dataset.n); if (n <= C.todayKey()) { ui.foodDate = n; render(); } },
  foodToday: () => { ui.foodDate = null; render(); },
  aiPick: (b) => { P().ai = b.dataset.v; save(); openFoodAI(); },
  // A real link (so iOS hands it to the AI app) that also copies the instructions on the way out.
  aiGo: () => {
    const ai = F.AIS.find((a) => a.id === P().ai) || F.AIS[0];
    state.ui.aiPendingAt = Date.now(); save();
    navigator.clipboard?.writeText(F.PROMPT).then(
      () => toast(`Copied. In ${ai.name}: paste, add your photo, send.`),
      () => { const d = $('#aiPrompt'); if (d) d.open = true; toast('Couldn’t copy automatically. Copy the instructions below.'); });
  },
  aiPaste: async () => {
    try { const t = await navigator.clipboard.readText(); $('#aiReply').value = t; readReply(t); }
    catch { toast('Paste into the box with a long-press instead'); $('#aiReply')?.focus(); }
  },
  draftDel: (b) => { syncDraft(); ui.draft.splice(+b.dataset.i, 1); drawDraft(); },
  draftMeal: (b) => { ui.draftMeal = b.dataset.v; syncDraft(); drawDraft(); },
  draftSave: () => {
    syncDraft();
    const items = ui.draft.filter((x) => x.name && x.kcal != null);
    if (!items.length) { toast('Nothing to save'); return; }
    addFood(foodDay(), items.map((x) => ({ ...x, meal: ui.draftMeal, src: 'ai' })));
    state.ui.aiPendingAt = null; ui.draft = null; closeSheet(); ui.tab = 'food';
    commit(`Logged ${items.length} item${items.length > 1 ? 's' : ''} · ${Math.round(F.totals(items).kcal)} kcal`);
  },
  foodDel: (b) => { deleteFood(b.dataset.date, b.dataset.id); closeSheet(); commit('Removed'); },
  mealDel: (b) => {
    const { date, meal } = b.dataset, label = F.MEALS.find((m) => m[0] === meal)[1].toLowerCase();
    const its = dayFood(date).filter((x) => x.meal === meal);
    if (!its.length || !confirm(`Delete all of ${label} (${its.length} item${its.length > 1 ? 's' : ''}, ${kc(F.totals(its).kcal)} kcal)?`)) return;
    its.forEach((x) => deleteFood(date, x.id)); commit(`${label[0].toUpperCase() + label.slice(1)} deleted`);
  },
  week: (b) => openWeek(b.dataset.date),
  closeSheet: () => closeSheet(),
  refresh: () => checkUpdate(true),
  theme: (b) => { state.ui.theme = b.dataset.v || (theme() === 'dark' ? 'light' : 'dark'); save(); applyTheme(); render(); },
  applyUpdate: () => location.reload(),
  logShift: (b) => { const n = C.addDays(ui.logDate, +b.dataset.n); if (n <= C.todayKey()) openLog(n); },
  weekShift: (b) => openWeek(C.addDays(ui.weekDate, +b.dataset.n)),
  delEntry: () => { if (confirm(`Delete everything logged on ${C.fmtDate(ui.logDate, { year: true })}?`)) { deleteEntry(ui.logDate); closeSheet(); commit('Entry deleted'); } },
  view: (b) => { state.ui.view = b.dataset.v; save(); render(); },
  rangeNow: () => { state.ui.to = 'now'; save(); render(); },
  rangeStart: () => { state.ui.from = dataSpan()[0]; save(); render(); },
  range: (b) => {
    const u = state.ui, v = b.dataset.v;
    if (v === 'custom' && !(u.from && u.to)) {
      // start from whatever was on screen, so switching to Custom doesn't jump
      const [lo, hi] = dataSpan();
      const rs = rangeStart(u.range);
      u.from = rs ? [rs, lo].sort()[1] : lo;
      u.to = 'now';
    }
    u.range = v; save(); render();
  },
  mode: (b) => { state.ui.mode = b.dataset.v; save(); render(); },
  table: () => { state.ui.table = !state.ui.table; save(); render(); },
  metric: (b) => { const k = b.dataset.k, m = state.ui.metrics; state.ui.metrics = m.includes(k) ? m.filter((x) => x !== k) : ORDER.filter((x) => x === k || m.includes(x)); save(); render(); },
  preset: (b) => { state.ui.metrics = PRESETS[+b.dataset.i][1].filter((k) => metricKeys().includes(k)); save(); render(); },
  trendOf: (b) => { const k = b.dataset.k; state.ui.metrics = wo() ? ['w'] : k === 'w' ? ['w', 'fm', 'lbm'] : k === 'waist' ? ['waist', 'neck', 'hip'].filter((x) => metricKeys().includes(x)) : ['bf', 'fm', 'lbm']; state.ui.mode = 'values'; save(); ui.tab = 'trends'; render(); window.scrollTo(0, 0); },
  hist: (b) => { const s = b.dataset.s; const sec = b.closest('.hweek'); const open = sec.classList.toggle('open'); if (open) { ui.histOpen.add(s); ui.histOpen.delete('_closed' + s); } else { ui.histOpen.delete(s); ui.histOpen.add('_closed' + s); } },
  goal: () => openGoal(),
  goalW: () => openGoalW(),
  bfScale: () => openScale(),
  clearGoalW: () => { P().goalW = null; closeSheet(); commit('Goal removed'); },
  clearGoal: () => { P().goalBF = null; closeSheet(); commit('Goal removed'); },
  guide: () => openGuide(),
  enableBF: () => {
    const p = P(); p.trackMode = 'full'; state.ui.metrics = ['bf', 'fm', 'lbm']; state.ui.mode = 'values';
    closeSheet(); commit(p.sex && p.height ? 'Body fat tracking on' : 'Add your sex and height to calculate body fat');
  },
  import: () => openImport(),
  importPreview: () => importPreview($('#impText').value),
  importGo: () => {
    const pv = ui.importPreview; if (!pv) return;
    if (pv.json) {
      if (!confirm('Replace all data on this device with this backup?')) return;
      replaceAll(pv.json); closeSheet(); recompute(); render(); toast('Backup restored'); return;
    }
    for (const r of pv.rows) { const { date, ...rest } = r; setEntry(date, rest); }
    closeSheet(); commit(`Imported ${pv.rows.length} days`);
  },
  exportCSV: () => download(`kaeji-${C.todayKey()}.csv`, csvText(), 'text/csv'),
  exportJSON: () => download(`kaeji-backup-${C.todayKey()}.json`, JSON.stringify({ app: 'kaeji', v: 1, exported: new Date().toISOString(), profile: state.profile, entries: state.entries, food: state.food, ui: state.ui }, null, 1), 'application/json'),
  erase: () => { if (confirm('Erase all Kaeji data on this device? This can’t be undone.') && confirm('Really erase everything?')) { eraseAll(); recompute(); ui.tab = 'home'; render(); toast('All data erased'); } },
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.tagName === 'INPUT') return;
  const fn = actions[b.dataset.act];
  if (fn) { if (b.tagName !== 'A') e.preventDefault(); fn(b); }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.closest('form[data-form="target"]')) { drawTarget(); drawTargetPrompt(); return; }
  const a = t.dataset.actChange;
  if (a === 'logDate' && t.value) openLog(t.value > C.todayKey() ? C.todayKey() : t.value);
  if (a === 'weekDate' && t.value) openWeek(t.value);
  if ((a === 'rangeFrom' || a === 'rangeTo') && t.value) {
    const u = state.ui;
    const today = C.todayKey();
    if (a === 'rangeFrom') u.from = t.value; else u.to = t.value >= today ? 'now' : t.value;
    const to = u.to === 'now' ? today : u.to;
    if (u.from > to) { if (u.to === 'now') u.from = to; else [u.from, u.to] = [u.to, u.from]; }
    save(); render();
  }
  if (a === 'importFile' && t.files[0]) { t.files[0].text().then((txt) => { $('#impText').value = txt; importPreview(txt); }); }
  if (t.dataset.set) {
    const k = t.dataset.set, p = P();
    let v = t.value;
    if (k === 'height') { const n = parseNum(v); const cm = fromLen(n); if (!(cm >= LIMITS.height[0] && cm <= LIMITS.height[1])) { toast('That height looks off'); render(); return; } v = Math.round(cm * 10) / 10; }
    else if (k === 'goalBF') { const n = parseNum(v); v = n && n > 2 && n < 60 ? n : null; }
    else if (k === 'goalW') { const kg = fromMass(parseNum(v)); v = kg >= LIMITS.w[0] && kg <= LIMITS.w[1] ? Math.round(kg * 1000) / 1000 : null; }
    else if (k === 'trackMode') {
      state.ui.metrics = v === 'weight' ? ['w'] : ['bf', 'fm', 'lbm']; state.ui.mode = 'values';
      p[k] = v;
      commit(v === 'weight' ? 'Weight only' : p.sex && p.height ? 'Body fat tracking on' : 'Add your sex and height to calculate body fat');
      return;
    }
    else if (['weekStart', 'measureDay', 'decimals'].includes(k)) v = +v;
    else if (['kcalGoal', 'pGoal', 'cGoal', 'fGoal'].includes(k)) { const n = parseNum(v); v = n > 0 && n < 20000 ? Math.round(n) : null; }
    else if (k === 'name') v = v.trim().slice(0, 40);
    p[k] = v;
    commit('Saved');
  }
});

document.addEventListener('input', (e) => {
  if (e.target.closest('form[data-form="log"]')) updatePreview();
  if (e.target.id === 'aiReply') readReply(e.target.value);
  if (e.target.id === 'tReply') readTargetReply(e.target.value);
  else if (e.target.closest('form[data-form="target"]')) { drawTarget(); drawTargetPrompt(); }
  if (e.target.closest('.fd-rows')) syncDraft();
});

document.addEventListener('submit', (e) => {
  const f = e.target;
  e.preventDefault();
  const kind = f.dataset.form;
  if (kind === 'onboard') {
    const fd = new FormData(f);
    const p = P();
    const mode = fd.get('trackMode') === 'weight' ? 'weight' : 'full';
    p.units = fd.get('units');
    if (mode === 'full') {
      const h = fromLen(parseNum(fd.get('height')));
      if (!(h >= LIMITS.height[0] && h <= LIMITS.height[1])) { toast(`Enter your height in ${lU()}`); return; }
      p.sex = fd.get('sex'); p.height = Math.round(h * 10) / 10;
      p.measureFreq = fd.get('measureFreq'); p.measureDay = +fd.get('measureDay');
    }
    p.trackMode = mode;
    p.weighFreq = fd.get('weighFreq'); p.weekStart = +fd.get('weekStart');
    state.ui.metrics = mode === 'weight' ? ['w'] : ['bf', 'fm', 'lbm'];
    commit('You’re all set');
  }
  if (kind === 'log') {
    const { r, errs } = readLogForm(f);
    if (errs.length) { toast(errs[0]); return; }
    const d = ui.logDate;
    const had = !!state.entries[d];
    setEntry(d, r);
    closeSheet();
    commit(state.entries[d] ? (had ? 'Updated' : 'Logged') : 'Entry cleared');
  }
  if (kind === 'week') {
    const fd = new FormData(f);
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = C.addDays(ui.weekDate, i);
      const v = parseNum(fd.get(`w_${d}`));
      if (v == null) continue;
      const kg = fromMass(v);
      if (Number.isNaN(v) || kg < LIMITS.w[0] || kg > LIMITS.w[1]) { toast(`Weight on ${C.fmtDate(d, { wd: true })} looks off`); return; }
      setEntry(d, { w: Math.round(kg * 1000) / 1000 }); n++;
    }
    const md = fd.get('md');
    const meas = {};
    for (const k of ['neck', 'waist', 'hip']) {
      if (!f[k]) continue;
      const v = parseNum(fd.get(k));
      if (v == null) continue;
      const cm = fromLen(v);
      if (Number.isNaN(v) || cm < LIMITS[k][0] || cm > LIMITS[k][1]) { toast(`${M[k].label} looks off`); return; }
      meas[k] = Math.round(cm * 1000) / 1000;
    }
    if (Object.keys(meas).length && md) {
      // move measurements to the chosen day if they were on another day this week
      for (let i = 0; i < 7; i++) { const d = C.addDays(ui.weekDate, i); if (d !== md && state.entries[d]?.neck != null) setEntry(d, { neck: null, waist: null, hip: null }); }
      setEntry(md, meas);
    }
    closeSheet();
    commit(`Week saved${n ? ` · ${n} weigh-ins` : ''}`);
  }
  if (kind === 'goalW') {
    const kg = fromMass(parseNum(new FormData(f).get('g')));
    if (!(kg >= LIMITS.w[0] && kg <= LIMITS.w[1])) { toast('Enter a realistic goal weight'); return; }
    P().goalW = Math.round(kg * 1000) / 1000; closeSheet(); commit('Goal saved');
  }
  if (kind === 'food') {
    const fd = new FormData(f);
    const n = (k) => { const v = parseNum(fd.get(k)); return v == null || Number.isNaN(v) || v < 0 ? null : Math.round(v * 10) / 10; };
    const it = { name: String(fd.get('name') || '').trim().slice(0, 60), g: n('g'), kcal: n('kcal'), p: n('p') ?? 0, c: n('c') ?? 0, f: n('f') ?? 0, meal: fd.get('meal') };
    if (!it.name) { toast('Give it a name'); return; }
    if (it.kcal == null) { toast('Add the calories'); return; }
    if (f.dataset.id) updateFood(f.dataset.date, f.dataset.id, it); else addFood(f.dataset.date, [{ ...it, src: 'manual' }]);
    closeSheet(); commit(f.dataset.id ? 'Updated' : 'Logged');
    return;
  }
  if (kind === 'goal') {
    const v = parseNum(new FormData(f).get('g'));
    if (!(v > 2 && v < 60)) { toast('Enter a goal between 3 and 59%'); return; }
    P().goalBF = v; closeSheet(); commit('Goal saved');
  }
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.sheet !== undefined && $('#sheets').classList.contains('on')) closeSheet(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { recompute(); if (!$('#sheets').classList.contains('on')) render(); checkUpdate(false); } });

// Units toggle in onboarding updates the height suffix live.
document.addEventListener('change', (e) => {
  if (e.target.name === 'trackMode' && e.target.closest('form[data-form="onboard"]')) {
    e.target.closest('form').classList.toggle('wo', e.target.value === 'weight');
  }
  if (e.target.name === 'units' && e.target.closest('form[data-form="onboard"]')) {
    P().units = e.target.value;
    document.querySelectorAll('[data-unit="len"]').forEach((s) => { s.textContent = lU(); });
  }
});

render();
// Came back from the AI app (or iOS restarted kaeji meanwhile)? Pick up at the paste step.
const resumeAI = () => {
  const at = state.ui.aiPendingAt;
  if (at && Date.now() - at < 45 * 60e3 && !$('#sheets').classList.contains('on')) { ui.tab = 'food'; render(); openFoodAI(); return; }
  const tt = state.ui.tPendingAt;
  if (tt && Date.now() - tt < 45 * 60e3 && !$('#sheets').classList.contains('on')) { ui.tab = 'food'; render(); openTarget('ai'); }
};
resumeAI();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(resumeAI, 50); });

// Launch splash: CSS runs the animation; this only lets a tap skip it and removes it afterwards.
const splash = $('#splash');
if (splash) {
  const done = () => splash.classList.add('gone');
  splash.addEventListener('animationend', (e) => { if (e.target === splash) done(); });
  splash.addEventListener('pointerdown', done);
  setTimeout(done, 2600);
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('/sw.js');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (manualUpdate || !$('#sheets').classList.contains('on')) location.reload();
    else { updateReady = true; render(); }
  });
}
