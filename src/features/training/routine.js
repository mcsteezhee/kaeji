// A routine: its name, what it trains, and its exercises with their sets. Everything saves as it is changed.
import { state } from '../../lib/store.js';
import { figure, figureThumb } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { noteOf, placeNote, setNote } from '../../lib/notes.js';
import { exerciseOf, partNames, partsIn } from '../../lib/training.js';
import { esc, ui } from '../../app/state.js';
import { sidesHTML } from './exercise.js';
import { chips, count, head, page, sheetTop } from './pages.js';
import { sortRows } from './reorder.js';
import { RESTS, openSmall, restText, whereHTML } from './sheets.js';

export const MAX_SETS = 20;
export const routineAt = () => state.routines.find((r) => r.id === page().id);

export function routinePage() {
  const r = routineAt(), exs = r.exs.map((e) => exerciseOf(e.ex, state)), { main, help } = partsIn(exs), sorting = page().sorting && exs.length > 1;
  return `${head(r.exs.length ? 'Edit routine' : 'New routine', { right: '<span class="tr-s">Saves as you go</span>' })}<div class="tr-b">
    <label class="tr-s" for="trName">Name</label><input id="trName" class="tr-name" value="${esc(r.name)}" maxlength="60" placeholder="Back day, Push, Monday…" autocomplete="off" enterkeyhint="done">
    ${figure(112, main, help)}<p class="tr-sum">${exs.length ? `${partNames(main, 5)}` : 'Add exercises to see what this day trains.'}</p>
    ${exs.length ? `<div class="tr-sec-h tr-ex-h"><h2>Exercises</h2>${sorting ? '<button class="tr-btn tr-hb" data-act="trSort">Done</button>' : exs.length > 1 ? `<button class="tr-link" data-act="trSort">${I.sort}Reorder</button>` : ''}</div>` : ''}
    ${sorting ? sortRows('routine', r.exs.map((e, i) => ({ pic: figureThumb(exs[i].main), name: esc(exs[i].name), sub: count(e.sets, 'set') })), 'an exercise') : r.exs.map((e, i) => {
    const x = exs[i], n = esc(x.name), said = [noteOf(state, e.ex), e.note].filter(Boolean).join('\n');
    return `<div class="fi-sw tr-resw"><div class="fi-rev" aria-hidden="true">Remove${I.trash}</div><div class="tr-row tr-re" data-row="${i}"><button class="tr-re-n" data-act="trReEdit" data-i="${i}" aria-label="Edit ${n}">${figureThumb(x.main)}<span class="tr-n"><b>${n}</b>${said ? `<span class="tr-s tr-re-note">${esc(said)}</span>` : ''}<span class="tr-s">Edit${I.chevD}</span></span></button>
      <span class="tr-step"><button data-act="trSets" data-i="${i}" data-n="-1" aria-label="One set fewer, ${n}" ${e.sets < 2 ? 'disabled' : ''}>${I.minus}</button><b aria-label="${e.sets} sets">${e.sets}</b><button data-act="trSets" data-i="${i}" data-n="1" aria-label="One set more, ${n}" ${e.sets >= MAX_SETS ? 'disabled' : ''}>${I.plus}</button></span></div></div>`;
  }).join('')}
    <button class="tr-btn" data-act="trPick" data-id="${esc(r.id)}">${I.plus}Add exercises</button>
    ${r.exs.length ? `<button class="tr-btn2 tr-wide" data-act="trStart" data-id="${esc(r.id)}">Start workout</button>` : ''}
    ${r.exs.length || r.name.trim() ? `<button class="tr-del" data-act="trDelRoutine">Delete routine</button>` : ''}</div>`;
}

// One exercise of the routine: another one in its place, its rest, its note.
export function openRoutineEx(i) {
  const { exs } = routineAt(), e = exs[i], x = exerciseOf(e.ex, state), row = (act, icon, label) => `<button class="tr-row tr-line" data-act="${act}" data-i="${i}" data-id="${esc(e.ex)}">${icon}<span class="tr-n">${label}</span></button>`;
  const rests = [...new Set([...RESTS, e.rest])].sort((a, b) => a - b);
  const own = noteOf(state, e.ex), noteRow = (of, label) => row('trReNote', I.pen, label).replace('data-i=', `data-of="${of}" data-i=`);
  const noteRows = `${own || !e.note ? noteRow('all', own ? 'Change the note shown everywhere' : 'Add a note') : ''}${e.note ? noteRow('keep', 'Change the note for this routine') : ''}`;
  openSmall('trReEx', `${sheetTop(esc(x.name), partNames(x.main, 3))}
    <button class="tr-btn" data-act="trReSwap" data-i="${i}">${I.swap}Swap for another exercise</button>
    <b class="tr-lab">Rest after a set</b>${chips(rests.map((n) => [n, restText(n)]), 'trReRest', e.rest, 'tr-wrap tr-rests')}
    ${sidesHTML(e.ex)}
    ${noteRows}${x.gone ? '' : row('trReInfo', I.pen, 'Change its name or muscles')}${row('trRemove', I.x, 'Remove from this routine')}${x.own ? row('trDelEx', I.trash, 'Delete this exercise') : ''}`);
  ui.trA = i;
}

// A note for next time: of is 'keep' for this routine only, 'all' for everywhere. A workout of this routine that is running changes too.
export function openReNote(i, of) {
  const r = routineAt(), e = r.exs[i], x = exerciseOf(e.ex, state);
  openSmall('trReNote', `<form data-form="trReNote" data-i="${i}" data-of="${of}">${sheetTop('Note', esc(x.name), '<button class="tr-btn tr-hb">Save</button>')}
    <textarea name="text" aria-label="Note" rows="5" placeholder="Seat height, grip, what to watch for">${esc(of === 'all' ? noteOf(state, e.ex) : e.note)}</textarea>${whereHTML(of, ['keep', 'all'], r.name)}</form>`);
}
export function saveReNote(i, of, text, where) {
  const r = routineAt(), e = r.exs[i], on = state.live?.routine === r.id && state.live.exs.find((x) => x.ex === e.ex);
  const places = { keep: { get: () => e.note, set: (t) => { e.note = t; if (on) on.keep = t; } }, all: { get: () => noteOf(state, e.ex), set: (t) => setNote(state, e.ex, t) } };
  placeNote(places[of], places[where], text);
}
