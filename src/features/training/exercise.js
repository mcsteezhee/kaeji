// One exercise: the guide with its muscles, and the form for your own or a changed one.
import { state } from '../../lib/store.js';
import { figure, figureKey, figureMap } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { COUNTS, KITS, PART, PERS, exerciseEdit, exerciseOf, originalOf, partNames, partsByGroup, perOf, withPer } from '../../lib/training.js';
import { esc } from '../../app/state.js';
import { chips, head, page } from './pages.js';

// Another answer to what its weight stands for, without the form.
export const setPer = (id, per) => keep(id, withPer(formOf(id), per));
// Left and right apart: 'L', 'R', 'LL' or 'RR' (see lib/training.js), or null for off.
export function setSides(id, sides) {
  if (exerciseOf(id, state).gone) return;
  const e = formOf(id); delete e.sides; keep(id, sides ? { ...e, sides } : e);
}
function keep(id, next) {
  const base = originalOf(id), own = state.exOwn.find((e) => e.id === id);
  if (own) { delete own.per; delete own.sides; Object.assign(own, next); return; }
  const edit = exerciseEdit(base, next); if (edit) state.exEdits[id] = edit; else delete state.exEdits[id];
}
const muscles = (title, ids) => (ids.length ? `<h2 class="tr-h2">${title}</h2>${ids.map((m) => `<button class="tr-row tr-line" data-act="trMuscle" data-id="${m}"><span class="tr-n">${PART[m].name}</span><span class="tr-s">${PART[m].group}</span>${I.chev}</button>`).join('')}` : '');
export function guidePage() {
  const e = exerciseOf(page().id, state, page().name), main = e.main.filter((m) => PART[m]), help = e.help.filter((m) => PART[m]);
  return `${head(esc(e.name), { sub: esc(e.kit), right: e.gone ? '' : `<button class="tr-link" data-act="trEdit" data-id="${esc(e.id)}">${I.pen}Edit</button>` })}<div class="tr-b">
    ${figure(156, main, help)}${figureKey()}${muscles('Main', main)}${muscles('Helping', help)}
    ${main.length ? '' : '<p class="tr-sum">This exercise was deleted, so its muscles aren’t known.</p>'}</div>`;
}

// The open form is page().d, so it stays while the page is drawn again.
export const formOf = (id) => { const { name, kit, main, help, count, per, one, sided, sides } = exerciseOf(id, state); return { name, kit, main: [...main], help: [...help], count, ...(per && { per }), ...(one && { one }), ...(sided && { sided }), ...(sides && { sides }) }; };
// How many dumbbells, in place of the question below. The weight is always the one written on a dumbbell.
export const DUMBBELLS = [['total', 'One'], ['hand', 'Two'], ['side', 'One, each side']];
const dumbbells = (d) => `<h2 class="tr-lab">How many dumbbells?</h2><div class="tr-db" role="group" aria-label="How many dumbbells?">${DUMBBELLS.map(([v, name]) => `<button data-act="trPer" data-v="${v}" aria-pressed="${perOf(d) === v}"><span class="tr-db-i ${v}">${I.dumbbell.repeat(v === 'total' ? 1 : 2)}</span><b>${name}${I.check}</b><span class="tr-s">30 counts as ${v === 'total' ? 30 : 60}</span></button>`).join('')}</div>`;
const helped = (help) => partNames(help, 4).toLowerCase();
export function editPage() {
  const { id, d } = page(), of = (m) => (d.main.includes(m) ? 'main' : d.help.includes(m) ? 'help' : ''), e = id && exerciseOf(id, state), weighed = ['wr', 'side'].includes(d.count);
  return `${head(id ? 'Edit exercise' : 'Your own exercise', { right: '<button class="tr-btn tr-hb" data-act="trSaveEx">Save</button>' })}<div class="tr-b">
    <label class="tr-lab" for="trEx">Name</label><input id="trEx" class="tr-in" value="${esc(d.name)}" maxlength="60" autocomplete="off" enterkeyhint="done">
    <h2 class="tr-lab">Muscles</h2><p class="tr-s tr-tip">Tap once for main, twice for helping.</p>
    <button class="tr-btn2 tr-wide tr-from" data-act="trCopyFrom">Copy from another exercise</button>
    ${figureMap(156, of, 'trTapPart', ', to pick muscles. They are also listed below')}${figureKey()}
    <p class="tr-sum">${d.main.length ? `${partNames(d.main, 4)}.` : 'No main muscle yet.'}${d.help.length ? ` Helped by ${helped(d.help)}.` : ''}</p>
    ${partsByGroup().map(([g, list]) => `<fieldset class="tr-parts"><legend class="tr-s">${g}</legend><div class="tr-chips tr-wrap">${list.map((m) => `<button data-act="trTapPart" data-id="${m.id}" class="${of(m.id)}" aria-label="${m.name}, ${{ main: 'main', help: 'helping' }[of(m.id)] || 'not used'}"><i></i>${m.name}</button>`).join('')}</div></fieldset>`).join('')}
    <h2 class="tr-lab">Done with</h2>${chips(KITS.map((k) => [k, k]), 'trKit', d.kit, 'tr-wrap')}
    <h2 class="tr-lab">What you count</h2>${chips(COUNTS, 'trCount', weighed ? 'wr' : d.count, 'tr-wrap')}
    ${weighed && d.kit === 'Dumbbells' ? dumbbells(d) : weighed ? `<h2 class="tr-lab">The weight you enter is</h2>${chips(PERS, 'trPer', perOf(d), 'tr-wrap')}` : ''}
    ${e?.edited ? `<button class="tr-btn2 tr-wide" data-act="trOriginal">Back to the original</button><p class="tr-s tr-tip">On the list it is “${esc(originalOf(id).name)}”.</p>` : ''}
    ${e?.own ? '<button class="tr-del" data-act="trDelEx">Delete exercise</button>' : ''}</div>`;
}
