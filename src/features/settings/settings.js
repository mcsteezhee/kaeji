// Settings and the feedback links.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { state } from '../../lib/store.js';
import { clock } from '../../lib/training.js';
import { UNITS } from '../../lib/units.js';
import { CREDIT } from '../../data/exercises.js';
import * as F from '../food/model.js';
import { dev, theme, wo } from '../../app/metrics.js';
import { APP_VERSION, D, P, measured } from '../../app/state.js';
import { topCardHTML } from '../today/top.js';
import { dp, eName, eU, gU, heightField, heightText, lU, mU, unitAttrs, unitBtn } from '../../app/units.js';

/* ---------- settings ---------- */
export function settingsHTML() {
  const p = P(), lifts = Object.values(state.workouts).flat().length;
  const sel = (name, opts, cur) => `<select data-set="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const pick = (g, cur) => `<div class="seg sm">${UNITS[g].map((u) => `<button class="chip ${u === cur ? 'on' : ''}" data-act="unit" data-u="${g}" data-v="${u}" aria-pressed="${u === cur}">${u}</button>`).join('')}</div>`;
  const onOff = (k, label) => `<div class="seg sm" role="group" aria-label="${label}">${[[1, 'On'], [0, 'Off']].map(([v, l]) => `<button class="chip ${p[k] === !!v ? 'on' : ''}" data-act="trRestOpt" data-k="${k}" data-v="${v}" aria-pressed="${p[k] === !!v}">${l}</button>`).join('')}</div>`;
  const dows = C.DOW.map((d, i) => [i, d]);
  return `
    ${topCardHTML()}
    <section class="card set">
      <h2>${I.scale} Tracking</h2>
      <label class="srow col"><span>What to track</span>${sel('trackMode', [['full', 'Weight + body fat from a tape measure'], ['device', 'Weight + body fat from a scale or scan'], ['weight', 'Weight only']], p.trackMode)}</label>
      <p class="muted sm">${wo() ? 'Body fat is hidden. Switch back any time: nothing you logged is deleted.' : dev() ? 'You type in body fat % from your InBody, DEXA, smart scale or calipers. Past tape readings keep their numbers, and the chart marks where you switched.' : 'Body fat from neck and waist with the US Navy formula. Switching method keeps your past readings as they are.'}</p>
    </section>
    <section class="card set">
      <h2>${I.user} Profile</h2>
      ${wo() ? '' : `<label class="srow"><span>Sex</span>${sel('sex', [['male', 'Male'], ['female', 'Female']], p.sex)}</label>
      <label class="srow"><span>Height <small class="muted">${heightText(p.height)}</small></span>${heightField('data-set="height"', p.height, 'sm')}</label>`}
      <label class="srow"><span>Decimal places <small class="muted">e.g. 72.4 or 72.42</small></span>${sel('decimals', [[1, '1'], [2, '2']], dp())}</label>
      <div class="srow"><span>Appearance</span><div class="seg sm">${['light', 'dark'].map((t) => `<button class="chip ${theme() === t ? 'on' : ''}" data-act="theme" data-v="${t}">${t === 'light' ? 'Light' : 'Dark'}</button>`).join('')}</div></div>
      <div class="srow"><span>Weight in</span>${pick('mass', mU())}</div>
      ${wo() ? '' : `<div class="srow"><span>${dev() ? 'Waist in' : 'Tape measurements in'}</span>${pick('len', lU())}</div>`}
    </section>
    <section class="card set">
      <h2>${I.calendar} Routine</h2>
      <label class="srow"><span>Weigh-ins</span>${sel('weighFreq', [['daily', 'Every day'], ['weekly', 'Once a week']], p.weighFreq)}</label>
      ${wo() ? '' : `<label class="srow"><span>${dev() ? 'Body-fat readings' : 'Tape measurements'}</span>${sel('measureFreq', [['weekly', 'Once a week'], ['daily', 'Every day']], p.measureFreq)}</label>`}
      ${!wo() && p.measureFreq === 'weekly' ? `<label class="srow"><span>Measurement day</span>${sel('measureDay', dows, p.measureDay)}</label>` : ''}
      <label class="srow"><span>Week starts on</span>${sel('weekStart', dows, p.weekStart)}</label>
    </section>
    <section class="card set">
      <h2>${I.flame} ${wo() ? 'Goal' : 'Calculation'}</h2>
      ${wo() ? `<label class="srow"><span>Goal weight</span><span class="inp sm"><input data-set="goalW" ${unitAttrs('mass', p.goalW || null, { eg: ['e.g. 75', 'e.g. 170'] })}>${unitBtn('mass')}</span></label>` : `
      <label class="srow col"><span>Weight used for fat and lean mass</span>${sel('weightBasis', [['week', 'Average of that week (recommended)'], ['trail7', '7-day rolling average'], ['day', 'Weight on the measurement day']], p.weightBasis)}</label>
      ${dev() ? '' : `<label class="srow col"><span>US Navy formula</span>${sel('formula', [['metric', 'Metric form (Hodgdon & Beckett)'], ['imperial', 'Imperial form (DoD tape test)']], p.formula)}</label>`}
      <label class="srow"><span>Body-fat goal</span><span class="inp sm"><input data-set="goalBF" inputmode="decimal" value="${p.goalBF ?? ''}" placeholder="e.g. 15"><span class="suf">%</span></span></label>
      ${dev() ? `<button class="link" data-act="bfTips">${I.info} Tips for steady scale and scan readings</button>` : `<button class="link" data-act="guide">${I.info} The US Navy method: how to measure, and the maths</button>`}`}
    </section>
    <section class="card set">
      <h2>${I.food} Food</h2>
      <label class="srow"><span>Daily ${eName().toLowerCase()}</span><span class="inp sm"><input data-set="kcalGoal" ${unitAttrs('energy', p.kcalGoal, { eg: ['e.g. 2000', 'e.g. 8700'] })}><span class="suf">${eU()}</span></span></label>
      <div class="srow"><span>Food energy in</span>${pick('energy', eU())}</div>
      <button class="link" data-act="target">${I.target} Work out my calorie goal</button>
      <label class="srow"><span>Calorie week starts <small class="muted">budget resets</small></span>${sel('kcalWeekStart', [['auto', `Measure day (${C.DOW[F.calWeekStart({ ...p, kcalWeekStart: null })].slice(0, 3)})`], ...dows], p.kcalWeekStart ?? 'auto')}</label>
      <label class="srow"><span>Protein</span><span class="inp sm"><input data-set="pGoal" inputmode="numeric" value="${p.pGoal ?? ''}" placeholder="—"><span class="suf">g</span></span></label>
      <label class="srow"><span>Carbs</span><span class="inp sm"><input data-set="cGoal" inputmode="numeric" value="${p.cGoal ?? ''}" placeholder="—"><span class="suf">g</span></span></label>
      <label class="srow"><span>Fat</span><span class="inp sm"><input data-set="fGoal" inputmode="numeric" value="${p.fGoal ?? ''}" placeholder="—"><span class="suf">g</span></span></label>
      <label class="srow"><span>Your AI app</span>${sel('ai', F.AIS.map((a) => [a.id, a.name]), p.ai)}</label>
      <p class="muted sm">All optional. A common protein goal is about 1.6 g per kg of body weight${D.days.length ? ` (${Math.round(1.6 * (D.weeks.filter((w) => w.w != null).at(-1)?.w || 0))} g for you)` : ''}.</p>
    </section>
    <section class="card set">
      <h2>${I.gym} Training</h2>
      <div class="srow"><span>Weights in the gym</span>${pick('gym', gU())}</div>
      <div class="srow"><span>Rest timer</span>${onOff('restOn', 'Rest timer')}</div>
      ${p.restOn ? `<label class="srow"><span>Rest for <small class="muted">after each set</small></span>${sel('restSecs', [...new Set([30, 45, 60, 75, 90, 120, 150, 180, 240, 300, p.restSecs])].sort((a, b) => a - b).map((n) => [n, clock(n)]), p.restSecs)}</label>
      <div class="srow"><span>Alert when rest is over</span>${onOff('restAlert', 'Alert when rest is over')}</div>` : ''}
      <div class="dlist">
        <button class="drow" data-act="importTraining"><span>Import workouts</span><span class="dtag">JSON</span>${I.chev}</button>
        ${lifts ? `<button class="drow" data-act="trCsv"><span>Export workouts</span><span class="dtag">CSV</span>${I.chev}</button>` : ''}
      </div>
      <p class="dcount">${lifts} workout${lifts === 1 ? '' : 's'} saved</p>
    </section>
    <section class="card set">
      <h2>${I.download} Your data</h2>
      <p class="muted sm">Kept only in this browser on this device. Back up now and then.</p>
      <div class="dlist">
        <button class="drow" data-act="backup"><span>Back up</span><span class="dtag">JSON</span>${I.chev}</button>
        <button class="drow" data-act="exportCSV"><span>Export measurements</span><span class="dtag">CSV</span>${I.chev}</button>
        <button class="drow" data-act="exportFoodCSV"><span>Export food log</span><span class="dtag">CSV</span>${I.chev}</button>
        <button class="drow" data-act="import"><span>Import or restore</span>${I.chev}</button>
      </div>
      <p class="dcount">${D.days.length} day${D.days.length === 1 ? '' : 's'} logged${wo() ? '' : ` · ${measured().length} measured week${measured().length === 1 ? '' : 's'}`}</p>
      <button class="erase-t" data-act="erase">Erase all data</button>
    </section>
    <section class="card set">
      <h2>${I.refresh} App</h2>
      <button class="srow btnrow" data-act="refresh"><span>Check for updates</span><span class="muted">v${APP_VERSION}</span></button>
      <p class="muted sm">Updates install without re-adding the app to your home screen.</p>
      <p class="muted sm">The food list contains information from the Health Promotion Board’s <a href="https://pphtpc.hpb.gov.sg/web/sgfoodid" target="_blank" rel="noopener">Singapore Food Insights Database (SG FoodID)</a>, used under its data licence. Kaeji is not endorsed by HPB.</p>
      <p class="muted sm">${CREDIT}</p>
    </section>
    <section class="card set">
      <h2>${I.mail} Feedback</h2>
      <p class="muted sm">Tell us how kaeji is working for you, or report something broken. Both open your email app with the details filled in.</p>
      <div class="row-btns stack">
        <button class="btn" data-act="feedback">${I.bulb} Share feedback</button>
        <a class="btn" href="${feedbackHref()}">${I.alert} Report a problem</a>
      </div>
    </section>`;
}

// Opens the user's email app. Only the app version and device type are included, never any logged data.
export const FEEDBACK_TO = 'mcsteezhee@outlook.com';
export function appMeta() {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Other';
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'home-screen app' : 'browser';
  return `kaeji v${APP_VERSION} · ${device} · ${installed} · ${theme()} mode`;
}
export const mailHref = (subject, body) => `mailto:${FEEDBACK_TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export function feedbackHref() {
  return mailHref('kaeji: problem report', 'What happened?\n\n\nWhat did you expect instead?\n\n\nSteps to make it happen again (if you know them):\n\n' + `\n---\n${appMeta()}`);
}
