// The Today screen: body-fat hero, this week, tiles, progress and goals.
import { sparkline } from '../../components/chart.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { shownOn } from '../../lib/start.js';
import { state } from '../../lib/store.js';
import { M, dev, measIcon, wo } from '../../app/metrics.js';
import { wordmark } from '../../app/render.js';
import { D, P, esc, measured, ui } from '../../app/state.js';
import { conv, delta, fmtK, mU, n1, nd, nk, rawW, toMass, unitOf } from '../../app/units.js';
import { foodTodayHTML } from '../food/food.js';
import { bfTipsCard } from '../learn/bf-tips.js';
import { methodCard as navyCard } from '../learn/navy-guide.js';
import { trainingCard } from '../training/card.js';
import { feedbackHref } from '../settings/settings.js';
import { rangeBaseline } from '../trends/trends.js';

/* ---------- home ---------- */
// The learn card at the bottom: the tape method, or tips for scale and scan readings.
const methodCard = () => (dev() ? bfTipsCard() : navyCard());
// Below the weights, and at the top while a workout runs.
const training = (running) => (!!state.live === running ? trainingCard() : '');
export function homeHTML() {
  const today = C.todayKey();
  const MW = measured(), cur = MW.at(-1), prev = MW.at(-2), first = MW[0];
  if (wo()) return homeWeightHTML(today);
  if (!D.days.length) return startHTML(today);
  let h = training(true) + food() + weekStripHTML(today) + gym();
  h += tilesHTML(cur, prev);
  if (cur) h += progressHTML(cur, rangeBaseline(MW, cur) || first);
  if (cur) h += goalHTML(cur, MW);
  return h + also() + methodCard() + brandFoot();
}

/* ---------- before the first weigh-in ---------- */
// What was picked on the first page comes first. The rest is a line each, until it is used.
function startHTML(today) {
  return training(true) + (shownOn(state).weight ? firstWeighIn(today) : '') + food() + gym() + also() + (wo() ? '' : methodCard());
}
const food = () => (shownOn(state).food ? foodTodayHTML() : '');
// Picked but not used yet: how to begin. Otherwise the card, where training is used (and at the top while a workout runs).
const gym = () => training(false) || (P().picks && !state.live && shownOn(state).gym ? firstRoutine() : '');
function also() {
  const on = shownOn(state), line = (act, name, what) => `<button ${act}><b>${name}</b><span>${what}</span>${I.chev}</button>`;
  const more = (on.weight ? '' : line('data-act="log"', 'Weight', 'Log your first weigh-in')) + (on.food ? '' : line('data-act="tab" data-tab="food"', 'Food', 'Log your first meal')) + (on.gym ? '' : line('data-act="training"', 'Gym', 'Set up a routine'));
  return more && `<section class="also"><h2>Also in kaeji</h2>${more}</section>`;
}
function firstWeighIn(today) {
  const p = P(), when = p.measureFreq === 'daily' ? 'Each time' : `On ${C.DOW[p.measureDay]}s`;
  const tape = { male: 'your neck and waist', female: 'your neck, waist and hip' }[p.sex] || 'your tape measurements';
  return `<section class="card first"><h2>Log your first weigh-in</h2>
    <p>Tap a day to add your weight. Mornings are best, after the bathroom and before food.${wo() ? '' : ` ${when}, add ${dev() ? 'the body fat % from your scale or scan' : tape} too.`}</p>
    ${daysHTML(C.weekStartOf(today, p.weekStart), today)}
    <div class="first-l"><button data-act="week">${I.calendar}Add a past week</button><button data-act="import">${I.upload}Import a spreadsheet</button></div></section>`;
}
function firstRoutine() {
  const r = state.routines[0]; // made, but nothing in it yet
  return `<section class="card first"><h2>${r ? 'Add exercises to your routine' : 'Set up your first routine'}</h2>
    <p>${r ? 'Then you can start it from here.' : 'Name a day, like Back day, and add its exercises. kaeji shows the muscles and remembers every set.'}</p>
    <button class="tr-btn" ${r ? `data-act="trRoutine" data-id="${esc(r.id)}"` : 'data-act="trNew"'}>${I.plus}${r ? 'Add exercises' : 'New routine'}</button></section>`;
}

/* ---------- weight-only mode ---------- */
export const weightWeeks = () => D.weeks.filter((w) => w.w != null);

