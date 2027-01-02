// The timer for a set that is held, such as a plank: 5 seconds to get ready, then the time, on a screen big enough to read from the floor.
// It runs from a saved time (state.live.hold, see startHold), so it goes on while the phone is locked. Closing its screen makes it
// small: it is then in the bar at the bottom, or in the card on Home.
import { state, save } from '../../lib/store.js';
import { SIDES, downFrom, holdAt, holdSecs, isWarm, startHold, stopHold } from '../../lib/training.js';
import { I } from '../../components/icons.js';
import { render } from '../../app/render.js';
import { closeSheet, openSheet } from '../../app/sheets.js';
import { $, esc, ui } from '../../app/state.js';
import { topBar } from '../../app/top-bar.js';
import { holdSound, readySound } from './alert.js';
import { redrawCard } from './card.js';
import { after, kgText, liveUnit } from './pages.js';
import { lastOf, liveEx, shown, warmName } from './workout.js';

const LONGEST = 3600; // one that was forgotten stops being one
const down = () => state.ui.holdWay === 'down';
let seen = null; // the second that was last shown, so each one is heard once

// What it goes by: last time's seconds going up, and going down where it starts from. said: what those seconds are.
function goal({ a, b, side }) {
  const x = liveEx(a), { n } = shown(a, b, side), e = state.live.exs[a], own = (isWarm(side) ? e.warm[b] : side ? e.sets[b][side] : e.sets[b]).t;
  if (down()) return { n: downFrom(state.ui.holdFrom?.[x.id], n) };
  return { n, said: own ? 'your goal' : lastOf(x) ? 'last time' : 'the set before' };
}
const upper = (s) => s[0].toUpperCase() + s.slice(1);
function now(at) {
  const v = holdSecs(state.live, Date.now()), { n, said } = goal(at);
  if (v < 0) return { v, n, num: -v, say: 'Get into position', share: 0 };
  const share = n ? Math.min(100, (v / n) * 100) : 0;
  if (down()) return { v, n, share, num: v <= n ? n - v : `+${v - n}`, say: v < n ? 'seconds to go' : v === n ? 'Done. Keep going if you can' : `${v} seconds in all` };
  return { v, n, share, num: v, say: !n ? 'seconds' : v < n ? `${upper(said)} ${n} s` : v === n ? `Same as ${said}` : `Longer than ${said}` };
}
const size = (num) => (String(num).length > 3 ? 'four' : String(num).length > 2 ? 'three' : '');

// "set 2 of 3, left", and as it is on the button that starts it: "set 2, left".
const setName = ({ a, b, side }, all) => { const e = state.live.exs[a]; return isWarm(side) ? warmName(e, b).toLowerCase() : `set ${b + 1}${all ? ` of ${e.sets.length}` : ''}${side ? `, ${SIDES[side].toLowerCase()}` : ''}`; };
export const holdBtn = (at, cls = '') => `<button class="tr-btn ${cls}" data-act="trHold" data-a="${at.a}" data-b="${at.b}" ${at.side ? `data-side="${at.side}"` : ''} aria-label="Start ${setName(at)}, ${esc(liveEx(at.a).name)}">Start ${setName(at)}</button>`;
const stopBtn = (v) => (v < 0 ? '<button data-act="trHoldOff">Cancel</button>' : '<button data-act="trHoldStop">Stop</button>');

// While it runs and is small.
const inner = ({ v, num, say }, cls) => `<button class="${cls}" data-act="trHoldBig" aria-label="Show the timer big"><b data-hold>${num}</b><span class="tr-bar-l" data-hold-say>${say}</span>${I.chevU}</button>${stopBtn(v)}`;
export const holdBar = () => `<div class="tr-bar tr-bar-h" role="timer" aria-label="Time held">${inner(now(holdAt(state.live)), 'tr-bar-t')}</div>`;
export const holdFoot = (at) => { const t = now(at); return `<div class="th-rest th-hold" role="timer" aria-label="Time held"><i data-hold-share style="width:${t.share}%"></i>${inner(t, 'th-left')}</div>`; };

