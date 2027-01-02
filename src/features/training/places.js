// Which gym, and which of its machines: choosing one, naming them, and what the chart of an exercise shows.
// ui.place: what is being chosen. { of: 'gym' | 'machine', at: 'live' | 'past' | 'next', a }. next is the workout Home would start.
import { state, newId, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { counted, exerciseOf, gymOf, lastTime, livePlace, machineKey, machinesOf, manyGyms, nextGym, placeOf, samePlace, sessionsOf, topSet, usedPlaces } from '../../lib/training.js';
import { $, esc, toast, ui } from '../../app/state.js';
import { after, day, page, pastWorkout, setText, sheetTop, shortDay } from './pages.js';
import { openSmall } from './sheets.js';

const EXAMPLES = { gym: ['Near the office', 'Near home'], machine: ['By the window', 'Technogym'] };
const workout = () => (ui.place.at === 'live' ? state.live : pastWorkout());
const gymNow = () => (ui.place.at === 'next' ? nextGym(state) : gymOf(state, workout()));
const entry = () => workout().exs[ui.place.a];
const machineNow = () => { const e = entry(), x = exerciseOf(e.ex, state, e.name); return { x, gym: gymNow(), machine: (ui.place.at === 'live' ? livePlace(state, x) : placeOf(state, x, workout(), e)).machine }; };
const lastIn = (x, at) => { const s = lastTime(state, x, at); return s && setText(topSet(s.sets, s.helps), s.unit, after(s.unit)); };
const listOf = () => { if (ui.place.of === 'gym') return state.gyms; const { x, gym } = machineNow(); return machinesOf(state, x, gym); };
const pick = (act, id, name, sub, on, i) => `<div class="tr-row"><button class="tr-tap" data-act="${act}" data-id="${esc(id)}" aria-pressed="${on}"><span class="tr-n"><b>${name}</b><span class="tr-s">${sub}</span></span><span class="tr-tick">${I.check}</span></button>${i == null ? '' : `<button class="tr-ib" data-act="trPlaceEdit" data-i="${i}" aria-label="Rename ${name}">${I.pen}</button>`}</div>`;

// The list to choose from, or the names first when there is nothing to choose between yet.
export function openPlace(of, at, a) {
  ui.place = { of, at, a }; const list = listOf();
  if (list.length < 2) { openNames(list.length ? 1 : 0); return; }
  let rows, title;
  if (of === 'gym') {
    const last = {}; for (const d of Object.keys(state.workouts).sort()) for (const w of state.workouts[d]) last[gymOf(state, w)] = d;
    title = sheetTop('Which gym?'); rows = list.map((g, i) => pick('trPlacePick', g.id, esc(g.name), last[g.id] ? `Last used ${day(last[g.id])}` : 'Not used yet', g.id === gymNow(), i));
  } else {
    const { x, gym, machine } = machineNow();
    title = sheetTop('Which machine?', esc(x.name)); rows = list.map((m, i) => { const was = lastIn(x, { gym, machine: m.id }); return pick('trPlacePick', m.id, esc(m.name), was ? `Last time ${was}` : 'Not used yet', m.id === machine, i); });
  }
  openSmall('trPlace', `${title}${rows.join('')}<button class="tr-link tr-own" data-act="trPlaceEdit" data-i="${list.length}">${I.plus}Add a ${of}</button>`);
}
export function pickPlace(id) {
  const { of, at } = ui.place;
  if (of === 'machine') entry().machine = id; else if (at === 'next') state.ui.gym = id; else workout().gym = id;
}

/* ---------- names ---------- */
const field = (i, x, free) => { const { of } = ui.place, l = `${of === 'gym' ? 'Gym' : 'Machine'} ${i + 1}`; return `<div class="tr-pn" data-id="${esc(x?.id || '')}"><label class="tr-lab" for="trPn${i}">${l}</label><div><input id="trPn${i}" class="tr-in" value="${esc(x?.name || '')}" placeholder="${EXAMPLES[of][i] || ''}" maxlength="30" autocomplete="off" enterkeyhint="done">${free ? `<button type="button" class="tr-ib" data-act="trPlaceDrop" aria-label="Remove ${l}">${I.x}</button>` : ''}</div></div>`; };
// All of them, numbered. i: the one to type in. Close is outside the form, or Done on the keyboard would press it. Only what was never used can be removed, or its workouts would have no place.
export function openNames(i) {
  const { of } = ui.place, list = listOf(), used = usedPlaces(state), n = Math.max(2, list.length, i + 1), first = list.length < 2;
  openSmall('trPlace', `${sheetTop(of === 'gym' ? 'Name your gyms' : 'Name your machines', of === 'gym' ? 'Machines and cables keep their own weights in each one.' : 'Each one keeps its own weights, bests and chart.')}<form data-form="trPlace">
    ${Array.from({ length: n }, (_, k) => field(k, list[k], (k > 1 || !first) && !used.has(list[k]?.id)) + (!k && first ? `<p class="tr-s tr-pn-t">${of === 'gym' ? 'Your workouts so far count as done here.' : 'Your sets so far count as this one.'}</p>` : '')).join('')}
    <button type="button" class="tr-link" data-act="trPlaceMore">${I.plus}Add another</button><button class="tr-btn">Save</button></form>`);
  $(`#trPn${i}`)?.focus();
}
export function moreNames() {
  const i = Math.max(...[...document.querySelectorAll('.tr-pn input')].map((el) => +el.id.slice(4))) + 1;
  [...document.querySelectorAll('.tr-pn')].at(-1).insertAdjacentHTML('afterend', field(i, null, true)); $(`#trPn${i}`).focus();
}
// Saves the names. False when something is missing, with the box to fill in.
export function saveNames() {
  const boxes = [...document.querySelectorAll('.tr-pn')].map((el) => ({ id: el.dataset.id, input: el.querySelector('input'), name: el.querySelector('input').value.trim().replace(/\s+/g, ' ') }));
  const { of } = ui.place, list = listOf(), stop = (b, text) => { toast(text); b.input.focus(); return false; }, filled = boxes.filter((b) => b.name);
  const bare = boxes.find((b) => !b.name && (b.id || filled.length < 2)); if (bare) return stop(bare, bare.id || filled.length ? `Give this ${of} a name` : `Name both ${of}s`);
  const twice = filled.find((b, i) => filled.findIndex((o) => o.name.toLowerCase() === b.name.toLowerCase()) < i); if (twice) return stop(twice, `Two ${of}s have the same name`);
  const more = of === 'gym' ? {} : (({ x, gym }) => ({ gym, of: machineKey(x) }))(machineNow()), next = filled.map((b) => { const old = list.find((o) => o.id === b.id); return old ? Object.assign(old, { name: b.name }) : { id: newId(of === 'gym' ? 'g' : 'm'), name: b.name, ...more }; });
  const gone = list.filter((o) => !next.includes(o));
  if (of === 'gym') { state.gyms = next; state.machines = state.machines.filter((m) => !gone.some((g) => g.id === m.gym)); } else state.machines = [...state.machines.filter((m) => !list.includes(m)), ...next];
  save(); return true;
}
export const canChoose = () => listOf().length > 1; // not when all but one were removed

/* ---------- the chart of one exercise ---------- */
const ALL = '*'; // every machine of a gym
const keyOf = (s) => `${s.gym || ''}|${s.machine || ''}`;
// The sessions to show, what they are called, and the places there are to choose from. It starts with the place of the last one.
export function liftPlace(x) {
  const all = sessionsOf(state, x.id), last = counted(all).at(-1), spots = [...new Map([...all.filter((s) => s.out), ...all.filter((s) => !s.out)].map((s) => [keyOf(s), s])).values()];
  if (spots.length < 2) return { list: all, name: '' };
  const seen = page().at?.endsWith(ALL) || spots.some((s) => keyOf(s) === page().at), at = seen ? page().at : keyOf(last), [gym, machine] = at.split('|'), its = (s) => (s.gym || '') === gym && (machine === ALL || (s.machine || '') === machine);
  const name = [state.gyms.length > 1 && state.gyms.find((g) => g.id === gym)?.name, machine === ALL ? 'All machines' : state.machines.find((m) => m.id === machine)?.name].filter(Boolean).join(', ');
  return { list: all.filter(its), name, at, spots, mixed: machine === ALL };
}
export const machineName = (s) => esc(state.machines.find((m) => m.id === s.machine)?.name || '');
export function openLiftPlace() {
  const x = exerciseOf(page().id, state, page().name), { at, spots } = liftPlace(x), order = manyGyms(state) ? state.gyms.map((g) => g.id) : [null], named = spots.some((s) => s.machine);
  const sub = (s) => `${setText(topSet(s.sets, s.helps), s.unit, after(s.unit))} on ${shortDay(s.date)}`, line = (key, name, text) => pick('trLiftPick', key, name, text, key === at);
  const rows = order.map((gym) => {
    const its = spots.filter((s) => s.gym === gym), g = gym && esc(state.gyms.find((y) => y.id === gym).name); if (!its.length) return '';
    if (!named) return line(keyOf(its[0]), g, sub(its[0]));
    const known = machinesOf(state, x, gym).map((m) => its.find((s) => s.machine === m.id)).filter(Boolean), kit = x.kit === 'Cable' ? 'Cable machine' : esc(x.kit);
    return `${g ? `<h3 class="tr-s tr-pl-h">${g}</h3>` : ''}${known.length > 1 ? line(`${gym || ''}|${ALL}`, 'All machines', 'On one line') : ''}${(known.length ? known : its).map((s) => line(keyOf(s), machineName(s) || kit, sub(s))).join('')}`;
  });
  openSmall('trPlace', `${sheetTop('Show on the chart')}${rows.join('')}`);
}

// Under an exercise that is new here: what it was last time somewhere else.
export function elsewhere(x) {
  const here = livePlace(state, x), s = here.gym || here.machine ? counted(sessionsOf(state, x.id).filter((y) => !samePlace(y, here))).at(-1) : null; if (!s) return '';
  const name = s.gym !== here.gym ? esc(state.gyms.find((g) => g.id === s.gym).name) : machineName(s);
  return `<p class="tr-s tr-first">First time ${s.gym !== here.gym ? 'here' : 'on this one'}. ${name}: ${setText(topSet(s.sets, s.helps), s.unit, after(s.unit))}</p>`;
}
