// First-run setup.
import { I, NAV } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { logo, wordmark } from '../../app/render.js';
import { P } from '../../app/state.js';
import { imp, lU, n1, toLen } from '../../app/units.js';

/* ---------- onboarding ---------- */
export function onboardingHTML() {
  const p = P();
  const seg = (name, opts, cur) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label class="seg-o"><input type="radio" name="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  return `<div class="onb">
    <div class="onb-hero">${logo()}<h1>${wordmark("wm-xl")}</h1><p class="onb-tag">No frills. No account. No subscription.</p></div>
    <ul class="onb-what">
      <li><span class="ow-ic">${I.tape}</span><span><b>Body fat from a tape measure</b><small>Weight, body fat, fat mass and lean mass with the US Navy method. Free, at home, no gadgets.</small></span></li>
      <li><span class="ow-ic">${NAV.food}</span><span><b>A calorie calculator that thinks in weeks</b><small>Set a daily target, watch it count down as you eat, and balance a big day across the rest of the week.</small></span></li>
      <li><span class="ow-ic">${I.camera}</span><span><b>Your AI, not ours</b><small>Snap a meal in the AI you already use (ChatGPT, Claude, Gemini or any other) and paste the result in. Kaeji is not an AI wrapper: no extra subscription, and nothing is sent anywhere by kaeji.</small></span></li>
      <li><span class="ow-ic">${I.user}</span><span><b>Your data stays on your phone</b><small>No sign-up, no servers, no tracking. Export a backup whenever you like.</small></span></li>
    </ul>
    <form class="card form ${p.trackMode === 'weight' ? 'wo' : ''}" data-form="onboard">
      <div class="field"><span class="lab">What do you want to track?</span>${seg('trackMode', [['weight', 'Weight only'], ['full', 'Weight + body fat']], p.trackMode)}
        <span class="hint">Body fat needs a tape measure (neck, waist) once a week. You can switch any time in Settings.</span>
        <button type="button" class="link" data-act="guide">${I.info} What’s the US Navy method?</button></div>
      <div class="field fo"><span class="lab">Sex</span>${seg('sex', [['male', 'Male'], ['female', 'Female']], p.sex || 'male')}
        <span class="hint">Women also measure the hip. The Navy formula differs by sex.</span></div>
      <div class="field"><span class="lab">Units</span>${seg('units', [['metric', 'kg · cm'], ['imperial', 'lb · in']], p.units)}</div>
      <label class="field fo"><span class="lab">Height</span>
        <div class="inp"><input name="height" inputmode="decimal" placeholder="${imp() ? '70' : '178'}" value="${p.height ? n1(toLen(p.height)) : ''}"><span class="suf" data-unit="len">${lU()}</span></div>
        <span class="hint">You only enter this once. Change it in Settings if needed.</span></label>
      <div class="field"><span class="lab">How often do you weigh in?</span>${seg('weighFreq', [['daily', 'Every day'], ['weekly', 'Once a week']], p.weighFreq)}</div>
      <div class="field fo"><span class="lab">How often do you take tape measurements?</span>${seg('measureFreq', [['weekly', 'Once a week'], ['daily', 'Every day']], p.measureFreq)}</div>
      <label class="field fo"><span class="lab">Measurement day</span>
        <select name="measureDay">${C.DOW.map((d, i) => `<option value="${i}" ${p.measureDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="field"><span class="lab">Weeks start on</span>
        <select name="weekStart">${C.DOW.map((d, i) => `<option value="${i}" ${p.weekStart === i ? 'selected' : ''}>${d}</option>`).join('')}</select>
        <span class="hint">Your weekly average weight runs over this 7-day week.</span></label>
      <button class="btn primary big" type="submit">Start tracking</button>
      <button class="btn ghost" type="button" data-act="import">Import existing data (CSV)</button>
    </form></div>`;
}
