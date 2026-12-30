// Create exercise: say how you do it, copy that into your own AI, paste the reply, and the muscles light up.
// The words are kept in state.ui.exAsk ({ text, name, at, from, sent, reply }), even if iOS shuts kaeji down while the AI app is open.
// page().step: nothing (writing), 'wait' (for the reply), 'hand' (pasting by hand), 'copy' (copying by hand) or 'lit' (page().d is the exercise).
import { state, save } from '../../lib/store.js';
import { figure, figureHero } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { exercisePrompt, markWords, readExercise } from '../../lib/exercise-ai.js';
import { COUNTS, KITS, partNames, perOf, withPer } from '../../lib/training.js';
import { AIS } from '../food/model.js';
import { render } from '../../app/render.js';
import { $, P, copyText, esc, ui } from '../../app/state.js';
import { go, head, page } from './pages.js';
import { grow } from './training.js';

const KEEP = 45 * 60e3; // how long an unfinished one waits
const TRIES = ['Standing at the cable, I pull a rope to my face with my elbows high.', 'On my back, feet on the bench, I push my hips up.', 'Face down with a dumbbell between my feet, I bend my knees.'];
const KIT_WORDS = { Barbell: 'a barbell', Machine: 'a machine', Cable: 'a cable', 'Smith machine': 'a Smith machine', Kettlebell: 'a kettlebell', Band: 'a band', Other: 'something else' };
const kitWords = (k) => KIT_WORDS[k] || k.toLowerCase();
// The equipment in the sentence. Dumbbells are there three times: one, two, and one on each side.
const WITHS = KITS.flatMap((k) => (k === 'Dumbbells' ? [['one', 'One dumbbell'], ['two', 'Two dumbbells'], ['side', 'One dumbbell, each side']] : [[k, k]]));
const withOf = (d) => (d.kit !== 'Dumbbells' ? d.kit : { total: 'one', hand: 'two', side: 'side' }[perOf(d)]), withWords = (d) => (d.kit !== 'Dumbbells' ? kitWords(d.kit) : { total: 'one dumbbell', hand: 'two dumbbells', side: 'one dumbbell on each side' }[perOf(d)]);
const countOf = (d) => (d.count === 'side' ? 'wr' : d.count); // each side is weight and reps too
const myAI = () => AIS.find((a) => a.id === P().ai) || AIS[0];
const ask = () => (state.ui.exAsk ||= { text: '', name: '', at: Date.now() });
const top = () => { render(); window.scrollTo(0, 0); };

const WRONG = {
  own: () => `That’s Kaeji’s own prompt. Copy the reply ${myAI().name} gave you, then paste again.`,
  muscles: () => 'There’s no muscle in that reply that Kaeji knows. Ask for the block again, then paste it.',
  none: () => 'That isn’t the reply. Copy the block at the end of it, then paste again.',
};
const wrong = () => { const { wrong: w } = page(); return w ? `<p class="say-no" role="alert">${WRONG[w]()}</p>` : ''; };
const size = (text) => (text.length > 170 ? 3 : text.length > 90 ? 2 : 1);

/* ---------- the page ---------- */
function writing() {
  const { text } = ask(), ai = myAI();
  return `<div class="say-w"><textarea id="trSay" rows="1" maxlength="400" enterkeyhint="done" aria-label="How do you do it?" placeholder="How do you do it?" data-size="${size(text)}">${esc(text)}</textarea><i class="ai-cur"></i></div>
    <div class="say-tries"><p class="tr-s">What you hold, how you stand, which way it moves. Like:</p>${TRIES.map((t, i) => `<button data-act="trSayTry" data-i="${i}"><span>${t}</span>${I.chev}</button>`).join('')}</div>
    <div class="say-know"><p class="tr-s">Already know the muscles?</p><div class="say-links"><button class="tr-link" data-act="trSayMap">Tap them on the body</button><button class="tr-link" data-act="trSayCopyEx">Copy an exercise</button></div></div>
    <div class="say-fig" aria-hidden="true">${figure(156, [])}</div>
    <div class="say-foot say-ask"><div class="ai-names" role="group" aria-label="Who do you want to ask?">${AIS.map((a) => `<button data-act="trSayAI" data-v="${a.id}" aria-pressed="${a === ai}"><span>${a.chip || a.name}</span></button>`).join('')}</div>
      <p class="tr-s">Copies your words and Kaeji’s prompt, ready to paste.</p>
      <div class="say-btns">${ai.url ? `<button class="tr-btn2" data-act="trSayCopy">Copy</button><a class="tr-btn" data-act="trSayGo" href="${ai.url}" target="_blank" rel="noopener">Copy and open ${ai.name}${I.out}</a>` : '<button class="tr-btn" data-act="trSayCopy">Copy</button>'}</div></div>`;
}
const said = (words) => `<button class="say-said" data-size="${size(ask().text)}" data-act="trSayAgain" aria-label="${esc(ask().text)} Change your words">${markWords(ask().text.trim(), words).map(([t, k]) => (k ? `<u class="${k}">${esc(t)}</u>` : esc(t))).join('')}</button>`;
const again = '<button class="tr-link" data-act="trSayAgain">Change my words</button>';
function waiting() {
  return `${said()}<div class="say-fig" aria-hidden="true">${figure(156, [])}</div>
    <div class="say-foot say-wait">${wrong() || '<h2>Got the answer?</h2><p class="tr-s">Copy the block at the end of the reply, then paste it here.</p>'}${again}
      <button class="tr-btn" data-act="trSayPaste">Paste the reply</button></div>`;
}
const byHand = () => `${said()}<div class="say-w say-r"><textarea id="trReply" rows="1" aria-label="The AI’s reply" placeholder="Hold here to paste">${esc(page().text || '')}</textarea><i class="ai-cur"></i></div>
  <div class="say-foot say-wait"><div id="sayNo">${wrong()}</div>${again}</div>`;
