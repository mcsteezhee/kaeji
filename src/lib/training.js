// Training: exercises, last time, new bests, sets per muscle and the workout clock. Pure logic, no DOM.
// st is the saved state (lib/store.js, where the shapes are written down). Weights are in kg.
import { EXERCISES, POPULAR_COUNT } from '../data/exercises.js';
import { GROUPS, MUSCLES } from '../data/muscles.js';
import { addDays, daysBetween } from './calc.js';
import { isTime, nowTime, timeText } from './eaten.js';
import { LIMIT, matchScore, norm } from './foods.js';
import { fromUnit, toUnit, unitsOf } from './units.js';

export const PART = Object.fromEntries(MUSCLES.map((m) => [m.id, m]));
export const KITS = ['Barbell', 'Dumbbells', 'Machine', 'Cable', 'Smith machine', 'Bodyweight', 'Kettlebell', 'Band', 'Other'];
// Other equipment can have a name of its own, which is then the kit. A name from the list is that one.
export const namedKit = (text) => { const t = text.trim().replace(/\s+/g, ' ').slice(0, 30); return KITS.find((k) => k.toLowerCase() === t.toLowerCase()) || t || 'Other'; };
export const kitOf = (e) => (KITS.includes(e.kit) ? e.kit : 'Other');
export const COUNTS = [['wr', 'Weight and reps'], ['r', 'Reps only'], ['t', 'Time held']];
export const PERS = [['total', 'Total'], ['hand', 'Each hand'], ['side', 'Each side']]; // what a weight stands for
// Equipment that comes in ones and twos: what one is called, and two.
export const PIECES = { Dumbbells: ['dumbbell', 'dumbbells'], Kettlebell: ['kettlebell', 'kettlebells'], Cable: ['cable', 'cables'] };
export const REST = 120, WARM_REST = 60, SETS = 3; // what an exercise starts with in a routine

/* ---------- exercises ---------- */
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
const POPULAR = new Set(EXERCISES.slice(0, POPULAR_COUNT).map((e) => e.id));
const HOLD = /plank|^[lv]-sit|lever$|^flag$|^handstand$|^side bridge$|^isometric chest|^dead hang$|^wall sit$|^hollow hold$/i, MOVES = / with | to |tap|push-up|\bhip\b/i;
// How an exercise from the list is counted until someone changes it.
const countOf = (e) => (HOLD.test(e.name) && !MOVES.test(e.name) ? 't' : e.kit === 'Bodyweight' ? 'r' : 'wr');

// Done with one arm or leg at a time: as someone said (sided), as the list says, or by its name. One logged set is then both sides.
export const oneSided = (e) => e.sided ??  /\b(one|single)[- ](arm|leg|hand)|unilateral/i.test(e.name || '');
// What the weight of an exercise stands for. Each side can also be a count of its own ('side'), from before this was asked.
// per is only kept where it isn't the usual: each hand with two dumbbells (or two kettlebells or cables, where the list says so),
// each side with one arm or leg at a time, else all of it.
const usualPer = (e) => (e.kit === 'Dumbbells' && !e.one && !/\b(one|single)[- ](arm|hand)/i.test(e.name || '') ? 'hand' : oneSided(e) ? 'side' : e.two && PIECES[e.kit] ? 'hand' : 'total');
export const perOf = (e) => (e.count === 'side' ? 'side' : e.count === 'wr' && ['hand', 'total'].includes(e.per) ? e.per : usualPer(e));
// How many times the weight of a set was lifted: twice when it is only one hand's or one side's.
export const timesOf = (e) => (perOf(e) === 'total' ? 1 : 2);
export const withPer = ({ per: _, ...e }, per) => ({ ...e, count: 'wr', ...(per !== usualPer(e) && (per === 'side' ? { count: 'side' } : { per })) });
// Both sides together, or one at a time? Asked for everything but dumbbells, kettlebells and cables, where it is how many of them.
export const byPiece = (e) => !!PIECES[e.kit] && ['wr', 'side'].includes(e.count);
export const oneWay = (e) => e.count === 'side' || oneSided(e);
export const withWay = ({ per: _, ...e }, one) => ({ ...e, count: e.count === 'side' ? 'wr' : e.count, sided: one });
// Exercises where the weight is help, as on an assisted pull-up machine, so less of it is harder. Your own say so with helps, which also
// overrules the list. In SELF you lift all of yourself, so what you lifted is your weight without the help. A band gives less help at the
// top, and in the others only a part of you moves.
const SELF = new Set(['ex-0017', 'ex-0015', 'ex-1431', 'ex-1432', 'ex-0572', 'ex-0009', 'ex-0019', 'ex-2364']), HELPS = new Set([...SELF, 'ex-0970', 'ex-0971', 'ex-3235']);
export const canHelp = (e) => ['wr', 'side'].includes(e.count) && !['Barbell', 'Dumbbells', 'Kettlebell', 'Smith machine'].includes(e.kit);
export const helpsYou = (e) => canHelp(e) && (e.helps ?? HELPS.has(e.id));
export const liftsSelf = (e) => helpsYou(e) && SELF.has(e.id);
// Left and right can only differ where each has a weight of its own, or its own turn.
export const canSplit = (e) => (byPiece(e) ? perOf(e) !== 'total' : oneWay(e));
// For the unit of a weight: "kg a side" is only said of a machine or bar set to it. One dumbbell, kettlebell or cable, or a one-arm lift, needs no word for it.
export const saidPer = (e) => (perOf(e) === 'side' && (PIECES[e.kit] || e.count !== 'side') ? 'total' : perOf(e));

