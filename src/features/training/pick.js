// Picking exercises for a routine or the running workout, one to swap in, or one to copy the muscles of: search, body part, then the finer part.
import { state } from '../../lib/store.js';
import { figureThumb } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { exerciseOf, partNames, partsByGroup, searchExercises } from '../../lib/training.js';
import { $, esc } from '../../app/state.js';
import { chips, count, head, page } from './pages.js';

// What is there already can't be added again.
const there = (p) => (p.to === 'muscles' ? [] : p.to === 'live' ? state.live?.exs || [] : p.to === 'past' ? state.ui.past?.exs || [] : state.routines.find((r) => r.id === p.id)?.exs || []).map((e) => e.ex);

function rows() {
  const p = page(), q = p.q.trim(), had = there(p), from = p.to === 'muscles', swap = p.swap != null, one = from || swap, { list, total } = searchExercises(state, p);
  return `${list.map((e) => {
    if (from && e.id === p.not) return ''; // the one being changed
    const on = p.picked.includes(e.id), old = had.includes(e.id), n = esc(e.name);
    // Your own can be swiped away, unless another one is about to take its place.
    const mine = e.own && !from && !(swap && old), wrap = mine ? [`<div class="fi-sw tr-resw"><div class="fi-rev" aria-hidden="true">Delete${I.trash}</div>`, '</div>'] : ['', ''];
    return `${wrap[0]}<div class="tr-row tr-pk" ${mine ? `data-own="${esc(e.id)}"` : ''}><button class="tr-th" data-act="trGuide" data-id="${esc(e.id)}" aria-label="Muscles for ${n}">${figureThumb(e.main)}</button>
      <button class="tr-tap" data-act="${from ? 'trCopyPick' : swap ? 'trSwapPick' : 'trTickEx'}" data-id="${esc(e.id)}" ${one ? '' : `aria-pressed="${on}"`} ${old ? 'disabled' : ''}><span class="tr-n"><b>${n}</b><span class="tr-s">${e.own && !from ? 'Yours. ' : ''}${old ? 'Already in' : from ? partNames([...e.main, ...e.help], 3) : `${esc(e.kit)}, ${partNames(e.main, 2).toLowerCase()}`}</span></span>${one ? '' : `<span class="tr-tick">${I.check}</span>`}</button></div>${wrap[1]}`;
  }).join('')}
    ${total ? '' : from || !q ? '<p class="tr-none">Nothing on the list matches.</p>' : `<p class="tr-none"><b>“${esc(q)}” isn’t on the list.</b></p><p class="tr-s tr-new">You can add it as your own.</p><button class="tr-btn2" data-act="trOwn">Create it</button>`}
    ${total > list.length ? `<p class="tr-s tr-more">Showing ${list.length} of ${total.toLocaleString('en')}. Search or pick a part to narrow it down.</p>` : ''}
    ${from || !q || !total ? '' : `<button class="tr-link tr-own" data-act="trOwn">${I.plus}<span>Create “${esc(q)}”</span></button>`}`;
}
const goText = (p) => (p.picked.length ? `Add ${count(p.picked.length, 'exercise')}` : 'Pick one or more');

const swapping = (p) => { const e = (p.to === 'live' ? state.live : state.routines.find((r) => r.id === p.id)).exs[p.swap]; return exerciseOf(e.ex, state, e.name).name; };

export function pickPage() {
  const p = page(), parts = partsByGroup(), group = parts.find(([g]) => g === p.group);
  const title = p.to === 'muscles' ? 'Copy muscles from' : p.swap != null ? `Instead of ${esc(swapping(p).toLowerCase())}` : 'Add exercises';
  return `<div class="tr-pkh">${head(title, { right: p.to === 'muscles' ? '' : `<button class="tr-link" data-act="trOwn">${I.plus}Create</button>` })}<label class="tr-find">${I.search}<input id="trQ" type="search" aria-label="Search exercises" placeholder="Search exercises" value="${esc(p.q)}" autocomplete="off" enterkeyhint="search"></label></div>
    <div class="tr-pkc">${chips([['', 'All'], ...parts.map(([g]) => [g, g])], 'trGroup', p.group || '', 'tr-side')}
    ${group && group[1].length > 1 ? chips([['', 'Any part'], ...group[1].map((m) => [m.id, m.name])], 'trPartOf', p.part || '', 'tr-side tr-words') : ''}</div>
    <div class="tr-b tr-pkl" id="trList">${rows()}</div>
    ${p.to === 'muscles' || p.swap != null ? '' : `<div class="tr-foot"><button class="tr-btn" id="trAdd" data-act="trAdd" ${p.picked.length ? '' : 'disabled'}>${goText(p)}</button></div>`}`;
}
// While searching or ticking only the list is drawn again, so the keyboard stays up.
export function drawPick() {
  const p = page(), b = $('#trAdd');
  $('#trList').innerHTML = rows();
  if (!b) return; // copying and swapping take one tap
  b.textContent = goText(p); b.disabled = !p.picked.length;
}
