// Log a day: weight, and tape measurements or body fat. One scale serves every number: it sits under the one that is open.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { inside } from '../../lib/scale.js';
import { M, dev, wo } from '../../app/metrics.js';
import { openSheet } from '../../app/sheets.js';
import { navyFigure } from '../learn/navy-guide.js';
import { $, D, P, esc, ui } from '../../app/state.js';
import { LIMITS, dp, fieldValue, fromLen, fromMass, heightField, heightText, lU, mU, massText, n1, nd, parseNum, toLen, toMass, unitAttrs, unitBtn } from '../../app/units.js';
import { dayFull, fitKeyboard, keepPage } from '../food/log-sheet.js';
import { mountScale, scaleHTML } from './scale.js';

/* ---------- the numbers ---------- */
// The sex picked on this sheet counts here at once. It is kept with Save (see saveSex).
const sex = () => ui.sex || P().sex;
const fem = () => sex() === 'female';
// eg: what to start from the first time, [cm, in].
const ROWS = {
  w: () => ({ label: 'Weight', g: 'mass', eg: ['80.0', '180.0'] }),
  neck: () => ({ label: 'Neck', g: 'len', eg: fem() ? ['32.0', '12.5'] : ['38.0', '15.0'], tip: 'Just below the voice box' }),
  waist: () => ({ label: 'Waist', g: 'len', eg: fem() ? ['72.0', '28.5'] : ['85.0', '33.5'], tip: `${dev() ? 'Optional. ' : ''}${fem() ? 'At the narrowest point, relaxed' : 'Level with your navel, relaxed'}` }),
  hip: () => ({ label: 'Hip', g: 'len', eg: ['98.0', '38.5'], tip: 'Around the widest part, feet together' }),
  bf: () => ({ label: 'Body fat', tip: 'From your scale or scan' }),
};
// Until the sex is known there is only the weight: it decides what to measure (see sexHTML).
const rowKeys = () => (wo() || !sex() ? ['w'] : dev() ? ['w', 'bf', 'waist'] : ['w', 'neck', 'waist', ...(fem() ? ['hip'] : [])]);
const dpOf = (k) => (k === 'w' ? dp() : 1);
const toUnit = (k, v) => (k === 'w' ? toMass(v) : k === 'bf' ? v : toLen(v)), fromUnit = (k, v) => (k === 'w' ? fromMass(v) : k === 'bf' ? v : fromLen(v));

// The last time each was logged: before this day, or after it when it is the first.
const lastOf = (k, d) => { const all = D.days.filter((x) => x[k === 'bf' ? 'bfIn' : k] != null && x.date !== d); return all.filter((x) => x.date < d).at(-1) || all[0]; };
// "yesterday", "on Fri 25 Dec": a day before d, in a sentence.
const when = (day, d) => (C.daysBetween(day, d) !== 1 ? `on ${C.fmtDate(day, { wd: true }).replace(',', '')}` : d === C.todayKey() ? 'yesterday' : 'the day before');

let scale = null; // the scale on the sheet that is open
const form = () => $('form[data-form="log"]');
const rowOf = (k) => $(`.ws-row[data-k="${k}"]`), openKey = () => $('.ws-row.on')?.dataset.k;
const typedIn = (el) => { const v = parseNum(el.value); return Number.isNaN(v) ? null : v; };