/* ---------- the big screen ---------- */
function bigHTML(at) {
  const t = now(at), x = liveEx(at.a), { w } = shown(at.a, at.b, at.side), ready = t.v < 0, d = down();
  return `<div class="ho-top"><button class="tr-ib" data-act="closeSheet" aria-label="Make the timer small">${I.chevD}</button><div><h2>${esc(x.name)}</h2><span class="tr-s">${upper(setName(at, true))}${w ? `, ${kgText(w, liveUnit(at.a))}${after(liveUnit(at.a))}` : ''}</span></div><button class="tr-link" data-act="trHoldOff">Cancel</button></div>
    <div class="ho-mid" role="timer" aria-label="Time held">${ready ? `<b class="ho-n" data-hold>${t.num}</b>` : `<button class="ho-n ${size(t.num)}" data-act="trHoldStop" aria-label="Stop"><span data-hold>${t.num}</span></button>`}<p data-hold-say>${t.say}</p>${ready || !t.n ? '' : `<div class="ho-bar"><i data-hold-share style="width:${t.share}%"></i></div>`}</div>
    ${d ? `<div class="ho-from"><button data-act="trHoldFrom" data-n="-5" aria-label="5 seconds less">−5</button><span>From <b>${t.n}</b> s</span><button data-act="trHoldFrom" data-n="5" aria-label="5 seconds more">+5</button></div>` : ''}
    <div class="tr-tabs ho-way" role="group" aria-label="How it counts">${[['', 'Count up'], ['down', 'Count down']].map(([v, l]) => `<button data-act="trHoldWay" data-v="${v}" aria-pressed="${d === !!v}">${l}</button>`).join('')}</div>
    ${ready ? '<button class="tr-btn2" data-act="trHoldMore" aria-label="5 seconds more to get ready">+5 s</button>' : '<button class="tr-btn" data-act="trHoldStop">Stop</button>'}`;
}
const isBig = () => ui.sheet === 'trHold';
export function openHold() {
  const at = state.live?.hold && holdAt(state.live); if (!at) return;
  delete state.live.hold.small; save();
  ui.sheet = 'trHold'; $('#toast').classList.remove('on');
  openSheet(bigHTML(at), 'tr-hold', 'Time held'); topBar();
}
// Another button in it, so it is drawn again. In between only its numbers change: a button that is being pressed stays the same one.
function drawBig() {
  const el = document.activeElement?.closest?.('.tr-hold [data-act]')?.dataset, sheet = $('.sheet.tr-hold'); if (!sheet) return;
  sheet.innerHTML = bigHTML(holdAt(state.live));
  if (el) (sheet.querySelector(`[data-act="${el.act}"]${el.v != null ? `[data-v="${el.v}"]` : ''}${el.n != null ? `[data-n="${el.n}"]` : ''}`) || sheet.querySelector('.tr-btn'))?.focus({ preventScroll: true });
}

/* ---------- every tick of the clock ---------- */
function drop() { delete state.live.hold; seen = null; save(); if (isBig()) closeSheet(); render(); }
// Whether one is running. Then the rest waits.
export function tickHold() {
  const L = state.live; if (!L.hold) { if (isBig()) closeSheet(); return false; }
  const at = holdAt(L), t = at && now(at);
  if (!at || t.v > LONGEST) { drop(); return false; } // its set was ticked, skipped or taken out
  const was = seen ?? t.v; seen = t.v;
  if (t.v !== was) {
    if (t.v < 0) { if (t.v >= -5) holdSound('ready'); }
    else if (was < 0) { if (t.v < 2) holdSound('go'); }
    else if (t.n && was < t.n && t.v >= t.n && t.v - t.n < 2) holdSound('goal');
    if (was < 0 !== t.v < 0) { drawBig(); const bar = $('.tr-bar-h'); if (bar) bar.outerHTML = holdBar(); redrawCard(); }
  }
  const put = (k, s) => document.querySelectorAll(`[data-hold${k}]`).forEach((el) => { if (el.textContent !== s) el.textContent = s; });
  put('', String(t.num)); put('-say', t.say);
  document.querySelectorAll('[data-hold-share]').forEach((el) => { el.style.width = `${t.share}%`; });
  const n = $('button.ho-n'); if (n) n.className = `ho-n ${size(t.num)}`;
  return true;
}

/* ---------- what its buttons do ---------- */
const again = () => { save(); seen = holdSecs(state.live, Date.now()); drawBig(); };
// done(a, b, set, side) ticks the set and starts the rest.
export const holdActions = (done) => ({
  trHold: (b) => {
    readySound(); startHold(state.live, +b.dataset.a, +b.dataset.b, b.dataset.side, Date.now()); seen = -6;
    save(); render(); openHold();
  },
  trHoldBig: () => openHold(),
  trHoldOff: () => drop(),
  trHoldMore: () => { state.live.hold.from += 5000; again(); },
  trHoldWay: (b) => { if (b.dataset.v) state.ui.holdWay = b.dataset.v; else delete state.ui.holdWay; again(); },
  trHoldFrom: (b) => { const { ex } = state.live.hold, { n } = goal(holdAt(state.live)); (state.ui.holdFrom ||= {})[ex] = Math.min(LONGEST, Math.max(5, n + +b.dataset.n)); again(); },
  trHoldStop: () => {
    const at = holdAt(state.live), w = at && shown(at.a, at.b, at.side).w, t = stopHold(state.live, Date.now()); seen = null;
    if (isBig()) closeSheet();
    if (at && t > 0) done(at.a, at.b, { w, n: t }, at.side); else { save(); render(); }
  },
});
// The screen was closed by hand. If Kaeji is shut down now, it stays small.
export function leaveHold() { if (isBig() && state.live?.hold) { state.live.hold.small = true; save(); topBar($('.pgt')?.dataset.top); } }
