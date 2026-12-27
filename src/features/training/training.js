// Training: draws the page that is open (pages.js has the way there and back).
import { state } from '../../lib/store.js';
import { mountFigures } from '../../components/figure.js';
import { navHTML } from '../../app/render.js';
import { $, ui } from '../../app/state.js';
import { editPage, guidePage } from './exercise.js';
import { finishPage } from './finish.js';
import { homePage } from './home.js';
import { musclePage, musclesPage } from './muscles.js';
import { atRoot, page } from './pages.js';
import { pickPage } from './pick.js';
import { routineAt, routinePage } from './routine.js';
import { logPage } from './workout.js';

const PAGES = { home: homePage, routine: routinePage, pick: pickPage, guide: guidePage, edit: editPage, log: logPage, finish: finishPage, muscles: musclesPage, muscle: musclePage };
// Is what a page shows still there? It may be gone after an Undo or a restored backup.
const gone = (p) => (['log', 'finish'].includes(p.p) && !state.live) || (p.p === 'pick' && p.to === 'live' && !state.live) || (p.p === 'routine' && !routineAt());

// The button in use, so it can have the focus back once the page is drawn again: VoiceOver would start over at the top.
let used = null;
const nameOf = (el) => JSON.stringify({ ...el.dataset });

export function trainingHTML() {
  while (!atRoot() && gone(page())) ui.tr.pop();
  const el = document.activeElement;
  used = el?.dataset?.act && $('#app').contains(el) ? nameOf(el) : null;
  const { p } = page();
  return `<main class="view tr tr-p-${p}">${(PAGES[p] || homePage)()}</main>${atRoot() ? navHTML() : ''}`;
}
export function mountTraining() {
  mountFigures();
  if (used) [...document.querySelectorAll('.tr [data-act]')].find((el) => nameOf(el) === used)?.focus({ preventScroll: true });
  const how = $('#trHow'); if (how) grow(how);
}
// A note gets taller as it is written.
export function grow(el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }
