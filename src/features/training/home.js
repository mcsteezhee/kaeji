// Training's first page: what is up next, this week, and the routines.
import { state } from '../../lib/store.js';
import { figureHero } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { clock, elapsed, exerciseOf, groupNames, lastDone, nextUp, partsIn, workoutsIn } from '../../lib/training.js';
import { P, esc } from '../../app/state.js';
import { count, day, rootHead, shortDay } from './pages.js';

const exsOf = (r) => r.exs.map((e) => exerciseOf(e.ex, state, e.name));
const nameOf = (r) => esc(r.name.trim() || 'Untitled');

function upNext(last) {
  const { live } = state;
  if (live) {
    const { main } = partsIn(live.exs.map((e) => exerciseOf(e.ex, state, e.name))), r = state.routines.find((x) => x.id === live.routine);
    return `<section class="tr-up"><div class="tr-up-h"><div><span class="tr-s">Under way</span><h2>${esc(live.name)}</h2><p>${groupNames(main)}</p>
      <span class="tr-s"><span data-clock>${clock(elapsed(live, Date.now()))}</span>${live.pausedAt ? ', paused' : ''}</span></div>${figureHero(104, main)}</div>
      <div class="tr-btns"><button class="tr-btn" data-act="trLog">Continue workout</button>${r ? `<button class="tr-btn2" data-act="trRoutine" data-id="${esc(r.id)}">Edit</button>` : ''}</div></section>`;
  }
  const r = nextUp(state);
  if (!r) return `<section class="tr-up tr-first"><h2>Set up your first routine</h2><button class="tr-btn" data-act="trNew">${I.plus}New routine</button></section>`;
  const { main } = partsIn(exsOf(r));
  return `<section class="tr-up"><div class="tr-up-h"><div><span class="tr-s">Up next</span><h2>${nameOf(r)}</h2><p>${groupNames(main) || 'Nothing added yet'}</p>
    <span class="tr-s">${r.exs.length ? `${count(r.exs.length, 'exercise')}, ${last[r.id] ? `last done ${day(last[r.id])}` : 'not done yet'}` : ''}</span></div>${figureHero(104, main)}</div>
    <div class="tr-btns">${r.exs.length ? `<button class="tr-btn" data-act="trStart" data-id="${esc(r.id)}">Start workout</button><button class="tr-btn2" data-act="trRoutine" data-id="${esc(r.id)}">Edit</button>` : `<button class="tr-btn" data-act="trPick" data-id="${esc(r.id)}">${I.plus}Add exercises</button>`}</div></section>`;
}

function week() {
  const today = C.todayKey(), from = C.weekStartOf(today, P().weekStart), before = workoutsIn(state, C.addDays(from, -7), C.addDays(from, -1));
  return `<section class="tr-sec"><div class="tr-sec-h"><h2>This week</h2>${before ? `<span class="tr-s">${count(before, 'workout')} last week</span>` : ''}</div>
    <ol class="tr-week">${[0, 1, 2, 3, 4, 5, 6].map((i) => {
    const d = C.addDays(from, i), n = state.workouts[d]?.length;
    return `<li class="${d === today ? 'now' : ''} ${n ? 'did' : ''}" ${d === today ? 'aria-current="date"' : ''} aria-label="${C.fmtDate(d, { wd: true })}${n ? `, ${count(n, 'workout')}` : ''}"><span>${C.DOW[C.dow(d)][0]}</span><b>${+d.slice(8)}</b><i></i></li>`;
  }).join('')}</ol></section>`;
}

export function homePage() {
  const last = lastDone(state.workouts);
  return `${rootHead()}<div class="tr-b">${upNext(last)}${week()}
    ${state.routines.length ? `<section class="tr-sec"><div class="tr-sec-h"><h2>Routines</h2><button class="tr-link" data-act="trNew">${I.plus}New</button></div>
    ${state.routines.map((r) => `<button class="tr-row tr-rt" data-act="trRoutine" data-id="${esc(r.id)}"><span class="tr-n"><b>${nameOf(r)}</b><span class="tr-s">${groupNames(partsIn(exsOf(r)).main) || 'Nothing added yet'}</span></span><span class="tr-s">${last[r.id] ? shortDay(last[r.id]) : ''}</span>${I.chev}</button>`).join('')}</section>` : ''}</div>`;
}
