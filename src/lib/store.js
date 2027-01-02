// Kaeji · storage. Everything people log lives in this browser's localStorage. None of it is sent anywhere.

const KEY = 'kaeji:v1';

export const DEFAULT_PROFILE = {
  name: '',
  ready: false,           // the first page is done
  picks: null,            // what was picked on it, see lib/start.js; null = before there were picks, so everything
  top: null,              // the number at the top of Today: 'bf' | 'weight' | 'food' | 'gym', null = Automatic, see lib/top.js
  sex: null,              // 'male' | 'female'; null until body fat is first logged
  height: null,           // cm
  units: 'metric',        // 'metric' (kg) | 'imperial' (lb); the next two follow it while null, see lib/units.js
  lenUnit: null,          // tape measurements: 'cm' | 'in'
  heightUnit: null,       // 'cm' | 'in'
  weekStart: 1,           // 0 Sun … 6 Sat
  weighFreq: 'daily',     // 'daily' | 'weekly'
  measureFreq: 'weekly',  // 'weekly' | 'daily'
  measureDay: 0,          // when measureFreq is weekly
  weightBasis: 'week',    // weight used for fat/lean mass: 'week' average | 'trail7' | 'day'
  formula: 'metric',      // US Navy, metric (Hodgdon-Beckett) or imperial (DoD) form
  goalBF: null,
  goalW: null,            // goal weight in kg (weight-only mode)
  goalWFrom: null,        // the weight it counts from, in kg; null = the first weekly average, see goalStart in lib/top.js
  trackMode: 'full',      // 'full' (weight + tape → body fat) | 'device' (weight + body fat typed in from a scale or scan) | 'weight' (weight only)
  energyUnit: 'kcal',     // 'kcal' | 'kJ', only for showing and typing: food and goals are always stored in kcal
  decimals: 1,            // 1 or 2, for weight, fat/lean mass and body fat %
  kcalWeekStart: null,    // calorie week start day 0–6; null = follow the measurement day
  kcalGoal: null,         // daily food targets (all optional)
  pGoal: null,
  cGoal: null,
  fGoal: null,
  ai: 'chatgpt',          // which AI app the food flow opens
  age: null,              // for the calorie-target calculator
  act: 1.2,               // activity factor
  rate: -0.5,             // target weight change, kg per week
  restOn: true,           // Training: a rest starts after a ticked set
  restSecs: 120,          // the usual rest, for exercises without a time of their own
  restAlert: true,        // beeps when a rest is over
  bmrMethod: 'mifflin',   // 'mifflin' | 'katch' (uses measured lean mass)
};

const DEFAULT_UI = { range: '3m', from: null, to: null, theme: 'light' };

function fresh() {
  return { v: 1, profile: { ...DEFAULT_PROFILE }, entries: {}, food: {}, burn: {}, meals: [], foodEdits: {}, scanned: {},
    routines: [], workouts: {}, exOwn: [], exEdits: {}, exNotes: {}, gyms: [], machines: [], trainCycles: [], live: null, ui: { ...DEFAULT_UI } };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.entries) return { ...fresh(), ...s, profile: { ...DEFAULT_PROFILE, ...s.profile }, ui: { ...DEFAULT_UI, ...s.ui } };
  } catch { /* start fresh */ }
  return fresh();
}

export const state = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function replaceAll(next) {
  const f = fresh();
  state.profile = { ...f.profile, ...(next.profile || {}) };
  state.entries = next.entries || {};
  state.food = next.food || {};
  state.burn = next.burn || {};
  state.meals = next.meals || [];
  state.foodEdits = next.foodEdits || {};
  state.scanned = next.scanned || {};
  for (const k of ['routines', 'workouts', 'exOwn', 'exEdits', 'exNotes', 'gyms', 'machines', 'trainCycles', 'live']) state[k] = next[k] || f[k];
  state.ui = { ...f.ui, ...(next.ui || {}) };
  save();
}

export function eraseAll() {
  localStorage.removeItem(KEY);
  replaceAll(fresh());
}

/* Merge one day's values. A null field clears it; an undefined one is left alone. */
export function setEntry(date, patch) {
  const cur = { ...(state.entries[date] || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v === null || v === '') delete cur[k]; else cur[k] = v;
  }
  if (Object.keys(cur).length) state.entries[date] = cur; else delete state.entries[date];
}

export function deleteEntry(date) { delete state.entries[date]; }

// Ask the browser not to evict our data under storage pressure.
navigator.storage?.persist?.().catch(() => {});

