// Which muscles are trained, and one muscle with the exercises for it.
import { state } from '../../lib/store.js';
import { CREDIT } from '../../data/figure.js';
import { KEY_UNDER, figureMap, figurePart } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { PART, allExercises, lastDays, missedParts, muscleSets, partsByGroup, shade, workoutsIn } from '../../lib/training.js';
import { esc } from '../../app/state.js';
import { chips, head, page } from './pages.js';
import { tabHead, tabRest } from './workout.js';

const SPANS = [['7', 'Last week', 'last week'], ['28', 'Last 4 weeks', 'in 4 weeks'], ['all', 'All time', 'in all']];
const daysOf = (span) => (span === 'all' ? ['0', '9'] : lastDays(C.todayKey(), +span)); // days are 'YYYY-MM-DD', so these two hold them all
// What was picked, else the shortest time with a workout in it. After a break, or an import of old workouts, last week is empty.
const spanNow = () => page().span || SPANS.find(([v]) => workoutsIn(state, ...daysOf(v)))?.[0] || '7';
// Halves only come from helping: 3, 4.5.
const setsText = (n = 0) => String(Math.round(n * 2) / 2);
const setsOver = (span) => muscleSets(state, ...daysOf(span));

export function musclesPage() {
  const span = spanNow(), n = setsOver(span), most = Math.max(0, ...Object.values(n)), missed = missedParts(n);
  const names = missed.map((m, i) => (i ? PART[m].name.toLowerCase() : PART[m].name)).join(', ');
  return `${tabHead()}<div class="tr-b">${chips(SPANS, 'trSpan', span, 'tr-wrap')}
    <div class="tr-map">${figureMap(164, (id) => (shade(n[id], most) ? `s${shade(n[id], most)}` : ''), 'trMuscle', ', redder where you trained more, or bluer for muscles under others')}</div>
    <div class="tr-scale tr-s" aria-hidden="true">No sets<i></i><i class="s1"></i><i class="s2"></i><i class="s3"></i>Most</div>${Object.keys(n).some((id) => n[id] && PART[id]?.under) ? `<div class="fig-key" aria-hidden="true">${KEY_UNDER}</div>` : ''}
    <p class="tr-missed">${!most ? 'No workouts in this time yet.' : missed.length ? `<b>Not trained:</b> ${names}.` : 'Every big muscle was trained.'}</p>
    ${partsByGroup().map(([g, parts]) => `<section><h2 class="tr-h2">${g}</h2>${parts.map((m) => `<button class="tr-row tr-line tr-mrow" data-act="trMuscle" data-id="${m.id}" aria-label="${m.name}, ${setsText(n[m.id])} sets"><span class="tr-n">${m.name}</span><span class="tr-meter"><i style="width:${most ? ((n[m.id] || 0) / most) * 100 : 0}%"></i></span><b>${setsText(n[m.id])}</b></button>`).join('')}</section>`).join('')}
    <p class="tr-s tr-hint">A set counts as 1 for each main muscle and ½ for each one that helps.</p>
    <p class="tr-s tr-credit">${CREDIT}</p></div>${tabRest()}`;
}

const FIRST = 40;
export function musclePage() {
  const p = page(), m = PART[p.id], all = allExercises(state), main = all.filter((e) => e.main.includes(m.id)), list = [...main, ...all.filter((e) => e.help.includes(m.id))], span = spanNow(), n = setsOver(span)[m.id];
  return `${head(m.name, { sub: m.group })}<div class="tr-b"><div class="figs">${figurePart(m.id)}</div>
    <div class="tr-big tr-big-row"><div><b>${setsText(n)}</b><span class="tr-s">${n === 1 ? 'set' : 'sets'} ${SPANS.find(([v]) => v === span)[2]}</span></div><div><b>${list.length}</b><span class="tr-s">${list.length === 1 ? 'exercise trains' : 'exercises train'} it</span></div></div>
    <h2 class="tr-h2">Exercises for it</h2>
    ${(p.all ? list : list.slice(0, FIRST)).map((e, i) => `<button class="tr-row tr-line" data-act="trGuide" data-id="${esc(e.id)}"><span class="tr-n">${esc(e.name)}</span><span class="tr-s">${i < main.length ? 'Main' : 'Helping'}</span>${I.chev}</button>`).join('')}
    ${!p.all && list.length > FIRST ? `<button class="tr-btn2 tr-wide" data-act="trAllEx">Show all ${list.length}</button>` : ''}</div>`;
}