/* ---------- log a day ---------- */
export function openLog(date, forceMeas) {
  ui.sheet = 'log';
  ui.logDate = date || C.todayKey();
  const p = P(), d = ui.logDate, e = state.entries[d] || {}, keys = rowKeys();
  const due = p.measureFreq === 'daily' || C.dow(d) === p.measureDay, has = keys.slice(1).some((k) => e[k] != null);
  const tape = !wo() && (forceMeas || due || has);
  const row = (k) => {
    const r = ROWS[k](), last = lastOf(k, d);
    const attrs = r.g ? unitAttrs(r.g, e[k], { ph: last?.[k], eg: r.eg }) : `inputmode="decimal" value="${e.bf != null ? n1(e.bf) : ''}" placeholder="${last ? n1(last.bfIn) : '20.0'}" data-ph="${last?.bfIn ?? ''}"`;
    return `<div class="ws-row" data-k="${k}"><div class="ws-l"><b>${r.label}</b>${k === 'w' || (dev() && k === 'waist') ? '' : `<button type="button" data-act="${dev() ? 'bfTips' : 'guide'}">${dev() ? 'Tips' : 'How to measure'}</button>`}</div>
      <div class="ws-n"><input name="${k}" ${attrs} aria-label="${r.label}">${r.g ? unitBtn(r.g) : '<span class="suf">%</span>'}</div>
      <p class="ws-tip">${r.tip || ''}</p><button type="button" class="ws-open" tabindex="-1" data-act="wsOpen" data-k="${k}" aria-label="${r.label}"></button></div>`;
  };
  const height = e.height ?? p.height;
  if (!$('#sheets.on')) keepPage();
  openSheet(`<form class="ws ${tape ? 'tape' : ''}" data-form="log" autocomplete="off">
    <div class="ws-head"><div><h2 class="lf-meal">Weight</h2>
      <div class="lf-when"><span class="log-day"><label class="log-pick"><b>${dayFull(d)}</b>${I.chevD}<input type="date" name="date" value="${d}" max="${C.todayKey()}" data-act-change="logDate" aria-label="Pick a day"></label></span></div></div>
      <button type="button" class="lf-x" data-act="closeSheet" aria-label="Close">${I.x}</button></div>
    <div class="lf-body">${keys.map(row).join('')}${wo() ? '' : sexHTML()}
      <p class="ws-hint">Slide the scale, or tap the number to type</p>
      ${wo() || dev() || !sex() ? '' : `<div class="ws-h ws-ht ${height ? '' : 'open'}"><button type="button" data-act="wsHeight"><span id="wsHeight"></span> <b>Change</b></button><div class="ws-hf"><span>Height</span>${heightField('name="height"', height)}</div></div>`}
      <label class="ws-note">${I.edit}<input name="note" value="${esc(e.note || '')}" placeholder="Add a note (optional)" aria-label="Note, optional"></label>
      ${wo() ? '' : `<button type="button" class="ws-add" data-act="wsTape">Add ${dev() ? 'body fat' : 'tape measurements'}</button>`}
    </div>
    <div class="lf-foot"><div id="preview"></div><div class="ws-btns">${state.entries[d] ? '<button type="button" class="lf-del" data-act="delEntry">Delete</button>' : ''}
      <button class="lf-go split" type="submit" id="wsGo"><span>Save</span><span id="wsSum"></span></button></div></div></form>`, 'lf', 'Weight');
  const f = form(), box = document.createElement('div');
  box.innerHTML = scaleHTML;
  scale = mountScale(box.firstChild, {
    conf: () => { const k = openKey() || 'w'; return { dp: dpOf(k), range: inside(...LIMITS[k].map((v) => toUnit(k, v)), dpOf(k)) }; },
    onStep: (v) => { put(openKey(), v); drawNumbers(); },
    onRest: updatePreview,
    onTap: () => { const k = openKey(), el = f[k]; if (el.value.trim()) return; if (!takeLast(el)) put(k, +el.placeholder); updatePreview(); },
  });
  // A tap on a grey number keeps it. It is all selected then, so typing replaces it (see AMOUNTS in events.js).
  f.addEventListener('click', (ev) => { if (ev.target.closest('.ws-row.on') && ev.target.matches('input') && !ev.target.value.trim() && takeLast(ev.target)) updatePreview(); });
  f.addEventListener('focusin', (ev) => { const r = ev.target.matches('input') && ev.target.closest('.ws-row:not(.on)'); if (r) openRow(r.dataset.k); });
  if (tape) showSex();
  openRow(keys[1] && (forceMeas || (due && e.w != null && !has)) ? keys[1] : 'w', box.firstChild);
  fitKeyboard();
}

// Moves the scale under another number.
export function openRow(k, el = $('.ws-scale')) {
  scale.stop();
  $('.ws-row.on')?.classList.remove('on');
  rowOf(k).classList.add('on'); rowOf(k).append(el);
  updatePreview();
}
// The measurements, from "Add tape measurements" or from How to measure. Stays on the one that is open.
export function openTape() {
  form().classList.add('tape');
  if (openKey() === 'w' && rowKeys()[1]) openRow(rowKeys()[1]);
  showSex();
}

