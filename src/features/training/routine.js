// A routine: its name, what it trains, and its exercises with their sets. Everything saves as it is changed.
import { state } from '../../lib/store.js';
import { figure } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { exerciseOf, partNames, partsIn } from '../../lib/training.js';
import { esc } from '../../app/state.js';
import { head, page } from './pages.js';

export const MAX_SETS = 20;
export const routineAt = () => state.routines.find((r) => r.id === page().id);

export function routinePage() {
  const r = routineAt(), exs = r.exs.map((e) => exerciseOf(e.ex, state)), { main, help } = partsIn(exs);
  return `${head(r.exs.length ? 'Edit routine' : 'New routine', { right: '<span class="tr-s">Saves as you go</span>' })}<div class="tr-b">
    <label class="tr-s" for="trName">Name</label><input id="trName" class="tr-name" value="${esc(r.name)}" maxlength="60" placeholder="Back day, Push, Monday…" autocomplete="off" enterkeyhint="done">
    ${figure(112, main, help)}<p class="tr-sum">${exs.length ? `${partNames(main, 5)}` : 'Add exercises to see what this day trains.'}</p>
    ${r.exs.map((e, i) => {
    const x = exs[i], n = esc(x.name);
    return `<div class="tr-row tr-re"><span class="tr-n"><b>${n}</b><span class="tr-s">${partNames(x.main, 2)}</span></span>
      <span class="tr-step"><button data-act="trSets" data-i="${i}" data-n="-1" aria-label="One set fewer, ${n}" ${e.sets < 2 ? 'disabled' : ''}>${I.minus}</button><b aria-label="${e.sets} sets">${e.sets}</b><button data-act="trSets" data-i="${i}" data-n="1" aria-label="One set more, ${n}" ${e.sets >= MAX_SETS ? 'disabled' : ''}>${I.plus}</button></span>
      <button class="tr-ib" data-act="trUp" data-i="${i}" aria-label="Move ${n} up" ${i ? '' : 'disabled'}>${I.chevU}</button><button class="tr-ib tr-rm" data-act="trRemove" data-i="${i}" aria-label="Remove ${n}">${I.x}</button></div>`;
  }).join('')}
    <button class="tr-btn" data-act="trPick" data-id="${esc(r.id)}">${I.plus}Add exercises</button>
    ${r.exs.length ? `<button class="tr-btn2 tr-wide" data-act="trStart" data-id="${esc(r.id)}">Start workout</button>` : ''}
    ${r.exs.length || r.name.trim() ? `<button class="tr-del" data-act="trDelRoutine">Delete routine</button>` : ''}</div>`;
}
