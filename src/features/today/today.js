// The Today screen, under its black block (top.js): the calories, the next workout, the week's weights, what's moving (moving.js) and the tape method.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { shownOn } from '../../lib/start.js';
import { state } from '../../lib/store.js';
import { dev, measIcon, wo } from '../../app/metrics.js';
import { D, P, esc, ui } from '../../app/state.js';
import { eName, mU, nd, rawW, toMass } from '../../app/units.js';
import { eatenTodayHTML, foodTodayHTML } from '../food/food.js';
import { methodCard } from '../learn/navy-guide.js';
import { trainingCard } from '../training/card.js';
import { movingHTML } from './moving.js';
import { topNow } from './top.js';

/* ---------- home ---------- */
// A running workout is at the top, else the next one is under the calories.
const training = (running) => (!!state.live === running ? trainingCard(topNow() === 'gym') : '');
export function homeHTML() {
  const today = C.todayKey();
  if (!D.days.length) return startHTML(today);
  return training(true) + food() + gym() + weekStripHTML(today) + movingHTML() + also() + methodCard();
}

/* ---------- before the first weigh-in ---------- */
// What was picked on the first page comes first. The rest is a line each, until it is used.
function startHTML(today) {
  return training(true) + (shownOn(state).weight ? firstWeighIn(today) : '') + food() + gym() + movingHTML() + also() + (wo() ? '' : methodCard());
}
const food = () => (topNow() === 'food' ? eatenTodayHTML() : shownOn(state).food ? foodTodayHTML() : '');
// Picked but not used yet: how to begin. Otherwise the card, where training is used (and at the top while a workout runs).
const gym = () => training(false) || (P().picks && !state.live && shownOn(state).gym ? firstRoutine() : '');
function also() {
  const on = shownOn(state), line = (act, name, what) => `<button ${act}><b>${name}</b><span>${what}</span>${I.chev}</button>`;
  const more = (on.weight ? '' : line('data-act="log"', 'Weight', 'Log your first weigh-in')) + (on.food ? '' : line('data-act="tab" data-tab="food"', eName(), 'Log your first meal')) + (on.gym ? '' : line('data-act="training"', 'Training', 'Set up a routine'));
  return more && `<section class="also"><h2>Also in kaeji</h2>${more}</section>`;
}
function firstWeighIn(today) {
  const p = P(), when = p.measureFreq === 'daily' ? 'Each time' : `On ${C.DOW[p.measureDay]}s`;
  const tape = { male: 'your neck and waist', female: 'your neck, waist and hip' }[p.sex] || 'your tape measurements';
  return `<section class="card first"><h2>Log your first weigh-in</h2>
    <p>Tap a day to add your weight. Mornings are best, after the bathroom and before food.${wo() ? '' : ` ${when}, add ${dev() ? 'the body fat % from your scale or scan' : tape} too.`}</p>
    ${daysHTML(C.weekStartOf(today, p.weekStart), today)}
    <div class="first-l"><button data-act="week">${I.calendar}Add a past week</button><button data-act="import">${I.upload}Import a spreadsheet</button></div></section>`;
}
function firstRoutine() {
  const r = state.routines[0]; // made, but nothing in it yet
  return `<section class="card first"><h2>${r ? 'Add exercises to your routine' : 'Set up your first routine'}</h2>
    <p>${r ? 'Then you can start it from here.' : 'Name a day, like Back day, and add its exercises. kaeji shows the muscles and remembers every set.'}</p>
    <button class="tr-btn" ${r ? `data-act="trPick" data-id="${esc(r.id)}"` : 'data-act="trNew"'}>${I.plus}${r ? 'Add exercises' : 'New routine'}</button></section>`;
}

/* ---------- the week's weights ---------- */
// On measurement day: logs the weight and the tape. On other days, tapping today is enough.
function measureButton(today) {
  const p = P();
  if (wo() || D.byDate.get(today)?.meas || !(p.measureFreq === 'daily' || C.dow(today) === p.measureDay)) return '';
  return `<button class="wk-log due" data-act="log" data-date="${today}" data-meas="1">${measIcon()} ${dev() ? 'Log body fat' : 'Measure today'}</button>`;
}