export function homeWeightHTML(today) {
  if (!D.days.length) return startHTML(today);
  const lw = weightWeeks();
  return training(true) + food() + weekStripHTML(today) + gym() + tilesHTML() + (lw.length ? weightProgressHTML(lw) + weightGoalHTML(lw) : '') + also() + methodCard() + brandFoot();
}

export function weightHeroHTML() {
  const lw = weightWeeks(), cur = lw.at(-1), prev = lw.at(-2), first = rangeBaseline(lw, cur);
  if (!cur) return '';
  return `<section class="hero">
    <div class="hero-top">
      <div><span class="eyebrow">Weekly average weight</span>
        <div class="big">${nd(toMass(cur.w))}<small>${mU()}</small></div>
        <div class="chips">${prev ? `${delta('w', cur.w - prev.w)}<span class="muted sm">vs prev week</span>` : ''}</div>
        ${first && first !== cur ? `<div class="chips">${delta('w', cur.w - first.w)}<span class="muted sm">since week of ${C.fmtDate(first.start)}</span></div>` : ''}
      </div>
      <div class="hero-r"><span class="muted sm">Week ending ${C.fmtDate(cur.end)}</span></div>
    </div></section>`;
}

export function weightProgressHTML(lw) {
  const cur = lw.at(-1), first = rangeBaseline(lw, cur) || lw[0];
  const weeks = Math.max(1, Math.round(C.daysBetween(first.end, cur.end) / 7));
  const slope = C.slopePerDay(lw.slice(-5).map((w) => ({ t: w.t, v: w.w })));
  const perWk = slope != null ? slope * 7 : null;
  const pctBW = perWk != null && cur.w ? (perWk / cur.w) * 100 : null;
  const dW = cur.w - first.w;
  const inR = lw.filter((w) => w.start >= first.start);
  const lo = Math.min(...inR.map((w) => w.w)), hi = Math.max(...inR.map((w) => w.w));
  return `<section class="card">
    <div class="card-h"><h2>Progress</h2><span class="muted sm">${weeks} week${weeks > 1 ? 's' : ''} since week of ${C.fmtDate(first.start)}</span></div>
    <div class="plist"><div class="prow"><span><i style="background:${M.w.color}"></i>${M.w.label}</span><span class="pv">${nd(toMass(first.w))} → <b>${nd(toMass(cur.w))}</b> ${mU()}</span>${delta('w', dW)}</div></div>
    <div class="stats3">
      <div><span class="eyebrow">Weekly pace</span><b class="mid">${perWk != null ? `${perWk > 0 ? '+' : ''}${nd(toMass(perWk), 2)} <small>${mU()}/wk</small>` : '—'}</b><span class="muted sm">${pctBW != null ? `${pctBW > 0 ? '+' : ''}${n1(pctBW, 2)}% of body weight` : 'needs 2+ weeks'}</span></div>
      <div><span class="eyebrow">Lowest · highest</span><b class="mid">${nd(toMass(lo))}<small> · ${nd(toMass(hi))}</small></b><span class="muted sm">weekly averages</span></div>
      <div><span class="eyebrow">Weigh-ins</span><b class="mid">${D.days.filter((d) => d.w != null).length}</b><span class="muted sm">${lw.length} week${lw.length === 1 ? '' : 's'}</span></div>
    </div></section>`;
}

