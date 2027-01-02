// Inline stroke icons (24×24, 2px stroke).
const ic = (d, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const I = {
  home: ic('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>'),
  chart: ic('<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>'),
  list: ic('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>'),
  settings: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  search: ic('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  scan: ic('<path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16"/><g fill="currentColor" stroke="none"><rect x="7" y="7.5" width="1.7" height="9" rx=".6"/><rect x="10.2" y="7.5" width="3.3" height="9" rx=".6"/><rect x="15.2" y="7.5" width="1.7" height="9" rx=".6"/></g>'),
  torch: ic('<path d="M8 3h8v4l-2 3v11h-4V10L8 7zM8 7h8"/>'),
  minus: ic('<path d="M5 12h14"/>'),
  sort: ic('<path d="M7 20V5M3.5 8.5 7 5l3.5 3.5M17 4v15M13.5 15.5 17 19l3.5-3.5"/>'),
  grip: ic('<path d="M5 8h14M5 12h14M5 16h14"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  swap: ic('<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 12 4 4-4 4"/><path d="M21 16H7"/>'),
  refresh: ic('<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>'),
  x: ic('<path d="M18 6 6 18M6 6l12 12"/>'),
  trash: ic('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  chev: ic('<path d="m9 18 6-6-6-6"/>'),
  chevL: ic('<path d="m15 18-6-6 6-6"/>'),
  chevD: ic('<path d="m6 9 6 6 6-6"/>'),
  chevU: ic('<path d="m6 15 6-6 6 6"/>'),
  chevU: ic('<path d="m6 15 6-6 6 6"/>'),
  pen: ic('<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>'),
  pause: ic('<path d="M5 4h4.5v16H5zM14.5 4H19v16h-4.5z" fill="currentColor" stroke="none"/>'),
  play: ic('<path d="M6 3.5v17l14-8.5z" fill="currentColor" stroke="none"/>'),
  del: ic('<path d="M8 5h13v14H8l-6-7z"/><path d="m11.5 9 6 6M17.5 9l-6 6"/>'),
  check: ic('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  out: ic('<path d="M7 17 17 7M8.5 7H17v8.5"/>'),
  back: ic('<path d="M20 12H4"/><path d="m11 5-7 7 7 7"/>'),
  kettlebell: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.2 10.2 6.6 5.4C6 3.4 7.2 2 9 2h6c1.8 0 3 1.4 2.4 3.4l-1.6 4.8" stroke-width="2.6"/><path d="M12 8.2a7.6 7.6 0 0 1 4.9 13.4c-.4.3-.8.4-1.3.4H8.4c-.5 0-.9-.1-1.3-.4A7.6 7.6 0 0 1 12 8.2z" fill="currentColor" stroke="none"/></svg>',
  // Filled shapes, not lines: Android's web view smudges the whole sheet when the triangle is drawn as a line.
  cable: '<svg class="ic" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path fill-rule="evenodd" d="M12 0a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/><path fill-rule="evenodd" d="M12 11.47 18.96 19.5H5.04zM12 14.53 7.69 19.5h8.62z"/><rect x="11" y="7.5" width="2" height="5.5"/><rect x="4.2" y="18.7" width="15.6" height="3.6" rx="1.8"/></svg>',
  dumbbell: '<svg class="ic" viewBox="0 0 60 24" aria-hidden="true"><g fill="currentColor" stroke="none"><rect x="3" y="2" width="9" height="20" rx="2.5"/><rect x="13" y="5" width="6" height="14" rx="2"/><rect x="19" y="10" width="22" height="4"/><rect x="41" y="5" width="6" height="14" rx="2"/><rect x="48" y="2" width="9" height="20" rx="2.5"/></g></svg>',
  gym: ic('<path d="M9 12h6"/><path d="M6.5 6.5v11M17.5 6.5v11" stroke-width="3"/><path d="M3 9.5v5M21 9.5v5"/>'),
  drop: ic('<path d="M12 3c3.5 4.2 6 7.4 6 10.8a6 6 0 0 1-12 0C6 10.4 8.5 7.2 12 3z"/>'),
  info: ic('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>'),
  target: ic('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  scale: ic('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8.5 9.5a5 5 0 0 1 7 0"/><path d="m12 11 1.5-2"/>'),
  tape: ic('<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 7v4M10 7v3M14 7v4M18 7v3"/>'),
  calendar: ic('<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  download: ic('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>'),
  upload: ic('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/>'),
  food: ic('<path d="M4.2 2.8v5M7.5 2.8v5M10.8 2.8v5" stroke-width="1.7"/><path d="M3.35 7.2h8.3v.9a4.15 4.15 0 0 1-8.3 0z" fill="currentColor" stroke="none"/><path d="M7.5 11v9.8" stroke-width="2.4"/><ellipse cx="17" cy="7.2" rx="3.7" ry="5.2" fill="currentColor" stroke="none"/><path d="M17 11v9.8" stroke-width="2.4"/>'),
  dots: ic('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.2" stroke-linecap="round"/>'),
  copy: ic('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  flame: ic('<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8a7 7 0 0 0 7 7z"/>'),
  bolt: ic('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  user: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: ic('<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>'),
  mail: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  alert: ic('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>'),
  bulb: ic('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  camera: ic('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
  edit: ic('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
};

// Nav icons: ink line art in the tape-measure language (square ends, ruler ticks), with one
// part (.hl) that fills when the tab is active. Drawn on a 28-unit grid.
const nv = (d) => `<svg class="ic nv" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const NAV = {
  // Home: a house whose door fills
  home: nv('<path d="M3.5 13.5 14 4l10.5 9.5"/><path d="M6.5 11.5v13h15v-13"/><rect class="hl" x="11" y="16.5" width="6" height="8"/>'),
  // Trends: a line over a ruler; the area under it fills
  trends: nv('<path class="hl" d="M4 17.5 9 12l4 3 8-9v14H4z" stroke="none"/><path d="M4 17.5 9 12l4 3 8-9"/><path d="M3 23.5h22"/><path d="M7 23.5v-2.5M12 23.5v-2.5M17 23.5v-2.5M22 23.5v-2.5" stroke-width="1.5" stroke-linecap="butt"/>'),
  // Food, on the welcome screen: a calculator whose display fills
  food: nv('<rect x="5.5" y="2.5" width="17" height="23" rx="3.5"/><rect class="hl" x="9" y="6" width="10" height="4.5" rx="1"/><rect x="9.2" y="14.2" width="2.6" height="2.6" rx=".5" fill="currentColor" stroke="none"/><rect x="12.7" y="14.2" width="2.6" height="2.6" rx=".5" fill="currentColor" stroke="none"/><rect x="16.2" y="14.2" width="2.6" height="2.6" rx=".5" fill="currentColor" stroke="none"/><rect x="9.2" y="18.2" width="2.6" height="2.6" rx=".5" fill="currentColor" stroke="none"/><rect x="12.7" y="18.2" width="2.6" height="2.6" rx=".5" fill="currentColor" stroke="none"/><rect x="16.2" y="18.2" width="2.6" height="2.6" rx=".5" fill="currentColor" stroke="none"/><path d="M9.2 22.5h9.6" stroke-width="2.4"/>'),
};
