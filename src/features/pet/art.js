// The blob, drawn in code. One body, many moods, and the outfits it earns.
export const K = '#0a0a0a', V = '#bcff00';
const W = '#ffffff';
export const mix = (a, b, t) => a + (b - a) * t;
export const line = (d, w, c = K) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// Its arms, legs and what it holds: lime with a black edge like its body, so they show on the black header and on a white card.
export const lit = (d, w) => line(d, w + 4.5) + line(d, w, V);
const both = (f) => [38, 62].map(f).join('');

const LENS = 'M26 48h48v3c0 7-4 11-10 11s-9-4-10-9h-8c-1 5-4 9-10 9s-10-4-10-11z', SIDES = 'M20 47 28 50M80 47 72 50';
const EYES = {
  idle: both((x) => `<circle cx="${x}" cy="54" r="5.5" fill="${K}"/><path d="M${x - 7.5} 46.5h15v6h-15z" fill="${V}"/>${line(`M${x - 6.5} 52.6h13`, 3.2)}`),
  open: both((x) => `<circle cx="${x}" cy="53" r="5.5" fill="${K}"/><circle cx="${x + 1.8}" cy="51" r="1.7" fill="${W}"/>`),
  arcs: both((x) => line(`M${x - 5.5} 56q5.5-9.5 11 0`, 4)),
  shut: both((x) => line(`M${x - 5.5} 55h11`, 4)),
  wink: `${line('M32.5 56q5.5-9.5 11 0', 4)}<circle cx="62" cy="54" r="5.5" fill="${K}"/><path d="M54.5 46.5h15v6h-15z" fill="${V}"/>${line('M55.5 52.6h13', 3.2)}`,
  dizzy: both((x) => line(`M${x - 4.5} 49.5l9 9M${x + 4.5} 49.5l-9 9`, 3.6)),
  shades: `<path d="${LENS}" fill="${K}"/>${line(SIDES, 3.6)}${line('M32 52l4 5M58 52l4 5', 2.2, V)}`,
};
const MOUTH = {
  smirk: line('M45 70q5 2.5 10-2', 3.4),
  grin: `<path d="M42 67h16a8 8.5 0 0 1-16 0z" fill="${K}"/>`,
  o: `<circle cx="50" cy="71" r="3" fill="${K}"/>`,
  wavy: line('M42 71q4-4 8 0t8 0', 3.2),
  chew: `<g class="pb-munch"><ellipse cx="50" cy="70" rx="5.5" ry="3.2" fill="${K}"/></g>`,
};
const ARMS = {
  down: 'M21 62 12 73M79 62 88 73', up: 'M22 56 10 39M78 56 90 39', hip: 'M21 60 10 66 20 74M79 60 90 66 80 74', wave: 'M21 62 12 73M78 56 91 40', right: 'M79 62 88 73', grip: 'M23 60 14 73M77 60 86 73', bar: 'M23 50 20 22M77 50 80 22',
};
// mood: [eyes, mouth, arms, extra]
const HAT = `<path d="M38 26 51 0l12 26c-8 4-17 4-25 0z" fill="${W}" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>${line('M45 15l10 6', 3.4)}<circle cx="51" cy="1" r="4" fill="${V}" stroke="${K}" stroke-width="3"/>`;
const BAR = `${lit('M4 19H96', 5)}<rect x="2" y="7" width="9" height="24" rx="3" fill="${V}" stroke="${K}" stroke-width="4"/><rect x="89" y="7" width="9" height="24" rx="3" fill="${V}" stroke="${K}" stroke-width="4"/>`;
const ZZ = `<g class="pb-z" fill="${V}" stroke="${K}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke" font-family="monospace" font-weight="800"><text x="80" y="24" font-size="17">z</text><text x="92" y="10" font-size="12">z</text></g>`;
// Flexing: a black arm with a volt one on top, so the bicep swells as one shape.
const flexArm = (flip) => `<g${flip ? ' transform="translate(100 0) scale(-1 1)"' : ''}>${line('M24 65H0L-1 43', 15)}<circle cx="0" cy="40" r="10" fill="${K}"/><ellipse class="pb-bi" cx="12" cy="58" rx="11" ry="11" fill="${K}"/>${line('M24 65H0L-1 43', 7.5, V)}<circle cx="0" cy="40" r="6" fill="${V}"/><ellipse class="pb-bi" cx="12" cy="59" rx="7" ry="7.5" fill="${V}"/>${line('M-3 40h5', 2.4)}</g>`;

