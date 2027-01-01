// Which dates Trends looks at: a range that counts back from today, a start and an end of one's own, or a training cycle.
// state.ui.range, with from and to for 'custom' (to: 'now' is always today) and cycle, an id, for 'cycle'.
import { state } from '../../lib/store.js';
import * as C from '../../lib/calc.js';
import { newestFirst, weekText } from '../../lib/cycles.js';
import { dayNo, keyOf } from '../../lib/trends.js';
import { D, P, esc } from '../../app/state.js';
import { shortDay } from '../training/pages.js';

export const CHIPS = [['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['1y', '1Y'], ['all', 'All']];
const DAYS = { '1w': 7, '2w': 14, '3w': 21, '1m': 31, '3m': 92, '6m': 183, '1y': 366 }; // the weeks were in the app before 1.87.0 and can still be saved
export const LEAST = 7; // days that are always in view

// The first day of a range, counted back from today.
export const rangeStart = (r, today = C.todayKey()) => (r === 'ytd' ? `${today.slice(0, 4)}-01-01` : DAYS[r] ? C.addDays(today, 1 - DAYS[r]) : null);
export const cycles = () => newestFirst(state.trainCycles || []).filter((c) => c.start <= C.todayKey());
export const cycleNow = () => (state.ui.range === 'cycle' && cycles().find((c) => c.id === state.ui.cycle)) || null;
// The first day with anything on it.
export const firstDay = () => [D.days[0]?.date, Object.keys(state.workouts || {}).sort()[0], C.todayKey()].filter(Boolean).sort()[0];

// { from, to } as dates. Never before the first entry, so a new line doesn't start halfway.
export function span() {
  const u = state.ui, today = C.todayKey(), c = cycleNow(), first = firstDay();
  let to = today, from = first;
  if (c) { from = c.start; to = c.end && c.end < today ? c.end : today; }
  else if (u.range === 'custom' && u.from) { from = u.from; to = !u.to || u.to === 'now' || u.to > today ? today : u.to; }
  else { const s = rangeStart(DAYS[u.range] || ['ytd', 'all'].includes(u.range) ? u.range : '3m'); if (s && s > first) from = s; }
  const most = C.addDays(to, 1 - LEAST);
  return { from: from > most ? most : from, to };
}
// The week Home compares with: the first one in the range.
export function rangeBaseline(weeks, cur) {
  const u = state.ui, c = cycleNow();
  return C.baselineWeek(weeks, cur, c ? c.start : u.range === 'custom' ? u.from : rangeStart(u.range), P().weekStart);
}
export const pickRange = (r, id) => { state.ui.range = r; if (id) state.ui.cycle = id; };
// Another first or last day. The other one moves along when they would be less than a week apart.
export function pickDay(which, day) {
  const u = state.ui, today = C.todayKey(), s = span(), gap = LEAST - 1;
  let { from, to } = s; const d = day > today ? today : day;
  if (which === 'from') { from = [d, C.addDays(today, -gap)].sort()[0]; if (to < C.addDays(from, gap)) to = C.addDays(from, gap); }
  else { to = d; if (from > C.addDays(to, -gap)) from = C.addDays(to, -gap); }
  Object.assign(u, { range: 'custom', from, to: to >= today ? 'now' : to });
}

/* ---------- in words ---------- */
export const say = (d) => shortDay(typeof d === 'number' ? keyOf(d) : d);
export const sayLong = (d) => C.fmtDate(keyOf(d), { wd: true, year: keyOf(d).slice(0, 4) !== C.todayKey().slice(0, 4) && dayNo(C.todayKey()) - d > 180 }).replace(',', '');
export const sayEnd = (d) => (d === C.todayKey() ? 'today' : say(d));
const sayBoth = ({ from, to }) => `${say(from)} to ${sayEnd(to)}`;
const running = (c) => !c.end || c.end >= C.todayKey();
export function spanText() {
  const c = cycleNow(), s = span();
  return c ? { name: esc(c.name), sub: running(c) ? weekText(c, C.todayKey()) : sayBoth(s) } : { name: sayBoth(s), sub: '' };
}
export const cycleText = (c) => (running(c) ? `Now, ${weekText(c, C.todayKey()).toLowerCase()}` : `${say(c.start)} to ${say(c.end)}`);