export function weightGoalHTML(lw) {
  const g = P().goalW;
  if (!g) return `<button class="cta subtle" data-act="goalW"><span class="cta-ic">${I.target}</span><span><b>Set a goal weight</b><span class="muted">See how far to go and an estimated date</span></span>${I.chev}</button>`;
  const cur = lw.at(-1), first = lw[0];
  const span = first.w - g; // positive when losing
  const toGo = cur.w - g;
  const reached = span > 0 ? cur.w <= g : span < 0 ? cur.w >= g : true;
  const prog = reached ? 1 : span === 0 ? 0 : Math.max(0, Math.min(1, (first.w - cur.w) / span));
  const recent = lw.slice(-8).map((w) => ({ t: w.t, v: w.w }));
  const s = C.slopePerDay(recent);
  let eta = '';
  if (reached) eta = 'Goal reached. Set a new one in Settings.';
  else if (s != null && recent.length >= 3 && ((toGo > 0 && s < -0.0005) || (toGo < 0 && s > 0.0005))) {
    const days = Math.abs(toGo / s);
    eta = `At your recent pace (${s * 7 > 0 ? '+' : ''}${nd(toMass(s * 7), 2)} ${mU()}/week) you’d reach it around <b>${C.fmtDate(C.addDays(cur.end, Math.round(days)), { year: true })}</b> · ~${Math.ceil(days / 7)} weeks.`;
  } else eta = recent.length < 3 ? 'An estimated date appears after 3 weeks of weigh-ins.' : 'Your weight isn’t moving toward the goal lately, so there’s no date estimate yet.';
  return `<section class="card goal">
    <div class="card-h"><h2>${I.target} Goal: ${nd(toMass(g))} ${mU()}</h2><button class="link" data-act="goalW">Edit</button></div>
    <div class="gbar"><i style="width:${prog * 100}%"></i></div>
    <div class="gbar-l"><span>${nd(toMass(first.w))}</span><span>${Math.round(prog * 100)}% there</span><span>${nd(toMass(g))}</span></div>
    <div class="stats3">
      <div><span class="eyebrow">Now</span><b class="mid">${nd(toMass(cur.w))} <small>${mU()}</small></b><span class="muted sm">weekly average</span></div>
      <div><span class="eyebrow">${toGo >= 0 ? 'To lose' : 'To gain'}</span><b class="mid">${reached ? '0' : nd(toMass(Math.abs(toGo)))} <small>${mU()}</small></b></div>
      <div><span class="eyebrow">Goal</span><b class="mid">${nd(toMass(g))} <small>${mU()}</small></b></div>
    </div>
    <p class="muted sm eta">${eta}</p></section>`;
}

export const brandFoot = () => `<footer class="brand-foot">${wordmark()}<span class="kg-line">kaeji, like kg. Yes, the kilogram.</span><span class="muted sm">Your data stays on this device.</span><span class="fb-links"><button class="link" data-act="feedback">Share feedback</button><span class="muted">·</span><a class="link" href="${feedbackHref()}">Report a problem</a></span></footer>`;

export function bandHero() {
  if (!D.days.length) return '';
  if (wo()) return weightHeroHTML();
  const MW = measured();
  return heroHTML(MW.at(-1), MW.at(-2), rangeBaseline(MW, MW.at(-1)));
}

// On measurement day: logs the weight and the tape. On other days, tapping today's step is enough.
function measureButton(today) {
  const p = P();
  if (wo() || D.byDate.get(today)?.meas || !(p.measureFreq === 'daily' || C.dow(today) === p.measureDay)) return '';
  return `<button class="wk-log due" data-act="log" data-date="${today}" data-meas="1">${measIcon()} ${dev() ? 'Log body fat' : 'Measure today'}</button>`;
}

export function heroHTML(cur, prev, first) {
  const p = P();
  if (!cur) {
    const lw = D.weeks.filter((w) => w.w != null).at(-1);
    return `<section class="hero">
      <div class="hero-l"><span class="eyebrow">Weekly average weight</span>
      <div class="big">${nd(toMass(lw?.w))}<small>${mU()}</small></div></div>
      <button class="hero-go" data-act="log" data-meas="1">${measIcon()} ${dev() ? 'Add body fat to see it here' : 'Measure to see body fat'} ${I.chev}</button></section>`;
  }
  const sexKey = p.sex === 'female' ? 'female' : 'male';
  const cats = C.CATEGORIES[sexKey], max = sexKey === 'female' ? 45 : 40, min = cats[0][1];
  const pos = Math.max(0, Math.min(1, (cur.bf - min) / (max - min))) * 100;
  const gauge = cats.map(([n, lo], i) => {
    const hi = cats[i + 1]?.[1] ?? max;
    return `<div class="gseg ${C.categoryOf(p.sex, cur.bf) === n ? 'on' : ''}" style="flex:${hi - lo}"><span>${n}</span></div>`;
  }).join('');
  const fatPct = cur.bf;
  return `<section class="hero">
    <div class="hero-top">
      <div><span class="eyebrow">Body fat</span>
        <div class="big">${nd(cur.bf)}<small>%</small></div>
        <div class="chips">${prev ? `${delta('bf', cur.bf - prev.bf, { sign: true })}<span class="muted sm">vs prev week</span>` : ''}</div>
        ${first && first !== cur ? `<div class="chips">${delta('bf', cur.bf - first.bf, { sign: true })}<span class="muted sm">since week of ${C.fmtDate(first.start)}</span></div>` : ''}
      </div>
      <div class="hero-r"><button class="pill" data-act="bfScale">${esc(C.categoryOf(p.sex, cur.bf))}</button><span class="muted sm">Week ending ${C.fmtDate(cur.end)}</span></div>
    </div>
    <button class="gauge" data-act="bfScale" aria-label="Body-fat categories: tap for details">${gauge}<i class="gmark" style="left:${pos}%"></i><span class="g-hint">${I.info}</span></button>
    ${cur.fm != null ? `<div class="comp">
      <div class="comp-bar"><i class="cf" style="flex:${fatPct}"></i><i class="cl" style="flex:${100 - fatPct}"></i></div>
      <div class="comp-legend">
        <span><i class="cf"></i>Fat mass <b>${fmtK('fm', cur.fm)}</b></span>
        <span><i class="cl"></i>Lean mass <b>${fmtK('lbm', cur.lbm)}</b></span>
      </div></div>` : ''}
  </section>`;
}

