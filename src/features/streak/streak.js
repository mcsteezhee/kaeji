// The logging streak: the flame beside "This week" and the sheet it opens. The rules are in src/lib/streak.js.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { state } from '../../lib/store.js';
import { streakInfo } from '../../lib/streak.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, P } from '../../app/state.js';
import { FLAME, blob } from '../pet/art.js';
import { outfit, petOn } from '../pet/pet.js';

export const streakNow = () => streakInfo(state, C.todayKey(), P().weekStart);
const flame = `<svg class="stk-f" viewBox="0 0 40 47" aria-hidden="true"><path d="${FLAME}"/></svg>`;
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

// An outline until something is logged today, then filled. Nothing at all without a streak, so nobody sees a 0.
let wasDone = null; // on the last render of the flame, to flare it up once when it fills in
export function streakChip() {
  const s = streakNow(), flare = s.done && wasDone === false;
  wasDone = s.done;
  if (!s.n) return '';
  return `<button class="stk ${s.done ? '' : 'out'} ${flare ? 'flare' : ''}" data-act="streak" aria-label="Streak: ${days(s.n)} in a row. ${s.done ? 'Logged today' : 'Not logged yet today'}">${flame}<b>${s.n}</b></button>`;
}
// For someone who only logs food: there is no week card yet, so the flame gets its own.
export const streakCard = () => { const chip = streakChip(); return chip && `<section class="card stk-card"><h2>Your streak</h2>${chip}</section>`; };

/* ---------- the sheet ---------- */
let month = ''; // 'YYYY-MM'
function monthHTML(s) {
  const today = C.todayKey(), first = `${month}-01`, next = C.addDays(first, 32).slice(0, 7), ws = P().weekStart;
  const [y, m] = month.split('-').map(Number), name = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  let cells = Array.from({ length: 7 }, (_, i) => `<small>${C.DOW[(ws + i) % 7][0]}</small>`).join('') + '<i></i>'.repeat((C.dow(first) - ws + 7) % 7), n = 0;
  for (let d = first; d.slice(0, 7) === month; d = C.addDays(d, 1)) {
    const on = d <= today && !!(state.food[d]?.length || C.isNum(state.entries[d]?.w)); n += on;
    cells += `<span class="${on ? 'on' : s.rest.has(d) ? 'rest' : ''} ${d === today ? 'now' : ''} ${d > today ? 'fut' : ''}">${+d.slice(8)}</span>`;
  }
  return `<div class="stk-m"><button class="icon-btn sm" data-act="streakMonth" data-n="-1" aria-label="Previous month" ${!s.first || month <= s.first.slice(0, 7) ? 'disabled' : ''}>${I.chevL}</button><b>${name}</b>
    <button class="icon-btn sm" data-act="streakMonth" data-n="1" aria-label="Next month" ${next > today.slice(0, 7) ? 'disabled' : ''}>${I.chev}</button></div>
    <div class="stk-days" role="img" aria-label="${days(n)} logged in ${name}">${cells}</div>`;
}
export function openStreak() {
  const s = streakNow(); month = C.todayKey().slice(0, 7);
  const rest = s.restUsed ? `Used ${C.DOW[C.dow(s.restUsed)].slice(0, 3)}` : '1 left';
  openSheet(`${sheetHead('Your streak', 'Any food or weight you log counts')}
    <div class="stk-top ${s.done ? '' : 'out'}">${flame}<div><b>${s.n}</b>${s.n === 1 ? 'day' : 'days in a row'}${s.done ? '' : '<p>Log anything today to add to it</p>'}</div>${petOn() ? `<div class="stk-pet">${blob(s.done ? 'flex' : 'idle', outfit())}</div>` : ''}</div>
    <div class="fl-tot stk-tot"><span><small>Best streak</small><b>${days(s.best)}</b></span><span><small>Total logged</small><b>${days(s.total)}</b></span><span><small>Rest day</small><b>${rest}</b></span></div>
    <div id="stkMonth">${monthHTML(s)}</div>
    <p class="muted sm stk-key"><span><i></i>Logged</span><span><i class="rest"></i>Rest day, streak kept</span></p>
    <p class="muted sm">You get one rest day a week. If you miss a day, it’s used for you.</p>`);
}
export function streakMonth(n) {
  month = n > 0 ? C.addDays(`${month}-01`, 32).slice(0, 7) : C.addDays(`${month}-01`, -1).slice(0, 7);
  $('#stkMonth').innerHTML = monthHTML(streakNow());
}
