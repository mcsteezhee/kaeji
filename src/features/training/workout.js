// Logging a workout: one exercise open at a time, last time's numbers beside today's, the clock and the rest.
import { state, save } from '../../lib/store.js';
import { figureThumb } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { noteOf, whereName } from '../../lib/notes.js';
import { SIDES, clock, elapsed, exerciseOf, gymOf, holdAt, lastTime, livePlace, machinesOf, manyGyms, nextAt, isWarm, restLeft, setAt, setsAll, setsDone, sideOf, sidesOf, suggest, suggestWarm, ticked, WARM, warmBefore, warmRest } from '../../lib/training.js';
import { $, P, esc, toast, ui } from '../../app/state.js';
import { beep, keepAwake } from './alert.js';
import { redrawCard } from './card.js';
import { holdBar, holdBtn, tickHold } from './hold.js';
import { elsewhere } from './places.js';
import { amountOf, head, insteadOf, inSession, after, kgText, liveUnit, nameIn, page, placeBtn, progress, rootHead, setText, sideLines, tabs, unitOf } from './pages.js';

export const liveEx = (a) => { const e = state.live.exs[a]; return exerciseOf(e.ex, state, e.name); };
export const lastOf = (x) => lastTime(state, x, livePlace(state, x)); // in this gym, on this machine
// The gym of the running workout, and the machine of one exercise in it. Nothing where there is only one.
export const gymBtn = () => (manyGyms(state) ? placeBtn('trGym', nameIn(state.gyms, gymOf(state, state.live)), 'Gym', 'data-at="live"') : '');
export const machineBtn = (a) => { const x = liveEx(a), at = livePlace(state, x); return machinesOf(state, x, at.gym).length > 1 ? placeBtn('trMachine', nameIn(state.machines, at.machine), 'Machine', `data-at="live" data-a="${a}"`) : ''; };
export const warmOf = (x) => warmBefore(state, x.id, livePlace(state, x)); // the warm-ups to go by, there too
// The same set on the last day: { was, last }, last for its unit.
export function before(x, b, side) {
  const last = isWarm(side) ? warmOf(x) : lastOf(x), was = isWarm(side) ? last?.warm[b] : last?.sets[b];
  return { last, was: was && side && !isWarm(side) ? sideOf(was, side) : was };
}
// "Warm-up", or "Warm-up 2" where there are more.
export const warmName = (e, b) => `Warm-up${e.warm.length > 1 ? ` ${b + 1}` : ''}`;
export const NUMBER = { r: 'Reps', t: 'Seconds' };
// What a set shows: its own numbers, or what it offers in grey.
export function shown(a, b, side) {
  const e = state.live.exs[a], s = setAt(e, b, side), x = liveEx(a), k = amountOf(x), g = isWarm(side) ? suggestWarm(e, b, warmOf(x), x.count) : suggest(e, b, lastOf(x), x.count, side);
  return { w: s.w ?? g.w, n: s[k] ?? g.n, k };
}

// The set to do next, in the order this exercise is done.
export const nextOf = (a) => nextAt(state.live.exs[a], liveEx(a).sides || state.live.exs[a].sides);
export const skipText = (a) => { const { b, side } = nextOf(a); return isWarm(side) ? 'Skip warm-up' : ticked(state.live.exs[a].sets[b]) ? `Skip ${SIDES[side].toLowerCase()}` : `Skip set ${b + 1}`; };

