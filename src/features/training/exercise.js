// One exercise: the guide with its muscles, and the form for your own or a changed one.
import { state } from '../../lib/store.js';
import { figure, figureKey, figureMap } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { COUNTS, KITS, PART, PERS, PIECES, byPiece, canHelp, canSplit, exerciseEdit, exerciseOf, helpsYou, kitOf, oneWay, originalOf, partNames, partsByGroup, perOf, splitLive, withPer, withWay } from '../../lib/training.js';
import { esc } from '../../app/state.js';
import { chips, head, page } from './pages.js';

// Another answer to what its weight stands for, without the form.
export const setPer = (id, per) => keep(id, withPer(formOf(id), per));
export const setWay = (id, one) => keep(id, withWay(formOf(id), one));
// Left and right for an exercise, and for the workout that is running. Off where it can't be any more.
export function changeSides(id, sides) {
  setSides(id, sides); for (const e of state.live?.exs || []) if (e.ex === id) splitLive(e, sides);
}
export const checkSides = (id) => { const e = exerciseOf(id, state); if (e.sides && !canSplit(e)) changeSides(id, null); };
// Left and right apart: 'L', 'R', 'LL' or 'RR' (see lib/training.js), or null for off.
export function setSides(id, sides) {
  if (exerciseOf(id, state).gone) return;
  const e = formOf(id); delete e.sides; keep(id, sides ? { ...e, sides } : e);
}
function keep(id, next) {
  const base = originalOf(id), own = state.exOwn.find((e) => e.id === id);
  if (own) { delete own.per; delete own.sides; delete own.sided; delete own.helps; Object.assign(own, next); return; }
  const edit = exerciseEdit(base, next); if (edit) state.exEdits[id] = edit; else delete state.exEdits[id];
}
const muscles = (title, ids) => (ids.length ? `<h2 class="tr-h2">${title}</h2>${ids.map((m) => `<button class="tr-row tr-line" data-act="trMuscle" data-id="${m}"><span class="tr-n">${PART[m].name}</span><span class="tr-s">${PART[m].group}</span>${I.chev}</button>`).join('')}` : '');
export function guidePage() {
  const e = exerciseOf(page().id, state, page().name), main = e.main.filter((m) => PART[m]), help = e.help.filter((m) => PART[m]);
  return `${head(esc(e.name), { sub: esc(e.kit), right: e.gone ? '' : `<button class="tr-link" data-act="trEdit" data-id="${esc(e.id)}">${I.pen}Edit</button>` })}<div class="tr-b">
    ${figure(156, main, help)}${figureKey([...main, ...help])}${muscles('Main', main)}${muscles('Helping', help)}
    ${main.length ? '' : '<p class="tr-sum">This exercise was deleted, so its muscles aren’t known.</p>'}</div>`;
}

