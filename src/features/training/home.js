// Training's first page: what is up next, this week, and the routines.
import { state } from '../../lib/store.js';
import { figureHero, figureThumb } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { cycleOn, weekText } from '../../lib/cycles.js';
import { clock, elapsed, exerciseOf, groupNames, lastDone, mostTrained, nextUp, partsIn, workoutsIn } from '../../lib/training.js';
import { P, esc } from '../../app/state.js';
import { count, page, rootHead, shortDay } from './pages.js';
import { sortRows } from './reorder.js';

const exsOf = (r) => r.exs.map((e) => exerciseOf(e.ex, state, e.name));
const nameOf = (r) => esc(r.name.trim() || 'Untitled');

// The coloured block at the top: the body with what is trained in red, and the workout to start or go on with.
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
  return `<section class="tr-hero">${rootHead()}<div class="tr-body">${figureHero(main, main.length ? `Trains ${groupNames(main).toLowerCase()}` : 'The body')}</div>
    <div class="tr-up"><h2>${name}</h2>${side ? `<span class="tr-s">${side}</span>` : ''}</div><div class="tr-btns">${btns}</div></section>`;
}

// The training cycle going on now, beside This week. A tap opens it in the logbook.
function cycleNow(today) {
  const c = cycleOn(state.trainCycles, today); if (!c) return '';
  const at = weekText(c, today);
  return `<button class="tr-cy" data-act="trTab" data-p="book" aria-label="${esc(c.name)}, ${at.toLowerCase()}. Open the logbook"><span class="tr-cy-n"><b>${esc(c.name)}</b>${I.chev}</span><span class="tr-s">${at}</span></button>`;
}

// One week, this one or an earlier one. A day with a workout opens it.
function week() {
  const today = C.todayKey(), start = C.weekStartOf(today, P().weekStart), first = Object.keys(state.workouts).sort()[0], oldest = first && first < start ? C.weekStartOf(first, P().weekStart) : start;
  const back = Math.min(page().back || 0, C.daysBetween(oldest, start) / 7), from = C.addDays(start, -7 * back), name = back > 1 ? C.fmtRange(from, C.addDays(from, 6)) : back ? 'Last week' : 'This week', now = workoutsIn(state, from, C.addDays(from, 6)), before = workoutsIn(state, C.addDays(from, -7), C.addDays(from, -1));
  return `<section class="tr-sec"><div class="tr-wk-h"><button class="tr-ib" data-act="trWeek" data-n="${back + 1}" aria-label="Previous week" ${from <= oldest ? 'disabled' : ''}>${I.chevL}</button><h2 aria-live="polite">${name}</h2>${back ? `<button class="tr-ib" data-act="trWeek" data-n="${back - 1}" aria-label="Next week">${I.chev}</button>` : ''}
    ${(!back && cycleNow(today)) || (now || back || before ? `<span class="tr-s">${now ? count(now, 'workout') : back ? 'No workouts' : `${count(before, 'workout')} last week`}</span>` : '')}</div>
    <ol class="tr-week">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = C.addDays(from, i), n = state.workouts[d]?.length, inner = `<span>${C.DOW[C.dow(d)][0]}</span><b>${+d.slice(8)}</b>`, label = `${C.fmtDate(d, { wd: true })}${n ? `, ${count(n, 'workout')}` : ''}`;
    return `<li class="${d === today ? 'now' : ''} ${n ? 'did' : ''}" ${d === today ? 'aria-current="date"' : ''} ${n ? '' : `aria-label="${label}"`}>${n ? `<button data-act="trDay" data-date="${d}" aria-label="${label}. Open">${inner}</button>` : inner}</li>`;
  }).join('')}</ol></section>`;
}

export function homePage() {
  const last = lastDone(state.workouts), cycles = state.trainCycles.length, sorting = page().sorting && state.routines.length > 1, thumb = (r) => figureThumb(mostTrained(r.exs, (e) => exerciseOf(e.ex, state, e.name)));
  return `${hero(last)}<div class="tr-b">${week()}
    ${state.routines.length ? `<section class="tr-sec"><div class="tr-sec-h"><h2>Routines</h2>${sorting ? '<button class="tr-btn tr-hb" data-act="trSort">Done</button>' : `<div class="tr-sec-b">${state.routines.length > 1 ? `<button class="tr-link" data-act="trSort">${I.sort}Reorder</button>` : ''}<button class="tr-link" data-act="trNew">${I.plus}New</button></div>`}</div>
    ${sorting ? sortRows('routines', state.routines.map((r) => ({ pic: thumb(r), name: nameOf(r) })), 'a routine') : state.routines.map((r) => `<button class="tr-row tr-rt" data-act="trRoutine" data-id="${esc(r.id)}">${thumb(r)}<span class="tr-n"><b>${nameOf(r)}</b></span><span class="tr-s">${r.exs.length ? count(r.exs.length, 'exercise') : 'Nothing added yet'}</span>${I.chev}</button>`).join('')}</section>` : ''}
    ${cycles ? `<button class="tr-row tr-rt tr-cys" data-act="trCycles"><span class="tr-n"><b>Training cycles</b></span><span class="tr-s">${cycles} so far</span>${I.chev}</button>`
    : state.routines.length ? `<div class="tr-cy-new"><span class="tr-s">Training in blocks of weeks?</span><button class="tr-link" data-act="trCycleNew">${I.plus}Training cycle</button></div>` : ''}</div>`;
}