/* things it holds */
export const FLAME = 'M20 45C9.5 45 3 38 3 28.5 3 21 7.5 17 10 11.5c2 1.5 3.2 3.5 3.7 6C17 13.5 19 8.5 18.5 2 27 6 30 12 30.5 17.5c1.3-.8 2.2-2 2.7-3.5C35.8 18 37 23 37 28.5 37 38 30.5 45 20 45z';
// In the colours of the streak now, see heatFor() in lib/streak.js.
export const fire = `<path d="${FLAME}" fill="var(--fire)" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path class="core" transform="translate(8.5 18) scale(.57)" d="${FLAME}" fill="var(--core)"/>`;
const WOOD = '#a5642e';
const STICK = `${lit('M20 62-34 46', 3.6)}<rect class="pb-mallow" x="-47" y="36" width="16" height="14" rx="5" fill="${W}" stroke="${K}" stroke-width="3.5" transform="rotate(16 -39 43)"/>`;
const HAMMER = `<g class="pb-swing">${lit('M22 61-16 36', 6.5)}${line('M-2 45-18 34', 5, WOOD)}<rect x="-37" y="22" width="32" height="17" rx="3" fill="#b9bec6" stroke="${K}" stroke-width="4" transform="rotate(-57 -21 30.5)"/></g>`;
// Held low and out behind it: on Today there are only 39px between the card it runs on and the numbers above.
const TORCH = `${lit('M21 60-2 55', 6.5)}${line('M3 65-14 38', 11)}${line('M3 65-14 38', 5, WOOD)}<g transform="translate(-32 4) scale(.8)"><g class="pet-fk">${fire}</g></g>`;

/* outfits */
// The cape, for any moment of it. flare: how far the hem is thrown out, lean: how far it trails the turn, size: 0 to 1 as it grows
// out of the twirl, phase: the ripple along the hem, back: seen from behind.
export function cape(flare = 0, lean = 0, size = 1, phase = 0, back = false) {
  const w = mix(20, 53 + flare * 34, size), y = mix(46, 88 - flare * 20, size), l = 50 - w + lean, r = 50 + w + lean, n = 5;
  const hem = Array.from({ length: n + 1 }, (_, i) => [mix(l, r, i / n), y + Math.sin(phase + i * 1.9) * flare * 5 - Math.abs(i / n - 0.5) * flare * 10]);
  let d = `M${back ? 24 : 27} 38C${mix(24, l, 0.45)} ${mix(38, y, 0.28)} ${mix(24, l, 0.78)} ${mix(38, y, 0.66)} ${hem[0]}`;
  for (let i = 1; i <= n; i++) d += `Q${(hem[i - 1][0] + hem[i][0]) / 2} ${(hem[i - 1][1] + hem[i][1]) / 2 + 9 * size} ${hem[i]}`;
  d += `C${mix(76, r, 0.78)} ${mix(38, y, 0.66)} ${mix(76, r, 0.45)} ${mix(38, y, 0.28)} ${back ? 76 : 73} 38${back ? 'Q50 48 24 38' : ''}z`;
  const folds = size < 0.6 ? '' : (back ? [1, 2, 3, 4] : [0.6, 4.4]).map((i) => { const x = mix(l, r, i / n); return line(`M${mix(50, x, 0.72)} ${mix(42, y, 0.62)}L${mix(50, x, 0.93)} ${y - 5}`, 3, '#c43a08'); }).join('');
  return `<path d="${d}" fill="#ff5a1f" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>${folds}`;
}
const STRAP = 'M17.5 61Q50 97.5 82.5 61';
const TIE = `${line(STRAP, 7.5)}${line(STRAP, 3.4, '#ff5a1f')}<circle cx="50" cy="80.5" r="4.4" fill="#ffd23c" stroke="${K}" stroke-width="3"/>`;
const CROWN = `<path d="M30 29 27 4l12 10L50-2l11 16 12-10-3 25c-13 4-27 4-40 0z" fill="#ffd23c" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/><circle cx="50" cy="19" r="3.6" fill="${W}" stroke="${K}" stroke-width="2.5"/>`;
export const PIECE = { shades: EYES.shades, crown: CROWN };

