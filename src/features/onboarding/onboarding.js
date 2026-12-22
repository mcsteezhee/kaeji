// First-run setup.
import { I, NAV } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { logo, wordmark } from '../../app/render.js';
import { P } from '../../app/state.js';
import { lU, mU, unitAttrs, unitBtn } from '../../app/units.js';

/* ---------- onboarding ---------- */
// The form's class says which mode is picked; CSS shows only that mode's fields and hints.
export const modeClass = (m) => ({ weight: 'wo', device: 'dv' })[m] || 'tp';
// Two questions make the mode: body fat or not, then how it's measured. Weight is always tracked.
export const formMode = (fd) => (fd.get('track') === 'weight' ? 'weight' : fd.get('bfHow') === 'device' ? 'device' : 'full');

export function onboardingHTML() {
  const p = P();
  const seg = (name, opts, cur, cls = '') => `<div class="seg ${cls}" role="radiogroup">${opts.map(([v, l]) => `<label class="seg-o"><input type="radio" name="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  return `<div class="onb">
    <div class="onb-hero">${logo()}<h1>${wordmark("wm-xl")}</h1></div>
    <ul class="onb-what">
      <li><span class="ow-ic">${I.tape}</span><span><b>Body fat from a tape measure</b><small>Weight, body fat, fat mass and lean mass with the US Navy method. Free, at home, no gadgets. Already use an InBody, a DEXA scan or a smart scale? Type in its reading instead.</small></span></li>
      <li><span class="ow-ic">${NAV.food}</span><span><b>A calorie calculator that thinks in weeks</b><small>Set a daily goal, watch it count down as you eat, and see how your week adds up.</small></span></li>
      <li><span class="ow-ic">${I.camera}</span><span><b>Your AI, not ours</b><small>Snap a meal in the AI you already use (ChatGPT, Claude, Gemini or any other) and paste the result in. Kaeji is not an AI wrapper: no extra subscription, and nothing is sent anywhere by kaeji.</small></span></li>
      <li><span class="ow-ic">${I.user}</span><span><b>Your data stays on your phone</b><small>No sign-up, no servers, no tracking. Export a backup whenever you like.</small></span></li>
    </ul>
    <form class="card form ${modeClass(p.trackMode)}" data-form="onboard">
      <div class="field"><span class="lab">What do you want to track?</span>${seg('track', [['weight', 'Just weight'], ['bf', 'Weight + body fat']], p.trackMode === 'weight' ? 'weight' : 'bf')}
        <span class="hint om-weight">You can add body fat any time in Settings.</span></div>
      <div class="field fo"><span class="lab">How will you measure body fat?</span>${seg('bfHow', [['full', 'Tape measure'], ['device', 'Scale or scan']], p.trackMode === 'device' ? 'device' : 'full')}
        <span class="hint om-full">Neck and waist (plus hip for women) with a tape, once a week. Free, at home. Kaeji works out body fat with the US Navy method.</span>
        <span class="hint om-device">Type in the body fat % from your InBody, DEXA scan, smart scale or calipers. Kaeji works out fat and lean mass.</span>
        <span class="hint">You can switch any time in Settings.</span>
        <button type="button" class="link om-full" data-act="guide">${I.info} What’s the US Navy method?</button></div>
      <div class="field fo"><span class="lab">Sex</span>${seg('sex', [['male', 'Male'], ['female', 'Female']], p.sex || 'male')}
        <span class="hint om-full">Women also measure the hip. The Navy formula differs by sex.</span>
        <span class="hint om-device">Healthy body-fat ranges differ for men and women.</span></div>
      <div class="field"><span class="lab">Weight in</span>${seg('uMass', [['kg', 'kg'], ['lb', 'lb']], mU())}</div>
      <div class="field fo om-full"><span class="lab">Tape measure in</span>${seg('uLen', [['cm', 'cm'], ['in', 'inches']], lU())}
        <span class="hint">Mix them however you like. You can switch any time by tapping the unit next to a number.</span></div>
      <label class="field fo om-full"><span class="lab">Height</span>
        <div class="inp"><input name="height" ${unitAttrs('height', p.height, { eg: ['178', '70'] })}>${unitBtn('height')}</div>
        <span class="hint">You only enter this once. Change it in Settings if needed.</span></label>
      <div class="field"><span class="lab">How often do you weigh in?</span>${seg('weighFreq', [['daily', 'Every day'], ['weekly', 'Once a week']], p.weighFreq)}</div>
      <div class="field fo"><span class="lab">How often do you measure body fat?</span>${seg('measureFreq', [['weekly', 'Once a week'], ['daily', 'Every day']], p.measureFreq)}</div>
      <label class="field fo"><span class="lab">Measurement day</span>
        <select name="measureDay">${C.DOW.map((d, i) => `<option value="${i}" ${p.measureDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="field"><span class="lab">Weeks start on</span>
        <select name="weekStart">${C.DOW.map((d, i) => `<option value="${i}" ${p.weekStart === i ? 'selected' : ''}>${d}</option>`).join('')}</select>
        <span class="hint">Your weekly average weight runs over this 7-day week.</span></label>
      <button class="btn primary big" type="submit">Start tracking</button>
      <button class="btn ghost" type="button" data-act="import">Import existing data (CSV)</button>
    </form></div>`;
}
