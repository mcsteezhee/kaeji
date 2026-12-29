// One exercise: the guide with its muscles, and the form for your own or a changed one.
import { state } from '../../lib/store.js';
import { figure, figureKey, figureMap } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { COUNTS, KITS, PART, PERS, exerciseOf, originalOf, partNames, partsByGroup, perOf } from '../../lib/training.js';
import { esc } from '../../app/state.js';
import { chips, head, page } from './pages.js';

const muscles = (title, ids) => (ids.length ? `<h2 class="tr-h2">${title}</h2>${ids.map((m) => `<button class="tr-row tr-line" data-act="trMuscle" data-id="${m}"><span class="tr-n">${PART[m].name}</span><span class="tr-s">${PART[m].group}</span>${I.chev}</button>`).join('')}` : '');
export function guidePage() {
  const e = exerciseOf(page().id, state, page().name), main = e.main.filter((m) => PART[m]), help = e.help.filter((m) => PART[m]);
  return `${head(esc(e.name), { sub: esc(e.kit), right: e.gone ? '' : `<button class="tr-link" data-act="trEdit" data-id="${esc(e.id)}">${I.pen}Edit</button>` })}<div class="tr-b">
    ${figure(156, main, help)}${figureKey()}${muscles('Main', main)}${muscles('Helping', help)}
    ${main.length ? '' : '<p class="tr-sum">This exercise was deleted, so its muscles aren’t known.</p>'}</div>`;
}

// The open form is page().d, so it stays while the page is drawn again.
export const formOf = (id) => { const { name, kit, main, help, count, per } = exerciseOf(id, state); return { name, kit, main: [...main], help: [...help], count, ...(per && { per }) }; };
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
    ${weighed ? `<h2 class="tr-lab">The weight you enter is</h2>${chips(PERS, 'trPer', perOf(d), 'tr-wrap')}` : ''}
    ${e?.edited ? `<button class="tr-btn2 tr-wide" data-act="trOriginal">Back to the original</button><p class="tr-s tr-tip">On the list it is “${esc(originalOf(id).name)}”.</p>` : ''}
    ${e?.own ? '<button class="tr-del" data-act="trDelEx">Delete exercise</button>' : ''}</div>`;
}
