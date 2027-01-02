// What every tap in Training does. app/events.js adds these to its table.
import { state, save, addWorkout, deleteWorkout, newId } from '../../lib/store.js';
import { noteOf, setNote } from '../../lib/notes.js';
import { PART, PIECES, WARM, blankSet, changeRest, comparable, dayOf, exerciseEdit, exerciseOf, fillExercise, finishWorkout, gymUnit, isWarm, kitOf, liveExercise, namedKit, nextUnit, oneWay, originalOf, moveRest, pauseWorkout, routineFrom, setsDone, setAt, SETS, SIDES, skipSet, startWorkout, swapExercise, switchOut, syncSides, ticked, tickSide, trainingCsv, warmBefore, warmRest, withPer, withWay, worthAsking } from '../../lib/training.js';
import { render } from '../../app/render.js';
import { pageTop } from '../../app/keyboard.js';
import { closeSheet } from '../../app/sheets.js';
import * as C from '../../lib/calc.js';
import { $, esc, toast, ui } from '../../app/state.js';
import { download, openBackup } from '../settings/export.js';
import { readySound } from './alert.js';
import { openCell, openCellNote, openExport, saveCellNote } from './book.js';
import { openExs, openNextUp } from './card.js';
import { cycleActions, cycleAt } from './cycles.js';
import { describeActions } from './describe.js';
import { openCompare } from '../trends/trends.js';
import { holdActions, leaveHold, openHold } from './hold.js';
import { shownLift } from './lift.js';
import { changeSides, checkSides, formOf, setPer, setSides, setWay } from './exercise.js';
import { openPad, padBox, padKey, padMenu, padSet, padStep, setPadPer, setPadUnit } from './pad.js';
import { amountOf, atRoot, count, go, goBack, goTab, inSession, page, pastWorkout, sessionTab } from './pages.js';
import { pastActions, putPast, submitPast } from './past.js';
import { drawPick } from './pick.js';
import { canChoose, moreNames, openLiftPlace, openNames, openPlace, pickPlace, saveNames } from './places.js';
import { MAX_SETS, openReNote, openRoutineEx, routineAt, saveReNote } from './routine.js';
import { ask, markOut, openChanged, openDay, openMore, openOrder, openNote, openOut, openRest, openSwap, restText, saveNote } from './sheets.js';
import { grow } from './training.js';
import { before, liveEx, nextOf, showOpen, shown, underWay, warmName } from './workout.js';

const draw = () => { save(); render(); };
const byId = (list, id) => list.find((x) => x.id === id);
const num = (b, k) => +b.dataset[k];
const move = (list, from, to) => list.splice(to, 0, list.splice(from, 1)[0]);
// From the handles (reorder.js). The exercise that is open in a running workout stays open.
export function moveIn(kind, from, to) {
  const L = state.live, list = kind === 'routines' ? state.routines : kind === 'routine' ? routineAt().exs : L.exs, now = L?.exs[L.open];
  if (to === from || to < 0 || to >= list.length) return false;
  move(list, from, to); if (kind === 'live') L.open = now ? L.exs.indexOf(now) : -1;
  draw(); if (kind === 'live') openOrder();
  return true;
}
const copy = (x) => JSON.parse(JSON.stringify(x));

