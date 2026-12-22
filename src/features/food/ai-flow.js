// Logging food through the user's own AI: copy prompt, open app, paste reply, review.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as F from './model.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, P, esc, ui } from '../../app/state.js';
import { eU, parseNum, readEnergy, unitAttrs } from '../../app/units.js';
import { MAC, foodDay, foodTabs, logSub, kc, macColor } from './food.js';

/* ---------- the AI flow: pick → copy & open → paste → check → save ---------- */
// Both boxes keep their text (state.ui.aiWeights, state.ui.aiReply), even if iOS shuts kaeji down while the AI app is open.
// The × empties a box; it needs an .ai-w around it.
export const clearBtn = (id) => `<button type="button" class="ai-clr" data-act="aiClear" data-for="${id}" aria-label="Clear the text" title="Clear">${I.x}</button>`;
export function openFoodAI() {
  ui.sheet = 'foodAI';
  const p = P(), ai = F.AIS.find((a) => a.id === p.ai) || F.AIS[0];
  const back = !!state.ui.aiPendingAt;
  if (!ui.draftMeal) ui.draftMeal = F.mealFor();
  openSheet(`${sheetHead('Log food', logSub(foodDay()))}${foodTabs('ai')}
    <ol class="ai-steps">
      <li class="${back ? 'done' : ''}">
        <div class="as-h"><b>Pick your AI</b></div>
        <div class="seg sm ai-pick">${F.AIS.map((a) => `<button class="chip ${a.id === ai.id ? 'on' : ''}" data-act="aiPick" data-v="${a.id}">${a.chip || a.name}</button>`).join('')}</div>
      </li>
      <li class="${back ? 'done' : ''}">
        <div class="as-h"><b>${ai.url ? `Copy the instructions into ${ai.name}` : 'Copy the instructions into your AI'}</b></div>
        <div class="ai-w"><label class="field"><span class="lab">Weighed it yourself? <small class="muted">(optional)</small></span>
          <textarea id="aiWeights" rows="1" placeholder="rice 150g, egg 50g">${esc(state.ui.aiWeights || '')}</textarea></label>${clearBtn('aiWeights')}</div>
        ${ai.url ? `<div class="copy-btns"><button class="btn" data-act="aiCopy">${I.copy} Copy</button><a class="btn primary" data-act="aiGo" href="${ai.url}" target="_blank" rel="noopener">Copy &amp; open ${ai.name}</a></div>` : `<button class="btn primary" data-act="aiCopy">${I.copy} Copy instructions</button>`}
        <p class="muted sm">Paste, attach your photo and send. Save the instructions ${ai.id === 'gemini' ? 'in a Gem' : ai.url ? 'in a Project' : 'as a custom instruction or project'} and next time you only need the photo.</p>
        <details class="ai-prompt" id="aiPrompt"><summary>See the instructions</summary><div class="ap-box"><button class="ap-copy" data-act="aiCopy" aria-label="Copy instructions" title="Copy">${I.copy}</button><pre>${esc(F.PROMPT)}</pre></div></details>
      </li>
      <li class="${back ? 'now' : ''}">
        <div class="as-h"><b>Paste the reply</b></div>
        <p class="muted sm as-sub">Copy the code block at the end, or the whole reply.</p>
        <div class="ai-w"><textarea id="aiReply" class="paste-box" rows="1" placeholder="Paste the reply" aria-label="The AI’s reply">${esc(state.ui.aiReply || '')}</textarea>${clearBtn('aiReply')}</div>
        <div id="aiOut"></div>
      </li>
    </ol>`, 'food-ai');
  if (ui.draft) drawDraft();
  else if (state.ui.aiReply) readReply(state.ui.aiReply);
}

export function readReply(text) {
  const r = F.parseReply(text);
  const out = $('#aiOut');
  if (!out) return;
  if (!r.items.length) { ui.draft = null; out.innerHTML = text.trim() ? `<p class="warn sm">${r.error}</p>` : ''; return; }
  ui.draft = r.items;
  drawDraft();
}

export function drawDraft() {
  const out = $('#aiOut');
  if (!out || !ui.draft) return;
  const t = F.totals(ui.draft);
  const num = (i, k, v, l) => `<label><small>${l}</small><input data-i="${i}" data-k="${k}" inputmode="decimal" value="${v ?? ''}"></label>`;
  out.innerHTML = `<div class="draft">
    <div class="d-tot"><span class="eyebrow">Check it, then save</span><b>${kc(t.kcal)} <small>${eU()}</small></b>
      <span class="d-mac">${MAC.map(([k, l]) => `<span><i style="background:${macColor(k)}"></i>${l} ${Math.round(t[k])} g</span>`).join('')}</span></div>
    ${ui.mealLocked ? '' : `<div class="field meal-f"><span class="lab">Which meal?</span><div class="meal-pick">${F.MEALS.map(([m, l]) => `<button class="mp ${ui.draftMeal === m ? 'on' : ''}" data-act="draftMeal" data-v="${m}" aria-pressed="${ui.draftMeal === m}">${l}</button>`).join('')}</div></div>`}
    <div class="fd-rows">
      ${ui.draft.map((x, i) => `<div class="fd-item">
        <div class="fd-top"><input data-i="${i}" data-k="name" value="${esc(x.name)}" aria-label="Food"><button class="fd-x" data-act="draftDel" data-i="${i}" aria-label="Remove">${I.x}</button></div>${x.note ? `<p class="muted sm fd-note">${esc(x.note)}</p>` : ''}
        <div class="fd-nums">${num(i, 'g', x.g, 'g')}<label><small>${eU()}</small><input data-i="${i}" data-k="kcal" ${unitAttrs('energy', x.kcal)}></label>${num(i, 'p', x.p, 'Prot')}${num(i, 'c', x.c, 'Carb')}${num(i, 'f', x.f, 'Fat')}</div></div>`).join('')}
    </div>
    <button class="btn primary big" data-act="draftSave">Add to ${F.MEALS.find((m) => m[0] === ui.draftMeal)[1].toLowerCase()}</button>
  </div>`;
}

export function syncDraft() {
  if (!ui.draft) return;
  document.querySelectorAll('.fd-rows input').forEach((el) => {
    const x = ui.draft[+el.dataset.i]; if (!x) return;
    const k = el.dataset.k;
    if (k === 'name') x.name = el.value.trim();
    else { const v = parseNum(el.value), n = k === 'kcal' ? readEnergy(el, v) : v; x[k] = n == null || Number.isNaN(n) ? (k === 'kcal' || k === 'g' ? null : 0) : n; }
  });
  const t = F.totals(ui.draft), b = $('.d-tot b');
  if (b) b.innerHTML = `${kc(t.kcal)} <small>${eU()}</small>`;
}