function edited(st, base) {
  const x = st.exEdits?.[base.id], e = { ...base, count: countOf(base) };
  if (!x) return e;
  if (oneSided(base)) e.sided = true; // still so with a name that doesn't say it
  // The list's name still finds it after it was renamed.
  return { ...e, ...x, edited: true, aka: x.name ? [...(base.aka || []), base.name] : base.aka };
}
const mine = (e) => ({ help: [], count: 'wr', ...e, own: true });
// One exercise, with the user's changes. name: what a workout calls it, for one that was deleted since.
export function exerciseOf(id, st, name = '') {
  const own = (st.exOwn || []).find((e) => e.id === id); if (own) return mine(own);
  const base = BY_ID.get(id); if (base) return edited(st, base);
  return { id, name: name || 'Exercise', kit: '', main: [], help: [], count: 'wr', gone: true };
}
export const originalOf = (id) => { const e = BY_ID.get(id); return e ? { ...e, count: countOf(e) } : null; };
export const allExercises = (st) => [...(st.exOwn || []).map(mine), ...EXERCISES.map((e) => edited(st, e))];

const same = (a, b) => (Array.isArray(a) ? a.length === b.length && a.every((x) => b.includes(x)) : a === b);
// Only what differs from the list, or null when nothing does.
export function exerciseEdit(base, e) {
  const out = {};
  for (const k of ['name', 'kit', 'main', 'help', 'count', 'per', 'sides']) if (!same(base[k], e[k])) out[k] = e[k];
  if (oneSided(base) !== oneSided(e)) out.sided = oneSided(e);
  if (helpsYou(base) !== helpsYou(e)) out.helps = helpsYou(e);
  return Object.keys(out).length ? out : null;
}

// Every name an exercise can be found by. The last one has it all in it, so "cable lats" works. Kept, as searching runs on every letter.
const found = new Map();
function namesOf(e) {
  const parts = [...e.main, ...e.help].filter((m) => PART[m]), id = JSON.stringify([e.id, e.name, e.kit, parts]);
  if (!found.has(id)) found.set(id, [e.name, ...(e.aka || []), [e.name, ...(e.aka || []), e.kit, ...parts.map((m) => PART[m].name), ...new Set(e.main.map((m) => PART[m]?.group))].join(' ')].map(norm));
  return found.get(id);
}
// group: a body part, for exercises that mainly train it. part: a muscle, main or helping. total is how many match in all.
export function searchExercises(st, { q = '', group = null, part = null } = {}, limit = LIMIT) {
  const phrase = norm(q), words = phrase.split(' ');
  let all = allExercises(st).filter((e) => (!group || e.main.some((m) => PART[m]?.group === group)) && (!part || e.main.includes(part) || e.help.includes(part)));
  if (phrase) {
    all = all.map((e) => { const s = matchScore(namesOf(e), words, phrase); return [s && s + (POPULAR.has(e.id) || e.own ? 3 : 0), e]; })
      .filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  } else if (part) all.sort((a, b) => b.main.includes(part) - a.main.includes(part));
  return { list: all.slice(0, limit), total: all.length };
}

/* ---------- names of muscles ---------- */
const lower = (list) => list.map((x, i) => (i ? x.toLowerCase() : x));
const WHOLE = ['Chest', 'Quads', 'Hamstrings', 'Calves']; // said in one word when all of it is there
// "Lats, glute max, rhomboids", with "and 3 more" past n.
export function partNames(ids, n = 99) {
  const known = [...new Set(ids)].filter((m) => PART[m]);
  const whole = WHOLE.filter((g) => MUSCLES.every((m) => m.group !== g || known.includes(m.id)));
  const x = lower([...new Set(known.map((m) => (whole.includes(PART[m].group) ? PART[m].group : PART[m].name)))]);
  return x.length > n + 1 ? `${x.slice(0, n).join(', ')} and ${x.length - n} more` : x.join(', ');
}
// A routine's main muscles, those of the group with the most sets first, so its small picture shows what it is mostly for.
export function mostTrained(exs, find) {
  const sets = {}, group = (m) => PART[m]?.group, all = exs.map((e) => [find(e).main, +e.sets || 0]);
  for (const [main, n] of all) for (const g of new Set(main.map(group))) sets[g] = (sets[g] || 0) + n;
  return [...new Set(all.flatMap(([main]) => main))].sort((a, b) => sets[group(b)] - sets[group(a)]);
}
export const groupNames = (ids) => lower([...new Set(ids.map((m) => PART[m]?.group).filter(Boolean))]).join(', ');
// All parts of some exercises: main ones, and those that only help.
export function partsIn(list) {
  const main = [...new Set(list.flatMap((e) => e.main))];
  return { main, help: [...new Set(list.flatMap((e) => e.help))].filter((m) => !main.includes(m)) };
}

/* ---------- sets ---------- */
/* Warm-ups are in a list of their own beside an exercise's sets: warm: [{ w, r }], or t in place of r. So nothing that goes by the sets
   (totals, muscles, bests, charts, last time) counts them. Where one set is meant by its number and side, WARM as the side is a warm-up. */
export const WARM = 'W';
export const isWarm = (side) => side === WARM;
export const setAt = (e, b, side) => (isWarm(side) ? e.warm?.[b] : side ? e.sets[b]?.[side] : e.sets[b]);
const kg = (s) => +s.w || 0;
export const amount = (s) => +(s.t ?? s.r) || 0; // reps, or seconds
// helps: the weight is help, so less is more. No weight is then no help at all.
const more = (a, b, helps) => (helps ? kg(a) < kg(b) : kg(a) > kg(b)) || (kg(a) === kg(b) && amount(a) > amount(b));
/* Left and right logged apart. Such a set is still one set: { w, r, L: { w, r }, R: { w, r } }, where its own w and r are the weaker
   side's, so bests and charts go by that one. A side that was skipped isn't there. An exercise has sides when this is on for it:
   the side to start with, 'L' or 'R', and twice ('LL') for someone who does all sets of one side first. */
