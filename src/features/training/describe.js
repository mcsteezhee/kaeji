// A helper on the Create exercise form: say how you do it, copy that into your own AI, paste the reply, and its muscles are filled in.
// The words and the form are kept in state.ui.exAsk ({ text, at, sent, from, d }), even if iOS shuts kaeji down while the AI app is open.
// page().step: nothing (writing), 'wait' (for the reply), 'hand' (pasting by hand) or 'copy' (copying by hand).
import { state, save } from '../../lib/store.js';
import { figure } from '../../components/figure.js';
import { I } from '../../components/icons.js';
import { exercisePrompt, readExercise } from '../../lib/exercise-ai.js';
import { AIS } from '../food/model.js';
import { render } from '../../app/render.js';
import { $, P, copyText, esc, toast, ui } from '../../app/state.js';
import { go, goBack, head, page } from './pages.js';
import { grow } from './training.js';

const KEEP = 45 * 60e3; // how long an unfinished one waits
const EXAMPLE = 'For example: sitting on a bench, elbow on my knee, I curl one dumbbell up.';
const myAI = () => AIS.find((a) => a.id === P().ai) || AIS[0];
const ask = () => (state.ui.exAsk ||= { text: '', at: Date.now() });
const form = () => ui.tr.at(-2); // the page it helps with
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
  return `<div class="say-top"><h2>Your AI finds the muscles</h2><p class="tr-s">Say how you do it. Kaeji copies it with a prompt, you paste that into your AI, then paste its reply here.</p><label class="tr-lab" for="trSay">How do you do it?</label></div>
    <div class="say-w"><textarea id="trSay" rows="1" maxlength="400" enterkeyhint="done" placeholder="${EXAMPLE}" data-size="${size(text)}">${esc(text)}</textarea></div>
    <div class="say-foot say-ask"><div class="ai-names" role="group" aria-label="Who do you want to ask?">${AIS.map((a) => `<button data-act="trSayAI" data-v="${a.id}" aria-pressed="${a === ai}"><span>${a.chip || a.name}</span></button>`).join('')}</div>
      <p class="tr-s">Copies your words and Kaeji’s prompt, ready to paste.</p>
      <div class="say-btns" ${text.trim() ? '' : 'inert'}>${ai.url ? `<button class="tr-btn2" data-act="trSayCopy">Copy</button><a class="tr-btn" data-act="trSayGo" href="${ai.url}" target="_blank" rel="noopener">Copy and open ${ai.name}${I.out}</a>` : '<button class="tr-btn" data-act="trSayCopy">Copy</button>'}</div></div>`;
}
const said = () => `<button class="say-said" data-size="${size(ask().text)}" data-act="trSayAgain" aria-label="${esc(ask().text)} Change your words">${esc(ask().text.trim())}</button>`;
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

export function describePage() {
  const step = { wait: waiting, hand: byHand, copy: copying }[page().step] || writing;
  return `${head('Ask your AI')}<div class="say">${step()}</div>`;
}

/* ---------- going there ---------- */
// Your own exercise, from the list. What was searched for is its name.
export function openCreate() {
  go({ p: 'edit', id: null, d: { name: page().q.trim(), kit: 'Machine', main: [], help: [], count: 'wr' } });
}
function openDescribe() {
  const { to, id, swap } = ui.tr.at(-2), { d } = page(), was = state.ui.exAsk;
  if (!was || Date.now() - was.at > KEEP) state.ui.exAsk = { text: '', at: Date.now() };
  Object.assign(state.ui.exAsk, { from: { to, id, swap }, d, sent: null }); save();
  go({ p: 'describe' });
}
// iOS shut kaeji down while the AI app was open: back to the reply, with the form, the list and the routine or workout behind it.
export function resumeDescribe() {
  const a = state.ui.exAsk, { to, id, swap } = a?.from || {}, box = to === 'live' ? state.live : state.routines.find((r) => r.id === id);
  if (!a?.sent || !a.d || Date.now() - a.sent > KEEP || !box || (swap != null && !box.exs[swap])) return;
  ui.tab = 'training';
  ui.tr = [{ p: 'home' }, to === 'live' ? { p: 'log' } : { p: 'routine', id }, { p: 'pick', to, id, swap, q: a.d.name, group: null, part: null, picked: [] }, { p: 'edit', id: null, d: a.d, changed: true }, { p: 'describe', step: 'wait' }];
  top();
}

/* ---------- to the AI and back ---------- */
const prompt = () => exercisePrompt(ask().text, form().d.name.trim());
const here = () => page().p === 'describe' && ui.tab === 'training';
function setStep(step) { Object.assign(page(), { step, wrong: null }); top(); }
function sendOff(msg) {
  Object.assign(ask(), { sent: Date.now(), at: Date.now() }); save();
  copyText(prompt(), msg, () => { if (here()) setStep('copy'); });
}
function read(text) {
  const r = readExercise(text);
  if (r.error) { page().wrong = r.error; return false; }
  const { main, help, name } = r.ex, f = form(), { d } = f, was = { ...d };
  Object.assign(d, { main, help, name: d.name.trim() ? d.name : name }); f.changed = true;
  page().step = null; Object.assign(ask(), { sent: null }); goBack(); save();
  toast(r.unknown.length ? `Muscles filled in. Kaeji doesn’t have ${r.unknown.join(', ')}` : 'Muscles filled in', () => { if (page() === f) { Object.assign(f.d, { main: was.main, help: was.help, name: was.name }); render(); } });
  return true;
}

export const describeActions = {
  trOwn: () => openCreate(),
  trAskAI: () => openDescribe(),
  trSayAI: (b) => { P().ai = b.dataset.v; save(); render(); },
  // A real link, so iOS hands it to the AI app. It needs its moment before the page changes.
  trSayGo: () => { sendOff(`Copied. Paste it in ${myAI().name} and send.`); setTimeout(() => { if (here() && !page().step) setStep('wait'); }, 500); },
  trSayCopy: () => { setStep('wait'); sendOff('Copied. Paste it into any chat and send.'); },
  trSayCopied: () => setStep('wait'),
  trSayAgain: () => { Object.assign(ask(), { sent: null }); save(); setStep(); },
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
    el.dataset.size = size(el.value); $('.say-btns').inert = !el.value.trim(); grow(el);
  }
  if (el.id === 'trReply') { page().text = el.value; if (!el.value.trim()) page().wrong = null; else if (read(el.value)) return; $('#sayNo').innerHTML = wrong(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'trSay') { e.preventDefault(); e.target.blur(); } });