const copying = () => `${said()}<div class="tr-b"><p class="tr-s tr-tip">Your phone didn’t let Kaeji copy. Hold the text to copy it, and paste it into ${myAI().name}.</p><pre class="ai-pre">${esc(prompt())}</pre></div>
  <div class="say-foot"><button class="tr-btn" data-act="trSayCopied">I’ve copied it</button></div>`;

const pickOf = (id, label, list, on, text) => `<span class="say-v">${text}<select id="${id}" aria-label="${label}">${list.map(([v, l]) => `<option value="${v}" ${v === on ? 'selected' : ''}>${l}</option>`).join('')}</select></span>`;
function lit() {
  const { d, words, unknown } = page(), low = (ids) => partNames(ids, 5).toLowerCase(), main = partNames(d.main, 4), swap = ui.tr.at(-2)?.swap != null;
  return `${said(words)}<div class="say-fig say-on">${figureHero(d.main, `The body, with ${esc(low(d.main))} in red`, d.help)}</div>
    <div class="say-foot say-lit"><p class="say-m"><i class="k-main"></i>${main}</p>${d.help.length ? `<p class="say-h"><i class="k-help"></i>Helped by ${low(d.help)}</p>` : ''}
      ${unknown.length ? `<p class="tr-s">Kaeji doesn’t have ${esc(unknown.join(', '))}, so that’s left out.</p>` : ''}
      <p class="say-as">Call it <span class="say-v say-name"><span id="sayName">${esc(d.name) || 'a name'}</span><input id="trEx" aria-label="Name" placeholder="a name" value="${esc(d.name)}" maxlength="60" autocomplete="off" enterkeyhint="done"></span>, done with ${pickOf('sayKit', 'Done with', WITHS, withOf(d), withWords(d))}, counted in ${pickOf('sayCount', 'What you count', COUNTS, countOf(d), COUNTS.find((c) => c[0] === countOf(d))[1].toLowerCase())}.</p>
      <div class="say-btns"><button class="tr-link" data-act="trSayFix">Fix muscles</button><button class="tr-btn" data-act="trSaveEx">${swap ? 'Save and swap' : 'Save and add'}</button></div></div>`;
}
export function describePage() {
  const p = page(), step = { wait: waiting, hand: byHand, copy: copying, lit }[p.step] || writing;
  return `${head('Create exercise')}<div class="say ${p.step || ask().text.trim() ? '' : 'say-blank'}">${step()}</div>`;
}