export const SIDES = { L: 'Left', R: 'Right' };
export const otherSide = (k) => (k === 'L' ? 'R' : 'L');
export const sidesOf = (sides) => [sides[0], otherSide(sides[0])];
export const isSplit = (s) => !!(s.L || s.R);
export const sideOf = (s, k) => s[k] || (isSplit(s) ? null : s); // one from before is the same on both
// Makes a set's own numbers those of its weaker side again.
export function syncSides(s) {
  const all = [s.L, s.R].filter(Boolean), did = all.filter((x) => x.done !== false), low = did.reduce((m, x) => (!m || more(m, x) ? x : m), null);
  s.w = low?.w ?? null; delete s.t; s.r = null;
  if (low?.t != null) { s.t = low.t; delete s.r; } else if (low) s.r = low.r;
  if ('done' in s) s.done = all.every((x) => x.done);
}
export const ticked = (s) => !!(s.done || s.L?.done || s.R?.done); // also when only one side is
// The heaviest set, and of those the one with the most reps. Without weight that is the most reps, or the longest.
// helps: the one with the least help.
export const topSet = (sets, helps) => (helps ? sets.map(needier) : sets).reduce((m, s) => (!m || more(s, m, helps) ? s : m), null);
// A set goes by its weaker side. Where the weight is help, that is the one that needed the most.
export const needier = (s) => { const [a, b] = [s.L, s.R].filter(Boolean); return a && b ? { ...s, ...(more(a, b, true) ? b : a) } : s; };
// The unit an exercise was done in: 'kg', 'lb' or 'none', for a machine that doesn't say. Weights are kept in kg, and as the plain
// number without a unit. A workout keeps the gym's unit of that day, and an exercise its own only where that is another one.
const known = (u) => (['kg', 'lb', 'none'].includes(u) ? u : null);
export const gymUnit = (st) => unitsOf(st.profile || {}).gym;
export const unitIn = (st, w, e) => known(e.unit) || known(w?.unit) || gymUnit(st);
const bare = (x) => x?.unit === 'none';
// A weight without a unit can't be held against one in kg or lb.
export const comparable = (a, b) => bare(a) === bare(b);
// What an exercise starts in: as it is in the running workout, else as last time. undefined for the gym's unit.
export function nextUnit(st, ex) {
  const now = st.live?.exs.find((e) => e.ex === ex), u = known(now ? now.unit : counted(sessionsOf(st, ex)).at(-1)?.own);
  return u && u !== gymUnit(st) ? u : undefined;
}
// Another unit for an exercise in one workout. The numbers stay as they were typed: 80 kg becomes 80 lb.
export function switchUnit(st, w, ex, unit) {
  for (const e of w.exs.filter((x) => x.ex === ex)) {
    const was = unitIn(st, w, e);
    for (const s of [...e.sets, ...(e.warm || [])].flatMap((x) => [x, x.L, x.R])) if (s?.w != null) s.w = readWeight(showWeight(s.w, was), unit);
    if (unit === (known(w.unit) || gymUnit(st))) delete e.unit; else e.unit = unit;
  }
}
// Everything lifted in some exercises of a workout, in kg, with both dumbbells, kettlebells or cables. Those without a unit can't be added up, and help wasn't lifted.
export const lifted = (st, exs) => exs.reduce((n, e) => { const x = exerciseOf(e.ex, st, e.name); return n + (bare(e) || helpsYou(x) ? 0 : volume(e.sets, timesOf(x))); }, 0);
// times: see timesOf. With left and right apart, it is what each side did.
export const volume = (sets, times = 1) => sets.reduce((n, s) => n + (isSplit(s) ? volume([s.L, s.R].filter(Boolean)) : s.t == null ? kg(s) * amount(s) * times : 0), 0);
// Sets in a row with the same weight go together: [[a, b], [c]], in the order they were done.
export const runs = (sets) => sets.reduce((l, s) => { const at = l.at(-1); if (at && kg(at[0]) === kg(s) && (at[0].t == null) === (s.t == null)) at.push(s); else l.push([s]); return l; }, []);
export const oneRepMax = (w, r) => (r === 1 ? w : r > 0 ? Math.round(w * (1 + r / 30) * 2) / 2 : 0);

/* ---------- gyms and machines ---------- */
/* A machine or a cable feels different elsewhere, so its last weights, bests and chart are kept for each gym, and for each machine that
   was given a name. A place is { gym, machine }, ids or null. Everything else is the same everywhere: no place. With one gym there is
   nothing to keep apart. What was done before a gym or a machine had a name counts as the first one. */
export const perGym = (x) => ['Machine', 'Cable', 'Smith machine'].includes(x.kit);
export const manyGyms = (st) => (st.gyms || []).length > 1;
// The gym of a workout, or of a machine.
export const gymOf = (st, w) => (manyGyms(st) ? (st.gyms.find((g) => g.id === w?.gym) || st.gyms[0]).id : null);
// One cable or Smith machine is used for many exercises. Any other machine is for its own.
export const machineKey = (x) => (x.kit === 'Machine' ? x.id : x.kit);
export const machinesOf = (st, x, gym) => (perGym(x) ? (st.machines || []).filter((m) => m.of === machineKey(x) && gymOf(st, m) === gym) : []);
// e: the exercise in the workout w.
export function placeOf(st, x, w, e) {
  if (!perGym(x)) return { gym: null, machine: null };
  const gym = gymOf(st, w), all = machinesOf(st, x, gym);
  return { gym, machine: (all.find((m) => m.id === e?.machine) || all[0])?.id || null };
}
export const samePlace = (a, b) => (a.gym || null) === (b.gym || null) && (a.machine || null) === (b.machine || null);
// In the running workout. A machine that wasn't chosen is the one used last in this gym.
export function livePlace(st, x) {
  const e = st.live.exs.find((y) => y.ex === x.id), at = placeOf(st, x, st.live, e);
  if (!at.machine || at.machine === e?.machine) return at;
  return { ...at, machine: counted(sessionsOf(st, x.id).filter((s) => s.gym === at.gym)).at(-1)?.machine || at.machine };
}
// Where the next workout is: as chosen on Home, else where the last one was.
export function nextGym(st) {
  const last = Object.keys(st.workouts || {}).sort().at(-1);
  return gymOf(st, st.gyms?.some((g) => g.id === st.ui?.gym) ? st.ui : last && st.workouts[last].at(-1));
}
// The ids of every gym and machine something was done in.
export function usedPlaces(st) {
  const ids = new Set(st.live ? [gymOf(st, st.live), ...st.live.exs.map((e) => e.machine)] : []);
  for (const w of Object.values(st.workouts || {}).flat()) { ids.add(gymOf(st, w)); for (const e of w.exs) ids.add(placeOf(st, exerciseOf(e.ex, st, e.name), w, e).machine); }
  return ids;
}

