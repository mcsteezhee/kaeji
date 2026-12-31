// The note that follows an exercise everywhere it is done. Pure logic, no DOM.
// exNotes: { [exercise id]: text }. A note can also be only for one routine (note, in the routine) or for one day (note, in the workout).

export const noteOf = (st, id) => st.exNotes?.[id] || '';
export function setNote(st, id, text) {
  const t = text.trim(), all = { ...st.exNotes };
  if (t) all[id] = t; else delete all[id];
  st.exNotes = all;
}
// Where a note shows, and what that means. day: the name of the routine.
export const WHERE = [['note', 'Today only', () => 'Stays with this workout'], ['keep', 'This routine', (day) => `Every time you do ${day}`], ['all', 'Everywhere', () => 'Every time you do this exercise']];
export const whereName = (of) => WHERE.find(([v]) => v === of)[1];
// Saves what was written. from and to are places: { get, set }. Moved from one to the other, it goes under what is there already.
export function placeNote(from, to, text) {
  const t = text.trim();
  if (from === to) { to.set(t); return; }
  from.set(''); to.set([to.get(), t].filter(Boolean).join('\n'));
}
