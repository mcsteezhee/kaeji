// Training's first page: what is up next, this week, and the routines.
import { state } from '../../lib/store.js';
import { figureHero, heroView } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { clock, elapsed, exerciseOf, groupNames, lastDone, nextUp, partsIn, workoutsIn } from '../../lib/training.js';
import { P, esc } from '../../app/state.js';
import { blob } from '../pet/art.js';
import { outfit, petOn } from '../pet/pet.js';
import { count, rootHead, shortDay } from './pages.js';

const exsOf = (r) => r.exs.map((e) => exerciseOf(e.ex, state, e.name));
const nameOf = (r) => esc(r.name.trim() || 'Untitled');

// The black block at the top: the body with what is trained in red, and the workout to start or go on with.
function hero(last) {
  const { live } = state, r = live ? state.routines.find((x) => x.id === live.routine) : nextUp(state);
  const main = live ? partsIn(live.exs.map((e) => exerciseOf(e.ex, state, e.name))).main : r ? partsIn(exsOf(r)).main : [];
  const edit = r ? `<button class="tr-btn2" data-act="trRoutine" data-id="${esc(r.id)}">Edit</button>` : '';
  let name, side = '', btns;
  if (live) {
    name = esc(live.name); side = `${live.pausedAt ? 'Paused' : 'Under way'}<br><span data-clock>${clock(elapsed(live, Date.now()))}</span>`;
    btns = `<button class="tr-btn" data-act="trLog">Continue workout</button>${edit}`;
  } else if (!r) {
    name = 'Set up your first routine'; btns = `<button class="tr-btn" data-act="trNew">${I.plus}New routine</button>`;
  } else {
    name = nameOf(r); side = r.exs.length ? `${count(r.exs.length, 'exercise')}<br>${last[r.id] ? `Last done ${shortDay(last[r.id])}` : 'Not done yet'}` : 'Nothing added yet';
    btns = r.exs.length ? `<button class="tr-btn" data-act="trStart" data-id="${esc(r.id)}">Start workout</button>${edit}` : `<button class="tr-btn" data-act="trPick" data-id="${esc(r.id)}">${I.plus}Add exercises</button>`;
  }
  const view = heroView(main), pal = petOn() && view !== 'legs' ? `<div class="tr-pal" aria-hidden="true">${blob('flex', outfit())}</div>` : ''; // it shows off on the shoulder
  return `<section class="tr-hero">${rootHead()}<div class="tr-body tr-body-${view}">${figureHero(main, main.length ? `Trains ${groupNames(main).toLowerCase()}` : 'The body')}${pal}</div>
    <div class="tr-up"><h2>${name}</h2>${side ? `<span class="tr-s">${side}</span>` : ''}</div><div class="tr-btns">${btns}</div></section>`;
}

function week() {
  const today = C.todayKey(), from = C.weekStartOf(today, P().weekStart), now = workoutsIn(state, from, C.addDays(from, 6)), before = workoutsIn(state, C.addDays(from, -7), C.addDays(from, -1));
  return `<section class="tr-sec"><div class="tr-sec-h"><h2>This week</h2>${now || before ? `<span class="tr-s">${now ? count(now, 'workout') : `${count(before, 'workout')} last week`}</span>` : ''}</div>
    <ol class="tr-week">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = C.addDays(from, i), n = state.workouts[d]?.length;
    return `<li class="${d === today ? 'now' : ''} ${n ? 'did' : ''}" ${d === today ? 'aria-current="date"' : ''} aria-label="${C.fmtDate(d, { wd: true })}${n ? `, ${count(n, 'workout')}` : ''}"><span>${C.DOW[C.dow(d)][0]}</span><b>${n ? I.check : +d.slice(8)}</b></li>`;
  }).join('')}</ol></section>`;
}

export function homePage() {
  const last = lastDone(state.workouts);
  return `${hero(last)}<div class="tr-b">${week()}
    ${state.routines.length ? `<section class="tr-sec"><div class="tr-sec-h"><h2>Routines</h2><button class="tr-link" data-act="trNew">${I.plus}New</button></div>
    ${state.routines.map((r) => `<button class="tr-row tr-rt" data-act="trRoutine" data-id="${esc(r.id)}"><span class="tr-n"><b>${nameOf(r)}</b></span><span class="tr-s">${r.exs.length ? count(r.exs.length, 'exercise') : 'Nothing added yet'}</span>${I.chev}</button>`).join('')}</section>` : ''}</div>`;
}