// Every time an exercise was done, oldest first. helps: its weight is help, so what compares them goes the other way. out: that workout is excluded.
export function sessionsOf(st, ex) {
  const out = [], x = exerciseOf(ex, st), helps = helpsYou(x);
  for (const date of Object.keys(st.workouts || {}).sort()) {
    for (const w of st.workouts[date]) {
      const its = (w.exs || []).filter((e) => e.ex === ex), sets = its.flatMap((e) => e.sets || []), warm = its.flatMap((e) => e.warm || []);
      if (sets.length) out.push({ date, id: w.id, routine: w.routine, name: its[0].name, note: its.map((e) => e.note).filter(Boolean).join('\n'), unit: unitIn(st, w, its[0]), own: its[0].unit, ...placeOf(st, x, w, its[0]), sets, ...(warm.length && { warm }), ...(helps && { helps }), ...(its.some((e) => isOut(w, e)) && { out: true }) });
    }
  }
  return out;
}
/* A workout can be excluded from charts and bests (out), as for an easy week or a hotel gym, or only some of its exercises. What is offered, compared, drawn or called a
   best goes by the others. It still counts as a workout and for the muscles, and it still was the last time its routine was done. */
export const isOut = (w, e) => !!(w.out || e.out);
// Its exercises that can be excluded: [{ ex, name, out }], each once. In a running workout only those with a set ticked, as the rest isn't saved.
export function outList(w) {
  const list = new Map(), live = 'start' in w;
  for (const e of w.exs) if (!list.has(e.ex) && (!live || e.sets.some(ticked))) list.set(e.ex, { ex: e.ex, name: e.name, out: isOut(w, e) });
  return [...list.values()];
}
// All of it, also when that was said of each exercise.
export const allOut = (w) => { const list = outList(w); return !!w.out || (list.length > 0 && list.every((e) => e.out)); };
// Excludes one exercise or counts it again, or with null the whole workout.
export function switchOut(w, ex) {
  const all = allOut(w), put = (e, on) => { if (on) e.out = true; else delete e.out; };
  if (ex == null) { for (const e of w.exs) delete e.out; put(w, !all); return; }
  const on = !outList(w).find((e) => e.ex === ex).out;
  for (const e of w.exs) put(e, e.ex === ex ? on : isOut(w, e));
  delete w.out;
}
// Those to go by: without the excluded ones, unless there is nothing else.
export const counted = (sessions) => (sessions.some((s) => !s.out) ? sessions.filter((s) => !s.out) : sessions);
// at: only in that place.
export const lastTime = (st, ex, at) => counted(sessionsOf(st, ex.id).filter((s) => !at || samePlace(s, at))).at(-1) || null;

// The session whose warm-ups come back: of the last two, the one with more of them. So skipping them once doesn't lose them, and
// skipping them twice in a row does. at: only in that place.
export function warmBefore(st, ex, at) {
  const [last, before] = counted(sessionsOf(st, ex).filter((s) => !at || samePlace(s, at))).slice(-2).reverse(), n = (s) => s?.warm?.length || 0;
  return n(before) > n(last) ? before : n(last) ? last : null;
}
// What a warm-up offers: the numbers it had then. Nothing for a new one.
export function suggestWarm(e, b, last, count) {
  const was = last?.warm?.[b], none = count === 'r' || count === 't' ? 0 : null;
  return { w: was && comparable(e, last) ? was.w : none, n: was?.[count === 't' ? 't' : 'r'] ?? null };
}

// Heavier than ever before, or as heavy as the heaviest with more reps in one set. A first session is never a best.
export function isBest(session, earlier) {
  const { helps } = session, top = topSet(session.sets, helps);
  const old = top && topSet(earlier.filter((s) => comparable(s, session)).flatMap((s) => s.sets).filter((s) => (s.t == null) === (top.t == null)), helps);
  return !!old && more(top, old, helps);
}
// The day something as heavy was last lifted, when that was at least three months before, for a comeback after a break. Else null: also for a
// best of all time, and for the first workout back, which has beaten nothing yet. session: with its date.
export const LONG = 91;
export function bestSince(session, earlier) {
  const { helps } = session, top = topSet(session.sets, helps), list = earlier.filter((s) => comparable(s, session)).map((s) => ({ date: s.date, top: topSet(s.sets, helps) })).filter((s) => top && (s.top.t == null) === (top.t == null));
  const i = list.findLastIndex((s) => !more(top, s.top, helps)); return i >= 0 && i < list.length - 1 && daysBetween(list[i].date, session.date) >= LONG ? list[i].date : null;
}
// Each with best, and since: see bestSince. An excluded one is neither, and beats none.
export const withBests = (sessions) => sessions.map((s, i) => { const was = sessions.slice(0, i).filter((o) => !o.out && samePlace(o, s)), best = !s.out && isBest(s, was); return { ...s, best, since: best || s.out ? null : bestSince(s, was) }; });

// The best of some sessions, for the logbook: the first one with the heaviest set. Only those that can be held against the latest, so in the same place, and no excluded ones.
export function topSession(all) {
  const sessions = all.filter((s) => !s.out), last = sessions.at(-1), timed = (s) => topSet(s.sets).t != null;
  return sessions.filter((s) => comparable(s, last) && samePlace(s, last) && timed(s) === timed(last)).reduce((m, s) => (!m || more(topSet(s.sets, s.helps), topSet(m.sets, s.helps), s.helps) ? s : m), null);
}
// A workout's exercise that has the note, or the one a new note goes to.
export const notedIn = (w, ex) => w.exs.find((e) => e.ex === ex && e.note) || w.exs.find((e) => e.ex === ex);

