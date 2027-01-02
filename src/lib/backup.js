// Backups you can pick apart: choose which parts to save, and which to restore. Pure logic, no DOM.

import { newestFirst } from './cycles.js';
import { isTime } from './eaten.js';

export const PARTS = [
  ['entries', 'Body measurements'],
  ['food', 'Food logs'],
  ['meals', 'Saved meals'],
  ['foodEdits', 'Food list edits'],
  ['workouts', 'Workouts'],
  ['routines', 'Routines and exercises'],
  ['profile', 'Profile & settings'],
];

const DAY = /^\d{4}-\d\d-\d\d$/;
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
// The workouts in a file: days that hold a list, and only what is one.
const workoutDays = (x) => Object.entries(isObj(x) ? x : {}).map(([d, l]) => [d, (Array.isArray(l) ? l : []).filter((w) => isObj(w) && Array.isArray(w.exs))]).filter(([, l]) => l.length);
// Training cycles go with the workouts. Only what has a first day, and no end before it.
const cyclesIn = (j) => (Array.isArray(j.trainCycles) ? j.trainCycles : []).filter((c) => isObj(c) && c.id && DAY.test(c.start) && (c.end == null || (DAY.test(c.end) && c.end >= c.start)));
const PLACES = ['gyms', 'machines']; // these go with the workouts and with the routines
const LISTS = ['routines', 'exOwn']; // with exEdits, the part called 'routines'
const hasRoutines = (j) => LISTS.some((k) => Array.isArray(j[k]) && j[k].length) || [j.exEdits, j.exNotes].some((x) => isObj(x) && Object.keys(x).length > 0);
const notesIn = (j) => Object.fromEntries(Object.entries(isObj(j.exNotes) ? j.exNotes : {}).filter(([, t]) => typeof t === 'string' && t.trim()));
const scannedIn = (j) => Object.fromEntries(Object.entries(isObj(j.scanned) ? j.scanned : {}).filter(([k, x]) => /^\d{13}$/.test(k) && isObj(x) && typeof x.name === 'string' && Number.isFinite(x.kcal)));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// What's inside a parsed backup file (null if it isn't a kaeji backup).
export function describeBackup(j) {
  if (!isObj(j)) return null;
  const parts = [];
  if (isObj(j.entries)) parts.push({ id: 'entries', detail: plural(Object.keys(j.entries).length, 'day') });
  if (isObj(j.food)) {
    const days = Object.values(j.food).filter(Array.isArray);
    parts.push({ id: 'food', detail: `${plural(days.length, 'day')} · ${plural(days.reduce((n, d) => n + d.length, 0), 'item')}` });
  }
  if (Array.isArray(j.meals)) parts.push({ id: 'meals', detail: plural(j.meals.length, 'meal') });
  const fixed = Object.keys(isObj(j.foodEdits) ? j.foodEdits : {}).length + Object.keys(scannedIn(j)).length; // with the packets added from their label
  if (fixed) parts.push({ id: 'foodEdits', detail: plural(fixed, 'food') });
  const days = workoutDays(j.workouts);
  const cycles = cyclesIn(j).length;
  if (days.length || cycles) parts.push({ id: 'workouts', detail: [plural(days.reduce((n, [, l]) => n + l.length, 0), 'workout'), cycles && plural(cycles, 'training cycle')].filter(Boolean).join(' · ') });
  if (hasRoutines(j)) {
    const own = (j.exOwn || []).length + Object.keys(j.exEdits || {}).length, notes = Object.keys(notesIn(j)).length;
    parts.push({ id: 'routines', detail: [plural((j.routines || []).length, 'routine'), own && `${plural(own, 'exercise')} of your own or changed`, notes && plural(notes, 'exercise note')].filter(Boolean).join(' · ') });
  }
  if (isObj(j.profile)) parts.push({ id: 'profile', detail: 'your details, goals and display settings' });
  if (!parts.length) return null;
  return parts.map((p) => ({ ...p, label: PARTS.find((x) => x[0] === p.id)[1] }));
}

export function buildBackup(state, parts) {
  const out = { app: 'kaeji', v: 1, exported: new Date().toISOString(), parts };
  if (parts.includes('entries')) out.entries = state.entries;
  if (parts.includes('food')) { out.food = state.food; out.burn = state.burn || {}; } // extra burn goes with the food
  if (parts.includes('meals')) out.meals = state.meals || [];
  if (parts.includes('foodEdits')) { out.foodEdits = state.foodEdits || {}; out.scanned = state.scanned || {}; }
  if (parts.includes('workouts')) { out.workouts = state.workouts || {}; out.trainCycles = state.trainCycles || []; } // never the one still running
  if (parts.includes('workouts') || parts.includes('routines')) for (const k of PLACES) out[k] = state[k] || [];
  if (parts.includes('routines')) { for (const k of LISTS) out[k] = state[k] || []; out.exEdits = state.exEdits || {}; out.exNotes = state.exNotes || {}; }
  if (parts.includes('profile')) { out.profile = state.profile; out.ui = { ...state.ui }; delete out.ui.aiWeights; delete out.ui.aiReply; delete out.ui.exAsk; delete out.ui.past; } // not what is half done
  return out;
}

