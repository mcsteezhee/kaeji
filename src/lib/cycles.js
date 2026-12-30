// Training cycles: a name and some dates. Which workouts are in one follows from the dates, so nothing is kept twice. Pure logic, no DOM.
// A cycle is { id, name, start, end }, both days included. end is null while it has no end date.
import { addDays, daysBetween } from './calc.js';

export const daysIn = (c) => daysBetween(c.start, c.end) + 1;
export const weeksIn = (c) => Math.ceil(daysIn(c) / 7);
export const weekOf = (c, day) => Math.floor(daysBetween(c.start, day) / 7) + 1;
export const weekText = (c, day) => `Week ${weekOf(c, day)}${c.end ? ` of ${weeksIn(c)}` : ''}`; // "Week 4 of 8"
export const endAfter = (start, weeks) => addDays(start, weeks * 7 - 1);
export const isIn = (c, day) => day >= c.start && (!c.end || day <= c.end);
export const newestFirst = (list) => [...list].sort((a, b) => (a.start < b.start ? 1 : a.start > b.start ? -1 : 0));
// The one going on that day. Of two, the one that started last.
export const cycleOn = (list, day) => newestFirst(list).find((c) => isIn(c, day)) || null;

// "8 weeks", "7 weeks and 3 days", "5 days"
export function lengthText(c) {
  const n = daysIn(c), w = Math.floor(n / 7), d = n % 7, say = (k, word) => `${k} ${word}${k === 1 ? '' : 's'}`;
  return [w && say(w, 'week'), d && say(d, 'day')].filter(Boolean).join(' and ');
}

// How the end is set in the form: a number of weeks, a date, or none.
export const endKind = (c) => (!c.end ? 'open' : daysIn(c) % 7 ? 'date' : 'weeks');
// The end after another way was picked, starting from what was there.
export function endFor(kind, { start, end }, today) {
  if (kind === 'open') return null;
  if (kind === 'weeks') return endAfter(start, end ? weeksIn({ start, end }) : 8);
  return end || (today >= start ? today : endAfter(start, 8));
}
// Another first day. A length in weeks moves along, a date stays unless it would be before the start.
export const restart = ({ start, end }, to, kind) => ({ start: to, end: kind === 'weeks' ? endAfter(to, weeksIn({ start, end })) : end && end < to ? to : end });

// Puts one in the list, new or changed. One that was still open ends the day before a later one starts; it is given back.
export function putCycle(list, c) {
  const rest = list.filter((x) => x.id !== c.id), open = rest.find((x) => !x.end && x.start < c.start);
  if (open) open.end = addDays(c.start, -1);
  list.splice(0, list.length, ...newestFirst([...rest, c]));
  return open || null;
}