// The seven days from ws on: the dates, a line through the weights, and the weights. All of a day's column is one button that opens it.
// The line only compares days within the week, so small changes show. Without any weight there is no line, and no room for it.
const LINE = 48, EDGE = 8; // how high the line can go, and the room above and below it
function daysHTML(ws, today, avg) {
  const p = P(), days = [...Array(7)].map((_, i) => C.addDays(ws, i));
  const weights = days.map((d) => D.byDate.get(d)?.w ?? null), some = weights.some((w) => w != null);
  const ys = C.dayHeights([...weights, avg ?? null]).map((h) => (h == null ? null : Math.round((EDGE + (1 - h) * LINE) * 10) / 10));
  const digits = Math.max(...weights.map((w) => rawW(w).replace(/\D/g, '').length)); // 100.23 has five: the numbers get narrower to fit
  const x = (i) => i * 100 + 50, path = (gap) => C.dayLinks(weights).filter((l) => l.gap === gap).map((l) => `M${x(l.from)} ${ys[l.from]}L${x(l.to)} ${ys[l.to]}`).join('');
  const line = some ? `<svg class="dl-w" viewBox="0 0 700 ${LINE + 2 * EDGE}" preserveAspectRatio="none" aria-hidden="true">
      ${avg != null ? `<path class="av" d="M0 ${ys[7]}H700"/>` : ''}<path class="gap" d="${path(true)}"/><path d="${path(false)}"/></svg>` : '';
  return `<div class="days ${some ? '' : 'none'} ${digits > 3 ? `d${Math.min(digits, 5)}` : ''}">${line}${days.map((d, i) => {
    const e = D.byDate.get(d), has = weights[i] != null, fut = d > today;
    const mday = !wo() && p.measureFreq === 'weekly' && C.dow(d) === p.measureDay;
    const label = `${C.DOW[C.dow(d)]} ${C.fmtDate(d)}: ${has ? `${rawW(weights[i])} ${mU()}` : fut ? 'not yet' : 'add weight'}${e?.meas ? ', measured' : mday ? ', measurement day' : ''}`;
    return `<button class="day ${has ? 'has' : ''} ${d === today ? 'today' : ''}" ${fut ? 'disabled' : ''} data-act="log" data-date="${d}" aria-label="${label}">
      <span class="dw">${C.DOW[C.dow(d)][0]}${mday || e?.meas ? `<span class="dm ${e?.meas ? 'done' : ''}">${e?.src === 'device' || (!e?.meas && dev()) ? I.bolt : I.tape}</span>` : ''}</span>
      <span class="dn">${C.toDate(d).getUTCDate()}</span>
      <span class="dp">${has ? `<i style="top:${ys[i]}px"></i>` : ''}</span>
      <span class="ds">${has ? rawW(weights[i]) : fut ? '–' : '+'}</span></button>`;
  }).join('')}</div>`;
}

export function weekStripHTML(today) {
  const p = P();
  const now = C.weekStartOf(today, p.weekStart), oldest = C.weekStartOf(D.days[0]?.date || today, p.weekStart);
  // ui.wkBack: how many weeks back the arrows went, no further than the first entry.
  const back = ui.wkBack = Math.max(0, Math.min(ui.wkBack, C.daysBetween(oldest, now) / 7));
  const ws = C.addDays(now, -7 * back), avg = D.weeks.find((w) => w.start === ws)?.w;
  return `<section class="card week">
    <div class="card-h"><button class="wk-go" data-act="stripShift" data-n="1" aria-label="Previous week" ${ws <= oldest ? 'disabled' : ''}>${I.chevL}</button>
      <h2>${back > 1 ? C.fmtRange(ws, C.addDays(ws, 6)) : `<span class="wk-w">Weight </span>${back ? 'last' : 'this'} week`}</h2>${avg != null ? `<p><b>${nd(toMass(avg))}</b> ${mU()} average</p>` : ''}${back ? `<button class="wk-go next" data-act="stripShift" data-n="-1" aria-label="Next week">${I.chev}</button>` : ''}</div>
    ${daysHTML(ws, today, avg)}${back ? '' : measureButton(today)}</section>`;
}
