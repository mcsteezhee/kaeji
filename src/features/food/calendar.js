// Pick a day on the Calorie calculator from a plain month grid. Days with food logged get a dot.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { P, ui } from '../../app/state.js';
import { dayFood, foodDay } from './food.js';

const pad = (n) => String(n).padStart(2, '0');
const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function openCalendar(shift = 0) {
  const today = C.todayKey(), sel = foodDay();
  const [ty, tm] = today.split('-').map(Number);
  let [y, m] = (ui.calMonth || sel.slice(0, 7)).split('-').map(Number); m -= 1;
  m += shift;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  if (y * 12 + m > ty * 12 + (tm - 1)) { y = ty; m = tm - 1; } // nothing past this month
  ui.calMonth = `${y}-${pad(m + 1)}`;
  ui.sheet = 'calendar';
  const ws = P().weekStart ?? 1, first = (new Date(y, m, 1).getDay() - ws + 7) % 7, days = new Date(y, m + 1, 0).getDate();
  const head = Array.from({ length: 7 }, (_, i) => `<span>${DOW[(ws + i) % 7]}</span>`).join('');
  const cells = [...Array(first).fill('<i></i>')];
  for (let d = 1; d <= days; d++) {
    const k = key(y, m, d), future = k > today, has = dayFood(k).length > 0;
    cells.push(`<button class="cal-d${k === sel ? ' sel' : ''}${k === today ? ' tod' : ''}${has ? ' has' : ''}" data-act="foodGo" data-date="${k}" ${future ? 'disabled' : ''} aria-label="${C.fmtDate(k, { wd: true, year: true })}${has ? ', food logged' : ''}">${d}</button>`);
  }
  const atEnd = y === ty && m === tm - 1;
  openSheet(`${sheetHead('Pick a day')}
    <div class="cal-nav"><button class="icon-btn sm" data-act="calShift" data-n="-1" aria-label="Previous month">${I.chevL}</button><b>${MONTHS[m]} ${y}</b><button class="icon-btn sm" data-act="calShift" data-n="1" aria-label="Next month" ${atEnd ? 'disabled' : ''}>${I.chev}</button></div>
    <div class="cal-grid"><div class="cal-dow">${head}</div><div class="cal-days">${cells.join('')}</div></div>
    <p class="muted sm cal-key"><i></i> food logged</p>
    <button class="btn primary big" data-act="foodToday" ${sel === today ? 'disabled' : ''}>Go to today</button>`);
}
