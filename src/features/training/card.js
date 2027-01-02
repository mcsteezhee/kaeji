// Training on Home: the next workout. While a workout runs, the card is that workout.
import { state } from '../../lib/store.js';
import { figureThumb, mountFigures } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { cycleOn, weekText } from '../../lib/cycles.js';
import { SIDES, clock, elapsed, exerciseOf, helpsYou, holdAt, isWarm, lastDone, manyGyms, mostTrained, nextGym, nextUp, partsIn, restLeft, setsAll, setsDone, setsIn, sidesOf, ticked, topSet, unitIn, workoutsIn } from '../../lib/training.js';
import { $, P, esc } from '../../app/state.js';
import { holdBtn, holdFoot } from './hold.js';
import { after, amountOf, count, day, eachOf, kgText, liveUnit, nameIn, placeBtn, setText, sheetTop } from './pages.js';
import { openSmall } from './sheets.js';
import { before, gymBtn, liveEx, machineBtn, nextOf, nextOpen, restShare, shown, skipText } from './workout.js';

const nameOf = (r) => esc(r.name.trim() || 'Untitled');
const mainOf = (exs) => partsIn(exs.map((e) => exerciseOf(e.ex, state, e.name))).main;
let used = null; // the button that had the focus, so it can have it back

// quiet: the week is at the top of Today already, so the card of someone without a routine doesn't say it again.
export function trainingCard(quiet) {
  const el = document.activeElement;
  used = el?.closest?.('.th') ? el.dataset.act : null;
  return state.live ? liveCard() : idleCard(quiet);
}
export function mountCard() {
  if (!$('.th')) return;
  mountFigures();
  if (used) ($(`.th [data-act="${used}"]`) || $('.th-go'))?.focus({ preventScroll: true });
}
// Only the card, when a rest ends by itself.
export function redrawCard() { const el = $('.th'); if (el && state.live) { el.outerHTML = trainingCard(); mountCard(); } }

function idleCard(quiet) {
  const r = nextUp(state), today = C.todayKey(), from = C.weekStartOf(today, P().weekStart);
  if (!r?.exs.length && !Object.keys(state.workouts).length) return ''; // Training isn't used
  const c = cycleOn(state.trainCycles, today), at = c && weekText(c, today), cycle = c ? `<button class="th-cy" data-act="trTab" data-p="book" aria-label="${esc(c.name)}, ${at.toLowerCase()}. Open the logbook"><b>${esc(c.name)},</b><span>${at.toLowerCase()}</span>${I.chev}</button>` : '';
  if (r?.exs.length) return `<section class="card th">${c ? `<div class="th-nx"><h2>Next workout</h2>${cycle}</div>` : `<button class="th-top" data-act="training"><h2>Next workout</h2>${I.chev}</button>`}
    ${manyGyms(state) ? `<div class="th-pl">${placeBtn('trGym', nameIn(state.gyms, nextGym(state)), 'Gym', 'data-at="next"')}</div>` : ''}<div class="th-row">${figureThumb(mostTrained(r.exs, (e) => exerciseOf(e.ex, state, e.name)))}<button class="th-name" data-act="trNextUp" aria-label="Next: ${nameOf(r)}. Choose another routine"><span class="th-n"><b>${nameOf(r)}</b>${I.chevD}</span><span class="th-s th-last">${lastSet(r)}</span></button>
    <button class="tr-btn th-go" data-act="trStart" data-id="${esc(r.id)}" data-home="1">Start</button></div></section>`;
  const n = workoutsIn(state, from, today), sets = setsIn(state, from, today);
  return `<section class="card th"><button class="th-top" data-act="training"><h2>Training</h2><span class="th-s">${quiet ? '' : n ? `This week: <b>${n}</b> workout${n === 1 ? '' : 's'}, <b>${sets}</b> set${sets === 1 ? '' : 's'}` : 'None this week yet'}</span>${I.chev}</button>
    ${cycle}</section>`;
}
// What was lifted the last time this routine was done: the best set of its first exercise.
function lastSet(r) {
  const date = lastDone(state.workouts)[r.id], w = date && state.workouts[date].findLast((x) => x.routine === r.id), e = w?.exs.find((x) => x.sets?.length); if (!e) return date ? `Last done ${day(date)}` : 'Not done yet';
  const x = exerciseOf(e.ex, state, e.name), u = unitIn(state, w, e);
  return `Last time: ${esc(x.name)} ${setText(topSet(e.sets, helpsYou(x)), u, after(u))}`;
}