/* ---------- the workout ---------- */
function start(id, home) {
  const r = byId(state.routines, id), L = state.live;
  if (!r?.exs.length) return;
  if (L?.routine === id) { go({ p: 'log' }); return; }
  if (L) { ask(`${esc(L.name)} is still going`, 'One workout at a time. Go on with it, or finish it and then start this one.', [['trContinue', `Continue ${esc(L.name)}`], ['trFinishFirst', 'Finish it first']]); return; }
  state.live = startWorkout(state, r, Date.now(), newId('w')); delete state.ui.gym;
  if (home) { draw(); window.scrollTo(0, 0); return; } // the card on Home becomes the workout
  save(); go({ p: 'log' });
}
export function resumeWorkout() {
  if (!underWay()) return;
  const { at, home } = state.live;
  if (!home) { ui.tab = 'training'; ui.tr = [{ p: 'home' }, { p: 'log' }]; }
  render();
  if (state.live.hold) { if (!state.live.hold.small) openHold(); return; }
  if (at && state.live.exs[at[0]] && setAt(state.live.exs[at[0]], at[1], at[2])) openPad(at[0], at[1], 'w', false, at[2]);
}
// set: numbers to put in it first (from the pad). Ticking takes what is shown, and starts the rest.
// side: with left and right apart, only that one. Or WARM, for a warm-up.
function tick(a, b, set, side) {
  const L = state.live, e = L.exs[a], s = setAt(e, b, side), x = liveEx(a), k = amountOf(x), warm = isWarm(side);
  if (s.done && !set) { s.done = false; if (side && !warm) syncSides(e.sets[b]); draw(); return; }
  const v = set || shown(a, b, side);
  if (!v.n) { openPad(a, b, v.w == null ? 'w' : 'n', false, side); return; } // nothing to go by yet
  let rests = true;
  if (side && !warm) {
    const { sides, rest } = tickSide(e, b, side, { w: v.w ?? 0, [k]: v.n }, x.sides || e.sides);
    rests = rest; if (sides !== x.sides) setSides(e.ex, sides);
  } else { s.w = v.w ?? 0; s[k] = v.n; s.done = true; }
  const rest = state.profile.restOn && rests ? (warm ? warmRest(e) : e.rest) : 0, left = L.exs.some((x) => x.sets.some((y) => !y.done)); // none after the last set
  L.restEnd = rest && left ? (L.pausedAt ?? Date.now()) + rest * 1000 : null; L.restFor = rest; L.restEx = e.ex; L.restWarm = warm; L.over = false;
  if (L.restEnd) readySound();
  L.open = a; // it stays open after its last set, for one more or a note
  draw();
  if (e.sets.every((x) => x.done)) showOpen();
}
// Opens a page from Training or from a card on Home, which Back then returns to.
function fromHome() {
  const home = ui.tab !== 'training';
  if (home) { ui.tab = 'training'; ui.tr = [{ p: 'home' }]; }
  return home;
}
const openWorkout = () => (page().p === 'finish' ? state.live : pastWorkout());
const goLive = (p) => go({ p, home: fromHome() });
function finish() {
  if (state.live.exs.some((e) => e.sets.some(ticked))) { delete state.live.hold; if (ui.tab !== 'training' || page().p !== 'finish') goLive('finish'); return; }
  ask('Nothing is ticked yet', 'Only ticked sets are saved, so there is nothing to keep.', [['trContinue', 'Keep going'], ['trDiscard', 'Discard workout']]);
}
// as: 'change' makes the routine like today, 'new' makes another one with this name, under the first.
function saveWorkout(as, name) {
  const L = state.live, date = dayOf(L.start), w = finishWorkout(L, Date.now(), gymUnit(state), state), r = byId(state.routines, L.routine), exs = r && copy(r.exs), { next } = state.ui;
  const made = as === 'new' && { id: newId('r'), name, exs: routineFrom(L) };
  if (made) { // today is the new routine's first workout, and there nothing stood in for anything
    state.routines.splice(state.routines.indexOf(r) + 1, 0, made); w.routine = made.id; w.name = name; for (const e of w.exs) delete e.instead;
  } else if (as === 'change' && r) r.exs = routineFrom(L);
  addWorkout(date, w); state.live = null; if (next === L.routine) delete state.ui.next;
  save();
  closeSheet(); goTab('home'); pageTop(); // also once the keyboard is gone
  toast(made ? `Workout and ${name} saved` : 'Workout saved', () => {
    if (state.live) { toast('Finish the workout that is running first'); return; }
    deleteWorkout(date, w.id); state.live = L; state.ui.next = next; if (as === 'change' && r) r.exs = exs;
    if (made) state.routines = state.routines.filter((x) => x.id !== made.id);
    save(); ui.tab = 'training'; ui.tr = [{ p: 'home' }, { p: 'log' }]; render(); window.scrollTo(0, 0);
  });
}
// Another rest time for the exercise in the sheet, for next time too.
function newRest(secs) {
  const e = state.live.exs[ui.trA], r = byId(state.routines, state.live.routine)?.exs.find((x) => x.ex === e.ex);
  const warm = !!ui.trWarm;
  changeRest(state.live, ui.trA, secs, Date.now(), warm); if (r) r[warm ? 'warmRest' : 'rest'] = secs;
}
// Changes the exercises of the running workout. The same one stays open, wherever it goes.
function change(fn, open) {
  const L = state.live, now = L.exs[L.open];
  fn(L.exs); L.open = open ?? (now ? L.exs.indexOf(now) : -1);
  closeSheet(); draw();
}