/* ---------- going there ---------- */
// From the list. What was searched for is its name.
export function openDescribe() {
  const { q, to, id, swap } = page(), name = q.trim(), was = state.ui.exAsk;
  if (!was || Date.now() - was.at > KEEP || (name && was.name !== name)) state.ui.exAsk = { text: '', name, at: Date.now() };
  Object.assign(state.ui.exAsk, { from: { to, id, swap } }); save();
  go({ p: 'describe', ...stepOf() });
}
// How far it was: waiting for the reply, or with it.
function stepOf() {
  const { sent, reply } = ask(), r = reply && readExercise(reply);
  return r?.ex ? shownAs(r) : { step: sent ? 'wait' : undefined };
}
const shownAs = ({ ex, words, unknown }) => ({ step: 'lit', wrong: null, d: { ...ex, name: ex.name || ask().name }, words, unknown });
// iOS shut kaeji down while the AI app was open: back to the reply, with the list and the routine or workout behind it.
export function resumeDescribe() {
  const a = state.ui.exAsk, { to, id, swap } = a?.from || {}, box = to === 'live' ? state.live : state.routines.find((r) => r.id === id);
  if (!a?.sent || Date.now() - a.sent > KEEP || !box || (swap != null && !box.exs[swap])) return;
  ui.tab = 'training';
  ui.tr = [{ p: 'home' }, to === 'live' ? { p: 'log' } : { p: 'routine', id }, { p: 'pick', to, id, swap, q: a.name, group: null, part: null, picked: [] }, { p: 'describe', ...stepOf() }];
  top();
}

/* ---------- to the AI and back ---------- */
const prompt = () => exercisePrompt(ask().text, ask().name);
const here = () => page().p === 'describe' && ui.tab === 'training';
function setStep(step) { Object.assign(page(), { step, wrong: null }); top(); }
function sendOff(msg) {
  Object.assign(ask(), { sent: Date.now(), at: Date.now(), reply: '' }); save();
  copyText(prompt(), msg, () => { if (here()) setStep('copy'); });
}
function read(text) {
  const r = readExercise(text);
  if (r.error) { page().wrong = r.error; return false; }
  ask().reply = text; save(); Object.assign(page(), shownAs(r)); delete page().text; top();
  return true;
}
const blankForm = () => ({ name: ask().name, kit: 'Machine', main: [], help: [], count: 'wr' });

export const describeActions = {
  trOwn: () => openDescribe(),
  trSayTry: (b) => { Object.assign(ask(), { text: TRIES[+b.dataset.i], at: Date.now() }); save(); top(); },
  trSayAI: (b) => { P().ai = b.dataset.v; save(); render(); },
  trSayMap: () => go({ p: 'edit', id: null, d: blankForm() }),
  trSayCopyEx: () => { go({ p: 'edit', id: null, d: blankForm() }); go({ p: 'pick', to: 'muscles', q: '', group: null, part: null, picked: [] }); },
  trSayFix: () => { const { d } = page(); go({ p: 'edit', id: null, d: { ...d, main: [...d.main], help: [...d.help] } }); },
  // A real link, so iOS hands it to the AI app. It needs its moment before the page changes.
  trSayGo: () => { sendOff(`Copied. Paste it in ${myAI().name} and send.`); setTimeout(() => { if (here() && !page().step) setStep('wait'); }, 500); },
  trSayCopy: () => { setStep('wait'); sendOff('Copied. Paste it into any chat and send.'); },
  trSayCopied: () => setStep('wait'),
  trSayAgain: () => { Object.assign(ask(), { sent: null, reply: '' }); save(); setStep(); },
  // Reads the clipboard in the tap itself, or iOS refuses. When it can't be read, there is room to paste by hand.
  trSayPaste: () => {
    const hand = () => { if (here()) { setStep('hand'); $('#trReply').focus(); } };
    if (!navigator.clipboard?.readText) { hand(); return; }
    navigator.clipboard.readText().then((text) => {
      if (!here() || page().step !== 'wait') return;
      if (!text.trim()) hand(); else if (!read(text)) render();
    }, hand);
  },
};

document.addEventListener('input', ({ target: el }) => {
  if (el.id === 'trSay') { // the page isn't drawn again while typing, so the keyboard stays up
    Object.assign(ask(), { text: el.value, at: Date.now() }); save();
    el.dataset.size = size(el.value); el.closest('.say').classList.toggle('say-blank', !el.value.trim()); grow(el);
  }
  if (el.id === 'trReply') { page().text = el.value; if (!el.value.trim()) page().wrong = null; else if (read(el.value)) return; $('#sayNo').innerHTML = wrong(); }
  if (el.id === 'trEx' && $('#sayName')) $('#sayName').textContent = el.value || 'a name';
});
document.addEventListener('change', ({ target: el }) => {
  if (el.id === 'sayKit') { const { d } = page(), n = { one: 'total', two: 'hand', side: 'side' }[el.value]; delete d.per; if (d.count === 'side') d.count = 'wr';
    d.kit = n ? 'Dumbbells' : el.value; if (n && d.count === 'wr') page().d = withPer(d, n);
    render(); }
  if (el.id === 'sayCount') { const { d } = page(); d.count = el.value; if (d.count !== 'wr') delete d.per; render(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'trSay') { e.preventDefault(); e.target.blur(); } });