// side: with left and right apart, one of a set's two lines, or a warm-up. num: the first of them has the number.
function setRow(a, b, x, name, side, num = !isWarm(side)) {
  const e = state.live.exs[a], s = setAt(e, b, side), v = shown(a, b, side), { was, last } = before(x, b, side), called = isWarm(side) ? warmName(e, b) : SIDES[side], mine = s.done || s.w != null, u = liveUnit(a), then = was && setText(was, last.unit, last.unit === u ? '' : after(last.unit)), l = `${name}, ${isWarm(side) ? called.toLowerCase() : `set ${b + 1}${side ? `, ${called.toLowerCase()}` : ''}`}`, data = `data-a="${a}" data-b="${b}"${side ? ` data-side="${side}"` : ''}`, old = was ? then : last && !isWarm(side) ? '–' : 'New';
  return `<div class="tr-set ${s.done ? 'done' : ''} ${mine ? 'mine' : ''}"><span>${num ? b + 1 : ''}</span>
    <button class="tr-was" data-act="trCopy" ${data} ${was ? `aria-label="Last time ${then}. Use it for ${l}"` : 'disabled'}>${side ? `<b>${called}</b><span>${old}</span>` : old}</button>
    <button class="tr-num" data-act="trPad" ${data} data-f="w" aria-label="Weight, ${l}">${v.w == null ? '–' : kgText(v.w, u)}</button>
    <button class="tr-num" data-act="trPad" ${data} data-f="n" aria-label="${NUMBER[v.k]}, ${l}">${v.n ?? '–'}</button>
    <button class="tr-done" data-act="trTick" ${data} aria-pressed="${s.done}" aria-label="Done, ${l}"><span>${I.check}</span></button></div>`;
}

const setRows = (a, b, x, n) => { const e = state.live.exs[a]; return e.sides ? `<div class="tr-pair">${sidesOf(e.sides).filter((k) => e.sets[b][k]).map((k, i) => setRow(a, b, x, n, k, !i)).join('')}</div>` : setRow(a, b, x, n); };
// Above the first set: the warm-ups, and until a set is done a button for one more, with the rest after them.
function warmUps(a, e, x, n) {
  const rest = warmRest(e), more = e.sets.some(ticked) ? '' : `<div class="tr-warm"><button class="tr-link" data-act="trAddWarm" data-a="${a}">${I.plus}Add warm-up</button>${e.warm?.length && P().restOn ? `<button class="tr-link" data-act="trRest" data-a="${a}" data-warm="1" aria-label="Rest after a warm-up ${rest ? clock(rest) : 'off'}. Change it">${rest ? `Rest ${clock(rest)}` : 'No rest'}${I.chevD}</button>` : ''}</div>`;
  return `${(e.warm || []).map((_, b) => setRow(a, b, x, n, WARM)).join('')}${more}`;
}