/* ---------- a saved workout ---------- */
function dropWorkout() {
  const { date } = page(), w = pastWorkout(), i = deleteWorkout(date, w.id);
  save(); goBack();
  toast('Workout deleted', () => { addWorkout(date, w, i); draw(); });
}
function dropExercise(w, a) {
  if (w.exs.length < 2) { dropWorkout(); return; } // nothing would be left of it
  const [e] = w.exs.splice(a, 1); page().note = null; draw();
  toast(`${exerciseOf(e.ex, state, e.name).name} removed`, () => { w.exs.splice(a, 0, e); draw(); });
}

/* ---------- picking ---------- */
function addPicked() {
  const p = page(), list = p.picked.map((id) => exerciseOf(id, state));
  if (!list.length) return;
  if (p.to === 'live') {
    const { exs } = state.live;
    if (exs.every((e) => e.sets.every((s) => s.done))) state.live.open = exs.length;
    exs.push(...list.map((e) => liveExercise(e, { rest: state.profile.restSecs, unit: nextUnit(state, e.id), warm: warmBefore(state, e.id)?.warm.length })));
  } else if (p.to === 'past') state.ui.past.exs.push(...list.map((e) => fillExercise(state, e, state.ui.past, SETS)));
  else byId(state.routines, p.id).exs.push(...list.map((e) => ({ ex: e.id, sets: SETS, rest: state.profile.restSecs, note: '' })));
  save(); goBack();
  if (p.to === 'live') showOpen();
}

// Another exercise in the place of one, in the running workout or in a routine, where it keeps the sets and the rest time.
function swapIn(id, from = page()) {
  const { to, swap: a, id: rid } = from, e = exerciseOf(id, state), L = state.live, r = byId(state.routines, to === 'live' ? L.routine : rid), box = to === 'live' ? L : r;
  const { exs, open } = copy(box), was = exerciseOf(exs[a].ex, state, exs[a].name).name;
  if (to === 'live') swapExercise(L, a, e, r, nextUnit(state, id), warmBefore(state, id)?.warm.length); else r.exs[a] = { ...r.exs[a], ex: id, note: '' };
  save(); if (from === page()) goBack(); else render();
  if (to === 'live') showOpen();
  toast(`${e.name} instead of ${was}`, () => {
    if (to === 'live' ? state.live !== L : !state.routines.includes(r)) return;
    box.exs = exs; if (to === 'live') L.open = open;
    draw();
  });
}
// To swap one, the list starts at the same part of the body.
const swapPage = (to, a, e, id) => go({ p: 'pick', to, swap: a, id, q: '', group: PART[e.main[0]]?.group || null, part: null, picked: [] });