/* ---------- the sex ---------- */
// Asked with the first body fat. Until one is saved the choice stays here, so a wrong tap is easy to put right. After that it is one line.
const settled = () => !!P().sex && D.days.some((x) => x.meas);
function sexHTML() {
  const v = sex(), opt = (k, l) => `<button type="button" data-act="wsSex" data-v="${k}" aria-pressed="${v === k}">${l}</button>`;
  return `<div class="ws-h ws-sex ${settled() && !ui.sex ? '' : 'open'}"><button type="button" data-act="wsSexOpen">Sex: ${fem() ? 'Female' : 'Male'}. <b>Change</b></button>
    <div class="ws-sx"><div class="ws-hf"><span id="wsSx">Sex</span><span class="ws-two" role="group" aria-labelledby="wsSx">${opt('male', 'Male')}${opt('female', 'Female')}</span></div>
      <p>Male and female bodies store fat differently, so ${dev() ? 'the healthy range differs' : 'each has its own formula'}.</p>
      ${v || dev() ? '' : `<button type="button" class="ws-how" data-act="guide"><span class="ln-card-f">${navyFigure(false)}</span><span><b>How to measure</b><small>Where the tape goes, step by step</small></span>${I.chev}</button>`}</div></div>`;
}
// On a short phone the question can be under Save: brings it into view.
function showSex() { if (!sex()) $('.ws-sx')?.scrollIntoView({ block: 'nearest' }); }
export function openSex() { $('.ws-sex').classList.add('open'); $('.ws-two [aria-pressed="true"]').focus({ preventScroll: true }); }
// The sheet opens again with what to measure, and what was typed stays.
export function setSex(v) {
  if (v === sex()) return;
  const f = form(), k = openKey(), top = $('.lf-body').scrollTop, first = !sex();
  const old = rowKeys().map((n) => [n, f[n]]), height = $('.ws-ht'), note = f.note.value;
  ui.sex = v;
  openLog(ui.logDate, true);
  $('.sheet').style.animation = 'none';
  for (const [n, el] of old) {
    const to = form()[n]; if (!to) continue;
    if (el.dataset.m) to.dataset.m = el.dataset.m;
    to.defaultValue = el.defaultValue; to.value = el.value;
  }
  if (height) $('.ws-ht').replaceWith(height);
  form().note.value = note;
  if (!first && rowOf(k)) { openRow(k); $('.lf-body').scrollTop = top; } else updatePreview();
  $(`.ws-two [data-v="${v}"]`).focus({ preventScroll: true });
}
// Save was pressed: the choice is kept.
export function saveSex() { if (ui.sex) P().sex = ui.sex; }
export function openHeight() { $('.ws-ht').classList.add('open'); $('.ws-ht input:not([data-g]), .ws-ht input').focus(); }

// A number from the scale. It is kept as a saved one is, so changing its unit converts it.
function put(k, v) {
  const el = form()[k], text = v.toFixed(dpOf(k));
  if (k !== 'bf') el.dataset.m = Math.round(fromUnit(k, v) * 1000) / 1000;
  el.defaultValue = text; el.value = text;
}
// Last time's number, as it was. false when there is none.
function takeLast(el) {
  if (!el.dataset.ph) return false;
  if (el.dataset.g) el.dataset.m = el.dataset.ph;
  el.defaultValue = el.placeholder; el.value = el.placeholder;
  return true;
}

export function readLogForm(form) {
  const fd = new FormData(form);
  const get = (k) => parseNum(fd.get(k));
  const out = { w: get('w'), bf: form.bf ? get('bf') : undefined, neck: form.neck ? get('neck') : undefined, waist: form.waist ? get('waist') : undefined, hip: form.hip ? get('hip') : undefined, height: form.height ? get('height') : undefined, note: (fd.get('note') || '').trim() };
  const errs = [];
  const chk = (k, v) => {
    if (v === undefined) return undefined;
    if (v === null) return null;
    if (Number.isNaN(v)) { errs.push(`${M[k]?.label || 'Height'} isn’t a number`); return undefined; }
    const m = k === 'bf' ? v : fieldValue(form[k], v);
    const [lo, hi] = LIMITS[k];
    if (m < lo || m > hi) { errs.push(`${M[k]?.label || 'Height'} looks off (${n1(v)})`); return undefined; }
    return Math.round(m * 1000) / 1000;
  };
  const r = { w: chk('w', out.w), bf: chk('bf', out.bf), neck: chk('neck', out.neck), waist: chk('waist', out.waist), hip: chk('hip', out.hip), height: chk('height', out.height), note: out.note || null };
  if (r.height != null && P().height && Math.abs(r.height - P().height) < 0.05) r.height = null; // same as profile: don't store
  return { r, errs };
}

