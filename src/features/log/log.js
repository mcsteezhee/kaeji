// Log a day: weight and tape measurements.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { M, dev, wo } from '../../app/metrics.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { $, D, P, esc, ui } from '../../app/state.js';
import { LIMITS, fieldValue, heightField, mU, massText, n1, nd, parseNum, toMass, unitAttrs, unitBtn } from '../../app/units.js';

/* ---------- log a day ---------- */
export function openLog(date, forceMeas) {
  ui.sheet = 'log';
  ui.logDate = date || C.todayKey();
  const p = P(), d = ui.logDate, e = state.entries[d] || {};
  const lastW = D.days.filter((x) => x.w != null && x.date !== d).at(-1);
  const lastM = D.days.filter((x) => (dev() ? x.bfIn != null : x.src === 'tape') && x.date !== d).at(-1);
  const due = p.measureFreq === 'daily' || C.dow(d) === p.measureDay;
  const openMeas = !wo() && (forceMeas || due || e.neck != null || e.waist != null || e.bf != null);
  const f = (name, label, val, ph) => `<label class="field"><span class="lab">${label}</span><div class="inp"><input name="${name}" ${unitAttrs('len', val, { ph })}>${unitBtn('len')}</div></label>`;
  openSheet(`<form data-form="log" autocomplete="off">
    ${sheetHead(state.entries[d] ? 'Edit entry' : 'Log', `${C.fmtDate(d, { wd: true, year: true })}${d === C.todayKey() ? ' · today' : ''}`)}
    <div class="date-row">
      <button type="button" class="icon-btn" data-act="logShift" data-n="-1" aria-label="Previous day">${I.chevL}</button>
      <input type="date" name="date" value="${d}" max="${C.todayKey()}" data-act-change="logDate">
      <button type="button" class="icon-btn" data-act="logShift" data-n="1" aria-label="Next day" ${d >= C.todayKey() ? 'disabled' : ''}>${I.chev}</button>
    </div>
    <label class="field hero-field"><span class="lab">${I.scale} Weight</span>
      <div class="inp xl"><input name="w" ${unitAttrs('mass', e.w, { ph: lastW?.w, eg: ['80.0', '180.0'] })} ${!openMeas ? 'autofocus' : ''}>${unitBtn('mass')}</div>
      ${lastW ? `<span class="hint">Last: ${massText(lastW.w)} on ${C.fmtDate(lastW.date, { wd: true })}</span>` : ''}</label>
    ${wo() ? '' : dev() ? `<details class="meas" ${openMeas ? 'open' : ''}>
      <summary>${I.bolt}<span><b>Body fat</b><small class="muted">${due ? 'Due today' : 'Optional'} · from your scale or scan</small></span></summary>
      <div class="grid2">
        <label class="field"><span class="lab">Body fat</span><div class="inp"><input name="bf" inputmode="decimal" value="${e.bf != null ? n1(e.bf) : ''}" placeholder="${lastM?.bfIn != null ? n1(lastM.bfIn) : ''}"><span class="suf">%</span></div></label>
        ${f('waist', 'Waist <small class="muted">(optional)</small>', e.waist, D.days.filter((x) => x.waist != null && x.date !== d).at(-1)?.waist)}
      </div>
      <button type="button" class="link" data-act="bfTips">${I.info} Tips for steady readings</button>
    </details>` : `<details class="meas" ${openMeas ? 'open' : ''}>
      <summary>${I.tape}<span><b>Tape measurements</b><small class="muted">${due ? 'Due today' : 'Optional'} · neck, waist${p.sex === 'female' ? ', hip' : ''}</small></span></summary>
      <div class="grid2">
        ${f('neck', 'Neck', e.neck, lastM?.neck)}
        ${f('waist', p.sex === 'female' ? 'Waist (narrowest)' : 'Waist (at navel)', e.waist, lastM?.waist)}
        ${p.sex === 'female' ? f('hip', 'Hip (widest)', e.hip, lastM?.hip) : ''}
        <label class="field"><span class="lab">Height</span>${heightField('name="height"', e.height ?? p.height)}</label>
      </div>
      <button type="button" class="link" data-act="guide">${I.info} How to measure</button>
    </details>`}
    <div class="preview" id="preview"></div>
    <label class="field"><span class="lab">Note</span><input name="note" value="${esc(e.note || '')}" placeholder="Optional, e.g. late dinner, travel"></label>
    <div class="row-btns">
      ${state.entries[d] ? `<button type="button" class="btn danger ghost" data-act="delEntry">${I.trash}</button>` : ''}
      <button class="btn primary big grow" type="submit">Save</button>
    </div></form>`);
  updatePreview();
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

export function updatePreview() {
  const form = $('form[data-form="log"]'), box = $('#preview');
  if (!form || !box) return;
  if (wo()) { box.innerHTML = ''; return; }
  const { r } = readLogForm(form);
  const d = ui.logDate, p = P();
  const tmp = { profile: p, entries: { ...state.entries, [d]: { ...(state.entries[d] || {}) } } };
  for (const [k, v] of Object.entries(r)) { if (v === undefined) continue; if (v === null) delete tmp.entries[d][k]; else tmp.entries[d][k] = v; }
  const x = C.derive(tmp).byDate.get(d);
  if (!x?.meas && dev()) { box.innerHTML = ''; return; }
  if (!x?.meas) {
    const need = p.sex === 'female' ? 'neck, waist and hip' : 'neck and waist';
    box.innerHTML = form.neck.value || form.waist.value ? `<p class="muted sm">Enter ${need} to see body fat.</p>` : '';
    return;
  }
  if (x.bf == null && x.src === 'device') { box.innerHTML = ''; return; }
  if (x.bf == null) { box.innerHTML = `<p class="warn sm">These measurements don’t give a valid result. Check that waist is larger than neck.</p>`; return; }
  const basis = { week: 'this week’s average', trail7: '7-day average', day: 'today’s weight' }[p.weightBasis];
  box.innerHTML = `<div class="pv-grid">
    <div style="--c:${M.bf.color}"><small>Body fat</small><b>${nd(x.bf)}%</b></div>
    <div style="--c:${M.fm.color}"><small>Fat mass</small><b>${x.fm != null ? nd(toMass(x.fm)) : '—'}</b></div>
    <div style="--c:${M.lbm.color}"><small>Lean mass</small><b>${x.lbm != null ? nd(toMass(x.lbm)) : '—'}</b></div></div>
    <p class="muted sm">${x.basisW != null ? `Using ${basis}: ${nd(toMass(x.basisW))} ${mU()}` : 'Add a weigh-in this week to get fat and lean mass.'}</p>`;
}
