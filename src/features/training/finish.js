// The end of a workout: what it came to, and each exercise's best set against last time.
import { state } from '../../lib/store.js';
import { figure } from '../../components/figure.js';
import { PIECES, bestSince, exerciseOf, finishWorkout, helpsYou, isBest, isOut, allOut, partsIn, sessionsOf, setsAll, ticked, topSet, amount, comparable, gymUnit, lifted, perOf, placeOf, samePlace, saidPer, timesOf, unitIn } from '../../lib/training.js';
import { todayKey } from '../../lib/calc.js';
import { esc } from '../../app/state.js';
import { gU } from '../../app/units.js';
import { after, bestTag, count, head, insteadOf, inUnit, kgText, outRow, outTag, own, setText, sideLines, sinceTag, whole } from './pages.js';
import { lastOf } from './workout.js';

// What both sides did when they are apart. Else "Two dumbbells, 60 kg together", where the weight of a set is only one hand's or one side's. set: its best one.
const line = (t) => `<span class="tr-s tr-both">${t}</span>`;
const together = (x, sets, set, u) => { const apart = sideLines(sets, u).join('. '); return apart ? line(apart) : !+set.w || timesOf(x) < 2 ? '' : line(saidPer(x) === 'total' ? 'Both sides counted' : `${PIECES[x.kit] ? `Two ${PIECES[x.kit][1]}` : perOf(x) === 'side' ? 'Both sides' : 'Both hands'}, ${kgText(set.w * 2, u)}${after(u)} together`); };

// "Up 2.5 kg", "Down 1 rep", "Same", or "2.5 kg less" where the weight is help. b is null the first time. u: the unit to say it in.
export function against(a, b, u, helps) {
  if (!b || (a.t == null) !== (b.t == null)) return ['First time', ''];
  const dw = +(inUnit(a.w, u) - inUnit(b.w, u)).toFixed(2), dn = amount(a) - amount(b), d = (helps ? -dw : dw) || dn;
  if (!d) return ['Same', ''];
  if (helps && dw) return [`${Math.abs(dw)}${after(u)} ${dw < 0 ? 'less' : 'more'}`, dw < 0 ? 'up' : 'down'];
  return [`${d > 0 ? 'Up' : 'Down'} ${dw ? `${Math.abs(dw)}${after(u)}` : a.t != null ? `${Math.abs(dn)} s` : count(Math.abs(dn), 'rep')}`, d > 0 ? 'up' : 'down'];
}
// The big numbers and the figure. Also on a saved workout's page. An imported one may have no time, so no minutes show.
// warm: also say how many warm-ups there were.
export function sumUp(w, warm = true) {
  const extra = warm ? w.exs.reduce((n, e) => n + (e.warm?.length || 0), 0) : 0;
  const sets = w.exs.flatMap((e) => e.sets), kg = lifted(state, w.exs), bare = w.exs.some((e) => e.unit === 'none' && e.sets.some((s) => +s.w)), { main, help } = partsIn(w.exs.map((e) => exerciseOf(e.ex, state, e.name))), reps = sets.reduce((n, s) => n + (s.t == null ? (s.L || s.R ? amount(s.L || {}) + amount(s.R || {}) : amount(s)) : 0), 0);
  const big = (n, l) => `<div><b>${n}</b><span class="tr-s">${l}</span></div>`, min = Math.round(w.secs / 60);
  return `<div class="tr-fin"><div class="tr-big">${w.secs ? big(whole(min), min === 1 ? 'minute' : 'minutes') : ''}${big(sets.length, `${sets.length === 1 ? 'set' : 'sets'}${extra ? `, plus ${count(extra, 'warm-up')}` : ''}`)}${kg ? big(whole(inUnit(kg, gU())), `${gU()} in total`) : reps ? big(whole(reps), 'reps in total') : ''}${kg && bare ? '<p class="tr-s tr-bare">Exercises with no unit aren’t included</p>' : ''}</div>${figure(100, main, help)}</div>`;
}

export function finishPage() {
  const L = state.live, left = setsAll(L) - L.exs.flatMap((e) => e.sets).filter(ticked).length, w = finishWorkout(L, Date.now(), gymUnit(state), state), none = allOut(L);
  return `${head(left ? 'Finish here?' : `${esc(L.name)} done`)}<div class="tr-b">${sumUp(w)}
    ${left ? `<div class="tr-left"><span>${left === 1 ? '1 set isn’t' : `${left} sets aren’t`} ticked, so ${left === 1 ? 'it counts' : 'they count'} as skipped.</span><button class="tr-link" data-act="trBack">Go back</button></div>` : ''}
    <h2 class="tr-h2">Best set${none ? '' : ', against last time'}</h2>
    ${w.exs.map((e) => {
    const x = exerciseOf(e.ex, state, e.name), helps = helpsYou(x), top = topSet(e.sets, helps), u = unitIn(state, w, e), last = lastOf(x);
    const was = sessionsOf(state, e.ex).filter((s) => !s.out && samePlace(s, placeOf(state, x, w, e))), now = { date: todayKey(), unit: u, sets: e.sets, helps };
    const [text, cls] = last?.out ? ['', ''] : last && !comparable(e, last) ? ['New unit', ''] : against(top, last && topSet(last.sets, helps), u, helps);
    return `<div class="tr-row tr-fr ${none ? 'alone' : ''}"><span class="tr-n">${esc(x.name)}${helps && !sideLines(e.sets, u).length ? '' : together(x, e.sets, top, u)}${isOut(L, e) ? '' : isBest(now, was) ? bestTag : sinceTag(bestSince(now, was))}${insteadOf(e)}</span><b>${setText(top, u, own(u))}</b>${none ? '' : isOut(L, e) ? outTag : `<span class="tr-s ${cls}">${text}</span>`}</div>`;
  }).join('')}
    <textarea id="trHow" class="tr-in" rows="1" aria-label="How did it go?" placeholder="How did it go?">${esc(L.note)}</textarea>
    ${outRow(L)}<button class="tr-btn" data-act="trSave">Save workout</button>
    <button class="tr-del" data-act="trDrop">Discard workout</button></div>`;
}
