// Renders the current screen, its header and the floating buttons at the bottom.
import { I, NAV } from '../components/icons.js';
import * as C from '../lib/calc.js';
import { PAGES } from '../lib/pager.js';
import { needsSetup } from './metrics.js';
import { plusOpen } from './plus-menu.js';
import { $, esc, rt, ui } from './state.js';
import { topBar } from './top-bar.js';
import { fadeNames, foodHTML } from '../features/food/food.js';
import { mountWeek } from '../features/food/week.js';
import { onboardingHTML } from '../features/onboarding/onboarding.js';
import { mountPet, petCard } from '../features/pet/pet.js';
import { settingsHTML } from '../features/settings/settings.js';
import { heatFlames } from '../features/streak/streak.js';
import { homeHTML } from '../features/today/today.js';
import { heroHTML, mountHero } from '../features/today/top.js';
import { historyHTML } from '../features/trends/history.js';
import { mountCard } from '../features/training/card.js';
import { atRoot } from '../features/training/pages.js';
import { mountTraining, trainingHTML } from '../features/training/training.js';
import { mountTrends, trendsHTML, whenHTML } from '../features/trends/trends.js';
import { clock, elapsed } from '../lib/training.js';
import { state } from '../lib/store.js';
import { eName } from './units.js';

/* ============================== render ============================== */

const view = (tab, html) => `<main class="view view-${tab}">${html}</main>`;
const BODY = { trends: () => view('trends', trendsHTML()), history: () => view('history', historyHTML()), settings: () => view('settings', settingsHTML() + petCard()) };
// The pages side by side, in the order of PAGES. They share the row with their names at the top.
const SIDE = { home: () => view('home', homeHTML()), food: () => view('food', `<h1 class="sr-only">${eName()}</h1>${foodHTML()}`), training: trainingHTML };
const gear = () => `<button class="icon-btn" data-act="tab" data-tab="settings" aria-label="Settings">${I.settings}</button>`;
// The names of the pages are the header: the date on the left (Calories has its own below), the gear on the right. It stays at
// the top while scrolling. topOf: what colour it is. Black only over the block on Today, else it follows the page.
export const topOf = (tab, hero, stone) => (tab === 'home' && hero ? 'ink' : stone ? 'stone' : 'page');
const rowHTML = (body, hero) => `<header class="pgt" data-on="${ui.tab}" data-top="${topOf(ui.tab, hero, body.includes('class="tr-hero"'))}">
      <span class="hdate">${C.fmtDate(C.todayKey(), { wd: true }).replace(/^\w+, /, '<i>$&</i>')}</span>
      <nav aria-label="Pages">${PAGES.map(([t, l]) => `<button data-act="page" data-tab="${t}" ${ui.tab === t ? 'aria-current="page"' : ''}>${t === 'food' ? eName() : l}</button>`).join('')}</nav>${gear()}</header>`;
// One of them as it looks when it is opened, to slide in beside the open one (pager.js).
export function pageHTML(tab) {
  const was = [ui.tab, ui.tr, ui.wkBack];
  ui.tab = tab; ui.tr = null; ui.wkBack = 0;
  try { return SIDE[tab](); } finally { [ui.tab, ui.tr, ui.wkBack] = was; }
}

// The open page with its header and the bar at the bottom.
export function screenHTML() {
  const body = (BODY[ui.tab] || SIDE[ui.tab])();
  if (ui.tab === 'training' && !atRoot()) return updateBar() + body; // the pages further in have their own header
  const side = !!SIDE[ui.tab], titles = { trends: 'Trends', history: 'History', settings: 'Settings' };
  // Settings has no tab of its own, so it gets a way back to Home.
  const top = () => (ui.tab === 'settings'
    ? `<header class="top"><button class="icon-btn top-back" data-act="tab" data-tab="home" aria-label="Back to Home">${I.back}</button><h1>${titles[ui.tab]}</h1></header>`
    : `<header class="top"><h1>${titles[ui.tab]}</h1>${ui.tab === 'trends' ? whenHTML() : ''}${gear()}</header>`);
  const hero = ui.tab === 'home' ? heroHTML() : '';
  return `
    ${updateBar()}
    ${side ? `${rowHTML(body, hero)}<div class="band">${hero}</div><div class="pgs">${body}</div>` : `${top()}${body}`}
    ${navHTML()}`;
}

export function render() {
  if (rt.disposeChart) { rt.disposeChart(); rt.disposeChart = null; }
  const app = $('#app');
  heatFlames();
  if (needsSetup()) { app.innerHTML = onboardingHTML(); topBar(); return; }
  app.innerHTML = screenHTML();
  topBar();
  if (ui.tab === 'training' && !atRoot()) { mountTraining(); mountPet(); return; }
  if (ui.tab === 'trends') mountTrends();
  if (ui.tab === 'food') mountWeek();
  if (ui.tab === 'home') { mountCard(); mountHero(); }
  if (ui.tab === 'training') mountTraining();
  mountPet();
  fadeNames(); document.fonts?.ready.then(fadeNames); // widths settle once the fonts load
}

const updateBar = () => (rt.updateReady ? `<button class="update-bar" data-act="applyUpdate">${I.refresh} New version ready · tap to refresh</button>` : '');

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