// The seven days from ws on. Each day is a step as tall as its weight. The steps only compare days within the week, so small changes show.
function daysHTML(ws, today) {
  const p = P(), days = [...Array(7)].map((_, i) => C.addDays(ws, i));
  const weights = days.map((d) => D.byDate.get(d)?.w ?? null);
  const steps = C.stepHeights(weights);
  const digits = Math.max(...weights.map((w) => rawW(w).replace(/\D/g, '').length)); // 100.23 has five: the numbers get narrower to fit
  return `<div class="days ${digits > 3 ? `d${Math.min(digits, 5)}` : ''}">${days.map((d, i) => {
    const e = D.byDate.get(d), has = weights[i] != null, fut = d > today;
    const mday = !wo() && p.measureFreq === 'weekly' && C.dow(d) === p.measureDay;
    const label = `${C.DOW[C.dow(d)]} ${C.fmtDate(d)}: ${has ? `${rawW(weights[i])} ${mU()}` : fut ? 'not yet' : 'add weight'}${e?.meas ? ', measured' : mday ? ', measurement day' : ''}`;
    return `<button class="day ${has ? 'has' : ''} ${d === today ? 'today' : ''}" ${fut ? 'disabled' : ''} data-act="log" data-date="${d}" aria-label="${label}">
      <span class="ds" ${has ? `style="height:${Math.round(27 + steps[i] * 39)}px"` : ''}>${has ? rawW(weights[i]) : fut ? '' : '+'}</span>
      <span class="dw">${C.DOW[C.dow(d)][0]}${mday || e?.meas ? `<span class="dm ${e?.meas ? 'done' : ''}">${e?.src === 'device' || (!e?.meas && dev()) ? I.bolt : I.tape}</span>` : ''}</span>
      <span class="dn">${C.toDate(d).getUTCDate()}</span></button>`;
  }).join('')}</div>`;
}

export function weekStripHTML(today) {
  const p = P();
  const now = C.weekStartOf(today, p.weekStart), oldest = C.weekStartOf(D.days[0]?.date || today, p.weekStart);
  // ui.wkBack: how many weeks back the arrows went, no further than the first entry.
  const back = ui.wkBack = Math.max(0, Math.min(ui.wkBack, C.daysBetween(oldest, now) / 7));
  const ws = C.addDays(now, -7 * back);
  const wk = D.weeks.find((w) => w.start === ws);
  const lastWk = D.weeks.filter((w) => w.start < ws && w.w != null).at(-1);
  const avg = wk?.w;
  // Weight-only mode has this week's average and its change in the header already.
  const sum = wo() && !back ? '' : `<div class="week-sum">
      <span><span class="eyebrow">Avg</span> <b>${avg != null ? `${nd(toMass(avg))} ${mU()}` : '—'}</b></span>
      <span class="wk-n"><span class="eyebrow">Days</span> <b>${wk?.n || 0}/7</b></span>
      <span><span class="eyebrow">${back ? 'vs wk before' : 'vs last wk'}</span> ${avg != null && lastWk ? delta('w', avg - lastWk.w) : '<b>—</b>'}</span></div>`;
  return `<section class="card week">
    <div class="card-h"><button class="wk-go" data-act="stripShift" data-n="1" aria-label="Previous week" ${ws <= oldest ? 'disabled' : ''}>${I.chevL}</button>
      <h2>${back > 1 ? C.fmtRange(ws, C.addDays(ws, 6)) : `<span class="wk-w">Weight </span>${back ? 'last' : 'this'} week`}</h2>${back ? `<button class="wk-go next" data-act="stripShift" data-n="-1" aria-label="Next week">${I.chev}</button>` : measureButton(today)}</div>
    ${daysHTML(ws, today)}${sum}</section>`;
}

