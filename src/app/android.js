// Android app only: the Back button and the colours of the system bars. Does nothing on the web or iOS.
// Capacitor puts its plugins on window.Capacitor, so nothing is imported.
import { needsSetup, theme } from './metrics.js';
import { plusOpen } from './plus-menu.js';
import { render } from './render.js';
import { $, ui } from './state.js';
import { topBar } from './top-bar.js';
import { goBack as trainingBack } from '../features/training/pages.js';

// Back closes what is open, then goes to Home (from History, to Trends; in Training, one page back), then leaves the app.
export function goBack(leave) {
  if (plusOpen() || $('#sheets').classList.contains('on')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return; }
  if (ui.tab === 'training') { trainingBack(); return; }
  if (ui.tab !== 'home' && !needsSetup()) { ui.tab = ui.tab === 'history' ? 'trends' : 'home'; render(); window.scrollTo(0, 0); return; }
  leave();
}

export function initAndroid(cap = window.Capacitor) {
  if (cap?.getPlatform?.() !== 'android') return;
  const { App, SystemBars } = cap.Plugins;
  App?.addListener('backButton', () => goBack(() => App.minimizeApp()));
  // Some Android web views count a finger tap on + as a key press (detail 0), which closed its menu as soon as it opened.
  document.addEventListener('click', (e) => { if (e.detail === 0 && e.pointerType === 'touch' && e.target.closest('.nav-fab')) e.stopPropagation(); }, true);
  // Its web view can draw pieces of the header again beside a body figure with half-lit muscles. Kept to itself, a figure does no harm.
  document.head.insertAdjacentHTML('beforeend', '<style>.figs, .fig { isolation: isolate; }</style>');
  // Once its keyboard is up, Android scrolls a number to the middle, which hid the food's name behind the search box.
  document.addEventListener('focusin', (e) => {
    const row = e.target.matches('input') && e.target.closest('.lf-row'); if (!row) return;
    const show = () => {
      const under = row.contains(document.activeElement) && ($('.lf-find') || $('.lf-body')).getBoundingClientRect()[$('.lf-find') ? 'bottom' : 'top'] - row.getBoundingClientRect().top;
      if (under > 0) $('.lf-body').scrollTop -= under;
    };
    for (const ms of [300, 700]) setTimeout(show, ms);
  });
  // Its time picker leaves the cursor in the box when it closes, and the Calories page waits for that to put the foods in order.
  document.addEventListener('change', (e) => { if (e.target.matches('input[type="time"]')) setTimeout(() => e.target.blur()); });

  // The clock at the top is top-bar.js's, once the safe areas are known. The bar at the bottom follows the
  // theme, except in older web views, where kaeji stops above it and the window behind is black.
  const bars = () => {
    topBar();
    const edge = parseFloat(getComputedStyle(document.body, '::after').height) > 0;
    SystemBars?.setStyle({ bar: 'NavigationBar', style: edge && theme() === 'light' ? 'LIGHT' : 'DARK' });
  };
  bars();
  window.addEventListener('resize', bars);
  setTimeout(bars, 1000); // the safe areas arrive shortly after the first frame
  new MutationObserver(bars).observe(document.documentElement, { attributeFilter: ['data-theme'] });
}
