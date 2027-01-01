// The body figure: a picture of the front and the back, and over it the muscles that are lit, each cut out in red, or in blue when it lies under others.
// The muscles are on the page once (a hidden sprite) and each figure only points at them, so a long list of small figures still scrolls smoothly.
import { PIECES, SHAPES } from '../data/figure.js';
import { PART } from '../lib/training.js';

const SIDES = ['front', 'back'];
// Some muscles show on both sides. The plain id is for the side it is mostly on.
const ref = (id, s) => `fg-${id}${PART[id].side === s ? '' : '-2'}`;
const image = (name, w, h, id = '') => `<image ${id} href="/assets/body/${name}.webp" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
// A muscle: its pieces of the red picture where they belong on the body, and its shape, which isn't drawn, to tap.
const piece = (s, [x, y, dx, dy, w, h]) => `<svg x="${dx}" y="${dy}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${image(`${s}-red`, 940, PIECES[s].tall)}</svg>`;
const muscle = (id, s) => `<g id="${ref(id, s)}"><path d="${SHAPES[s][id]}" fill="none" pointer-events="all"/><g transform="scale(.375)" pointer-events="none">${PIECES[s][id].map((p) => piece(s, p)).join('')}</g></g>`;
const sprite = () => `<svg id="figures" width="0" height="0" aria-hidden="true"><defs>${SIDES.map((s) => `${image(s, 352.5, 760, `id="fg-${s}"`)}${Object.keys(SHAPES[s]).map((id) => muscle(id, s)).join('')}`).join('')}</defs></svg>`;
export function mountFigures() {
  if (!document.getElementById('figures')) document.body.insertAdjacentHTML('beforeend', sprite());
}

// These lie under the traps (and the rear delts). They are drawn over them, or they would vanish whenever those are lit too.
const under = (id) => !!PART[id].under, deepLast = (a, b) => under(a) - under(b);

// One side. of(id): the class that lights a part ('main', 'help', 's1' to 's3') or nothing. act: makes every part something to tap.
function side(s, w, vb, of, { act, label } = {}) {
  const [, , vw, vh] = vb.split(' ').map(Number);
  const parts = Object.keys(SHAPES[s]).filter((id) => act || of(id)).sort(deepLast).map((id) => `<use href="#${ref(id, s)}" class="fg-${of(id) || 'off'}${under(id) ? ' fg-under' : ''}" ${act ? `data-act="${act}" data-id="${id}"` : ''}/>`);
  return `<svg class="fig" width="${w}" height="${Math.round(w * vh / vw)}" viewBox="${vb}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><use href="#fg-${s}"/>${parts.join('')}</svg>`;
}
const lit = (main, help = []) => (id) => (main.includes(id) ? 'main' : help.includes(id) ? 'help' : '');
const FULL = '20 6 312.5 748';

export const figure = (w, main, help) => `<div class="figs">${SIDES.map((s) => side(s, w, FULL, lit(main, help))).join('')}</div>`;
// A figure whose parts are tapped. of: as above.
export const figureMap = (w, of, act, label) => `<div class="figs">${SIDES.map((s) => side(s, w, FULL, of, { act, label: `${s === 'front' ? 'Front' : 'Back'} of the body${label}` })).join('')}</div>`;

// The big one on Training's first page: neck to hips, the legs, or all of it. With main muscles on the front and the back it is both
// sides next to each other, else one large one of the side that is trained.
const HERO = { top: '36 88 280 262', legs: '6 300 340 318', all: '-124 92 600 561', low: '36 506 280 212' }, TWO = { top: '20 88 312.5 345', legs: '20 292 312.5 350', all: '20 90 312.5 585', low: '20 470 312.5 250' };
const LEGS = ['Quads', 'Hamstrings', 'Calves', 'Shins'];
export function heroView(main) {
  const known = main.filter((m) => PART[m]), hips = (m) => PART[m].group === 'Glutes and hips', legs = known.some((m) => LEGS.includes(PART[m].group) || m === 'inner-thigh');
  if (known.length && known.every((m) => ['Calves', 'Shins'].includes(PART[m].group))) return 'low';
  return known.length && known.every((m) => hips(m) || LEGS.includes(PART[m].group)) ? 'legs' : legs ? 'all' : 'top';
}
export function figureHero(main, label, help = []) {
  const on = SIDES.filter((s) => main.some((m) => PART[m]?.side === s)), view = heroView(main);
  if (on.length < 2) return side(on[0] || 'front', 350, HERO[view], lit(main, help), { label });
  return `<div class="tr-two ${view === 'all' ? '' : 'short'}" role="img" aria-label="${label}">${SIDES.map((s) => side(s, 195, TWO[view], lit(main, help))).join('')}</div>`;
}
// Close up on the first main muscle's part of the body, with only the main muscles lit.
const CLOSE = { Chest: '96 120 160 160', Back: '86 130 180 180', Shoulders: '66 112 220 220', Arms: '24 166 160 160', Core: '91 205 170 170', Quads: '81 362 190 190', Hamstrings: '81 380 190 190', 'Glutes and hips': '81 292 190 190', Calves: '96 524 160 160',
  // and muscles that lie elsewhere in their group
  rhomboids: '86 92 180 180', 'neck-front': '106 62 140 140', 'neck-back': '101 54 150 150', serratus: '91 160 170 170', brachioradialis: '14 212 160 160', forearms: '14 220 160 160', 'forearm-extensors': '14 220 160 160', 'hip-flexors': '66 322 220 220', tibialis: '96 548 160 160' };
export function figureThumb(main) {
  const m = PART[main.find((x) => PART[x])];
  return side(m?.side || 'front', 46, CLOSE[m?.id] || CLOSE[m?.group] || CLOSE.Chest, lit(main));
}
const WIDE = { Chest: '66 116 220 157', Back: '46 124 260 186', Shoulders: '46 112 260 186', Arms: '16 172 320 229', Core: '51 196 250 179', Calves: '51 520 250 179',
  rhomboids: '46 92 260 186', 'neck-front': '86 60 180 129', 'neck-back': '76 54 200 143', serratus: '66 156 220 157', 'hip-flexors': '0 318 352 285', tibialis: '51 545 250 179' };
export const figurePart = (id) => side(PART[id].side, 350, WIDE[id] || WIDE[PART[id].group] || (PART[id].side === 'back' && PART[id].group !== 'Hamstrings' ? '41 280 270 193' : '41 360 270 193'), lit([id]));
// ids: what is lit. Blue is only explained when there is some.
export const KEY_UNDER = '<span><i class="k-under"></i>Underneath</span>';
export const figureKey = (ids) => `<div class="fig-key"><span><i class="k-main"></i>Main</span><span><i class="k-help"></i>Helping</span>${ids.some((id) => PART[id]?.under) ? KEY_UNDER : ''}</div>`;
