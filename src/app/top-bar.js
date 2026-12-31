// The colour at the very top of the screen: behind the phone's clock and battery, and those themselves.
// It follows the row of names (render.js): black on Today, where the body fat is, else the page's own colour.
import { theme } from './metrics.js';
import { $ } from './state.js';

const COLOURS = { ink: '--band', stone: '--stone', page: '--bg' };

export function topBar() {
  const splash = $('#splash'), hidden = splash && !splash.classList.contains('gone'); // the opening screen is black
  const native = window.Capacitor?.isNativePlatform?.();
  // Saved to the Home Screen as a website, iOS always writes the clock in white, so there it stays black.
  const at = hidden || (navigator.standalone && !native) ? 'ink' : $('.pgt')?.dataset.top || 'page';
  document.body.dataset.top = at;
  $('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue(COLOURS[at]).trim());
  if (!native) return;
  // Older Android web views stop below the clock, and the window behind it is black.
  const behind = parseFloat(getComputedStyle(document.body, '::after').height) > 0;
  window.Capacitor.Plugins.SystemBars?.setStyle({ bar: 'StatusBar', style: at !== 'ink' && behind && theme() === 'light' ? 'LIGHT' : 'DARK' });
}
