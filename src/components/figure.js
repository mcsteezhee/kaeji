// The body figure, front and back. Every muscle's path is on the page once (a hidden sprite) and each figure only points at it,
// so a list of 40 small figures still scrolls smoothly on an older iPhone.
import { FILLER, MUSCLES, OUTLINE, whole } from '../data/muscles.js';
import { PART } from '../lib/training.js';

const SIDES = ['front', 'back'];
const sprite = () => `<svg id="figures" width="0" height="0" aria-hidden="true"><defs>${MUSCLES.map((m) => `<path id="fg-${m.id}" d="${whole(m.d)}"/>`).join('')}
  ${SIDES.map((s) => `<g id="fg-${s}"><path class="fg-sil" d="${whole(OUTLINE)}"/><path class="fg-mus" d="${whole(FILLER[s])}"/>${MUSCLES.filter((m) => m.side === s).map((m) => `<use href="#fg-${m.id}" class="fg-mus"/>`).join('')}</g>`).join('')}</defs></svg>`;
export function mountFigures() {
  if (!document.getElementById('figures')) document.body.insertAdjacentHTML('beforeend', sprite());
}

// One side. of(id): the class that lights a part ('main', 'help', 's1' to 's3') or nothing. act: makes every part something to tap.
function side(s, w, vb, of, { act, label } = {}) {
  const [, , vw, vh] = vb.split(' ').map(Number);
  const parts = MUSCLES.filter((m) => m.side === s && (act || of(m.id))).map((m) => `<use href="#fg-${m.id}" class="fg-${of(m.id) || 'mus'}" ${act ? `data-act="${act}" data-id="${m.id}"` : ''}/>`);
  return `<svg class="fig" width="${w}" height="${Math.round(w * vh / vw)}" viewBox="${vb}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><use href="#fg-${s}"/>${parts.join('')}</svg>`;
}
const lit = (main, help = []) => (id) => (main.includes(id) ? 'main' : help.includes(id) ? 'help' : '');
const FULL = '8 4 184 432';

export const figure = (w, main, help) => `<div class="figs">${SIDES.map((s) => side(s, w, FULL, lit(main, help))).join('')}</div>`;
// A figure whose parts are tapped. of: as above.
export const figureMap = (w, of, act, label) => `<div class="figs">${SIDES.map((s) => side(s, w, FULL, of, { act, label: `${s === 'front' ? 'Front' : 'Back'} of the body${label}` })).join('')}</div>`;
// From the neck to the shins, on the side with more of what is trained.
export function figureHero(w, main) {
  const back = main.filter((m) => PART[m]?.side === 'back').length;
  return side(back * 2 >= main.length && back ? 'back' : 'front', w, '20 60 160 292', lit(main));
}
// Close up on the first main muscle's part of the body, with only the main muscles lit.
const CLOSE = { Chest: '32 64 136 136', Back: '32 74 136 136', Shoulders: '32 60 136 136', Arms: '14 92 172 172', Core: '32 116 136 136', Quads: '30 198 140 140', Hamstrings: '30 206 140 140', 'Glutes and hips': '30 176 140 140', Calves: '40 296 120 120' };
export function figureThumb(main) {
  const m = PART[main.find((x) => PART[x])];
  return side(m?.side || 'front', 46, CLOSE[m?.group] || CLOSE.Chest, lit(main));
}
const WIDE = { Chest: '16 66 168 120', Back: '16 76 168 120', Shoulders: '16 66 168 120', Arms: '2 114 196 140', Core: '16 128 168 120', Calves: '16 308 168 120' };
export const figurePart = (id) => side(PART[id].side, 350, WIDE[PART[id].group] || '16 206 168 120', lit([id]));
export const figureKey = () => '<div class="fig-key"><span><i class="k-main"></i>Main</span><span><i class="k-help"></i>Helping</span></div>';