export const MOODS = {
  flex: ['arcs', 'grin', 'flex'], toast: ['open', 'smirk', 'right', STICK], hammer: ['open', 'smirk', 'right', HAMMER], torch: ['arcs', 'grin', 'right', TORCH],
  grip: ['shut', 'wavy', 'grip'], hoist: ['shut', 'grin', 'bar'], puff: ['open', 'o', 'down'],
  idle: ['idle', 'smirk', 'down'], look: ['open', 'smirk', 'down'], happy: ['arcs', 'grin', 'up'], wave: ['arcs', 'grin', 'wave'], doze: ['shut', 'o', 'down', ZZ],
  chew: ['arcs', 'chew', 'down'], wink: ['wink', 'smirk', 'hip'], cool: ['shades', 'smirk', 'hip'], dizzy: ['dizzy', 'wavy', 'down'], wow: ['open', 'o', 'up'],
  lift: ['shut', 'grin', 'bar', BAR], party: ['arcs', 'grin', 'up', HAT],
};

// The canvas is far bigger than the blob (0 0 100 98) and .pb in the stylesheet makes up for it. Safari cuts off whatever is
// drawn outside the canvas while it moves, such as a cape in the wind.
export const CANVAS = '-70 -71 240 240';
export const BODY = 'M50 24c22 0 33 15 33 35 0 19-10 29-33 29S17 78 17 59c0-20 11-35 33-35z';
export const FACE = (cape) => `${EYES.shades}${MOUTH.smirk}${cape ? TIE : ''}`; // for the twirl

// It takes its sunglasses off its eyes for these: where the hand pushes them up to, and how they sit there. [x, y, turn, size]
const HELD = { wink: [80, 28, -10, 0.92], dizzy: [79, 38, 13, 0.88], doze: [76, 31, 0, 0.86] };
export const takesOff = (mood) => mood in HELD;
export const letsGo = (mood) => mood !== 'wink'; // for a wink it keeps hold of them

// The arm and the sunglasses in its hand. k: 0 = on its face with the arm down, 1 = off its eyes. In between, the hand goes up to
// them and pushes them up on its forehead, the one place with room for them. Then it lets go, unless it is winking.
export function glasses(k, pose = 'wink') {
  const [hx, hy, turn, size] = HELD[pose] || HELD.wink, ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const free = letsGo(pose), end = free ? 0.7 : 1, reach = ease(k / (end * 0.35)), pull = ease((k - end * 0.35) / (end * 0.65)), drop = free ? ease((k - end) / (1 - end)) : 0, out = Math.sin(pull * Math.PI) * 6;
  const x = mix(mix(88, 80, reach), hx, pull) + out, y = mix(mix(73, 47, reach), hy, pull), ax = mix(x, 88, drop), ay = mix(y, 73, drop), arm = `M79 63Q${Math.max(88, ax) + 3} ${mix(68, 60, reach * (1 - drop))} ${ax} ${ay}`;
  const at = pull ? `translate(${x} ${y}) rotate(${turn * pull}) scale(${mix(1, size, pull)}) translate(-80 -47)` : '';
  return `<g class="${k === 1 && pose === 'wink' ? 'pb-dangle' : ''}" style="transform-origin:${x}px ${y}px"><g transform="${at}">${EYES.shades}</g></g>${drop === 1 ? '' : `${line(arm, 10)}${line(arm, 4.5, V)}<circle cx="${ax}" cy="${ay}" r="4.6" fill="${V}" stroke="${K}" stroke-width="2.6"/>`}`;
}

