// The first page: pick what to keep track of. The units of each one show once it is picked, already filled in.
import { I } from '../../components/icons.js';
import { state, save } from '../../lib/store.js';
import { PICKS, modeFor, startUnits } from '../../lib/start.js';
import { UNITS, setUnit } from '../../lib/units.js';
import { wordmark } from '../../app/render.js';
import { $, P, commit, ui } from '../../app/state.js';
import { eU, gU, lU, mU } from '../../app/units.js';

// What is picked so far. Only kept when Start is tapped.
const draft = () => {
  if (!ui.start) {
    ui.start = { picks: [], how: 'full' };
    if (P().units === 'metric' && startUnits(navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone) === 'imperial') P().units = 'imperial';
  }
  return ui.start;
};
const ROWS = {
  weight: () => ['Weight', 'Your average each week', 'mass', mU()],
  bf: (on, how) => (!on ? ['Body fat', 'From a tape, a scale or a scan']
    : how === 'device' ? ['Body fat', 'Type in the number it gives you'] : ['Body fat', 'Worked out from your measurements', 'len', lU()]),
  food: () => ['Food', 'Calories, with your own AI', 'energy', eU()],
  gym: () => ['Gym', 'Your routines, sets and muscles', 'gym', gU()],
};
const SAY = { kg: 'kilograms', lb: 'pounds', cm: 'centimetres', in: 'inches', kcal: 'calories', kJ: 'kilojoules' };

export function onboardingHTML() {
  const { picks, how } = draft(), n = picks.length, all = n === PICKS.length;
  const row = (k) => {
    const on = picks.includes(k), [name, sub, group, unit] = ROWS[k](on, how);
    const by = k === 'bf' && on ? ` by <label class="ob-how">${how === 'device' ? 'scale or scan' : 'tape'}${I.chevD}<select data-ob-how aria-label="How do you measure body fat?">
      ${[['full', 'Tape measure'], ['device', 'Scale or scan']].map(([v, l]) => `<option value="${v}" ${v === how ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : '';
    const units = on && group ? `<span class="ob-u" role="group" aria-label="${name} in">${UNITS[group].map((u) => `<button data-act="obUnit" data-u="${group}" data-v="${u}" aria-label="${SAY[u]}" aria-pressed="${u === unit}">${u}</button>`).join('')}</span>` : '';
    return `<li class="ob-row ${on ? 'on' : ''}"><button class="ob-go" role="checkbox" aria-checked="${on}" aria-label="${name}" data-act="obPick" data-v="${k}"></button>
      <span class="ob-n"><b>${name}${by}</b><small>${sub}</small></span>${units}<i class="ob-t">${I.check}</i></li>`;
  };
  return `<main class="ob"><div>${wordmark()}</div><h1>What would you like to keep track of?</h1><p>You can add or change these any time.</p>
    <div class="ob-all"><span aria-live="polite">${all ? 'All picked' : n ? `${n} picked` : 'Pick one or more'}</span><button data-act="obAll">${all ? 'Clear' : 'Select all'}</button></div>
    <ul>${PICKS.map(row).join('')}</ul>
    <div class="ob-end"><button class="tr-btn" data-act="obStart" ${n ? '' : 'disabled'}>Start</button>
      <button class="ob-im" data-act="import">I have a backup or a spreadsheet</button><small>What you log stays on this phone. No account.</small></div></main>`;
}

// Draws the page again and gives the focus back to the button that had it. Never to the drop-down: on an iPhone that opens it.
function draw() {
  const { act, v, u } = document.activeElement?.dataset || {};
  $('#app').innerHTML = onboardingHTML();
  if (act) $(`.ob [data-act="${act}"]${v ? `[data-v="${v}"]` : ''}${u ? `[data-u="${u}"]` : ''}`)?.focus({ preventScroll: true });
}
export const startActions = {
  obPick: (b) => { const d = draft(), k = b.dataset.v; d.picks = d.picks.includes(k) ? d.picks.filter((x) => x !== k) : [...d.picks, k]; draw(); },
  obAll: () => { const d = draft(); d.picks = d.picks.length === PICKS.length ? [] : [...PICKS]; draw(); },
  // The tape and the gym follow the weight's unit until they are picked themselves.
  obUnit: (b) => { const { u, v } = b.dataset, p = P(); if (u === 'mass') p.units = v === 'lb' ? 'imperial' : 'metric'; else setUnit(p, u, v); save(); draw(); },
  obStart: () => {
    const { picks, how } = draft(), p = P(), mode = modeFor(picks, how);
    if (!picks.length) return;
    Object.assign(p, { ready: true, picks: PICKS.filter((k) => picks.includes(k)), trackMode: mode });
    state.ui.metrics = mode === 'weight' ? ['w'] : ['bf', 'fm', 'lbm'];
    ui.start = null; ui.tab = 'home';
    commit('You’re all set'); window.scrollTo(0, 0);
  },
};
// Tape, or scale or scan. The drop-down itself stays, only what is around it changes: iOS is still closing its menu.
document.addEventListener('change', ({ target: el }) => {
  if (!el.matches('[data-ob-how]')) return;
  draft().how = el.value;
  const row = el.closest('.ob-row'), t = document.createElement('template'); t.innerHTML = onboardingHTML();
  const next = t.content.querySelector('[data-ob-how]').closest('.ob-row'), units = $('.ob-u', next);
  $('.ob-how', row).firstChild.data = $('.ob-how', next).firstChild.data;
  $('small', row).textContent = $('small', next).textContent;
  $('.ob-u', row)?.remove(); if (units) $('.ob-t', row).before(units);
});
