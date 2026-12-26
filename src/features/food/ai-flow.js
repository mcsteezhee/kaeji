// The Your AI tab of the Log food sheet: finish the sentence, copy it with Kaeji's instructions into the user's own AI, paste the
// reply, check it and log it.
import { save, state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { $, P, esc, toast, ui } from '../../app/state.js';
import { eName, eU, parseNum, readEnergy, unitAttrs } from '../../app/units.js';
import { kc } from './food.js';
import { drawLog, mealWord, sentence } from './log-sheet.js';

// What was typed and the reply are kept (state.ui.aiWeights, state.ui.aiReply), even if iOS shuts kaeji down while the AI app is open.
// ui.aiView: 'ask', 'paste' or 'how' (the instructions) when one was asked for. Otherwise it follows from how far the user got.
const myAI = () => F.AIS.find((a) => a.id === P().ai) || F.AIS[0];
export const promptText = () => F.buildPrompt(state.ui.aiWeights, sentence());

export function openFoodAI() {
  ui.sheet = 'foodAI'; ui.flPick = null;
  if (!ui.draft && !ui.aiView && state.ui.aiReply) { const r = read(state.ui.aiReply); if (r.items.length) ui.draft = r.items; }
  if (ui.aiView === 'how') drawHow();
  else if (ui.draft && !ui.aiView) drawDraft();
  else if (ui.aiView === 'paste' || (!ui.aiView && state.ui.aiPendingAt)) drawPaste();
  else drawAsk();
}

/* ---------- ask ---------- */
// A page to write on: the whole of it is the text box. A thick lime cursor shows where the words go until it is tapped.
const page = (id, label, ph, text, more = '') => `<label class="ai-page"><textarea id="${id}" aria-label="${label}" placeholder="${ph}">${esc(text || '')}</textarea><i class="ai-cur"></i>${more}</label>`;
function drawAsk() {
  const ai = myAI(), to = ai.url ? ai.name : 'any chat';
  drawLog('ai', { cls: 'say',
    body: `${page('aiWeights', 'What did you have?', 'What did you have?', state.ui.aiWeights, '<span class="lf-note">Add weights if you know them. Or leave it empty and just send a photo.</span>')}<button type="button" class="ai-wipe" data-act="aiWipe" aria-label="Clear what you typed">Clear</button>`,
    foot: `<div class="ai-more"><div class="ai-names" role="group" aria-label="Who do you want to ask?">${F.AIS.map((a) => `<button type="button" data-act="aiPick" data-v="${a.id}" aria-pressed="${a.id === ai.id}"><span>${a.chip || a.name}</span></button>`).join('')}</div>
      <p class="lf-note">Your words and Kaeji’s prompt get copied. Paste them into ${to}, add your photo, send.</p>
      <div class="ai-links"><button type="button" data-act="aiHow">See the prompt</button><button type="button" data-act="aiHave">I already have a reply</button></div></div>
      ${ai.url ? `<div class="lf-btns"><button type="button" class="lf-copy" data-act="aiCopyGo">Copy</button><a class="lf-go split" data-act="aiGo" href="${ai.url}" target="_blank" rel="noopener"><span>Copy and open ${ai.name}</span>${I.out}</a></div>` : '<button type="button" class="lf-go" data-act="aiCopyGo"><span>Copy</span></button>'}` });
  sizeText($('#aiWeights'));
}
// The words start big and get smaller as there are more of them. Past the smallest size the box scrolls.
export function sizeText(el) { const n = el.value.length; el.dataset.size = n <= 22 ? 1 : n <= 60 ? 2 : n <= 150 ? 3 : 4; }

// Empties what was typed. Undo puts it back, before anything typed since.
export function wipeWords() {
  const was = state.ui.aiWeights, set = (text) => {
    state.ui.aiWeights = text; save();
    const el = $('#aiWeights'); if (el) { el.value = text; sizeText(el); }
  };
  set(''); $('#aiWeights').focus();
  toast('Cleared', () => set([was, state.ui.aiWeights].filter(Boolean).join('\n')));
}

function drawHow() {
  const ai = myAI();
  drawLog('ai', {
    body: `<h2 class="ai-say sm">Kaeji’s prompt</h2><p class="lf-note">Save it ${ai.id === 'gemini' ? 'in a Gem' : ai.url ? 'in a Project' : 'as a custom instruction or project'} and next time you only need the photo.</p><pre class="ai-pre">${esc(promptText())}</pre>`,
    foot: `<div class="lf-btns"><button type="button" class="lf-back" data-act="aiBack" aria-label="Back">${I.chevL}</button><button type="button" class="lf-go" data-act="aiCopy">Copy</button></div>` });
}

/* ---------- paste ---------- */
function drawPaste() {
  const ai = myAI();
  // Until there is a reply, a tap anywhere on the page pastes it.
  drawLog('ai', { cls: 'say reply',
    body: `<div id="aiOut" role="status"></div>${page('aiReply', 'The AI’s reply', 'Paste the reply', state.ui.aiReply)}<button type="button" class="ai-any" data-act="aiPaste" tabindex="-1" aria-hidden="true"></button>`,
    foot: `<p class="lf-note">In ${ai.url ? ai.name : 'your AI'}, copy the block at the end of the reply. The whole reply works too.</p>
      <div class="ai-links"><button type="button" data-act="aiAgain">Ask again</button><button type="button" data-act="aiRedo" id="aiRedo">Clear</button></div>
      <button type="button" class="lf-go" data-act="aiPaste"><span id="aiPasteT"></span></button>` });
  syncReply();
  if (state.ui.aiReply) readReply(state.ui.aiReply);
}
// What the paste step offers depends on whether something is there already.
function syncReply() {
  const has = !!state.ui.aiReply;
  $('#aiRedo').hidden = !has; $('.ai-any').hidden = has; $('#aiPasteT').textContent = has ? 'Paste again' : 'Paste the reply';
}
// Coming back without copying the reply leaves Kaeji's own instructions on the clipboard, and they hold an example line.
function read(text) {
  const own = String(text).trim().startsWith(F.PROMPT.slice(0, 50)), r = F.parseReply(own ? String(text).replace(F.PROMPT.match(/KAEJI \{.*\}/)[0], '') : text);
  return own && !r.items.length ? { items: [], error: 'That is Kaeji’s prompt. Copy your AI’s reply, then paste it here.' } : r;
}
export function readReply(text) {
  const r = read(text), out = $('#aiOut');
  if (r.items.length) { ui.draft = r.items; ui.draftOpen = null; ui.aiView = null; document.activeElement?.blur(); openFoodAI(); return; }
  ui.draft = null;
  if (out) { out.innerHTML = text.trim() ? '<p class="warn sm"></p>' : ''; if (text.trim()) out.firstChild.textContent = r.error; syncReply(); }
}

/* ---------- check ---------- */
// ui.draft: the foods in the reply. ui.draftOpen: the one being changed.
export function drawDraft() {
  const list = ui.draft, x = list[ui.draftOpen], last = list.length - 1;
  const food = (f, i) => `<button type="button" class="ai-food" data-act="draftOpen" data-i="${i}" aria-expanded="${i === ui.draftOpen}"><span data-name="${i}">${esc(f.name) || '…'}</span> <b data-kcal="${i}">${chip(f)}</b></button>${i === last ? '.' : i === last - 1 ? ' and ' : ', '}`;
  const num = (k, label, attrs) => `<label><span>${label}</span><input data-k="${k}" ${attrs || `inputmode="decimal" value="${x[k] ?? ''}" placeholder="0"`} autocomplete="off"></label>`;
  drawLog('ai', {
    body: `<h2 class="ai-say sm">${list.map(food).join('')}</h2>
      ${x ? `<div class="ai-fix"><div class="ai-fix-h"><input data-k="name" value="${esc(x.name)}" maxlength="60" aria-label="Food" autocomplete="off"><button type="button" data-act="draftDel">Not mine</button></div>
        <div class="ai-nums">${num('g', 'Grams')}${num('kcal', eU() === 'kJ' ? 'kJ' : eName(), unitAttrs('energy', x.kcal))}${num('p', 'Protein')}${num('c', 'Carbs')}${num('f', 'Fat')}</div>${x.note ? `<p class="lf-note">${esc(x.note)}</p>` : ''}</div>`
    : '<p class="lf-note">Something off? Tap a food to fix it.</p>'}`,
    foot: `<div class="ai-links"><button type="button" data-act="draftMore">I had something else too</button><button type="button" data-act="aiAgain">Ask again</button></div>
      <button type="button" class="lf-go split" data-act="draftSave"><span data-to-meal="Log">Log ${mealWord()}</span><b id="aiTotal">${kc(F.totals(list).kcal)}</b></button>` });
}
const chip = (x) => (x.kcal == null ? '?' : kc(x.kcal));

// Reads the open food's fields. The sentence and the total follow in place, so the box being typed in keeps its focus.
export function syncDraft() {
  const i = ui.draftOpen, x = ui.draft?.[i]; if (!x) return;
  document.querySelectorAll('.ai-fix input').forEach((el) => {
    const k = el.dataset.k;
    if (k === 'name') { x.name = el.value.trim(); return; }
    const v = parseNum(el.value), n = k === 'kcal' ? readEnergy(el, v) : v;
    x[k] = n == null || Number.isNaN(n) || n < 0 ? (k === 'kcal' || k === 'g' ? null : 0) : n;
  });
  $(`[data-name="${i}"]`).textContent = x.name || '…'; $(`[data-kcal="${i}"]`).textContent = chip(x);
  $('#aiTotal').textContent = kc(F.totals(ui.draft).kcal);
}
