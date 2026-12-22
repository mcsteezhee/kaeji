// The blob, drawn in code. One body, many moods.
const K = '#0a0a0a', V = '#d4ff3a', W = '#ffffff';
const line = (d, w, c = K) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const both = (f) => [38, 62].map(f).join('');

const EYES = {
  idle: both((x) => `<circle cx="${x}" cy="54" r="5.5" fill="${K}"/><path d="M${x - 7.5} 46.5h15v6h-15z" fill="${V}"/>${line(`M${x - 6.5} 52.6h13`, 3.2)}`),
  open: both((x) => `<circle cx="${x}" cy="53" r="5.5" fill="${K}"/><circle cx="${x + 1.8}" cy="51" r="1.7" fill="${W}"/>`),
  arcs: both((x) => line(`M${x - 5.5} 56q5.5-9.5 11 0`, 4)),
  shut: both((x) => line(`M${x - 5.5} 55h11`, 4)),
  wink: `${line('M32.5 56q5.5-9.5 11 0', 4)}<circle cx="62" cy="54" r="5.5" fill="${K}"/><path d="M54.5 46.5h15v6h-15z" fill="${V}"/>${line('M55.5 52.6h13', 3.2)}`,
  dizzy: both((x) => line(`M${x - 4.5} 49.5l9 9M${x + 4.5} 49.5l-9 9`, 3.6)),
  shades: `<path d="M26 48h48v3c0 7-4 11-10 11s-9-4-10-9h-8c-1 5-4 9-10 9s-10-4-10-11z" fill="${K}"/>${line('M20 47 28 50M80 47 72 50', 3.6)}${line('M32 52l4 5M58 52l4 5', 2.2, V)}`,
};
const MOUTH = {
  smirk: line('M45 70q5 2.5 10-2', 3.4),
  grin: `<path d="M42 67h16a8 8.5 0 0 1-16 0z" fill="${K}"/>`,
  o: `<circle cx="50" cy="71" r="3" fill="${K}"/>`,
  wavy: line('M42 71q4-4 8 0t8 0', 3.2),
  chew: `<g class="pb-chew"><ellipse cx="50" cy="70" rx="5.5" ry="3.2" fill="${K}"/></g>`,
};
const ARMS = {
  down: 'M21 62 12 73M79 62 88 73', up: 'M22 56 10 39M78 56 90 39', hip: 'M21 60 10 66 20 74M79 60 90 66 80 74', wave: 'M21 62 12 73M78 56 91 40', bar: 'M23 50 20 22M77 50 80 22',
};
// mood: [eyes, mouth, arms, extra]
const HAT = `<path d="M38 26 51 0l12 26c-8 4-17 4-25 0z" fill="${W}" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>${line('M45 15l10 6', 3.4)}<circle cx="51" cy="1" r="4" fill="${V}" stroke="${K}" stroke-width="3"/>`;
const BAR = `${line('M4 19H96', 5, 'var(--pet-line)')}<rect x="2" y="7" width="9" height="24" rx="3" fill="${V}" stroke="${K}" stroke-width="4"/><rect x="89" y="7" width="9" height="24" rx="3" fill="${V}" stroke="${K}" stroke-width="4"/>`;
const ZZ = '<g class="pb-z" fill="var(--pet-line)" font-family="monospace" font-weight="800"><text x="80" y="24" font-size="17">z</text><text x="92" y="10" font-size="12">z</text></g>';
const MOODS = {
  idle: ['idle', 'smirk', 'down'], look: ['open', 'smirk', 'down'], happy: ['arcs', 'grin', 'up'], wave: ['arcs', 'grin', 'wave'], sleep: ['shut', 'o', 'down', ZZ],
  chew: ['arcs', 'chew', 'down'], wink: ['wink', 'smirk', 'hip'], cool: ['shades', 'smirk', 'hip'], dizzy: ['dizzy', 'wavy', 'down'], wow: ['open', 'o', 'up'],
  lift: ['shut', 'grin', 'bar', BAR], party: ['arcs', 'grin', 'up', HAT], climb: ['open', 'smirk', 'up'],
};

export function blob(mood = 'idle') {
  const [eyes, mouth, arms, extra = ''] = MOODS[mood] || MOODS.idle;
  return `<svg viewBox="0 0 100 98" class="pb pb-${mood}" aria-hidden="true"><g class="pb-legs">${line('M38 86v8M62 86v8', 7, 'var(--pet-line)')}</g><g class="pb-all">
    <g class="pb-arms">${line(ARMS[arms], 6.5, 'var(--pet-line)')}</g>
    <path d="M50 24c22 0 33 15 33 35 0 19-10 29-33 29S17 78 17 59c0-20 11-35 33-35z" fill="${V}" stroke="${K}" stroke-width="5"/>
    <g class="pb-face"><g class="pb-eyes">${EYES[eyes]}</g>${MOUTH[mouth]}</g>${extra}</g></svg>`;
}
