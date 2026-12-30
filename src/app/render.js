// Renders the current screen, the header band and the floating buttons at the bottom.
import { I, NAV } from '../components/icons.js';
import * as C from '../lib/calc.js';
import { PAGES } from '../lib/pager.js';
import { needsSetup, theme } from './metrics.js';
import { plusOpen } from './plus-menu.js';
import { $, esc, rt, ui } from './state.js';
import { fadeNames, foodHTML } from '../features/food/food.js';
import { mountWeek } from '../features/food/week.js';
import { onboardingHTML } from '../features/onboarding/onboarding.js';
import { mountPet, petCard } from '../features/pet/pet.js';
import { settingsHTML } from '../features/settings/settings.js';
import { heatFlames } from '../features/streak/streak.js';
import { bandHero, homeHTML } from '../features/today/today.js';
import { historyHTML } from '../features/trends/history.js';
import { mountCard } from '../features/training/card.js';
import { atRoot } from '../features/training/pages.js';
import { mountTraining, trainingHTML } from '../features/training/training.js';
import { mountTrends, trendsHTML } from '../features/trends/trends.js';
import { clock, elapsed } from '../lib/training.js';
import { state } from '../lib/store.js';

/* ============================== render ============================== */

const view = (tab, html) => `<main class="view view-${tab}">${html}</main>`;
const BODY = { trends: () => view('trends', trendsHTML()), history: () => view('history', historyHTML()), settings: () => view('settings', settingsHTML() + petCard()) };
// The pages side by side, in the order of PAGES. They share the header, and a row with their names under it.
const SIDE = { home: () => view('home', homeHTML()), food: () => view('food', `<h1 class="sr-only">Food</h1>${foodHTML()}`), training: trainingHTML };
const rowHTML = (body) => `<nav class="pgt ${body.includes('class="tr-hero"') ? 'on-hero' : ''}" aria-label="Pages">${PAGES.map(([t, l]) => `<button data-act="page" data-tab="${t}" ${ui.tab === t ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
// One of them as it looks when it is opened, to slide in beside the open one (pager.js).
export function pageHTML(tab) {
  const was = [ui.tab, ui.tr, ui.wkBack];
  ui.tab = tab; ui.tr = null; ui.wkBack = 0;
  try { return SIDE[tab](); } finally { [ui.tab, ui.tr, ui.wkBack] = was; }
}

export function render() {
  if (rt.disposeChart) { rt.disposeChart(); rt.disposeChart = null; }
  const app = $('#app');
  heatFlames();
  if (needsSetup()) { app.innerHTML = onboardingHTML(); return; }
  const body = (BODY[ui.tab] || SIDE[ui.tab])();
  if (ui.tab === 'training' && !atRoot()) { app.innerHTML = updateBar() + body; mountTraining(); mountPet(); return; } // the pages further in have their own header
  const side = !!SIDE[ui.tab], titles = { trends: 'Trends', history: 'History', settings: 'Settings' };
  // Settings has no tab of its own, so it gets a way back to Home instead of the wordmark.
  const inner = ui.tab === 'settings';
  const brand = inner
    ? `<button class="icon-btn top-back" data-act="tab" data-tab="home" aria-label="Back to Home">${I.back}</button><h1>${titles[ui.tab]}</h1>`
    : `${wordmark()}${titles[ui.tab] ? `<span class="crumb">${titles[ui.tab]}</span>` : `<span class="hdate">${C.fmtDate(C.todayKey(), { wd: true })}</span>`}`;
  app.innerHTML = `
    ${updateBar()}
    <div class="band ${side ? 'band-side' : ''} ${ui.tab === 'home' ? 'band-home' : ''}">
      <header class="top">
        <div class="brand ${inner ? 'inner' : ''}">${brand}</div>
        <div class="top-r">
          <button class="icon-btn" data-act="theme" aria-label="${theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}">${theme() === 'dark' ? I.sun : I.moon}</button>
          <button class="icon-btn" data-act="tab" data-tab="settings" aria-label="Settings" ${ui.tab === 'settings' ? 'aria-current="page"' : ''}>${I.settings}</button>
        </div>
      </header>
      ${ui.tab === 'home' ? bandHero() : ''}
    </div>
    ${side ? `${rowHTML(body)}<div class="pgs">${body}</div>` : body}
    ${navHTML()}`;
  if (ui.tab === 'trends') mountTrends();
  if (ui.tab === 'food') mountWeek();
  if (ui.tab === 'home') mountCard();
  if (ui.tab === 'training') mountTraining();
  mountPet();
  fadeNames(); document.fonts?.ready.then(fadeNames); // widths settle once the fonts load
}

const updateBar = () => (rt.updateReady ? `<button class="update-bar" data-act="applyUpdate">${I.refresh} New version ready · tap to refresh</button>` : '');

// The app-icon mark, used on the onboarding screen.
export const logo = (inv) => `<svg class="logo ${inv ? 'inv' : ''}" viewBox="0 0 96 96" aria-hidden="true"><rect width="96" height="96" rx="26" fill="${inv ? '#0a0a0a' : '#d4ff3a'}"/><path d="M21 17V71M21 52 41 36M30 48 43 71M76 35V65a14 14 0 0 1-14 14H57" stroke="${inv ? '#d4ff3a' : '#0a0a0a'}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="64" cy="47" r="12" stroke="${inv ? '#d4ff3a' : '#0a0a0a'}" stroke-width="7" fill="none"/></svg>`;
export const wordmark = (cls = '') => `<span class="wm ${cls}">kaeji<sup class="tm">kg</sup></span>`;

export function navHTML() {
  // Pages without a tab light the one they belong to: History is under Trends, Food and Training open from Home. Settings lights none.
  const tab = { history: 'trends', food: 'home', training: 'home' }[ui.tab] || ui.tab;
  const b = (t, ic, label) => `<button class="nav-b ${tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}" aria-current="${ui.tab === t ? 'page' : tab === t}">${ic}<span>${label}</span></button>`;
  // The + opens a small menu (tap, or press and slide; see plus-menu.js), listed from the bottom up: the most used is nearest the thumb.
  const opt = (act, ic, label, sub) => `<button class="pm-o" ${act ? `data-pm="${act}"` : 'disabled'} role="menuitem"><span class="pm-ic">${ic}</span><span class="pm-t"><b>${label}</b><small>${sub}</small></span></button>`;
  const L = state.live, train = L ? `${esc(L.name)}, <span data-clock>${clock(elapsed(L, Date.now()))}</span>` : 'Log a workout';
  return `<nav class="nav ${plusOpen() ? 'pm-on' : ''}"><div class="pm-scrim"></div>
    <div class="nav-g">${b('home', NAV.home, 'Home')}${b('trends', NAV.trends, 'Trends')}</div>
    <div class="pm" role="menu" aria-label="Log">${opt('foodLog', I.food, 'Food', 'Add what you ate')}${opt('log', I.scale, 'Weight', 'Add today’s weigh-in')}${opt('training', I.gym, 'Training', train)}${opt('', I.drop, 'Period', 'Coming soon')}</div>
    <button class="nav-fab" aria-label="Log food, weight or training" aria-haspopup="menu" aria-expanded="${plusOpen()}">${I.plus}</button></nav>`;
}
