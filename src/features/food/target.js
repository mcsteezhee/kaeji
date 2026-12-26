// The daily calorie goal (called "target" in code): work it out, ask your AI, or type it in.
import { state, save } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import * as F from './model.js';
import { wo } from '../../app/metrics.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, D, P, esc, measured, ui } from '../../app/state.js';
import { LIMITS, eName, eU, fieldValue, heightField, heightText, imp, mU, massText, n1, nd, parseNum, toMass, unitAttrs, unitBtn } from '../../app/units.js';
import { kc } from './food.js';

/* ---------- daily calorie target ---------- */
export const latestW = () => D.weeks.filter((w) => w.w != null).at(-1)?.w ?? null;
export const latestLBM = () => (wo() ? null : measured().at(-1)?.lbm ?? null);

export function rateOptions(rate) {
  const opts = F.rates(imp()), cur = F.nearestRate(opts, rate);
  return opts.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}${v ? ` (${v > 0 ? '+' : '−'}${kc(Math.abs(v) * F.KCAL_PER_KG / 7)} ${eU()}/day)` : ''}</option>`).join('');
}

export function openTarget(mode) {
  ui.sheet = 'target';
  ui.targetMode = mode || ui.targetMode || 'calc';
  const p = P(), w = latestW(), lbm = latestLBM(), m = ui.targetMode;
  const radio = (name, v, cur, label, sub = '') => `<label class="opt"><input type="radio" name="${name}" value="${v}" ${String(v) === String(cur) ? 'checked' : ''}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const tabs = `<div class="seg sm t-modes">${[['calc', 'Work it out'], ['ai', 'Ask my AI'], ['manual', 'Type it in']].map(([v, l]) => `<button type="button" class="chip ${m === v ? 'on' : ''}" data-act="targetMode" data-v="${v}">${l}</button>`).join('')}</div>`;
  const rateSel = `<label class="field"><span class="lab">Weight change</span><select name="rate">${rateOptions(p.rate)}</select></label>`;
  const stats = `<div class="grid2">
      ${!p.sex ? `<label class="field"><span class="lab">Sex</span><select name="sex"><option value="male">Male</option><option value="female">Female</option></select></label>` : ''}
      <label class="field"><span class="lab">Age</span><div class="inp"><input name="age" inputmode="numeric" value="${p.age ?? ''}" placeholder="30"><span class="suf">yrs</span></div></label>
      <label class="field"><span class="lab">Weight</span><div class="inp"><input name="w" ${unitAttrs('mass', w, { eg: ['80', '180'], dec: true })}>${unitBtn('mass')}</div></label>
      ${!p.height ? `<label class="field"><span class="lab">Height</span>${heightField('name="h"', null)}</label>` : ''}
    </div>`;
  let body = '';
  if (m === 'calc') body = `${stats}
    ${w != null ? `<p class="hint t-hint">Weight is your latest weekly average.</p>` : ''}
    <div class="field"><span class="lab">How active is your day?</span>
      <div class="opts">${F.ACTIVITY.map(([v, l, d]) => radio('act', v, p.act, l, d)).join('')}</div>
      <span class="hint">Counted for the whole day, not just workouts. Most people overestimate this, so if you sit most of the day, start at Sedentary.</span></div>
    ${rateSel}
    ${lbm != null ? `<div class="field"><span class="lab">Formula</span>
      <div class="opts">${radio('method', 'mifflin', p.bmrMethod, 'Mifflin-St Jeor', 'Age, height and weight. The standard choice.')}${radio('method', 'katch', p.bmrMethod, 'Katch-McArdle', `Uses your measured lean mass (${massText(lbm, true)}). Often better if you’re lean or muscular.`)}</div></div>` : ''}
    <div id="tOut"></div>`;
  if (m === 'ai') {
    const ai = F.AIS.find((a) => a.id === p.ai) || F.AIS[0];
    body = `<p class="muted sm t-lead">Your AI can work out a sedentary baseline and add your actual workouts on top, so activity isn’t counted twice. Fill in what you do, and kaeji writes the prompt.</p>
    ${stats}
    <label class="field"><span class="lab">Steps a day outside workouts</span><select name="steps">${['under 5,000', '5,000–7,500', '7,500–10,000', 'over 10,000'].map((v) => `<option ${v === (p.tSteps || '5,000–7,500') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field"><span class="lab">Your weekly exercise</span><textarea name="ex" rows="3" placeholder="e.g. 3 runs a week, 2 gym sessions of about an hour, lots of walking.">${esc(p.tEx || '')}</textarea></label>
    ${rateSel}
    <div class="seg sm ai-pick">${F.AIS.map((a) => `<button type="button" class="chip ${a.id === ai.id ? 'on' : ''}" data-act="aiPickT" data-v="${a.id}">${a.chip || a.name}</button>`).join('')}</div>
    ${ai.url ? `<div class="copy-btns"><button type="button" class="btn" data-act="targetCopy">${I.copy} Copy</button><a class="btn primary" data-act="targetAsk" href="${ai.url}" target="_blank" rel="noopener">Copy &amp; open ${ai.name}</a></div>` : `<button type="button" class="btn primary" data-act="targetCopy">${I.copy} Copy prompt</button>`}
    <details class="ai-prompt" id="tPrompt"><summary>See the prompt</summary><div class="ap-box"><button type="button" class="ap-copy" data-act="targetCopy" aria-label="Copy prompt" title="Copy">${I.copy}</button><pre id="tPromptText"></pre></div></details>
    <div class="field"><span class="lab">Then copy the reply’s last code block</span>
      <div class="ai-w"><textarea id="tReply" class="paste-box" rows="1" placeholder="Paste the reply" aria-label="The AI’s reply"></textarea><button type="button" class="ai-clr" data-act="aiClear" data-for="tReply" aria-label="Clear the text" title="Clear">${I.x}</button></div></div>
    <div id="tAIOut"></div>`;
  }
  if (m === 'manual') body = `<p class="muted sm t-lead">Already know your number, from a coach, a dietitian or your own maths? Put it in here.</p>
    <div class="grid2">
      <label class="field"><span class="lab">${eName()} a day</span><div class="inp"><input name="kcal" ${unitAttrs('energy', p.kcalGoal, { eg: ['2000', '8700'] })} autofocus><span class="suf">${eU()}</span></div></label>
      <label class="field"><span class="lab">Protein (optional)</span><div class="inp"><input name="prot" inputmode="numeric" value="${p.pGoal ?? ''}" placeholder="150"><span class="suf">g</span></div></label>
    </div>
    <button type="button" class="btn primary big" data-act="targetManual">Save goal</button>
    ${p.kcalGoal ? `<button type="button" class="btn ghost" data-act="targetClear">Remove goal</button>` : ''}`;
  openSheet(`<form data-form="target" autocomplete="off">
    ${sheetHead('Daily calorie goal', 'Pick how you want to set it')}
    ${tabs}${body}
    <button type="button" class="link t-how" data-act="foodInfo">${I.info} How the numbers work</button></form>`);
  if (m === 'calc') drawTarget();
  if (m === 'ai') drawTargetPrompt();
}

// The prompt for the user's own AI: sedentary baseline + their real workouts, ending in a line kaeji can read.
export function keepTargetForm() {
  const f = $('form[data-form="target"]'); if (!f) return;
  const fd = new FormData(f), p = P();
  const age = parseNum(fd.get('age')); if (age >= 14 && age <= 100) p.age = Math.round(age);
  if (fd.get('steps')) p.tSteps = fd.get('steps');
  if (fd.get('ex') != null) p.tEx = String(fd.get('ex')).slice(0, 400);
  if (fd.get('rate') != null) p.rate = +fd.get('rate');
  save();
}

export function targetPromptText() {
  const f = $('form[data-form="target"]'); if (!f) return '';
  const fd = new FormData(f), p = P();
  const sex = p.sex || fd.get('sex') || 'male';
  const age = fd.get('age') || '[age]';
  const wv = parseNum(fd.get('w')), cm = p.height || fieldValue(f.h, parseNum(fd.get('h')));
  const bf = wo() ? null : measured().at(-1)?.bf;
  const rate = +fd.get('rate'), ex = String(fd.get('ex') || '').trim();
  const goal = rate < 0 ? `lose about ${F.rateText(rate, imp())} a week` : rate > 0 ? `gain about ${F.rateText(rate, imp())} a week` : 'maintain my weight';
  return `Calculate my daily calorie and protein targets. Don't use a generic "moderately/very active" multiplier: work out my sedentary baseline first, then add the net calories from my actual weekly workouts, so activity isn't counted twice.

Me:
- Sex / age: ${sex === 'female' ? 'Female' : 'Male'}, ${age}
- Height / current weight: ${cm ? heightText(cm) : '[height]'}, ${Number.isFinite(wv) ? `${n1(wv)} ${mU()}` : '[weight]'}
- Body fat: ${bf != null ? `about ${n1(bf)}% (US Navy tape method)` : 'unknown'}

Daily life (not exercise):
- Mostly ${p.act > 1.3 ? 'on my feet' : 'sitting / desk-based'}, about ${fd.get('steps') || '[steps]'} steps a day outside workouts.

Weekly exercise:
- ${ex || '[e.g. 3 runs a week, 2 gym sessions of about an hour]'}

Goal: ${goal}, keeping as much muscle as possible${/run|cycl|swim/i.test(ex) ? ' and recovering well for my training' : ''}.

Please give me:
1. Estimated BMR and non-exercise daily burn.
2. Estimated net exercise burn per week, averaged per day.
3. Total average daily burn (TDEE).
4. One fixed daily calorie target and a daily protein minimum in grams.

Finish with a code block (so I can tap its copy button) containing exactly this one line, with your numbers:
\`\`\`
KAEJI {"kcal":2000,"protein":150}
\`\`\``;
}

export function drawTargetPrompt() {
  const pre = $('#tPromptText'); if (pre) pre.textContent = targetPromptText();
}

export function readTargetReply(text) {
  const out = $('#tAIOut'); if (!out) return;
  const r = F.parseTarget(text);
  if (!r) { out.innerHTML = text.trim() ? `<p class="warn sm">Couldn’t find the kaeji line. Copy the whole reply, including the line that starts with KAEJI.</p>` : ''; ui.aiTarget = null; return; }
  ui.aiTarget = r;
  out.innerHTML = `<div class="tcalc"><div class="t-res"><span class="eyebrow">Your AI suggests</span><b>${kc(r.kcal)} <small>${eU()}</small></b></div>
    ${r.protein ? `<div class="t-row"><span>Protein minimum</span><b>${Math.round(r.protein)} g</b></div>` : ''}
    <button type="button" class="btn primary big" data-act="targetUseAI">Use ${kc(r.kcal)} ${eU()} a day</button></div>`;
}

export function readTarget() {
  const f = $('form[data-form="target"]'); if (!f) return null;
  const fd = new FormData(f), p = P();
  const age = parseNum(fd.get('age')), wv = parseNum(fd.get('w'));
  const cm = p.height || fieldValue(f.h, parseNum(fd.get('h')));
  const sex = p.sex || fd.get('sex') || 'male';
  const kg = fieldValue(f.w, wv), lbm = latestLBM();
  const method = fd.get('method') === 'katch' && lbm != null ? 'katch' : 'mifflin';
  if (!(age >= 14 && age <= 100) || !(kg >= LIMITS.w[0] && kg <= LIMITS.w[1]) || !(cm >= LIMITS.height[0] && cm <= LIMITS.height[1])) return null;
  const bmr = method === 'katch' ? F.bmrKatch(lbm) : F.bmrMifflin(sex, kg, cm, age);
  const act = +fd.get('act') || 1.2, rate = +fd.get('rate');
  return { age: Math.round(age), sex, cm, kg, method, bmr, act, rate, ...F.target({ bmr, act, rate }) };
}

export function drawTarget() {
  const out = $('#tOut'); if (!out) return;
  const r = readTarget();
  if (!r) { out.innerHTML = `<p class="muted sm">Enter your age${latestW() == null ? ' and weight' : ''} to see your goal.</p>`; return; }
  const low = r.kcal < r.bmr;
  // Reality check from what you actually ate and what the scale did.
  const trend = D.days.filter((d) => d.trend != null).map((d) => ({ t: d.t, v: d.trend }));
  const obs = F.observed(state.food || {}, trend, 21, C.todayKey());
  out.innerHTML = `<div class="tcalc">
    <div class="t-row"><span>Resting burn (BMR)<small>${r.method === 'katch' ? 'Katch-McArdle' : 'Mifflin-St Jeor'}</small></span><b>${kc(r.bmr)}</b></div>
    <div class="t-row"><span>× ${r.act} activity<small>${F.ACTIVITY.find((a) => a[0] === r.act)?.[1] || ''}</small></span><b>${kc(r.tdee)}</b></div>
    <div class="t-row"><span>Maintenance<small>Eat this to stay the same weight</small></span><b>${kc(r.tdee)}</b></div>
    ${r.rate ? `<div class="t-row"><span>${r.rate < 0 ? 'Deficit' : 'Surplus'}<small>${F.rateText(r.rate, imp())}/week × ${kc(imp() ? F.KCAL_PER_LB : F.KCAL_PER_KG)} ${eU()} ÷ 7</small></span><b>${r.delta > 0 ? '+' : '−'}${kc(Math.abs(r.delta))}</b></div>` : ''}
    <div class="t-res"><span class="eyebrow">Your daily goal</span><b>${kc(r.kcal)} <small>${eU()}</small></b></div>
    ${low ? `<p class="muted sm t-low">This is below your resting burn, which is common with a desk job. If it feels hard to stick to, try a slower rate.</p>` : ''}
    ${r.rate > 0.3 ? `<p class="muted sm t-low">Gaining faster than about ${imp() ? '0.5 lb' : '0.25 kg'} a week is mostly fat. For lean muscle, pick a slower rate.</p>` : ''}
    <button type="button" class="btn primary big" data-act="targetUse">Use ${kc(r.kcal)} ${eU()} a day</button>
  </div>
  <div class="reality">
    <span class="eyebrow">Reality check</span>
    ${obs.ok
      ? `<p>Over the last 3 weeks you ate about <b>${kc(obs.intake)} ${eU()}</b> a day and your weight trend moved <b>${obs.perWeek > 0 ? '+' : ''}${nd(toMass(obs.perWeek), 2)} ${mU()}/week</b>. That puts your real maintenance near <b>${kc(obs.tdee)} ${eU()}</b>${Math.abs(obs.tdee - r.tdee) > 150 ? `, ${obs.tdee > r.tdee ? 'higher' : 'lower'} than the formula. Trust your real number, or adjust your activity level.` : ', close to the formula.'}</p>`
      : `<p>Formulas are a starting point: activity level is the biggest guess. Log food on 10 of the next 21 days with your daily weigh-ins, and kaeji will show your <b>real</b> maintenance from what the scale does. <span class="muted">(${obs.logged}/10 days so far)</span></p>`}
    <p class="muted sm">Uses about ${kc(imp() ? F.KCAL_PER_LB : F.KCAL_PER_KG)} ${eU()} per ${mU()} of body weight. Real loss is often a bit slower than this rule predicts as your body adapts, which is why the reality check matters.</p>
  </div>`;
}