/* ---------- own and changed exercises ---------- */
function saveExercise() {
  const { id, d } = page(), e = { ...d, name: d.name.trim() };
  if (!e.name) { toast('Give it a name'); $('#trEx').focus(); return; }
  if (!e.main.length) { toast('Pick at least one main muscle'); return; }
  const base = id && originalOf(id), own = byId(state.exOwn, id);
  if (base) { const x = exerciseEdit(base, e); if (x) state.exEdits[id] = x; else delete state.exEdits[id]; }
  else if (own) { delete own.per; delete own.sides; delete own.sided; delete own.helps; Object.assign(own, e); }
  else {
    const made = { id: newId('own'), ...e }; state.exOwn.unshift(made);
    page().changed = false; delete state.ui.exAsk;
    const p = ui.tr.at(-2); if (p.p === 'pick') { p.q = ''; p.group = p.part = null; p.y = 0; if (p.swap == null) p.picked = [...p.picked, made.id]; else { save(); goBack(); swapIn(made.id); return; } }
  }
  if (id) checkSides(id);
  page().changed = false; save(); goBack(); if (id) toast('Saved'); // a new one shows ticked on the list
}
// From its form, from its sheet in a routine, or swiped away on the list, which then stays where it is.
export function deleteExercise(id = page().id) {
  const from = page(), i = state.exOwn.findIndex((e) => e.id === id), e = state.exOwn[i], had = state.routines.map((r) => [r, r.exs]), said = noteOf(state, id);
  state.exOwn.splice(i, 1); for (const r of state.routines) r.exs = r.exs.filter((x) => x.ex !== id);
  setNote(state, id, '');
  if (from.p === 'edit') from.changed = false;
  save(); closeSheet();
  ui.tr = ui.tr.filter((p) => !(['edit', 'guide'].includes(p.p) && p.id === id)); // its own pages go too
  for (const p of ui.tr) if (p.picked) p.picked = p.picked.filter((x) => x !== id);
  render(); if (page() !== from) window.scrollTo(0, 0);
  toast(`${e.name} deleted`, () => { state.exOwn.splice(i, 0, e); for (const [r, exs] of had) r.exs = exs; setNote(state, id, said); draw(); });
}
// From its sheet, or swiped away.
export function dropFromRoutine(i) {
  const r = routineAt(), [e] = r.exs.splice(i, 1); closeSheet(); draw();
  toast(`${exerciseOf(e.ex, state).name} removed`, () => { r.exs.splice(i, 0, e); draw(); });
}
// How an exercise is done was changed from its sheet, in a routine or a workout, which is then drawn again.
function again(id, fn) {
  const { sheet, trA } = ui; fn(); checkSides(id); draw();
  if (sheet === 'trMore') openMore(trA); else openRoutineEx(trA);
}
function form(fn) { fn(page().d); page().changed = true; render(); }