/* ---------- sets per muscle ---------- */
// { part id: sets }, from one day to another. A set counts 1 for every main part and a half for every helping one, or nothing for those without help.
export function muscleSets(st, from, to, help = true) {
  const n = {};
  for (const [d, list] of Object.entries(st.workouts || {})) {
    if (d < from || d > to) continue;
    for (const e of list.flatMap((w) => w.exs || [])) {
      const x = exerciseOf(e.ex, st, e.name), sets = (e.sets || []).length;
      for (const m of x.main) n[m] = (n[m] || 0) + sets;
      if (help) for (const m of x.help) n[m] = (n[m] || 0) + sets / 2;
    }
  }
  return n;
}
// The same for the groups: { Chest: sets }. A set counts once for a group, however many of its muscles it trains.
export function groupSets(st, from, to, help = true) {
  const n = {}, groups = (ids) => new Set(ids.map((m) => PART[m]?.group).filter(Boolean));
  for (const [d, list] of Object.entries(st.workouts || {})) {
    if (d < from || d > to) continue;
    for (const e of list.flatMap((w) => w.exs || [])) {
      const x = exerciseOf(e.ex, st, e.name), sets = (e.sets || []).length, main = groups(x.main);
      for (const g of main) n[g] = (n[g] || 0) + sets;
      if (help) for (const g of groups(x.help)) if (!main.has(g)) n[g] = (n[g] || 0) + sets / 2;
    }
  }
  return n;
}
// What part each is of all of them together, in whole percents that add up to 100: those cut off most get what is left over, and of two alike the first.
export function shares(n) {
  const all = Object.values(n).reduce((a, v) => a + v, 0); if (!all) return {};
  const list = Object.entries(n).map(([k, v]) => ({ k, p: Math.floor((v / all) * 100), rest: ((v / all) * 100) % 1 })), left = 100 - list.reduce((a, x) => a + x.p, 0);
  [...list].sort((a, b) => b.rest - a.rest).slice(0, left).forEach((x) => { x.p++; });
  return Object.fromEntries(list.map((x) => [x.k, x.p]));
}
// 0 (none) to 3, against the part trained most.
export const shade = (n, most) => (!n ? 0 : n <= most * 0.34 ? 1 : n <= most * 0.67 ? 2 : 3);
export const missedParts = (n) => MUSCLES.filter((m) => !m.minor && !n[m.id]).map((m) => m.id);
export const partsByGroup = () => GROUPS.map((g) => [g, MUSCLES.filter((m) => m.group === g)]);

/* ---------- routines ---------- */
// { routine id: the day it was last done }
export function lastDone(workouts) {
  const out = {};
  for (const d of Object.keys(workouts || {}).sort()) for (const w of workouts[d]) if (w.routine) out[w.routine] = d;
  return out;
}
// The one picked on Home, else the routine done longest ago. One that was never done comes first.
export function nextUp(st) {
  const last = lastDone(st.workouts), ready = (st.routines || []).filter((r) => r.exs.length);
  return ready.find((r) => r.id === st.ui?.next) || ready.reduce((a, r) => (!a || (last[r.id] || '') < (last[a.id] || '') ? r : a), null) || st.routines?.[0] || null;
}
export const setsIn = (st, from, to) => Object.entries(st.workouts || {}).reduce((n, [d, l]) => n + (d >= from && d <= to ? l.reduce((m, w) => m + w.exs.reduce((k, e) => k + e.sets.length, 0), 0) : 0), 0);
export const workoutsIn = (st, from, to) => Object.entries(st.workouts || {}).reduce((n, [d, l]) => n + (d >= from && d <= to ? l.length : 0), 0);

/* ---------- the running workout ---------- */
const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const clock = (secs) => { const h = Math.floor(secs / 3600), m = Math.floor(secs / 60) % 60; return `${h ? `${h}:${pad(m)}` : m}:${pad(secs % 60)}`; };

