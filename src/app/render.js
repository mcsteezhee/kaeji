// Renders the current screen, the header band and the bottom nav.
import { I, NAV } from '../components/icons.js';
import * as C from '../lib/calc.js';
import { theme, wo } from './metrics.js';
import { $, P, rt, ui } from './state.js';
import { fadeNames, foodHTML } from '../features/food/food.js';
import { mountWeek } from '../features/food/week.js';
import { onboardingHTML } from '../features/onboarding/onboarding.js';
import { settingsHTML } from '../features/settings/settings.js';
import { bandHero, homeHTML } from '../features/today/today.js';
import { historyHTML } from '../features/trends/history.js';
import { mountTrends, trendsHTML } from '../features/trends/trends.js';

/* ============================== render ============================== */

export function render() {
  if (rt.disposeChart) { rt.disposeChart(); rt.disposeChart = null; }
  const app = $('#app');
  if (!wo() && (!P().sex || !P().height)) { app.innerHTML = onboardingHTML(); return; }
  const body = { home: homeHTML, trends: trendsHTML, history: historyHTML, food: foodHTML, settings: settingsHTML }[ui.tab]();
  const titles = { home: '', trends: 'Trends', history: 'History', food: 'Calorie calculator', settings: 'Settings' };
  app.innerHTML = `
    ${rt.updateReady ? `<button class="update-bar" data-act="applyUpdate">${I.refresh} New version ready · tap to refresh</button>` : ''}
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
  fadeNames(); document.fonts?.ready.then(fadeNames); // widths settle once the fonts load
}

// The app-icon mark, used on the onboarding screen.
export const logo = (inv) => `<svg class="logo ${inv ? 'inv' : ''}" viewBox="0 0 96 96" aria-hidden="true"><rect width="96" height="96" rx="26" fill="${inv ? '#0a0a0a' : '#d4ff3a'}"/><path d="M21 17V71M21 52 41 36M30 48 43 71M76 35V65a14 14 0 0 1-14 14H57" stroke="${inv ? '#d4ff3a' : '#0a0a0a'}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="64" cy="47" r="12" stroke="${inv ? '#d4ff3a' : '#0a0a0a'}" stroke-width="7" fill="none"/></svg>`;
export const wordmark = (cls = '') => `<span class="wm ${cls}">kaeji<sup class="tm">kg</sup></span>`;

export function navHTML() {
  // History lives under Trends now, so Trends stays lit on both.
  const on = (t) => ui.tab === t || (t === 'trends' && ui.tab === 'history');
  const b = (t, ic, label) => `<button class="nav-b ${on(t) ? 'on' : ''}" data-act="tab" data-tab="${t}" aria-label="${label}" aria-current="${on(t) ? 'page' : 'false'}" title="${label}">${ic}</button>`;
  const food = ui.tab === 'food';
  return `<nav class="nav">${b('home', NAV.today, 'Today')}${b('trends', NAV.trends, 'Trends')}
    <button class="nav-fab" data-act="${food ? 'foodLog' : 'log'}" aria-label="${food ? 'Log food' : 'Log weight or measurements'}">${I.plus}</button>
    ${b('food', NAV.food, 'Calorie calculator')}${b('settings', NAV.settings, 'Settings')}</nav>`;
}
