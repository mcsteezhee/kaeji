// When a food was eaten: `t` on a logged food, "HH:MM" on the phone's own clock. It is the time it was logged until someone changes it.
// Foods logged for an earlier day, and those from before 1.97.0, have none. No DOM.
export const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t ?? '');
const two = (n) => String(n).padStart(2, '0');
export const nowTime = (d = new Date()) => `${two(d.getHours())}:${two(d.getMinutes())}`;

// The phone's switch for 24-hour time: true, false, or null when it isn't known (app/clock.js). Gives back whether that is a change.
let clock24 = null;
export function setClock(on) { const was = clock24; clock24 = typeof on === 'boolean' ? on : null; return was !== clock24; }
// As the phone writes it, or else as it is written where the user lives: 8:10, 08:10 or 8:10 am.
export function timeText(t, lang) {
  const [h, m] = t.split(':').map(Number);
  return new Intl.DateTimeFormat(lang, { hour: clock24 ? '2-digit' : 'numeric', minute: '2-digit', ...(clock24 != null && { hourCycle: clock24 ? 'h23' : 'h12' }) }).format(new Date(2000, 0, 1, h, m));
}

// Foods about to be logged, all with this time, or with none. One copied from another day doesn't bring its old time along.
export const stamp = (items, time) => items.map(({ t, ...x }) => (time ? { ...x, t: time } : x));

// A meal's foods, earliest first, together when they have the same time: [{ t, items }]. Those without a time come last, with t null.
export function byTime(items) {
  const groups = new Map();
  for (const x of items) { const t = isTime(x.t) ? x.t : null; if (!groups.has(t)) groups.set(t, []); groups.get(t).push(x); }
  return [...groups].sort(([a], [b]) => (a == null) - (b == null) || (a < b ? -1 : 1)).map(([t, its]) => ({ t, items: its }));
}