const blank = () => ({ w: null, r: null, done: false });
export const blankSet = (sides) => (sides ? { ...blank(), L: blank(), R: blank() } : blank());
// An exercise in the running workout. warm: how many warm-ups it starts with. keep: its note from the routine, note: today's. The one that shows everywhere is in exNotes (lib/notes.js).
export const liveExercise = (e, { sets = SETS, rest = REST, note = '', unit, warm = 0, warmRest } = {}) => ({ ex: e.id, name: e.name, note: '', keep: note, rest, ...(warmRest != null && { warmRest }), ...(warm && { warm: Array.from({ length: warm }, blank) }), ...(unit && { unit }), ...(e.sides && { sides: e.sides }), sets: Array.from({ length: sets }, () => blankSet(e.sides)) });
// Another exercise in the place of one, for today. Sets already ticked were really done, so they stay with the one they were done on.
// When the routine asked for the old one, the new one remembers it (instead), for the logbook. Swapped back, it has its note from the routine again.
export function swapExercise(live, a, e, routine, unit, warm) {
  const old = live.exs[a], did = old.sets.filter(ticked), kept = old.instead?.ex === e.id && routine?.exs.find((x) => x.ex === e.id), next = liveExercise(e, { sets: Math.max(1, old.sets.length - did.length), rest: old.rest, note: kept ? kept.note : '', unit, warmRest: old.warmRest, warm: did.length ? 0 : warm });
  const plan = old.instead || (routine?.exs.some((x) => x.ex === old.ex) ? { ex: old.ex, name: old.name } : null);
  if (plan && plan.ex !== e.id) next.instead = plan;
  for (const s of did) if (!s.done) { for (const k of ['L', 'R']) if (!s[k].done) delete s[k]; syncSides(s); } // the side that wasn't done is left out
  if (did.length) { old.sets = did; live.exs.splice(a + 1, 0, next); live.open = a + 1; } else live.exs[a] = next;
}
// The set to do next, and which side of it: { b, side }. b is -1 when all are done. Warm-ups come first, until a set is done.
export function nextAt(e, sides = e.sides) {
  const warm = e.sets.some(ticked) ? -1 : (e.warm || []).findIndex((s) => !s.done);
  if (warm >= 0) return { b: warm, side: WARM };
  if (!e.sides) return { b: e.sets.findIndex((s) => !s.done) };
  const order = sidesOf(sides), open = (b, side) => e.sets[b][side] && !e.sets[b][side].done, all = e.sets.map((_, b) => b);
  const ways = sides[1] ? order.flatMap((side) => all.map((b) => ({ b, side }))) : all.flatMap((b) => order.map((side) => ({ b, side })));
  return ways.find((x) => open(x.b, x.side)) || { b: -1 };
}
// One side of a set is done. Gives the exercise's sides from now on, and whether the rest starts: after both, or after each for one side first.
export function tickSide(e, b, side, set, sides = e.sides) {
  const s = e.sets[b], o = otherSide(side), waits = (x) => x[o] && !x[o].done, first = e.sets.some(ticked) ? sides[0] : side;
  Object.assign(s[side], set, { done: true }); syncSides(s);
  let stay = !!sides[1];
  if (waits(s)) stay ||= e.sets.some((x) => x !== s && x[side]?.done && waits(x));
  else if (!b && e.sets.length > 1 && !e.sets.slice(1).some(ticked)) stay = false;
  return { sides: first.repeat(stay ? 2 : 1), rest: s.done || stay };
}
// Turns left and right on (sides) or off for an exercise in the running workout. What was ticked stays ticked.
export function splitLive(e, sides) {
  if (!!e.sides === !!sides) return;
  if (sides) e.sides = sides; else delete e.sides;
  for (const s of e.sets) { if (sides) { const x = { ...s }; s.L = { ...x }; s.R = { ...x }; } else { const did = ticked(s); syncSides(s); delete s.L; delete s.R; s.done = did; } }
}
// Leaves out the next set (or warm-up) of an exercise for today, and the exercise with it when that was its only one. With one side done, only the other.
export function skipSet(live, a, sides) {
  const { exs } = live, { sets } = exs[a], { b, side } = nextAt(exs[a], sides), s = sets[b];
  if (isWarm(side)) { exs[a].warm.splice(b, 1); return; }
  if (ticked(s)) { delete s[side]; syncSides(s); } else sets.splice(b, 1);
  if (!sets.length) { exs.splice(a, 1); if (live.open > a || live.open === exs.length) live.open--; }
  if (exs.every((e) => e.sets.every((s) => s.done))) live.restEnd = null; // nothing left to rest for
}
export function startWorkout(st, routine, now, id) {
  return {
    id, routine: routine.id, name: routine.name.trim() || 'Untitled', note: '', ...(manyGyms(st) && { gym: nextGym(st) }),
    exs: routine.exs.map((e) => liveExercise(exerciseOf(e.ex, st), { ...e, unit: nextUnit(st, e.ex), warm: warmBefore(st, e.ex)?.warm.length })), start: now, pausedAt: null, pausedMs: 0, restEnd: null, open: 0, at: null,
  };
}
// Both in seconds, from the saved times. Counting ticks would stop when the phone locks.
export const elapsed = (live, now) => Math.max(0, Math.floor(((live.pausedAt ?? now) - live.start - live.pausedMs) / 1000));
export const restLeft = (live, now) => (live.restEnd ? Math.max(0, Math.ceil((live.restEnd - (live.pausedAt ?? now)) / 1000)) : 0);
export const warmRest = (e) => e.warmRest ?? WARM_REST;
// Another rest time for one exercise, or for its warm-ups. A rest that is running after it gets longer or shorter with it.
export function changeRest(live, a, secs, now, warm = false) {
  const e = live.exs[a], by = secs - (warm ? warmRest(e) : e.rest); e[warm ? 'warmRest' : 'rest'] = secs;
  if (live.restEnd && live.restEx === e.ex && !!live.restWarm === warm) moveRest(live, secs ? by : -Infinity, now);
}
// Seconds more or less on the running rest. At nothing, it is over without the alert.
export function moveRest(live, by, now) {
  const left = restLeft(live, now) + by;
  if (left <= 0) live.restEnd = null; else { live.restEnd += by * 1000; live.restFor = Math.max(left, live.restFor + by); }
}
// The usual rest. Exercises that had the old one get the new one, and those with a time of their own keep it.
export function setUsualRest(st, secs) {
  const was = st.profile.restSecs; st.profile.restSecs = secs;
  for (const { exs } of [...st.routines, ...(st.live ? [st.live] : [])]) for (const e of exs) if (e.rest === was) e.rest = secs;
}
export function pauseWorkout(live, now) {
  if (live.pausedAt == null) { live.pausedAt = now; return; }
  const gone = now - live.pausedAt;
  if (live.restEnd > live.pausedAt) live.restEnd += gone;
  if (live.hold) live.hold.from += gone;
  live.pausedMs += gone; live.pausedAt = null;
}
/* ---------- a set that is held ---------- */
/* live.hold: { ex, a, b, side, from, small }, the set being timed. from: when the time starts, which is first a few seconds ahead.
   small: its screen was closed, and it goes on in the bar. */
export const HOLD_READY = 5;
export function startHold(live, a, b, side, now) {
  if (live.pausedAt != null) pauseWorkout(live, now);
  live.restEnd = null; live.over = false; live.open = a;
  live.hold = { ex: live.exs[a].ex, a, b, ...(side && { side }), from: now + HOLD_READY * 1000 };
}
// Its set: { a, b, side }, also when its exercise was moved. null once that set is done or gone.
export function holdAt(live) {
  const { ex, a, b, side } = live.hold, i = live.exs[a]?.ex === ex ? a : live.exs.findIndex((e) => e.ex === ex), s = live.exs[i] && setAt(live.exs[i], b, side);
  return s && !s.done ? { a: i, b, ...(side && { side }) } : null;
}
// Whole seconds, below 0 while getting ready: -5, -4…
export const holdSecs = (live, now) => Math.floor(((live.pausedAt ?? now) - live.hold.from) / 1000);
// Ends it, and says how long it was. 0 when it hadn't started.
export function stopHold(live, now) { const secs = Math.max(0, holdSecs(live, now)); delete live.hold; return secs; }
// Where counting down starts: the time that was set for this exercise, else last time's in fives, so a second too many isn't asked for again.
export const downFrom = (set, last) => set ?? (last ? Math.max(5, Math.floor(last / 5) * 5) : 30);

