// The end of a workout: what it came to, and each exercise's best set against last time.
import { state } from '../../lib/store.js';
import { figure } from '../../components/figure.js';
import { exerciseOf, finishWorkout, isBest, partsIn, sessionsOf, setsAll, setsDone, topSet, amount, volume } from '../../lib/training.js';
import { esc } from '../../app/state.js';
import { mU, toMass } from '../../app/units.js';
import { count, head, insteadOf, setText, whole } from './pages.js';
import { lastOf } from './workout.js';

// "Up 2.5 kg", "Down 1 rep", "Same". b is null the first time.
export function against(a, b) {
  if (!b || (a.t == null) !== (b.t == null)) return ['First time', ''];
  const dw = +(toMass(+a.w || 0) - toMass(+b.w || 0)).toFixed(2), dn = amount(a) - amount(b), d = dw || dn;
  if (!d) return ['Same', ''];
  return [`${d > 0 ? 'Up' : 'Down'} ${dw ? `${Math.abs(dw)} ${mU()}` : a.t != null ? `${Math.abs(dn)} s` : count(Math.abs(dn), 'rep')}`, d > 0 ? 'up' : 'down'];
}
// The big numbers and the figure. Also on a saved workout's page. An imported one may have no time, so no minutes show.
export function sumUp(w) {
  const sets = w.exs.flatMap((e) => e.sets), kg = volume(sets), { main, help } = partsIn(w.exs.map((e) => exerciseOf(e.ex, state, e.name))), reps = sets.reduce((n, s) => n + (s.t == null ? amount(s) : 0), 0);
  const big = (n, l) => `<div><b>${n}</b><span class="tr-s">${l}</span></div>`, min = Math.round(w.secs / 60);
  return `<div class="tr-fin"><div class="tr-big">${w.secs ? big(whole(min), min === 1 ? 'minute' : 'minutes') : ''}${big(sets.length, sets.length === 1 ? 'set' : 'sets')}${kg ? big(whole(toMass(kg)), `${mU()} in total`) : reps ? big(whole(reps), 'reps in total') : ''}</div>${figure(100, main, help)}</div>`;
}

export function finishPage() {
  const L = state.live, left = setsAll(L) - setsDone(L), w = finishWorkout(L, Date.now());
  return `${head(left ? 'Finish here?' : `${esc(L.name)} done`)}<div class="tr-b">${sumUp(w)}
    ${left ? `<div class="tr-left"><span>${left === 1 ? '1 set isn’t' : `${left} sets aren’t`} ticked, so ${left === 1 ? 'it counts' : 'they count'} as skipped.</span><button class="tr-link" data-act="trBack">Go back</button></div>` : ''}
    <h2 class="tr-h2">Best set, against last time</h2>
    ${w.exs.map((e) => {
    const x = exerciseOf(e.ex, state, e.name), top = topSet(e.sets), [text, cls] = against(top, lastOf(x) && topSet(lastOf(x).sets));
    return `<div class="tr-row tr-fr"><span class="tr-n">${esc(x.name)}${isBest(e, sessionsOf(state, e.ex)) ? '<span class="tr-best"><i></i>New best</span>' : ''}${insteadOf(e)}</span><b>${setText(top)}</b><span class="tr-s ${cls}">${text}</span></div>`;
  }).join('')}
    <textarea id="trHow" class="tr-in" rows="1" aria-label="How did it go?" placeholder="How did it go?">${esc(L.note)}</textarea>
    <button class="tr-btn" data-act="trSave">Save workout</button>
    <button class="tr-del" data-act="trDrop">Discard workout</button></div>`;
}