export function tilesHTML(cur, prev) {
  const MW = measured();
  const recent = D.weeks.slice(-12);
  const recentM = MW.slice(-12);
  const lw = D.weeks.filter((w) => w.w != null);
  const tile = (k, val, d, spark, sub) => `<button class="tile" data-act="trendOf" data-k="${k}">
      <span class="tl"><i style="background:${M[k].color}"></i>${M[k].label}</span>
      <span class="tv">${val}</span><span class="td">${d || '<span class="muted sm">—</span>'}${sub ? `<span class="muted sm">${sub}</span>` : ''}</span>${spark}</button>`;
  const v = (k, x) => (x == null ? '—' : `${nk(k, conv(k, x))}<small>${unitOf(k)}</small>`);
  const wNow = lw.at(-1), wPrev = lw.at(-2);
  if (wo()) return `<section class="tiles one">${tile('w', v('w', wNow?.w), wNow && wPrev ? delta('w', wNow.w - wPrev.w) : '', sparkline(recent.map((w) => toMass(w.w)), M.w.color), 'week avg')}</section>`;
  return `<section class="tiles">
    ${tile('w', v('w', wNow?.w), wNow && wPrev ? delta('w', wNow.w - wPrev.w) : '', sparkline(recent.map((w) => toMass(w.w)), M.w.color), 'week avg')}
    ${tile('fm', v('fm', cur?.fm), cur && prev ? delta('fm', cur.fm - prev.fm) : '', sparkline(recentM.map((w) => w.fm), M.fm.color))}
    ${tile('lbm', v('lbm', cur?.lbm), cur && prev ? delta('lbm', cur.lbm - prev.lbm) : '', sparkline(recentM.map((w) => w.lbm), M.lbm.color))}
    ${tile('waist', v('waist', cur?.waist), cur && prev ? delta('waist', cur.waist - prev.waist) : '', sparkline(recentM.map((w) => w.waist), M.waist.color))}
  </section>`;
}

export function progressHTML(cur, first) {
  const p = P();
  const weeks = Math.max(1, Math.round(C.daysBetween(first.end, cur.end) / 7));
  const dW = cur.w - first.w, dF = cur.fm - first.fm, dL = cur.lbm - first.lbm;
  let insight = '';
  if (first !== cur && Number.isFinite(dW) && Number.isFinite(dF)) {
    if (dW < -0.2 && dF < 0) {
      const share = Math.round((dF / dW) * 100);
      insight = dL >= 0
        ? `Recomposition: you lost <b>${fmtK('fm', -dF)}</b> of fat while lean mass went <b>up ${fmtK('lbm', dL)}</b>.`
        : `<b>${Math.min(100, share)}%</b> of the weight you’ve lost was fat.`;
    } else if (dF < 0 && dL > 0) insight = `Recomposition: fat <b>down ${fmtK('fm', -dF)}</b>, lean <b>up ${fmtK('lbm', dL)}</b>.`;
    else if (dW > 0.2 && dL > 0) insight = `<b>${Math.round(Math.max(0, (dL / dW) * 100))}%</b> of the weight you’ve gained is lean mass.`;
  }
  // pace: slope of weekly average weight over the last 4 weeks with data
  const lw = D.weeks.filter((w) => w.w != null).slice(-5);
  const slope = C.slopePerDay(lw.map((w) => ({ t: w.t, v: w.w })));
  const perWk = slope != null ? slope * 7 : null;
  const pctBW = perWk != null && lw.at(-1)?.w ? (perWk / lw.at(-1).w) * 100 : null;
  const hM = (cur.height || p.height) / 100;
  const ffmi = cur.lbm != null && hM > 0 ? cur.lbm / (hM * hM) : null; // no height yet in scale-or-scan mode: no FFMI
  const ffmiN = ffmi != null ? ffmi + 6.1 * (1.8 - hM) : null;
  const row = (k, d, extra = '') => `<div class="prow"><span><i style="background:${M[k].color}"></i>${M[k].label}</span><span class="pv">${fmtK(k, first[k])} → <b>${fmtK(k, cur[k])}</b></span>${delta(k, d, { sign: true })}${extra}</div>`;
  return `<section class="card">
    <div class="card-h"><h2>Progress</h2><span class="muted sm">${weeks} week${weeks > 1 ? 's' : ''} since week of ${C.fmtDate(first.start)}</span></div>
    ${insight ? `<p class="insight">${I.bolt}<span>${insight}</span></p>` : ''}
    <div class="plist">${row('bf', cur.bf - first.bf)}${row('w', dW)}${row('fm', dF)}${row('lbm', dL)}${cur.waist != null && first.waist != null ? row('waist', cur.waist - first.waist) : ''}</div>
    <div class="stats3">
      <div><span class="eyebrow">Weekly pace</span><b class="mid">${perWk != null ? `${perWk > 0 ? '+' : ''}${nd(toMass(perWk), 2)} <small>${mU()}/wk</small>` : '—'}</b><span class="muted sm">${pctBW != null ? `${pctBW > 0 ? '+' : ''}${n1(pctBW, 2)}% of body weight` : 'needs 2+ weeks'}</span></div>
      <div><span class="eyebrow">FFMI</span><b class="mid">${n1(ffmi)}</b><span class="muted sm">${ffmiN != null ? `normalised ${n1(ffmiN)}` : ''}</span></div>
      <div><span class="eyebrow">Measured</span><b class="mid">${measured().length}</b><span class="muted sm">${D.days.filter((d) => d.w != null).length} weigh-ins</span></div>
    </div></section>`;
}