// What an untouched set offers: the weight of today's set before it, else last time's, with last time's reps. null where there is nothing to go by.
// side: for one side, by what that side did. The weight of the other side just now goes for it too, unless they differed before.
export function suggest(e, i, last, count, side) {
  if (side) {
    const of = (x, k) => x && { ...x, sets: x.sets.map((s) => sideOf(s, k) || s) }, o = otherSide(side), v = suggest(of(e, side), i, of(last, side), count), now = e.sets[i][o]?.w;
    return now != null && (v.w == null || v.w === suggest(of(e, o), i, of(last, o), count).w) ? { ...v, w: now } : v;
  }
  const k = count === 't' ? 't' : 'r', was = last?.sets[i] || last?.sets.at(-1), prev = e.sets.slice(0, i).findLast((s) => s.w != null && s[k] != null);
  const n = was?.[k] ?? prev?.[k] ?? null;
  return { w: prev?.w ?? (comparable(e, last || e) ? was?.w : null) ?? (count === 'r' || count === 't' ? 0 : null), n };
}
export const setsDone = (live) => live.exs.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
export const setsAll = (live) => live.exs.reduce((n, e) => n + e.sets.length, 0);
// The workout to save: only what was ticked. st: to keep the gym and the machines with it.
export function finishWorkout(live, now, unit, st) {
  const on = (e) => (st ? livePlace(st, exerciseOf(e.ex, st, e.name)).machine : e.machine);
  const one = (s) => (s.t != null ? { w: kg(s), t: s.t } : { w: kg(s), r: s.r });
  const keep = (s) => ({ ...one(s), ...(s.L?.done && { L: one(s.L) }), ...(s.R?.done && { R: one(s.R) }) });
  return {
    id: live.id, routine: live.routine, name: live.name, secs: elapsed(live, now), ...(live.start && { began: nowTime(new Date(live.start)) }), note: live.note.trim(), ...(live.out && { out: true }), ...(unit && { unit }), ...(st && manyGyms(st) && { gym: gymOf(st, live) }),
    exs: live.exs.map((e) => ({ ex: e.ex, name: e.name, note: e.note, ...(e.out && { out: true }), ...(on(e) && { machine: on(e) }), ...(e.unit && { unit: e.unit }), ...(e.instead && { instead: e.instead }), ...(e.warm?.some(ticked) && { warm: e.warm.filter(ticked).map(one) }), sets: e.sets.filter(ticked).map(keep) })).filter((e) => e.sets.length),
  };
}

/* ---------- a workout from an earlier day ---------- */
// What an exercise was done with the time before that day, in the same place. w: the workout being filled in.
export const lastBefore = (st, x, w, e) => { const at = placeOf(st, x, w, e); return counted(sessionsOf(st, x.id).filter((s) => s.date <= w.date && samePlace(s, at))).at(-1) || null; };
// An exercise to fill in, on the machine and in the unit of the time before.
export function fillExercise(st, x, w, sets) {
  const gym = perGym(x) ? gymOf(st, w) : null, last = counted(sessionsOf(st, x.id).filter((s) => s.date <= w.date && (s.gym || null) === gym)).at(-1), unit = known(last?.own);
  return { ...liveExercise(x, { sets, unit: unit && unit !== w.unit ? unit : undefined }), ...(last?.machine && { machine: last.machine }) };
}
// A workout that was done without kaeji: like a running one, with its day, and without a clock, a rest or warm-ups.
// began: "HH:MM", or null when it isn't known. secs: 0 when it isn't.
export function fillWorkout(st, routine, { date, began = null, secs = 0 }, id) {
  const before = Object.keys(st.workouts || {}).filter((d) => d <= date).sort().at(-1);
  const w = { id, routine: routine.id, name: routine.name.trim() || 'Untitled', note: '', date, began, secs, unit: gymUnit(st), ...(manyGyms(st) && { gym: gymOf(st, before && st.workouts[before].at(-1)) }) };
  return { ...w, exs: routine.exs.map((e) => fillExercise(st, exerciseOf(e.ex, st), w, e.sets)) };
}
// To save: only what was ticked.
export const filled = (w) => ({ ...finishWorkout({ ...w, start: 0, pausedAt: 0, pausedMs: 0 }, 0, w.unit), secs: w.secs, ...(w.began && { began: w.began }), ...(w.gym && { gym: w.gym }) });

// How long it took: "58 min", "1 hr 4 min". Nothing for less than a minute, as when it wasn't timed.
export function lengthText(secs) {
  const min = Math.round((secs || 0) / 60), h = Math.floor(min / 60), m = min % 60;
  return !min ? '' : !h ? `${m} min` : `${h} hr${m ? ` ${m} min` : ''}`;
}
// When it started and how long it took, with only what is known. lang: for tests, else as the phone writes a time.
export const timeLine = (w, lang) => [isTime(w.began) && timeText(w.began, lang), lengthText(w.secs)].filter(Boolean).join(', ');
// The workouts of one day, the first one first. Only when every one has a time, else they stay as they were logged.
export const inOrder = (day) => (day.every((w) => isTime(w.began)) ? [...day].sort((a, b) => a.began.localeCompare(b.began)) : day);

/* ---------- every routine at once ---------- */
// Each exercise with the days it was done, whichever routine: [{ ex, name, days }], the one done last first. all: workouts as [{ date, w }], the latest first.
export function byExercise(all) {
  const out = new Map();
  for (const d of all) for (const e of d.w.exs) { const x = out.get(e.ex); if (!x) out.set(e.ex, { ex: e.ex, name: e.name, days: [d] }); else if (x.days.at(-1) !== d) x.days.push(d); }
  return [...out.values()];
}
// Was it done outside its own routine? Not when it is in no routine now, or when that day's routine is gone.
export function elsewhereThan(routines, ex, w) {
  const has = (r) => r.exs.some((e) => e.ex === ex), day = routines.find((r) => r.id === w.routine);
  return !!day && !has(day) && routines.some(has);
}