/* asleep in bed. Where there is no room to lie down it dozes standing up, see MOODS.doze */
const PILLOW = `<path d="M-6 70c-3-8 5-11 12-8q14 5 28 0c8-3 14 1 12 9q-3 9 0 15c2 7-4 10-11 8q-15-4-30 0c-7 2-13-2-11-9q3-7 0-15z" fill="${W}" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>`;
const NAP = line('M32.5 53q5.5 6.5 11 0M56.5 53q5.5 6.5 11 0', 4); // eyelids
// Pulled up from its feet to its chin. up: 0 to 1. Once it has a cape, that is its blanket.
function blanket(up, own) {
  const x = (a) => mix(103, a, up), y = (a) => mix(94, a, Math.min(1, up * 1.35)), edge = `M${x(69)} ${y(41)}C${x(73)} ${y(62)} ${x(56)} ${y(78)} ${x(35)} ${y(91)}`;
  return `<path d="${edge}Q${x(34)} 95 ${x(38)} 95H101Q105 95 104 90C103 ${y(66)} ${x(94)} ${y(42)} ${x(69)} ${y(41)}z" fill="${own ? '#ff5a1f' : '#6f8cff'}" stroke="${K}" stroke-width="4.5" stroke-linejoin="round"/>
    ${up > 0.6 ? line('M88 66Q89 76 82 84', 3, own ? '#c43a08' : '#4a63d6') : ''}${line(edge, 11.5 * Math.min(1, up * 2))}${line(edge, 6 * Math.min(1, up * 2), own ? '#ffd23c' : W)}`;
}

// Lying down with its head on a pillow, under a blanket. k: 0 = still standing, 1 = tucked in. It lies down first and then
// pulls the blanket up. The sunglasses are already up on its forehead by then.
export function bed(k, wear = {}) {
  const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, lie = ease(k / 0.5), up = ease((k - 0.42) / 0.58);
  const limb = (x1, y1, x2, y2) => `M${x1} ${y1} ${mix(x2, x1, lie)} ${mix(y2, y1, lie)}`; // tucked in
  return `<svg viewBox="${CANVAS}" class="pb pb-bed" aria-hidden="true">${lie > 0 ? `<g transform="translate(20 94) scale(${lie}) translate(-20 -94)">${PILLOW}</g>` : ''}<g class="pb-all">
    <g transform="translate(${mix(50, 47, lie)} ${mix(59, 64, lie)}) scale(${mix(1, 1.08, lie)} ${mix(1, 0.8, lie)}) rotate(${-42 * lie}) translate(-50 -59)">${wear.cape && up < 1 ? cape(0, 0, 1 - ease((k - 0.2) / 0.4)) : ''}${lit(limb(38, 84, 38, 94) + limb(62, 84, 62, 94), 7)}${lit(limb(23, 62, 12, 73) + limb(77, 62, 88, 73), 6.5)}
    <path d="${BODY}" fill="${V}" stroke="${K}" stroke-width="5"/><g class="pb-face">${NAP}${MOUTH.o}</g>${wear.cape && up < 0.5 ? TIE : ''}${wear.crown ? CROWN : ''}${wear.shades ? glasses(1, 'doze') : ''}</g>
    ${up > 0 ? blanket(up, wear.cape) : ''}</g>${k === 1 ? ZZ : ''}</svg>`;
}

// wear: { shades, cape, crown }. off: how far the sunglasses are off (see glasses), pose: the mood they came off for.
export function blob(mood = 'idle', wear = {}, off = takesOff(mood) ? 1 : 0, pose = mood) {
  const [eyes, mouth, arms, extra = ''] = MOODS[mood] || MOODS.idle, hand = wear.shades && (off > 0 || takesOff(mood)), busy = hand && !(off === 1 && letsGo(pose));
  const limbs = arms === 'flex' ? flexArm() + flexArm(true) : lit(busy ? ARMS[arms].slice(0, ARMS[arms].lastIndexOf('M')) || ARMS.down.slice(0, 11) : ARMS[arms], 6.5);
  return `<svg viewBox="${CANVAS}" class="pb pb-${mood}" aria-hidden="true">${wear.cape ? `<g class="pb-all"><g class="pb-cape">${cape()}</g></g>` : ''}<g class="pb-legs">${lit('M38 86v8M62 86v8', 7)}</g><g class="pb-all">
    <g class="pb-arms">${limbs}</g>
    <path d="${BODY}" fill="${V}" stroke="${K}" stroke-width="5"/>
    <g class="pb-face"><g class="pb-eyes">${wear.shades && !hand ? EYES.shades : EYES[eyes]}</g>${MOUTH[mouth]}</g>${wear.cape ? TIE : ''}${wear.crown && mood !== 'party' ? CROWN : ''}${mood === 'doze' && hand && off < 1 ? '' : extra}${hand ? `<g class="pb-gl">${glasses(off, pose)}</g>` : ''}</g></svg>`;
}
