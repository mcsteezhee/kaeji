// The number at the top of Today: which one shows, and its sums. Pure logic, no DOM.
import { addDays, daysBetween, weekStartOf } from './calc.js';

export const TOPS = ['bf', 'weight', 'food', 'gym']; // in the order Automatic tries them
export const OLD_DAYS = 56; // after 8 weeks without a new body fat, Automatic goes back to the weight

const some = (o) => Object.values(o || {}).some((l) => l?.length);
// What there is to show. bf: the day of the newest reading. d: what derive() made of the entries.
export function topData(st, d) {
  return {
    bf: (st.profile.trackMode !== 'weight' && d.weeks.filter((w) => w.bf != null).at(-1)?.measDate) || null,
    weight: d.weeks.some((w) => w.w != null),
    food: !!st.profile.kcalGoal || some(st.food),
    gym: some(st.workouts) || (st.routines || []).some((r) => r.exs?.length),
  };
}
// A choice always wins, unless it has nothing to show. null: nothing is logged yet.
export function pickTop(choice, has, today) {
  if (TOPS.includes(choice) && has[choice]) return choice;
  return TOPS.find((k) => has[k] && !(k === 'bf' && has.weight && daysBetween(has.bf, today) > OLD_DAYS)) || null;
}

// How far along a goal weight is, down or up from where it started: see goalStart. Without a start, that is the first weekly average.
export function weightGoal(first, cur, goal) {
  const span = first - goal, toGo = cur - goal; // positive when losing
  const reached = span > 0 ? cur <= goal : span < 0 ? cur >= goal : true;
  return { toGo, reached, prog: reached ? 1 : Math.max(0, Math.min(1, (first - cur) / span)) };
}

// Where a new goal weight counts from: the weekly average of now, so it can't be reached by what was lost or gained before it.
// Someone still on the way who only moves the goal, in the same direction, keeps their start. start null: the first weekly average.
export function goalStart({ first, start, cur, old, goal }) {
  if (cur == null) return null;
  if (goal === old || Math.abs(cur - goal) < 0.05) return start; // the same goal, or there already: nothing to start
  const from = start ?? first;
  const onTheWay = old != null && !weightGoal(from, cur, old).reached && (from - goal) * (cur - goal) > 0;
  return onTheWay ? start : cur;
}

// The week's workouts: how many, on which of its seven days, and how many the week before.
export function gymWeek(workouts, today, weekStart) {
  const from = weekStartOf(today, weekStart), n = (d) => workouts?.[d]?.length || 0;
  const days = Array.from({ length: 7 }, (_, i) => n(addDays(from, i)));
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  return { days: days.map((x) => x > 0), n: sum(days), last: sum(Array.from({ length: 7 }, (_, i) => n(addDays(from, i - 7)))) };
}

// What a comparison is with: the week before, or a day when there are weeks in between or the newest isn't this week's.
export const against = (cur, prev, today, weekStart) => (cur.start === weekStartOf(today, weekStart) && prev.start === addDays(cur.start, -7) ? 'week' : prev.start);

/* ---------- movement ---------- */
// Should the number move? Only after something new was logged, never for another setting, another choice, a new day or a deletion.
// a and b: what was last on screen and what is now, { top, v, logs: { [top]: how much is logged }, set: the settings behind it, day }.
export function moves(a, b) {
  if (!a || !b.top || (a.top === b.top && a.v === b.v)) return false;
  const more = b.logs[b.top] - a.logs[b.top];
  return more > 0 || (more === 0 && a.top === b.top && a.set === b.set && a.day === b.day); // the same amount: one was changed
}
export const SETTLE = 1.6, COUNT = 0.9, FILL = 0.5; // seconds
// t seconds in. Weight and body fat settle like a scale, by up to `amp`. It starts away from the number and ends on it.
export const settle = (end, amp, t) => { const s = Math.max(0, t - 0.35); return s >= 1.25 ? end : end + amp * Math.exp(-3.4 * s) * Math.cos(13 * s); };
export const count = (from, to, t) => { const k = Math.min(1, Math.max(0, t / COUNT)); return from + (to - from) * (1 - (1 - k) ** 3); };