// The set to do now: in the open exercise, or the next one with sets left. null when all are done.
export function current() {
  const { exs, open } = state.live, a = exs[open]?.sets.some((s) => !s.done) ? open : nextOpen(open);
  return exs[a] ? { a, ...nextOf(a) } : null;
}

function numbers({ a, b, side }) {
  const v = shown(a, b, side), n = v.n ?? '–', bare = v.w === 0, u = liveUnit(a), { was, last } = before(liveEx(a), b, side);
  // The same set last time, as in the whole workout. Its unit only shows where it isn't today's.
  const then = was ? `Last time ${setText(was, last.unit, last.unit === u ? '' : after(last.unit))}` : last ? '' : 'First time';
  return `<button class="th-nums" data-act="trPad" data-a="${a}" data-b="${b}" ${side ? `data-side="${side}"` : ''} data-f="${bare ? 'n' : 'w'}" aria-label="Change the weight or ${v.k === 't' ? 'time' : 'reps'}${then && `. ${then}`}"><span class="th-num">${bare ? `${n}<small>${v.k === 't' ? 's' : 'reps'}</small>` : `${v.w == null ? '–' : kgText(v.w, u)}<small>${after(u)} ×</small>${n}`}</span>${then && `<span class="th-s">${then}</span>`}</button>`;
}
function liveCard() {
  const L = state.live, held = L.hold && holdAt(L), at = held || current(), done = setsDone(L), all = setsAll(L), rest = restLeft(L, Date.now()), off = !!L.pausedAt;
  const bar = all <= 24 ? Array.from({ length: all }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('') : `<i class="on" style="flex:${done}"></i><i style="flex:${all - done}"></i>`;
  const last = L.exs[L.open], after = !off && last?.sets.every((s) => s.done), name = after ? esc(liveEx(L.open).name) : '';
  // The exercise that was just finished: one more set, or a note about it.
  const more = after ? `<div class="th-after"><span class="th-s">${name} done</span><div><button class="tr-link" data-act="trAddSet" data-a="${L.open}" aria-label="Another set of ${name}">${I.plus}Another set</button><button class="tr-link" data-act="trNote" data-a="${L.open}" data-of="note" aria-label="${last.note ? 'Edit' : 'Add'} note for ${name}">${I.pen}${last.note ? 'Edit note' : 'Add note'}</button></div></div>` : '';
  const timed = at && !held && !off && amountOf(liveEx(at.a)) === 't', data = at && `data-a="${at.a}" data-b="${at.b}" ${at.side ? `data-side="${at.side}"` : ''} data-home="1"`, doneText = at && `${isWarm(at.side) ? 'Warm-up' : at.side ? SIDES[at.side] : 'Set'} done`;
  const skip = at && !off && !held && all > 1 ? `<button class="tr-link th-skip" data-act="trSkipSet" data-a="${at.a}">${skipText(at.a)}</button>` : '';
  // With sets left, Finish is only words, across from Skip. Once all are done it is the big button.
  const end = at ? `<div class="th-end">${skip}${timed && !rest ? `<button class="tr-link" data-act="trTick" ${data}>${doneText}</button>` : ''}<button class="tr-link" data-act="trFinish">Finish workout</button></div>` : '';
  let row, foot; const place = gymBtn() + (at ? machineBtn(at.a) : '');
  if (at) {
    const e = L.exs[at.a], x = liveEx(at.a), warm = isWarm(at.side), many = warm ? e.warm.length : e.sets.length, each = at.side && !warm ? `, ${SIDES[at.side].toLowerCase()}` : eachOf(x), set = `${warm ? 'warm-up' : 'set'}${warm && many < 2 ? '' : ` ${at.b + 1} of ${many}`}${each}`;
    const flips = at.side && !warm && !off && !held && !e.sets.some(ticked); // nothing done yet, so it can still start with the other side
    const say = off ? `Paused at ${set}` : rest ? `Next: ${set}` : L.over ? 'Rest is over' : set[0].toUpperCase() + set.slice(1);
    if (flips) row = `${figureThumb(x.main)}<div class="th-name"><button data-act="trExs" aria-label="${esc(x.name)}. Choose another exercise"><span class="th-n"><b>${esc(x.name)}</b>${I.chevD}</span></button><button class="th-s th-first" data-act="trFirst" data-a="${at.a}" data-side="${sidesOf(at.side)[1]}" aria-label="${SIDES[at.side]} first. Start with ${SIDES[sidesOf(at.side)[1]].toLowerCase()}">Set ${at.b + 1} of ${e.sets.length}, <u>${SIDES[at.side].toLowerCase()} first</u></button></div>${numbers(at)}`;
    else row = `${figureThumb(x.main)}<button class="th-name" data-act="trExs" aria-label="${esc(x.name)}. ${say}. Choose another exercise"><span class="th-n"><b>${esc(x.name)}</b>${I.chevD}</span><span class="th-s">${say === 'Rest is over' ? `<span class="th-over"><i></i>${say}</span>` : say}</span></button>${numbers(at)}`;
  } else row = `${figureThumb(mainOf(L.exs))}<div class="th-name"><span class="th-n"><b>All ${count(all, 'set')} done</b></span><span class="th-s">${count(L.exs.length, 'exercise')}</span></div>`;
  if (off) foot = `<button class="tr-btn th-go" data-act="trPause">${I.play}Resume</button>`;
  else if (!at) foot = '<button class="tr-btn th-go" data-act="trFinish">Finish workout</button>';
  else if (held) foot = holdFoot(held);
  else if (rest) foot = `<div class="th-rest" role="timer" aria-label="Rest"><i data-drain style="width:${restShare(L)}%"></i><button class="th-left" data-act="trRestNow" aria-label="Change the rest time"><span>Rest</span><b data-rest>${clock(rest)}</b>${I.chevD}</button><button data-act="trRestBy" data-n="-15" aria-label="15 seconds less">−15</button><button data-act="trRestBy" data-n="15" aria-label="15 seconds more">+15</button><button data-act="trRestBy" data-n="0">Skip</button></div>`;
  else foot = timed ? holdBtn(at, 'th-go') : `<button class="tr-btn th-go" data-act="trTick" ${data}>${doneText}</button>`;
  return `<section class="card th th-live"><div class="th-h"><button class="th-top" data-act="trLog" aria-label="Open ${esc(L.name)}"><h2>${esc(L.name)}</h2>${I.chev}</button>
    <button class="th-clock ${off ? 'off' : ''}" data-act="trPause" aria-label="${off ? 'Go on with' : 'Pause'} the timer">${off ? I.play : I.pause}<span data-clock>${clock(elapsed(L, Date.now()))}</span></button></div>${place && `<div class="th-pl">${place}</div>`}
    <div class="th-prog" role="img" aria-label="${done} of ${count(all, 'set')} done">${bar}</div>
    <div class="th-row">${row}</div>${foot}${end}${more}</section>`;
}

/* ---------- the two lists ---------- */
export function openNextUp() {
  const last = lastDone(state.workouts), now = nextUp(state)?.id;
  openSmall('trNextUp', `${sheetTop('Next workout', 'Yours until you finish it. Then Kaeji suggests again')}
    ${state.routines.filter((r) => r.exs.length).map((r) => `<button class="tr-row tr-tap" data-act="trNextPick" data-id="${esc(r.id)}" aria-pressed="${r.id === now}"><span class="tr-n"><b>${nameOf(r)}</b><span class="tr-s">${last[r.id] ? `Last done ${day(last[r.id])}` : 'Not done yet'}</span></span><span class="tr-tick ${r.id === now ? 'on' : ''}">${I.check}</span></button>`).join('')}`);
}
export function openExs() {
  const L = state.live, now = current()?.a;
  openSmall('trExs', `${sheetTop('Today’s exercises', 'In any order. Your routine stays as it is')}
    ${L.exs.map((e, a) => { const did = e.sets.filter((s) => s.done).length, all = did === e.sets.length; return `<button class="tr-row tr-tap" data-act="trGoEx" data-a="${a}" aria-current="${a === now}" ${all ? 'disabled' : ''}><span class="tr-n"><b>${esc(liveEx(a).name)}</b>${a === now ? '<span class="tr-s">Now</span>' : ''}</span><span class="tr-s">${all ? 'Done' : `${did} of ${count(e.sets.length, 'set')}`}</span></button>`; }).join('')}`);
}