// The notes of the open exercise, each with where it shows: everywhere, in this routine, or only today.
const note = (a, of, text) => `<button class="tr-note" data-act="trNote" data-a="${a}" data-of="${of}"><span>${text}</span></button>`;
function notes(a, e, all) {
  const has = [['all', noteOf(state, e.ex)], ['keep', e.keep], ['note', e.note]].filter(([, t]) => t);
  return has.map(([of, t]) => note(a, of, `<i>${of === 'note' ? 'Today' : whereName(of)}</i> ${esc(t)}`)).join('') || (all ? '' : note(a, 'note', 'Add a note'));
}
// Under the sets. Once all are ticked: one more, a note, and on to the next exercise.
function under(a, e, all, n) {
  const dots = `<button class="tr-ib" data-act="trMore" data-a="${a}" aria-label="More for ${n}">${I.dots}</button>`;
  if (!all) return `${amountOf(liveEx(a)) === 't' && !state.live.hold ? holdBtn({ a, ...nextOf(a) }, 'tr-start') : ''}<div class="tr-acts"><button class="tr-link" data-act="trAddSet" data-a="${a}">${I.plus}Add set</button>${setsAll(state.live) > 1 ? `<button class="tr-link" data-act="trSkipSet" data-a="${a}">${I.minus}${skipText(a)}</button>` : ''}<button class="tr-link" data-act="trSwap" data-a="${a}" aria-label="Swap exercise">${I.swap}Swap</button>${dots}</div>`;
  const next = nextOpen(a);
  return `<div class="tr-after"><div><button class="tr-btn2" data-act="trAddSet" data-a="${a}">${I.plus}Another set</button><button class="tr-btn2" data-act="trNote" data-a="${a}" data-of="note">${e.note ? 'Edit note' : 'Add note'}</button>${dots}</div>
    ${next < 0 ? '<button class="tr-btn" data-act="trFinish">Finish workout</button>' : `<button class="tr-btn" data-act="trNext" data-a="${next}"><span>Next: ${esc(liveEx(next).name)}</span></button>`}</div>`;
}
const didOf = (s) => (s.L || s.R ? { ...s, L: s.L?.done && s.L, R: s.R?.done && s.R } : s); // without a side that is still to do
function exercise(a) {
  const e = state.live.exs[a], x = liveEx(a), n = esc(x.name), last = lastOf(x), open = state.live.open === a, did = e.sets.filter((s) => s.done), all = did.length === e.sets.length, u = liveUnit(a);
  const some = e.sets.filter(ticked), apart = sideLines(some.map(didOf), u), sub = some.length ? (+some[0].w && apart.length && !/×/.test(apart[0]) ? `${kgText(some[0].w, u)}${after(u)}. ` : '') + (apart.join('. ') || some.map((s) => setText(s, u)).join(', ')) : last ? `Last time ${setText(last.sets.at(-1), last.unit, after(last.unit))}` : 'First time';
  const tick = all ? `<span class="tr-tick on" role="img" aria-label="All sets done">${I.check}</span>` : `<span class="tr-s tr-of">${did.length} of ${e.sets.length}</span>`, tap = `data-act="trOpenEx" data-a="${a}" aria-expanded="${open}"`;
  const kind = [e.sides && 'Left and right', machineBtn(a) || (!e.sides && esc(x.kit))].filter(Boolean).join(', ');
  // Open, the rest time under the name is a button of its own, so only the name opens and closes (over the whole line, see the styles).
  const top = open ? `<div class="tr-tap"><span class="tr-n"><button class="tr-tog" ${tap}>${n}</button><span class="tr-s">${kind}${P().restOn ? `${kind ? ', ' : ''}<button class="tr-rest" data-act="trRest" data-a="${a}" aria-label="Rest ${e.rest ? clock(e.rest) : 'off'}. Change it">${e.rest ? `rest ${clock(e.rest)}` : 'no rest'}</button>` : ''}</span>${insteadOf(e)}</span>${tick}</div>`
    : `<button class="tr-tap" ${tap}><span class="tr-n"><b>${n}</b><span class="tr-s">${sub}</span></span>${tick}</button>`;
  return `<section class="tr-ex ${open ? 'open' : ''}" data-ex="${a}"><div class="tr-eh"><button class="tr-th" data-act="trGuide" data-id="${esc(e.ex)}" data-name="${n}" aria-label="Muscles for ${n}">${figureThumb(x.main)}</button>${top}</div>
    ${open ? `${notes(a, e, all)}${last ? '' : elsewhere(x)}
    <div class="tr-set tr-cols" aria-hidden="true"><span>Set</span><span>Last time</span><span>${e.sides ? unitOf({ kit: '' }, u) : unitOf(x, u)}</span><span>${NUMBER[amountOf(x)]}</span><span></span></div>
    ${warmUps(a, e, x, n)}${e.sets.map((s, b) => setRows(a, b, x, n)).join('')}
    ${under(a, e, all, n)}` : ''}</section>`;
}

// The header of the running workout, over its sets and over the logbook and the muscles.
function liveHead() {
  const L = state.live; const done = setsDone(L), all = setsAll(L);
  const right = `<button class="tr-clock ${L.pausedAt ? 'off' : ''}" data-act="trPause" aria-label="${L.pausedAt ? 'Go on with' : 'Pause'} the timer">${L.pausedAt ? I.play : I.pause}<span data-clock>${clock(elapsed(L, Date.now()))}</span></button><button class="tr-btn tr-hb" data-act="trFinish">Finish</button>`;
  return head(esc(L.name), { sub: progress(L), right, cls: 'tr-lh', back: `Back to ${page().home ? 'Home' : 'Training'}. The workout keeps running`, edgeMore: `${tabs([['log', 'Workout'], ['book', 'Logbook'], ['muscles', 'Muscles']], 'Workout')}<div class="tr-prog" style="width:${all ? (done / all) * 100 : 0}%"></div>` });
}
// For a page that is also a tab of the running workout.
export const tabHead = (right) => (inSession() ? liveHead() : rootHead(right));
export const tabRest = () => (!inSession() ? '' : state.live.hold && holdAt(state.live) ? holdBar() : restLeft(state.live, Date.now()) ? restBar() : '');