export const trainingActions = {
  training: () => goTab('home'), // from the + menu
  trTab: (b) => (inSession() ? sessionTab : goTab)(b.dataset.p),
  trBack: () => goBack(),

  trNew: () => { const r = { id: newId('r'), name: '', exs: [] }; state.routines.push(r); save(); go({ p: 'routine', id: r.id, home: fromHome() }); },
  trSort: () => { page().sorting = !page().sorting; render(); },
  trRoutine: (b) => go({ p: 'routine', id: b.dataset.id, home: fromHome() }),
  trSets: (b) => { const e = routineAt().exs[num(b, 'i')]; e.sets = Math.min(MAX_SETS, Math.max(1, e.sets + num(b, 'n'))); draw(); },
  trReEdit: (b) => openRoutineEx(num(b, 'i')),
  trReSwap: (b) => { const i = num(b, 'i'), r = routineAt(); closeSheet(); swapPage('routine', i, exerciseOf(r.exs[i].ex, state), r.id); },
  trReNote: (b) => openReNote(num(b, 'i'), b.dataset.of),
  trReRest: (b) => { routineAt().exs[ui.trA].rest = num(b, 'v'); draw(); openRoutineEx(ui.trA); },
  trReInfo: (b) => { closeSheet(); go({ p: 'edit', id: b.dataset.id, d: formOf(b.dataset.id) }); },
  trRemove: (b) => dropFromRoutine(num(b, 'i')),
  trDelRoutine: () => {
    const r = routineAt(), i = state.routines.indexOf(r); state.routines.splice(i, 1); save(); goBack();
    toast(`${r.name.trim() || 'Untitled'} deleted. Past workouts stay`, () => { state.routines.splice(i, 0, r); draw(); });
  },

  trPick: (b) => {
    const p = { p: 'pick', to: b.dataset.live ? 'live' : b.dataset.past ? 'past' : 'routine', id: b.dataset.id, q: '', group: null, part: null, picked: [] };
    const home = fromHome();
    if (atRoot()) { page().y = window.scrollY; ui.tr.push({ p: 'routine', id: p.id, home }); } // so Back shows the routine
    go(p);
  },
  trGroup: (b) => { Object.assign(page(), { group: b.dataset.v || null, part: null }); keepSide(); },
  trPartOf: (b) => { page().part = b.dataset.v || null; keepSide(); },
  trTickEx: (b) => {
    const p = page(), { id } = b.dataset, on = p.picked.includes(id);
    p.picked = on ? p.picked.filter((x) => x !== id) : [...p.picked, id];
    drawPick(); document.querySelector(`.tr-tap[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  },
  trSwapPick: (b) => swapIn(b.dataset.id),
  trAdd: () => addPicked(),
  trGuide: (b) => go({ p: 'guide', id: b.dataset.id, name: b.dataset.name }),
  trEdit: (b) => go({ p: 'edit', id: b.dataset.id, d: formOf(b.dataset.id) }),
  ...describeActions,
  trTapPart: (b) => form((d) => {
    const m = b.dataset.id, off = (l) => l.filter((x) => x !== m);
    if (d.main.includes(m)) { d.main = off(d.main); d.help = [...d.help, m]; } else if (d.help.includes(m)) d.help = off(d.help); else d.main = [...d.main, m];
  }),
  trCopyFrom: () => go({ p: 'pick', to: 'muscles', not: page().id, q: '', group: null, part: null, picked: [] }),
  trCopyPick: (b) => {
    const { name, main, help } = exerciseOf(b.dataset.id, state); goBack();
    const { d } = page(), was = [d.main, d.help];
    form((x) => { x.main = [...main]; x.help = [...help]; });
    toast(`Muscles copied from ${name}`, () => { if (page().d === d) form((x) => { [x.main, x.help] = was; }); });
  },
  trKit: (b) => form((d) => { if (b.dataset.v === kitOf(d)) return; d.kit = b.dataset.v; delete d.per; if (PIECES[d.kit] && d.count === 'side') d.count = 'wr'; }), // new equipment, its usual weight
  trCount: (b) => form((d) => { if (b.dataset.v !== 'wr' || d.count !== 'side') d.count = b.dataset.v; if (d.count !== 'wr') delete d.per; }),
  trPer: (b) => {
    const { id, v } = b.dataset; if (id) { again(id, () => setPer(id, v)); return; }
    form((d) => { page().d = withPer(oneWay(d) && !PIECES[d.kit] ? withWay(d, true) : d, v); });
  },
  trHelps: (b) => form((d) => { if (b.dataset.v) d.helps = true; else delete d.helps; }),
  trWay: (b) => {
    const { id, v } = b.dataset; if (id) again(id, () => setWay(id, !!v)); else form((d) => { page().d = withWay(d, !!v); });
  },
  trSaveEx: () => saveExercise(),
  trOriginal: () => {
    const { id } = page(), was = state.exEdits[id]; delete state.exEdits[id]; page().changed = false; save(); goBack();
    toast('Back to the original', () => { state.exEdits[id] = was; draw(); });
  },
  trDelEx: (b) => deleteExercise(b.dataset.id),

  trStart: (b) => start(b.dataset.id, !!b.dataset.home),
  trLog: () => goLive('log'),
  trNextUp: () => openNextUp(),
  trNextPick: (b) => { state.ui.next = b.dataset.id; closeSheet(); draw(); },
  trExs: () => openExs(),
  trGoEx: (b) => { state.live.open = num(b, 'a'); closeSheet(); draw(); },
  trContinue: () => { closeSheet(); if (page().live) sessionTab('log'); else if (page().p !== 'log') go({ p: 'log' }); },
  trFinishFirst: () => { closeSheet(); finish(); },
  trPause: () => { pauseWorkout(state.live, Date.now()); draw(); },
  trFinish: () => finish(),
  trDrop: () => ask('Discard this workout?', `${count(setsDone(state.live), 'set')} won’t be saved.`, [['trKeep', 'Keep it'], ['trDiscard', 'Discard workout']]),
  trKeep: () => closeSheet(),
  trDiscard: () => {
    const L = state.live; delete L.hold; state.live = null; save(); closeSheet(); goTab('home');
    toast('Workout discarded', () => { if (!state.live) { state.live = L; draw(); } });
  },
  trSave: () => {
    const r = byId(state.routines, state.live.routine);
    if (r && worthAsking(state, r, state.live)) openChanged(r); else saveWorkout();
  },

  trOpenEx: (b) => { const a = num(b, 'a'); state.live.open = state.live.open === a ? -1 : a; draw(); showOpen(); },
  trCopy: (b) => {
    const a = num(b, 'a'), i = num(b, 'b'), { side } = b.dataset, e = state.live.exs[a], s = setAt(e, i, side), { was, last } = before(liveEx(a), i, side); if (!was) return;
    delete s.t; s.r = null; if (comparable(e, last)) s.w = +was.w || 0; s[was.t != null ? 't' : 'r'] = was.t ?? was.r; if (side && !isWarm(side)) syncSides(e.sets[i]); draw();
  },
  trNext: (b) => { state.live.open = num(b, 'a'); draw(); showOpen(); },
  trTick: (b) => { tick(num(b, 'a'), num(b, 'b'), null, b.dataset.side); },
  trFirst: (b) => { const e = state.live.exs[num(b, 'a')]; e.sides = b.dataset.side; setSides(e.ex, e.sides); draw(); },
  trSides: (b) => {
    const { id, v } = b.dataset; again(id, () => changeSides(id, v ? 'L' : null));
  },
  trAddSet: (b) => { const e = state.live.exs[num(b, 'a')]; e.sets.push(blankSet(e.sides)); draw(); },
  trAddWarm: (b) => { const e = state.live.exs[num(b, 'a')]; if ((e.warm ||= []).length < MAX_SETS) e.warm.push(blankSet()); draw(); },
  trSwap: (b) => { if (!openSwap(num(b, 'a'))) trainingActions.trSwapAll(b); },
  trSwapTo: (b) => { closeSheet(); swapIn(b.dataset.id, { to: 'live', swap: num(b, 'a') }); },
  trSwapAll: (b) => { closeSheet(); swapPage('live', num(b, 'a'), liveEx(num(b, 'a'))); },
  trMore: (b) => openMore(num(b, 'a')),
  trOrder: () => openOrder(),
  trSkipSet: (b) => {
    const L = state.live, a = num(b, 'a'), e = L.exs[a], { name } = liveEx(a), { b: i, side } = nextOf(a), warm = isWarm(side), s = warm ? e.warm[i] : e.sets[i], called = warm ? warmName(e, i).toLowerCase() : `set ${i + 1}`, half = !warm && ticked(s) && s[side], { restEnd } = L;
    delete L.hold; skipSet(L, a, liveEx(a).sides); const gone = !L.exs.includes(e), rested = restEnd && !L.restEnd;
    closeSheet(); draw();
    toast(`${name}, ${called}${half ? `, ${SIDES[side].toLowerCase()}` : ''} skipped`, () => { // only the set comes back: a note written since stays
      if (state.live !== L) return;
      if (half) { s[side] = half; syncSides(s); } else (warm ? e.warm : e.sets).splice(i, 0, s);
      if (gone) L.exs.splice(a, 0, e);
      L.open = L.exs.indexOf(e); if (rested) L.restEnd = restEnd;
      draw();
    });
  },
  trLessSet: (b) => change((l) => l[num(b, 'a')].sets.pop()),
  trExOff: (b) => {
    const a = num(b, 'a'), e = state.live.exs[a], { name } = liveEx(a); let open; // opens what comes next
    change((l) => l.splice(a, 1), Math.min(a, state.live.exs.length - 2)); open = state.live;
    toast(`${name} removed`, () => { if (state.live === open) { open.exs.splice(a, 0, e); open.open = a; draw(); } });
  },
  trRest: (b) => openRest(num(b, 'a'), !!b.dataset.warm),
  trRestNow: () => { const L = state.live; openRest(Math.max(0, L.exs.findIndex((e) => e.ex === L.restEx)), !!L.restWarm); }, // the one it runs after
  trRestSet: (b) => { newRest(num(b, 'v')); closeSheet(); draw(); },
  trRestAdd: (b) => {
    const rest = Math.min(900, Math.max(0, (ui.trWarm ? warmRest(state.live.exs[ui.trA]) : state.live.exs[ui.trA].rest) + num(b, 'n')));
    newRest(rest); draw();
    $('.tr-own-t b').textContent = restText(rest); document.querySelectorAll('[data-act="trRestSet"]').forEach((c) => c.setAttribute('aria-pressed', num(c, 'v') === rest));
  },
  trRestBy: (b) => { const n = num(b, 'n'), L = state.live; if (L.restEnd) moveRest(L, n || -Infinity, Date.now()); draw(); },
  trRestOpt: (b) => { // in Settings
    state.profile[b.dataset.k] = b.dataset.v === '1';
    if (!state.profile.restOn && state.live) state.live.restEnd = null;
    draw();
  },
  trGym: (b) => openPlace('gym', b.dataset.at),
  trMachine: (b) => openPlace('machine', b.dataset.at, num(b, 'a')),
  trPlacePick: (b) => { const { of, at } = ui.place; pickPlace(b.dataset.id); closeSheet(); draw(); if (of === 'gym' && at === 'live') window.scrollTo(0, 0); }, // to where the gym is shown
  trPlaceEdit: (b) => openNames(num(b, 'i')),
  trPlaceMore: () => moreNames(),
  trPlaceDrop: (b) => b.closest('.tr-pn').remove(),
  trLiftAt: () => openLiftPlace(),
  trLiftPick: (b) => { page().at = b.dataset.id; closeSheet(); render(); },
  trNote: (b) => openNote(num(b, 'a'), b.dataset.of),

  // On the page before saving, and on a saved workout
  trOut: () => openOut(openWorkout()),
  trOutPick: (b) => { const w = openWorkout(); switchOut(w, b.dataset.id ?? null); draw(); markOut(w); },

  trHelpCount: (b) => { if (b.dataset.v) delete state.ui.noHelp; else state.ui.noHelp = true; draw(); },
  trParts: (b) => { page().open = page().open === b.dataset.v ? null : b.dataset.v; render(); },
  trSpan: (b) => { page().span = b.dataset.v; render(); },
  trMuscle: (b) => go({ p: 'muscle', id: b.dataset.id, span: page().span }), // over the time that is shown
  trAllEx: () => { page().all = true; render(); },

  ...cycleActions,
  ...pastActions,
  trWarmUps: () => { state.ui.warmUps = !state.ui.warmUps; draw(); }, // in the logbook
  trView: (b) => { page().view = b.dataset.v; render(); },
  trEarly: (b) => { const p = page(); p.early = { ...p.early, [b.dataset.ex]: num(b, 'n') }; render(); },
  trMoreExs: (b) => { page().many = num(b, 'n'); render(); },
  trMoreDays: (b) => { page().upto = num(b, 'n'); render(); },
  trCell: (b) => openCell({ ...b.dataset }),
  trCellNote: (b) => openCellNote({ ...b.dataset }),
  trOlder: (b) => { page().from = num(b, 'n'); render(); },
  trLift: (b) => go({ p: 'lift', id: b.dataset.id, name: b.dataset.name, cycle: cycleAt()?.id }),
  trLiftBy: (b) => { page().by = b.dataset.v; render(); },
  trLiftSpan: (b) => { page().range = b.dataset.v; render(); },
  trCompare: () => openCompare(...shownLift()),
  trExport: () => openExport(),
  trCsv: () => { download(`kaeji-training-${C.todayKey()}.csv`, trainingCsv(state), 'text/csv'); closeSheet(); toast('Spreadsheet saved'); },
  trBackup: () => openBackup(),

  // A saved workout
  trWeek: (b) => { page().back = num(b, 'n'); render(); },
  trDay: (b) => { const { date } = b.dataset, [w, more] = state.workouts[date]; if (more) openDay(date); else go({ p: 'session', date, id: w.id }); },
  trPast: (b) => { if (ui.sheet) closeSheet(); go({ p: 'session', date: b.dataset.date, id: b.dataset.id }); },
  trPastNote: (b) => { const a = num(b, 'a'); page().note = a; render(); $(`[data-past-note="${a}"]`).focus(); },
  trPastAdd: (b) => { const { sets } = pastWorkout().exs[num(b, 'a')]; sets.push(copy(sets.at(-1))); draw(); },
  trPastSet: (b) => {
    const w = pastWorkout(), e = w.exs[num(b, 'a')], i = num(b, 'b');
    if (b.dataset.side === WARM) {
      const called = warmName(e, i), [s] = e.warm.splice(i, 1); draw();
      toast(`${called} removed`, () => { e.warm.splice(i, 0, s); draw(); }); return;
    }
    if (e.sets.length < 2) { dropExercise(w, num(b, 'a')); return; }
    const [s] = e.sets.splice(i, 1); draw();
    toast(`Set ${i + 1} removed`, () => { e.sets.splice(i, 0, s); draw(); });
  },
  trPastEx: (b) => dropExercise(pastWorkout(), num(b, 'a')),
  trDelPast: () => dropWorkout(),

  ...holdActions((...set) => {
    const { name } = liveEx(set[0]); tick(...set); if (ui.tab === 'home') toast(`${name}, ${set[2].n} s`); // the card is on to the next set
  }),
  trPad: (b) => openPad(num(b, 'a'), num(b, 'b'), b.dataset.f, !!b.dataset.past, b.dataset.side),
  padBox: (b) => padBox(b.dataset.f),
  padKey: (b) => padKey(b.dataset.k),
  padStep: (b) => padStep(num(b, 'n')),
  padMenu: () => padMenu(),
  padUnit: (b) => { setPadUnit(b.dataset.v); draw(); },
  padPer: (b) => { setPadPer(b.dataset.v); draw(); },
  padGo: () => {
    const p = ui.pad; if (p.f === 'w') { padBox('n'); return; }
    const v = padSet(); if (!v.n) { toast(p.k === 't' ? 'How many seconds?' : 'How many reps?'); return; }
    leaveSheet(); closeSheet();
    if (page().p === 'past') putPast(p.a, p.b, p.side, { ...v, k: p.k });
    else if (p.past) { const e = pastWorkout().exs[p.a]; Object.assign(setAt(e, p.b, p.side), { w: v.w, [p.k]: v.n }); if (p.side && !isWarm(p.side)) syncSides(e.sets[p.b]); draw(); } else tick(p.a, p.b, v, p.side);
  },
};

// Another body part: the row of parts stays where it was slid to.
function keepSide() {
  const x = $('.tr-pkc .tr-chips')?.scrollLeft || 0;
  render(); $('.tr-pkc .tr-chips').scrollLeft = x; window.scrollTo(0, 0);
}
// A sheet of Training's is closing. The pad is no longer open on a set.
export function leaveSheet() {
  leaveHold();
  if (ui.sheet === 'trPad' && state.live?.at) { state.live.at = null; save(); }
}

export function submitTraining(kind, f) {
  if (submitPast(kind, f)) return true;
  if (kind === 'trNote') { saveNote(+f.dataset.a, f.dataset.of, f.elements.text.value, f.elements.where.value); closeSheet(); draw(); return true; }
  if (kind === 'trCellNote') { const at = { ...f.dataset }; saveCellNote(at, f.elements.text.value); closeSheet(); render(); openCell(at); return true; }
  if (kind === 'trPlace') { if (saveNames()) { const { of, at, a } = ui.place; draw(); if (canChoose()) openPlace(of, at, a); else closeSheet(); } return true; }
  if (kind === 'trChanged') {
    const as = f.elements.as.value, name = f.elements.name.value.trim();
    if (as === 'new' && !name) { toast('Give it a name'); f.elements.name.focus(); return true; }
    saveWorkout(as, name); return true;
  }
  if (kind === 'trReNote') { saveReNote(+f.dataset.i, f.dataset.of, f.elements.text.value, f.elements.where.value); closeSheet(); draw(); return true; }
  return false;
}

document.addEventListener('change', ({ target: el }) => { if (el.dataset?.trBook != null) { Object.assign(page(), { routine: el.value, from: 0 }); render(); } });
document.addEventListener('input', ({ target: el }) => {
  if (el.id === 'trName') { routineAt().name = el.value; save(); }
  if (el.id === 'trQ') { page().q = el.value; drawPick(); }
  if (el.id === 'trKitName') { page().d.kit = namedKit(el.value); page().changed = true; }
  if (el.id === 'trEx') { page().d.name = el.value; page().changed = true; }
  if (el.dataset?.pastNote) { const w = pastWorkout(); (el.dataset.pastNote === 'all' ? w : w.exs[el.dataset.pastNote]).note = el.value; save(); grow(el); }
  if (el.id === 'trHow') { state.live.note = el.value; save(); grow(el); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && ['trName', 'trQ', 'trEx', 'trKitName'].includes(e.target.id)) e.target.blur();
  if (ui.sheet !== 'trPad') return; // a keyboard, on a computer or an iPad
  if (/^[\d.]$/.test(e.key)) padKey(e.key); else if (e.key === 'Backspace') padKey('del');
});
// A new routine's name makes the sheet taller: Save stays in view on a small phone.
document.addEventListener('change', (e) => { e.target.closest?.('[data-form="trChanged"]')?.querySelector('.tr-btn').scrollIntoView({ block: 'nearest' }); });