// Apply the ticked parts to `state`. mode 'merge' keeps what you have and adds what's missing;
// 'replace' swaps each ticked part for the file's. Parts you don't tick are never touched.
export function applyBackup(state, j, parts, mode) {
  const done = [];
  if (parts.includes('entries') && isObj(j.entries)) {
    if (mode === 'replace') state.entries = { ...j.entries };
    else for (const [d, e] of Object.entries(j.entries)) if (!state.entries[d]) state.entries[d] = e;
    done.push('measurements');
  }
  if (parts.includes('food') && isObj(j.food)) {
    if (mode === 'replace') state.food = { ...j.food };
    else for (const [d, items] of Object.entries(j.food)) if (Array.isArray(items) && !(state.food[d] || []).length) state.food[d] = items;
    if (isObj(j.burn)) {
      if (mode === 'replace') state.burn = { ...j.burn };
      else for (const [d, b] of Object.entries(j.burn)) if (Array.isArray(b) && !state.burn?.[d]?.length) state.burn = { ...state.burn, [d]: b };
    }
    done.push('food logs');
  }
  if (parts.includes('meals') && Array.isArray(j.meals)) {
    if (mode === 'replace') state.meals = j.meals.slice();
    else {
      const have = new Set((state.meals || []).map((m) => String(m.name).toLowerCase()));
      state.meals = [...(state.meals || []), ...j.meals.filter((m) => !have.has(String(m.name).toLowerCase()))];
    }
    done.push('saved meals');
  }
  if (parts.includes('foodEdits') && (isObj(j.foodEdits) || isObj(j.scanned))) {
    const keep = mode !== 'replace';
    state.foodEdits = { ...j.foodEdits, ...(keep && state.foodEdits) };
    state.scanned = { ...scannedIn(j), ...(keep && state.scanned) };
    done.push('food list edits');
  }
  // The workouts that stay need their gyms, so only new workouts in place of all the old ones replace those too.
  if ((parts.includes('workouts') && isObj(j.workouts)) || (parts.includes('routines') && hasRoutines(j))) for (const k of PLACES) {
    if (!Array.isArray(j[k])) continue;
    const now = mode === 'replace' && parts.includes('workouts') ? [] : state[k] || [];
    state[k] = [...now, ...j[k].filter((x) => isObj(x) && x.id && x.name && !now.some((y) => y.id === x.id))];
  }
  if (parts.includes('workouts') && isObj(j.workouts)) {
    const all = mode === 'replace' ? {} : { ...state.workouts }, have = new Set(Object.values(all).flat().map((w) => w.id));
    for (const [d, l] of workoutDays(j.workouts)) {
      const add = l.filter((w) => !have.has(w.id));
      if (add.length) all[d] = [...(all[d] || []), ...add];
    }
    state.workouts = all;
    const now = mode === 'replace' && Array.isArray(j.trainCycles) ? [] : state.trainCycles || []; // a file from before 1.67.0 has none
    state.trainCycles = newestFirst([...now, ...cyclesIn(j).filter((c) => !now.some((x) => x.id === c.id)).map((c) => ({ id: c.id, name: String(c.name || 'Training cycle').slice(0, 40), start: c.start, end: c.end || null }))]);
    done.push('workouts');
  }
  if (parts.includes('routines') && hasRoutines(j)) {
    for (const k of LISTS) {
      const now = mode === 'replace' ? [] : state[k] || [], have = new Set(now.map((x) => x.id));
      state[k] = [...now, ...(Array.isArray(j[k]) ? j[k] : []).filter((x) => isObj(x) && x.id && !have.has(x.id))];
    }
    if (isObj(j.exNotes)) state.exNotes = { ...notesIn(j), ...(mode === 'replace' ? {} : state.exNotes) }; // a file from before 1.75.0 has none
    state.exEdits = { ...(isObj(j.exEdits) ? j.exEdits : {}), ...(mode === 'replace' ? {} : state.exEdits) };
    done.push('routines and exercises');
  }
  if (parts.includes('profile') && isObj(j.profile)) {
    state.profile = { ...state.profile, ...j.profile };
    if (isObj(j.ui)) state.ui = { ...state.ui, ...j.ui };
    done.push('profile & settings');
  }
  return done;
}

const q = (s) => `"${String(s ?? '').replace(/"/g, "'")}"`;
export function foodCsv(food) {
  const lines = ['date,meal,food,grams,kcal,protein_g,carbs_g,fat_g,time_eaten'];
  for (const d of Object.keys(food).sort()) for (const x of food[d]) lines.push([d, x.meal, q(x.name), x.g ?? '', x.kcal ?? '', x.p ?? '', x.c ?? '', x.f ?? '', isTime(x.t) ? x.t : ''].join(','));
  return lines.join('\n');
}