export function logPage() {
  const L = state.live;
  return `${liveHead()}<div class="tr-b tr-log">
    ${manyGyms(state) ? `<div class="tr-gym">${gymBtn()}</div>` : ''}${L.exs.map((e, a) => exercise(a)).join('')}
    <div class="tr-end"><button class="tr-link" data-act="trPick" data-live="1">${I.plus}Add exercise</button>${manyGyms(state) ? '' : '<button class="tr-link tr-else" data-act="trGym" data-at="live">Train at another gym?</button>'}</div></div>
    ${tabRest()}`;
}
const restBar = () => `<div class="tr-bar" role="timer" aria-label="Rest"><button class="tr-bar-t" data-act="trRestNow" aria-label="Change the rest time"><span class="tr-bar-l">Rest</span><b data-rest>${clock(restLeft(state.live, Date.now()))}</b>${I.chevD}</button><button data-act="trRestBy" data-n="-15" aria-label="15 seconds less">−15</button><button data-act="trRestBy" data-n="15" aria-label="15 seconds more">+15</button><button data-act="trRestBy" data-n="0">Skip</button></div>`;

// How much of the rest is left, for the bar that runs out.
export const restShare = (L) => Math.min(100, (Math.max(0, L.restEnd - (L.pausedAt ?? Date.now())) / 10) / (L.restFor || 1));

// The clocks on the page, from the saved times. The + menu and Training's first page have one too.
function tick() {
  const L = state.live; if (!L || document.hidden) { keepAwake(false); return; }
  const t = clock(elapsed(L, Date.now())), put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  document.querySelectorAll('[data-clock]').forEach((el) => put(el, t));
  // If Kaeji is closed now, it opens on the page in use: the card on Home or the whole workout.
  const home = ui.tab === 'home' || (ui.tab === 'training' && inSession() ? false : !!L.home);
  if (home !== !!L.home) { L.home = home; save(); }
  const left = restLeft(L, Date.now()), drain = $('[data-drain]');
  const held = tickHold();
  keepAwake((left > 0 || held) && !L.pausedAt);
  if (held) return;
  if (left) { document.querySelectorAll('[data-rest]').forEach((el) => put(el, clock(left))); if (drain) drain.style.width = `${restShare(L)}%`; return; }
  if (!L.restEnd) return;
  const late = Date.now() - L.restEnd > 5000; // it ended while the phone was locked or Kaeji was left
  L.restEnd = null; L.over = true; save(); $('.tr-bar')?.remove(); redrawCard();
  if (!P().restAlert || late) return;
  beep(); if (ui.tab !== 'home' && ui.sheet !== 'trPad') toast('Rest is over'); // on Home the card says it, and over the number pad it would be in the way
}
setInterval(tick, 250);

// The open exercise clear of the header and the rest bar.
export const showOpen = () => $('.tr-ex.open')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
// Which exercise to open once this one is done: the next that isn't, or an earlier one that was left.
export function nextOpen(a) {
  const { exs } = state.live, left = (e) => e.sets.some((s) => !s.done), after = exs.findIndex((e, i) => i > a && left(e));
  return after >= 0 ? after : exs.findIndex(left);
}
// Is a workout still going that Kaeji should reopen on? One left overnight waits on Training instead.
export const underWay = () => state.live && !ui.tr && elapsed({ ...state.live, pausedAt: null }, Date.now()) < 3 * 3600;