// The open form is page().d, so it stays while the page is drawn again.
export const formOf = (id) => { const { name, kit, main, help, count, per, one, two, sided, sides } = exerciseOf(id, state), helps = helpsYou(exerciseOf(id, state)); return { name, kit, main: [...main], help: [...help], count, ...(per && { per }), ...(one && { one }), ...(two && { two }), ...(sided != null && { sided }), ...(sides && { sides }), ...(helps && { helps }) }; };
// How many dumbbells, kettlebells or cables, in place of the question below. The weight is always that of one of them.
const HOW_MANY = [['total', 'One'], ['hand', 'Two'], ['side', 'One, each side']];
// id: for the exercise itself, from its sheet. Without it, for the open form.
const howMany = (d, id) => { const [icon, all] = PIECES[d.kit]; return `<h2 class="tr-lab">How many ${all}?</h2><div class="tr-db" role="group" aria-label="How many ${all}?">${HOW_MANY.map(([v, name]) => `<button data-act="trPer" data-v="${v}" ${id ? `data-id="${esc(id)}"` : ''} aria-pressed="${perOf(d) === v}"><span class="tr-db-i ${v} ${icon === 'dumbbell' ? '' : 'tall'}">${I[icon].repeat(v === 'total' ? 1 : 2)}</span><b>${name}${I.check}</b><span class="tr-s">30 counts as ${v === 'total' ? 30 : 60}</span></button>`).join('')}</div>`; };
const WAYS = [['', 'Both sides together'], ['1', 'One side at a time']];
const ways = (d, id) => `<h2 class="tr-lab">How do you do it?</h2><div class="tr-chips tr-wrap" role="group" aria-label="How do you do it?">${WAYS.map(([v, name]) => `<button class="chip" data-act="trWay" data-v="${v}" ${id ? `data-id="${esc(id)}"` : ''} aria-pressed="${oneWay(d) === !!v}">${name}</button>`).join('')}</div>`;
// In the sheet of an exercise, in a routine or a workout: how it is done, and left and right apart where they can differ. Kept for the exercise.
export function sidesHTML(id) {
  const e = exerciseOf(id, state); if (e.gone) return '';
  return `<div class="tr-how">${byPiece(e) ? howMany(e, id) : ways(e, id)}</div>${canSplit(e) || e.sides ? `<div class="tr-row tr-sides"><span class="tr-n"><b>Log left and right separately</b><span class="tr-s">For when your sides differ</span></span><span class="seg sm" role="group" aria-label="Log left and right separately">${[['1', 'On'], ['', 'Off']].map(([v, l]) => `<button class="chip ${!!v === !!e.sides ? 'on' : ''}" data-act="trSides" data-id="${esc(id)}" data-v="${v}" aria-pressed="${!!v === !!e.sides}">${l}</button>`).join('')}</span></div>` : ''}`;
}
// Whether its weight is help, for the form.
const helpRow = (d) => `<div class="tr-row tr-sides tr-helps"><span class="tr-n"><b id="trHelps">The weight helps you</b><span class="tr-s">${d.helps ? 'Less weight is harder, so your best is the least help' : 'For assisted exercises, where less weight is harder'}</span></span><span class="seg sm" role="group" aria-labelledby="trHelps">${[['1', 'On'], ['', 'Off']].map(([v, l]) => `<button class="chip ${!!v === !!d.helps ? 'on' : ''}" data-act="trHelps" data-v="${v}" aria-pressed="${!!v === !!d.helps}">${l}</button>`).join('')}</span></div>`;
const helped = (help) => partNames(help, 4).toLowerCase();
export function editPage() {
  const { id, d } = page(), of = (m) => (d.main.includes(m) ? 'main' : d.help.includes(m) ? 'help' : ''), e = id && exerciseOf(id, state), weighed = ['wr', 'side'].includes(d.count);
  return `${head(id ? 'Edit exercise' : 'Create exercise', { right: '<button class="tr-btn tr-hb" data-act="trSaveEx">Save</button>' })}<div class="tr-b">
    <label class="tr-lab" for="trEx">Name</label><input id="trEx" class="tr-in" value="${esc(d.name)}" maxlength="60" autocomplete="off" enterkeyhint="done">
    <h2 class="tr-lab">Done with</h2>${chips(KITS.map((k) => [k, k]), 'trKit', kitOf(d), 'tr-wrap')}${kitOf(d) === 'Other' ? `<input id="trKitName" class="tr-in tr-kit" aria-label="Name of the equipment" placeholder="What is it? Sled, rings, sandbag…" value="${d.kit === 'Other' ? '' : esc(d.kit)}" maxlength="30" autocomplete="off" enterkeyhint="done">` : ''}
    <h2 class="tr-lab">What you count</h2>${chips(COUNTS, 'trCount', weighed ? 'wr' : d.count, 'tr-wrap')}${d.count === 't' ? '<p class="tr-s tr-timed">Each set gets a Start button with a timer.</p>' : ''}
    ${byPiece(d) ? howMany(d) : ways(d)}
    <h2 class="tr-lab">Muscles</h2><p class="tr-s tr-tip">Tap once for main, twice for helping.</p>
    <button class="tr-btn2 tr-wide tr-from" data-act="trCopyFrom">Copy from another exercise</button>${id ? '' : `<button class="tr-link tr-ask-ai" data-act="trAskAI">Not sure? Ask your AI${I.chev}</button>`}
    ${figureMap(156, of, 'trTapPart', ', to pick muscles. They are also listed below')}${figureKey([...d.main, ...d.help])}
    <p class="tr-sum">${d.main.length ? `${partNames(d.main, 4)}.` : 'No main muscle yet.'}${d.help.length ? ` Helped by ${helped(d.help)}.` : ''}</p>
    ${partsByGroup().map(([g, list]) => `<fieldset class="tr-parts"><legend class="tr-s">${g}</legend><div class="tr-chips tr-wrap">${list.map((m) => `<button data-act="trTapPart" data-id="${m.id}" class="${of(m.id)}${m.under ? ' under' : ''}" aria-label="${m.name}, ${{ main: 'main', help: 'helping' }[of(m.id)] || 'not used'}"><i></i>${m.name}</button>`).join('')}</div></fieldset>`).join('')}
    ${weighed && !byPiece(d) ? `<h2 class="tr-lab">The weight you enter is</h2>${chips(PERS.filter(([v]) => v !== (oneWay(d) ? 'hand' : 'side')), 'trPer', perOf(d), 'tr-wrap')}` : ''}
    ${canHelp(d) ? helpRow(d) : ''}
    ${e?.edited ? `<button class="tr-btn2 tr-wide" data-act="trOriginal">Back to the original</button><p class="tr-s tr-tip">On the list it is “${esc(originalOf(id).name)}”.</p>` : ''}
    ${e?.own ? '<button class="tr-del" data-act="trDelEx">Delete exercise</button>' : ''}</div>`;
}