// How many sets an exercise came to. Sets that were not ticked were skipped, but one with nothing ticked keeps them all: the workout may just have ended early.
const cameTo = (e) => e.sets.filter(ticked).length || e.sets.length;
export const routineFrom = (live) => live.exs.map((e) => ({ ex: e.ex, sets: cameTo(e), rest: e.rest, ...(e.warmRest != null && { warmRest: e.warmRest }), note: e.keep }));

// What was done in place of an exercise on earlier days, the most often first: [{ ex, name, n, last }]. last: the latest day.
export function standInsFor(st, id) {
  const by = {};
  for (const [d, l] of Object.entries(st.workouts || {})) for (const w of l) for (const e of w.exs) {
    if (e.instead?.ex !== id || exerciseOf(e.ex, st, e.name).gone) continue;
    const x = by[e.ex] ||= { ex: e.ex, name: e.name, n: 0, last: d };
    x.n++; if (d > x.last) x.last = d;
  }
  return Object.values(by).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
}
// Is there something to ask about after this workout? A swap that was done before is only for the day, so on its own it isn't a change.
export function worthAsking(st, routine, live) {
  const exs = [];
  for (const e of live.exs) {
    const usual = e.instead && standInsFor(st, e.instead.ex).some((x) => x.ex === e.ex), ex = usual ? e.instead.ex : e.ex, before = exs.at(-1);
    if (usual && before?.ex === ex) before.sets += cameTo(e); else exs.push({ ex, sets: cameTo(e) }); // swapped halfway: the sets of both
  }
  return routine.exs.map((e) => `${e.ex} ${e.sets}`).join() !== exs.map((e) => `${e.ex} ${e.sets}`).join();
}
// What was different from the routine, in the order it was done: { is: 'swap', e, of } (part: how many sets, when both were done),
// { is: 'sets', e, by }, { is: 'new', e }, { is: 'out', e } and { is: 'order' }.
export function changesOf(routine, live) {
  const plan = (id) => routine.exs.find((x) => x.ex === id), for_ = (e) => (e.instead && plan(e.instead.ex) ? e.instead : null), has = (id) => live.exs.some((e) => e.ex === id), list = [];
  for (const e of live.exs) {
    const of = for_(e), n = cameTo(e), was = plan(of ? of.ex : e.ex), both = of ? has(of.ex) : live.exs.some((x) => for_(x)?.ex === e.ex);
    if (of) list.push({ is: 'swap', e, of, ...(both && { part: n }) }); else if (!was) list.push({ is: 'new', e });
    if (was && !both && n !== was.sets) list.push({ is: 'sets', e, by: n - was.sets });
  }
  const done = [...new Set(live.exs.map((e) => for_(e)?.ex || e.ex))].filter(plan);
  for (const e of routine.exs) if (!done.includes(e.ex)) list.push({ is: 'out', e });
  if (done.join() !== routine.exs.map((e) => e.ex).filter((x) => done.includes(x)).join()) list.push({ is: 'order' });
  return list;
}
// A name for a routine made from another one: "Back day 2", or the first number that is free.
export function nextName(routines, name) {
  const had = new Set(routines.map((r) => r.name.trim().toLowerCase())), base = name.replace(/ \d+$/, '').slice(0, 55);
  let n = 2; while (had.has(`${base} ${n}`.toLowerCase())) n++;
  return `${base} ${n}`;
}

/* ---------- weights as shown and typed ---------- */
// As many decimals as it needs, up to two: 90, 92.5, 102.25.
export const showWeight = (w, unit) => String(+(toUnit(unit, +w || 0)).toFixed(2));
export const readWeight = (text, unit) => +fromUnit(unit, parseFloat(text) || 0).toFixed(4);

/* ---------- spreadsheet ---------- */
const q = (s) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
// One row per set, or two with left and right apart, with the weight in kg and as it was logged. One without a unit has no kg. Warm-ups come before an exercise's sets, with a yes behind them. started: HH:MM, where it is known. excluded: a yes on every row of what is excluded. The minutes are the whole workout's, the same on each of its rows, and empty when it wasn't timed.
export function trainingCsv(st) {
  const lines = ['date,routine,exercise,equipment,set,weight_kg,reps,seconds,note,workout_minutes,logged_weight,logged_unit,side,gym,machine,warm_up,started,excluded'], called = (list, id) => (list || []).find((y) => y.id === id)?.name;
  for (const d of Object.keys(st.workouts || {}).sort()) {
    for (const w of st.workouts[d]) {
      for (const e of w.exs) {
        const note = [e.note, w.note].filter(Boolean).join('; '), unit = unitIn(st, w, e), gym = called(st.gyms, gymOf(st, w)), machine = called(st.machines, placeOf(st, exerciseOf(e.ex, st), w, e).machine);
        const row = (warm) => (set, i) => (isSplit(set) ? ['L', 'R'].filter((k) => set[k]) : ['']).forEach((k) => { const s = set[k] || set; lines.push([d, w.name, e.name, exerciseOf(e.ex, st).kit, i + 1, s.w && unit !== 'none' ? +kg(s).toFixed(2) : '', s.r, s.t, note, w.secs ? Math.round(w.secs / 60) : '', s.w ? showWeight(s.w, unit) : '', s.w ? unit : '', SIDES[k]?.toLowerCase(), gym, machine, warm, isTime(w.began) ? w.began : '', isOut(w, e) ? 'yes' : ''].map((x) => q(String(x ?? ''))).join(',')); });
        (e.warm || []).forEach(row('yes')); e.sets.forEach(row(''));
      }
    }
  }
  return lines.join('\n');
}
// The days a range covers, counted back from today.
export const lastDays = (today, n) => [addDays(today, 1 - n), today];
