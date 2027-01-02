// Which muscles are trained, and one muscle with the exercises for it.
import { state } from '../../lib/store.js';
import { CREDIT } from '../../data/figure.js';
import { KEY_UNDER, figureMap, figurePart } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { PART, allExercises, groupSets, lastDays, missedParts, muscleSets, partsByGroup, shade, shares, workoutsIn } from '../../lib/training.js';
import { countsHelp, esc } from '../../app/state.js';
import { chips, head, page, yesNo } from './pages.js';
import { tabHead, tabRest } from './workout.js';

const SPANS = [['7', 'Last week', 'last week'], ['28', 'Last 4 weeks', 'in 4 weeks'], ['all', 'All time', 'in all']];
const daysOf = (span) => (span === 'all' ? ['0', '9'] : lastDays(C.todayKey(), +span)); // days are 'YYYY-MM-DD', so these two hold them all
// What was picked, else the shortest time with a workout in it. After a break, or an import of old workouts, last week is empty.
const spanNow = () => page().span || SPANS.find(([v]) => workoutsIn(state, ...daysOf(v)))?.[0] || '7';
// Halves only come from helping: 3, 4.5.
const setsText = (n = 0) => String(Math.round(n * 2) / 2);
const setsOver = (span) => muscleSets(state, ...daysOf(span), countsHelp());
const meter = (v, most) => `<span class="tr-meter"><i style="width:${most ? ((v || 0) / most) * 100 : 0}%"></i></span>`;

// The groups, the one trained most first. A tap opens its muscles.
function groupRows(span, n, most) {
  const g = groupSets(state, ...daysOf(span), countsHelp()), rows = partsByGroup().sort((a, b) => (g[b[0]] || 0) - (g[a[0]] || 0)), part = shares(Object.fromEntries(rows.map(([k]) => [k, g[k] || 0]))), top = Math.max(0, ...Object.values(g)), { open } = page();
  const muscle = (m) => `<button class="tr-row tr-line tr-mrow" data-act="trMuscle" data-id="${m.id}" aria-label="${m.name}, ${setsText(n[m.id])} sets"><span class="tr-n">${m.name}</span>${meter(n[m.id], most)}<b>${setsText(n[m.id])}</b></button>`;
  return `<div class="tr-gl">${rows.map(([name, parts]) => {
    const v = g[name] || 0, pct = v && !part[name] ? '&lt;1%' : `${part[name] || 0}%`, sets = `${setsText(v)} ${v === 1 ? 'set' : 'sets'}`, on = open === name;
    return `<section><button class="tr-gr" data-act="trParts" data-v="${name}" aria-expanded="${on}" aria-label="${name}, ${pct}, ${sets}"><span class="tr-n">${name}</span>${meter(v, top)}<b>${pct}</b><span class="tr-s">${sets}</span>${on ? I.chevU : I.chevD}</button>${on ? `<div class="tr-gm">${parts.map(muscle).join('')}</div>` : ''}</section>`;
  }).join('')}</div>`;
}

export function musclesPage() {
  const span = spanNow(), n = setsOver(span), most = Math.max(0, ...Object.values(n)), missed = missedParts(n);
  const names = missed.map((m, i) => (i ? PART[m].name.toLowerCase() : PART[m].name)).join(', ');
  return `${tabHead()}<div class="tr-b">${chips(SPANS, 'trSpan', span, 'tr-wrap')}
    <div class="tr-map">${figureMap(164, (id) => (shade(n[id], most) ? `s${shade(n[id], most)}` : ''), 'trMuscle', ', redder where you trained more, or bluer for muscles under others')}</div>
    <div class="tr-scale tr-s" aria-hidden="true">No sets<i></i><i class="s1"></i><i class="s2"></i><i class="s3"></i>Most</div>${Object.keys(n).some((id) => n[id] && PART[id]?.under) ? `<div class="fig-key" aria-hidden="true">${KEY_UNDER}</div>` : ''}
    <p class="tr-missed">${!most ? 'No workouts in this time yet.' : missed.length ? `<b>Not trained${countsHelp() ? '' : ' directly'}:</b> ${names}.` : 'Every big muscle was trained.'}</p>
    ${yesNo('Count helping muscles', 'trHelpCount', countsHelp())}${groupRows(span, n, most)}
    <p class="tr-s tr-hint">A set counts as 1 for each main muscle${countsHelp() ? ' and ½ for each one that helps' : ''}.</p>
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
