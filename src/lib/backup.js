// Backups you can pick apart: choose which parts to save, and which to restore. Pure logic, no DOM.

export const PARTS = [
  ['entries', 'Body measurements'],
  ['food', 'Food logs'],
  ['meals', 'Saved meals'],
  ['foodEdits', 'Food list edits'],
  ['profile', 'Profile & settings'],
];

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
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
  if (isObj(j.foodEdits) && Object.keys(j.foodEdits).length) parts.push({ id: 'foodEdits', detail: plural(Object.keys(j.foodEdits).length, 'food') });
  if (isObj(j.profile)) parts.push({ id: 'profile', detail: 'your details, goals and display settings' });
  if (!parts.length) return null;
  return parts.map((p) => ({ ...p, label: PARTS.find((x) => x[0] === p.id)[1] }));
}

export function buildBackup(state, parts) {
  const out = { app: 'kaeji', v: 1, exported: new Date().toISOString(), parts };
  if (parts.includes('entries')) out.entries = state.entries;
  if (parts.includes('food')) { out.food = state.food; out.burn = state.burn || {}; } // extra burn goes with the food
  if (parts.includes('meals')) out.meals = state.meals || [];
  if (parts.includes('foodEdits')) out.foodEdits = state.foodEdits || {};
  if (parts.includes('profile')) { out.profile = state.profile; out.ui = { ...state.ui }; delete out.ui.aiWeights; delete out.ui.aiReply; } // not the half-typed AI text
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
  if (parts.includes('foodEdits') && isObj(j.foodEdits)) {
    if (mode === 'replace') state.foodEdits = { ...j.foodEdits };
    else state.foodEdits = { ...j.foodEdits, ...(state.foodEdits || {}) };
    done.push('food list edits');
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
  const lines = ['date,meal,food,grams,kcal,protein_g,carbs_g,fat_g'];
  for (const d of Object.keys(food).sort()) for (const x of food[d]) lines.push([d, x.meal, q(x.name), x.g ?? '', x.kcal ?? '', x.p ?? '', x.c ?? '', x.f ?? ''].join(','));
  return lines.join('\n');
}
