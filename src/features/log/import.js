// Import from a spreadsheet (CSV / pasted table).
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { describeBackup } from '../../lib/backup.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { partRows } from '../settings/export.js';
import { $, esc, ui } from '../../app/state.js';
import { LIMITS } from '../../app/units.js';
import { fromUnit } from '../../lib/units.js';
import { parseCSV } from '../../lib/csv.js';

/* ---------- import ---------- */
export function openImport() {
  ui.sheet = 'import'; ui.importPreview = null;
  openSheet(`${sheetHead('Import data', 'From a spreadsheet (CSV) or a Kaeji backup')}
    <div class="form">
      <label class="btn file">${I.upload} Choose a file<input type="file" accept=".csv,.txt,.json,text/csv,application/json" data-act-change="importFile" hidden></label>
      <label class="field"><span class="lab">…or paste rows</span><textarea id="impText" rows="7" placeholder="date,weight,neck,waist,hip,height
2025-11-30,82.4,39.5,88.0,,178"></textarea></label>
      <div class="grid2"><label class="field"><span class="lab">Weight is in</span><select id="impMass"><option>kg</option><option>lb</option></select></label>
      <label class="field"><span class="lab">Tape and height are in</span><select id="impLen"><option>cm</option><option>in</option></select></label></div>
      <p class="muted sm">Needs a header row with a <b>date</b> column and any of: <b>weight</b>, <b>neck</b>, <b>waist</b>, <b>hip</b>, <b>height</b>, <b>body fat</b> (from a scale or scan, in %), <b>note</b>. Dates like 2025-11-30, 30/11/2025 or 30 Nov 2025 all work. Existing days are updated, never deleted.</p>
      <button class="btn" data-act="importPreview">Check data</button>
      <div id="impOut"></div></div>`);
}

// From Settings, Training: only the training in a file. The rest of a full backup is left alone.
const TRAINING = ['workouts', 'routines'];
export function openTrainingImport() {
  ui.sheet = 'importTraining'; ui.importPreview = null;
  openSheet(`${sheetHead('Import workouts', 'From a Kaeji file (.json)')}
    <div class="form">
      <label class="btn file">${I.upload} Choose a file<input type="file" accept=".json,application/json" data-act-change="importFile" hidden></label>
      <p class="muted sm">Brings in workouts, routines, exercises and gyms. Anything else in the file is left out.</p>
      <div id="impOut"></div></div>`);
}

export function importPreview(text) {
  const out = $('#impOut'), training = ui.sheet === 'importTraining';
  if (!out) return; // closed while the file was being read
  ui.importPreview = null;
  text = text.trim();
  if (training && !text.startsWith('{')) { out.innerHTML = '<p class="warn sm">That isn’t a Kaeji file.</p>'; return; }
  if (text.startsWith('{')) {
    try {
      const j = JSON.parse(text), all = describeBackup(j), parts = training ? all?.filter((p) => TRAINING.includes(p.id)) : all;
      if (!parts) throw new Error();
      if (!parts.length) { out.innerHTML = '<p class="warn sm">There are no workouts in that file.</p>'; return; }
      ui.importPreview = { json: j };
      out.innerHTML = `<div class="ok-box">Kaeji ${training ? 'file' : 'backup'}${j.exported ? ` from ${C.fmtDate(j.exported.slice(0, 10), { year: true })}` : ''}. Choose what to ${training ? 'import' : 'restore'}.</div>
        ${partRows(parts, 'rpart')}
        <div class="field"><span class="lab">If you already have data</span><div class="meal-pick" style="grid-template-columns:1fr 1fr"><label class="mp"><input type="radio" name="rmode" value="merge" checked><span>Merge</span></label><label class="mp"><input type="radio" name="rmode" value="replace"><span>Replace</span></label></div>
        <p class="muted sm">Merge keeps what you have and adds what’s missing. Replace swaps each ticked part for the file’s.${training ? '' : ' Profile &amp; settings are always overwritten.'}</p></div>
        <button class="btn primary big" data-act="importGo">${training ? 'Import' : 'Restore'} selected</button>`;
    } catch { out.innerHTML = `<p class="warn sm">That isn’t a valid Kaeji backup.</p>`; }
    return;
  }
  const mass = $('#impMass').value, len = $('#impLen').value;
  const { rows, errors } = parseCSV(text);
  const conv1 = (k, v) => (k === 'bf' ? v : fromUnit(k === 'w' ? mass : len, v));
  const clean = rows.map((r) => { const o = { date: r.date }; for (const k of ['w', 'neck', 'waist', 'hip', 'height', 'bf']) if (r[k] != null) { const m = conv1(k, r[k]); if (m >= LIMITS[k][0] && m <= LIMITS[k][1]) o[k] = Math.round(m * 1000) / 1000; else errors.push(`${C.fmtDate(r.date, { year: true })}: ${k} ${r[k]} is out of range, skipped`); } if (r.note) o.note = r.note; return o; });
  ui.importPreview = { rows: clean };
  const dates = clean.map((r) => r.date).sort();
  const nW = clean.filter((r) => r.w != null).length, nM = clean.filter((r) => r.neck != null).length, nB = clean.filter((r) => r.bf != null).length;
  out.innerHTML = clean.length
    ? `<div class="ok-box"><b>${clean.length}</b> days from ${C.fmtDate(dates[0], { year: true })} to ${C.fmtDate(dates.at(-1), { year: true })} · ${nW} weigh-ins${nM ? ` · ${nM} with tape measures` : ''}${nB ? ` · ${nB} body-fat readings` : ''}</div>
       ${errors.length ? `<details class="errs"><summary>${errors.length} line${errors.length > 1 ? 's' : ''} skipped</summary>${errors.slice(0, 30).map((e) => `<div>${esc(e)}</div>`).join('')}</details>` : ''}
       <button class="btn primary big" data-act="importGo">Import ${clean.length} days</button>`
    : `<p class="warn sm">${esc(errors[0] || 'No rows found')}</p>`;
}