export function goalHTML(cur, MW) {
  const g = P().goalBF;
  if (!g) return `<button class="cta subtle" data-act="goal"><span class="cta-ic">${I.target}</span><span><b>Set a body-fat goal</b><span class="muted">See your goal weight and an estimated date</span></span>${I.chev}</button>`;
  const first = MW[0];
  const targetW = cur.lbm != null ? cur.lbm / (1 - g / 100) : null;
  const toLose = targetW != null ? cur.w - targetW : null;
  const span = first.bf - g;
  const prog = span > 0 ? Math.max(0, Math.min(1, (first.bf - cur.bf) / span)) : cur.bf <= g ? 1 : 0;
  const recent = MW.slice(-8).map((w) => ({ t: w.t, v: w.bf }));
  const s = C.slopePerDay(recent);
  let eta = '';
  if (cur.bf <= g) eta = 'Goal reached. Set a new one in Settings.';
  else if (s != null && s < -0.0005 && recent.length >= 3) {
    const days = (cur.bf - g) / -s;
    const when = C.addDays(cur.end, Math.round(days));
    eta = `At your recent pace (${n1(s * 7, 2)} pts/week) you’d reach it around <b>${C.fmtDate(when, { year: true })}</b> · ~${Math.ceil(days / 7)} weeks.`;
  } else eta = recent.length < 3 ? 'An estimated date appears after 3 measured weeks.' : 'Body fat is flat or rising lately, so there’s no date estimate yet.';
  return `<section class="card goal">
    <div class="card-h"><h2>${I.target} Goal: ${n1(g)}% body fat</h2><button class="link" data-act="goal">Edit</button></div>
    <div class="gbar"><i style="width:${prog * 100}%"></i></div>
    <div class="gbar-l"><span>${nd(first.bf)}%</span><span>${Math.round(prog * 100)}% there</span><span>${n1(g)}%</span></div>
    <div class="stats3">
      <div><span class="eyebrow">Goal weight</span><b class="mid">${targetW != null ? `${nd(toMass(targetW))} <small>${mU()}</small>` : '—'}</b><span class="muted sm">if lean mass holds</span></div>
      <div><span class="eyebrow">Fat to lose</span><b class="mid">${toLose != null ? `${nd(toMass(Math.max(0, toLose)))} <small>${mU()}</small>` : '—'}</b></div>
      <div><span class="eyebrow">To go</span><b class="mid">${nd(Math.max(0, cur.bf - g))} <small>pts</small></b></div>
    </div>
    <p class="muted sm eta">${eta}</p></section>`;
}