/* Saved meals: [{ id, name, items: [{ name, g, kcal, p, c, f }] }] */
/* Food: { 'YYYY-MM-DD': [{ id, meal, name, g, kcal, p, c, f, src, fid?, t? }] }. t: when it was eaten, see lib/eaten.js. fid: the food-list id it came from.
   Food list edits: { [food id]: { kcal?, p?, c?, f? } }, per serving, only the numbers the user changed. */
export function addFood(date, items) {
  const day = state.food[date] || (state.food[date] = []);
  for (const it of items) day.push({ id: Math.random().toString(36).slice(2, 9), ...it });
}
export function updateFood(date, id, patch) {
  const it = (state.food[date] || []).find((x) => x.id === id);
  if (it) Object.assign(it, patch);
}
export function setFoodEdit(id, edit) {
  if (!state.foodEdits) state.foodEdits = {};
  if (edit) state.foodEdits[id] = edit; else delete state.foodEdits[id];
}
// A packet the food database doesn't have, added from its label: { [13 digits]: { name, g, kcal, p, c, f } }, for the next scan.
export function setScanned(code, { name, g, kcal, p, c, f }) { (state.scanned ||= {})[code] = { name, g, kcal, p, c, f }; }
// Undo for deleting: puts back what `before` (the day's items at the time) had, in its place. Anything logged since stays.
export function restoreFood(date, before) {
  const had = new Set(before.map((x) => x.id));
  state.food[date] = [...before, ...(state.food[date] || []).filter((x) => !had.has(x.id))];
}
export function deleteFood(date, id) {
  state.food[date] = (state.food[date] || []).filter((x) => x.id !== id);
  if (!state.food[date].length) delete state.food[date];
}

/* Extra burn: { 'YYYY-MM-DD': [{ id, kcal, note }] }. With an id it changes that one, or puts it back after a delete. */
export function setBurn(date, x) {
  const day = state.burn[date] || (state.burn[date] = []), i = day.findIndex((b) => b.id === x.id);
  if (i < 0) day.push({ id: Math.random().toString(36).slice(2, 9), ...x }); else day[i] = { ...day[i], ...x };
}
export function deleteBurn(date, id) {
  state.burn[date] = (state.burn[date] || []).filter((x) => x.id !== id);
  if (!state.burn[date].length) delete state.burn[date];
}

/* Training. Weights are in kg, whatever unit is shown.
   Routines: [{ id, name, exs: [{ ex, sets, rest, note }] }]. ex: an exercise id, rest: seconds, note: shown every time in this routine.
   warmRest: seconds after a warm-up, where it was changed.
   Workouts: { 'YYYY-MM-DD': [{ id, routine, name, secs, began?, note, exs: [{ ex, name, note, sets: [{ w, r }] }] }] }, on the day they
   started. A set held for time has t (seconds) in place of r. name is kept as it was, so a renamed or deleted exercise still reads right.
   began: when it started, "HH:MM" on the phone's own clock, so it stays the same in another time zone. Those from before 1.98.0 have none.
   out: true on a workout that is excluded from charts and bests, or on some of its exercises. See counted() in lib/training.js.
   Warm-ups are beside the sets, in warm: [{ w, r }], and count for nothing.
   With left and right apart it also has L and R, each { w, r }, and its own w and r are the weaker side's. See lib/training.js.
   instead: { ex, name } on a workout's exercise is what the routine asked for, when it was swapped that day.
   exOwn: [{ id: 'own-…', name, kit, main, help, count, per?, sides?, helps? }]. exEdits: { [exercise id]: what was changed }.
   exNotes: { [exercise id]: the note that shows wherever it is done }. See lib/notes.js.
   gyms: [{ id, name }], and machines: [{ id, name, gym, of }], of: an exercise id, 'Cable' or 'Smith machine'. A workout has gym and its exercises
   machine, both ids. Without one it is the first. See placeOf() in lib/training.js.
   trainCycles: [{ id, name, start, end }], newest first. end is null without an end date. See lib/cycles.js.
   ui.noHelp: true when sets aren't counted for muscles that only help, on Muscles and Trends.
   ui.past: a workout from an earlier day that is still being filled in. See fillWorkout() in lib/training.js.
   live: the workout that is running, or null. See startWorkout() in lib/training.js. */
export const newId = (kind) => `${kind}-${Math.random().toString(36).slice(2, 9)}`;
export function addWorkout(date, w, at = Infinity) {
  const day = state.workouts[date] || (state.workouts[date] = []);
  if (!day.some((x) => x.id === w.id)) day.splice(at, 0, w);
}
// Gives back where it was, so Undo can put it there.
export function deleteWorkout(date, id) {
  const day = state.workouts[date] || [], i = day.findIndex((x) => x.id === id);
  if (i >= 0) day.splice(i, 1);
  if (!day.length) delete state.workouts[date];
  return i;
}