/* ---------- what the numbers say ---------- */
const plain = (v) => String(Math.round(v * 100) / 100);
function weightLine(el, d) {
  const last = lastOf('w', d), v = typedIn(el);
  if (!last || last.date > d) return '';
  const was = `${massText(last.w)} ${when(last.date, d)}`;
  if (v == null) return `Last: ${was}`;
  const by = Math.round((v - +toMass(last.w).toFixed(2)) * 100) / 100;
  return by ? `<b>${plain(Math.abs(by))} ${mU()} ${by < 0 ? 'less' : 'more'}</b> than ${when(last.date, d)}` : `<b>The same</b> as ${when(last.date, d)}`;
}
// The parts that change with every line of the scale. The body fat waits until it stops (updatePreview).
function drawNumbers() {
  const f = form(), w = f.w.value.trim();
  for (const k of rowKeys()) {
    const t = f[k].value || f[k].placeholder; // how wide it is, in ems of its own size
    f[k].style.setProperty('--em', Math.max(1, t.replace(/[.,]/g, '').length) * 0.495 + (/[.,]/.test(t) ? 0.27 : 0.05));
  }
  $('.ws-tip', rowOf('w')).innerHTML = weightLine(f.w, ui.logDate);
  $('#wsSum').innerHTML = w ? `<b>${esc(w)}</b> ${mU()}` : '';
  $('#wsGo').disabled = !state.entries[ui.logDate] && ![...rowKeys(), 'note'].some((k) => f[k].value.trim());
  const k = openKey(), s = $('.ws-scale');
  s.setAttribute('aria-label', `${ROWS[k]().label}, slide to change`); s.setAttribute('aria-valuenow', f[k].value || f[k].placeholder);
  s.setAttribute('aria-valuemin', plain(toUnit(k, LIMITS[k][0]))); s.setAttribute('aria-valuemax', plain(toUnit(k, LIMITS[k][1])));
  s.setAttribute('aria-valuetext', `${f[k].value || f[k].placeholder} ${k === 'w' ? mU() : k === 'bf' ? 'percent' : lU()}`);
}

// Brings everything around the numbers up to date, and the scale to the number that was typed.
export function updatePreview() {
  const f = form(); if (!f) return;
  drawNumbers();
  const k = openKey(), v = typedIn(f[k]) ?? (f[k].value.trim() ? null : +f[k].placeholder), [lo, hi] = LIMITS[k].map((x) => toUnit(k, x));
  if (v >= lo && v <= hi) scale.at(v);
  f.note.style.setProperty('--w', `${Math.max(172, f.note.value.length * 8.8)}px`);
  if (f.height) { const cm = fieldValue(f.height, parseNum(f.height.value)); $('#wsHeight').textContent = `Height ${heightText(cm).replace('.0 ', ' ')}.`; }
  $('#preview').innerHTML = f.classList.contains('tape') ? bodyFat(f) : '';
}

function bodyFat(f) {
  const { r } = readLogForm(f), d = ui.logDate;
  const tmp = { profile: { ...P(), sex: sex() }, entries: { ...state.entries, [d]: { ...(state.entries[d] || {}) } } };
  for (const [k, v] of Object.entries(r)) { if (v === undefined) continue; if (v === null) delete tmp.entries[d][k]; else tmp.entries[d][k] = v; }
  const x = C.derive(tmp).byDate.get(d);
  if (!x?.meas) return !dev() && ['neck', 'waist', 'hip'].some((k) => f[k]?.value) ? `<p class="ws-fat"><small>Add ${fem() ? 'neck, waist and hip' : 'neck and waist'} to see your body fat</small></p>` : '';
  if (x.bf == null && !dev() && !fieldValue(f.height, parseNum(f.height.value))) return '<p class="ws-fat"><small>Add your height to see your body fat</small></p>';
  if (x.bf == null) return x.src === 'device' ? '' : '<p class="ws-fat"><small class="warn">These don’t give a valid result. Check that waist is larger than neck.</small></p>';
  if (x.src === 'device') return x.fm == null ? '' : `<p class="ws-fat"><small>Fat mass <b>${nd(toMass(x.fm))} ${mU()}</b>, lean mass <b>${nd(toMass(x.lbm))} ${mU()}</b></small></p>`;
  const last = D.days.filter((y) => y.date < d && y.meas && y.bf != null).at(-1), by = last && Math.round((x.bf - last.bf) * 10) / 10;
  const ago = last && C.daysBetween(last.date, d), then = last && (ago >= 5 && ago <= 9 && d === C.todayKey() ? 'last week' : when(last.date, d));
  return `<p class="ws-fat"><b>Body fat</b><mark>${nd(x.bf)}%</mark>${last ? `<small>${by ? `${Math.abs(by)} ${by < 0 ? 'less' : 'more'} than` : 'The same as'} ${then}</small>` : ''}</p>`;
}
