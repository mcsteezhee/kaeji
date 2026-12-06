// The "Share feedback" sheet: tap-to-pick questions plus a few text boxes, sent through the user's own email app.
import { I } from '../../components/icons.js';
import { FB_CHOICE, FB_TEXT, feedbackMail, hasAnswers } from '../../lib/feedback.js';
import { closeSheet, openSheet, sheetHead } from '../../app/sheets.js';
import { $, esc, toast, ui } from '../../app/state.js';
import { appMeta, mailHref } from './settings.js';

const answers = () => (ui.fb ||= { goal: [], feat: [] });

export function openFeedback() {
  ui.sheet = 'feedback';
  const a = answers();
  const on = (x, v) => (x.multi ? (a[x.id] || []).includes(v) : a[x.id] === v);
  const choice = (x) => `<div class="fb-q ${x.other && on(x, 'Other') ? 'other-on' : ''}" data-q="${x.id}">
      <p class="fb-l">${x.q}${x.multi ? ' <small>Pick any</small>' : ''}</p>
      <div class="fb-opts">${x.opts.map((v) => `<button class="fb-o ${on(x, v) ? 'on' : ''}" data-act="fbPick" data-q="${x.id}" data-v="${esc(v)}" aria-pressed="${on(x, v)}">${v}</button>`).join('')}</div>
      ${x.other ? `<input class="fb-other" data-fb="${x.id}Other" placeholder="Which one?" value="${esc(a[`${x.id}Other`] || '')}">` : ''}
    </div>`;
  const text = (x) => `<label class="fb-q"><span class="fb-l">${x.q}${x.aside ? ` <i class="fb-aside">${x.aside}</i>` : ''}${x.optional ? ' <small>Optional</small>' : ''}</span>
      <textarea data-fb="${x.id}" rows="3">${esc(a[x.id] || '')}</textarea></label>`;
  openSheet(`${sheetHead('How’s kaeji working for you?', 'A minute or two. Tap what fits, skip what doesn’t.')}
    <div class="fb-form">${FB_CHOICE.map(choice).join('')}${FB_TEXT.map(text).join('')}</div>
    <button class="btn primary big" data-act="fbSend">${I.mail} Share feedback</button>
    <p class="muted sm fb-note">Opens your email app with your answers filled in. Nothing from your log is included.</p>`, 'feedback');
}

// Picks toggle in place so typed text is never lost to a re-render.
export function pickFeedback(b) {
  const a = answers(), x = FB_CHOICE.find((q) => q.id === b.dataset.q), v = b.dataset.v;
  if (!x) return;
  if (x.multi) {
    const list = a[x.id] || (a[x.id] = []);
    const i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1); else list.push(v);
  } else a[x.id] = a[x.id] === v ? '' : v;
  b.closest('.fb-opts').querySelectorAll('.fb-o').forEach((o) => {
    const sel = x.multi ? a[x.id].includes(o.dataset.v) : a[x.id] === o.dataset.v;
    o.classList.toggle('on', sel); o.setAttribute('aria-pressed', sel);
  });
  if (x.other) {
    const show = a[x.id].includes('Other');
    b.closest('.fb-q').classList.toggle('other-on', show);
    if (show && v === 'Other') $('.fb-other')?.focus();
  }
}

function readTexts() {
  const a = answers();
  document.querySelectorAll('[data-fb]').forEach((t) => { a[t.dataset.fb] = t.value; });
  return a;
}

export function sendFeedback() {
  const a = readTexts();
  if (!hasAnswers(a)) { toast('Answer at least one question first'); return; }
  const { subject, body } = feedbackMail(a, appMeta());
  location.href = mailHref(subject, body);
  ui.fb = null;
  closeSheet();
  toast('Thanks! Your email app should open now.');
}

// Keep typed text if the sheet is closed by accident.
export const keepFeedback = () => { if (ui.sheet === 'feedback') readTexts(); };
