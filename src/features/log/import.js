// Import from a spreadsheet (CSV / pasted table).
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { describeBackup } from '../../lib/backup.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { partRows } from '../settings/export.js';
import { $, esc, ui } from '../../app/state.js';
import { CM_IN, KG_LB, LIMITS, parseNum } from '../../app/units.js';

/* ---------- import ---------- */
export function openImport() {
  ui.sheet = 'import'; ui.importPreview = null;
  openSheet(`${sheetHead('Import data', 'From a spreadsheet (CSV) or a Kaeji backup')}
    <div class="form">
      <label class="btn file">${I.upload} Choose a file<input type="file" accept=".csv,.txt,.json,text/csv,application/json" data-act-change="importFile" hidden></label>
      <label class="field"><span class="lab">…or paste rows</span><textarea id="impText" rows="7" placeholder="date,weight,neck,waist,hip,height
2025-11-30,82.4,39.5,88.0,,178"></textarea></label>
      <label class="field"><span class="lab">Units in the data</span><select id="impUnits"><option value="metric">kg and cm</option><option value="imperial">lb and in</option></select></label>
      <p class="muted sm">Needs a header row with a <b>date</b> column and any of: <b>weight</b>, <b>neck</b>, <b>waist</b>, <b>hip</b>, <b>height</b>, <b>note</b>. Dates like 2025-11-30, 30/11/2025 or 30 Nov 2025 all work. Existing days are updated, never deleted.</p>
      <button class="btn" data-act="importPreview">Check data</button>
      <div id="impOut"></div></div>`);
}

export function parseCSV(text) {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (!lines.length) return { rows: [], errors: ['Nothing to import'] };
  const delim = [',', '\t', ';'].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const split = (l) => {
    const out = []; let cur = '', q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === delim && !q) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur); return out.map((s) => s.trim());
  };
  const head = split(lines[0]).map((h) => h.toLowerCase());
  const find = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const col = { date: find('date', 'day'), w: find('weight', 'wt', 'kg', 'lb'), neck: find('neck'), waist: find('waist', 'abdom', 'belly'), hip: find('hip'), height: find('height'), note: find('note', 'comment') };
  if (col.date < 0) return { rows: [], errors: ['No “date” column in the header row'] };
  const rows = [], errors = [];
  lines.slice(1).forEach((l, i) => {
    const c = split(l);
    const date = C.parseDate(c[col.date]);
    if (!date) { if (c.some((x) => x)) errors.push(`Line ${i + 2}: can’t read date “${c[col.date] || ''}”`); return; }
    const r = { date };
    for (const k of ['w', 'neck', 'waist', 'hip', 'height']) {
      if (col[k] < 0) continue;
      const v = parseNum((c[col[k]] || '').replace(/[^\d.,-]/g, ''));
      if (v != null && !Number.isNaN(v) && v > 0) r[k] = v;
    }
    if (col.note >= 0 && c[col.note]) r.note = c[col.note];
    if (Object.keys(r).length > 1) rows.push(r);
  });
  return { rows, errors };
}

export function importPreview(text) {
  const out = $('#impOut');
  text = text.trim();
  if (text.startsWith('{')) {
    try {
      const j = JSON.parse(text), parts = describeBackup(j);
      if (!parts) throw new Error();
      ui.importPreview = { json: j };
      out.innerHTML = `<div class="ok-box">Kaeji backup${j.exported ? ` from ${C.fmtDate(j.exported.slice(0, 10), { year: true })}` : ''}. Choose what to restore.</div>
        ${partRows(parts, 'rpart')}
        <div class="field"><span class="lab">If you already have data</span><div class="meal-pick" style="grid-template-columns:1fr 1fr"><label class="mp"><input type="radio" name="rmode" value="merge" checked><span>Merge</span></label><label class="mp"><input type="radio" name="rmode" value="replace"><span>Replace</span></label></div>
        <p class="muted sm">Merge keeps what you have and adds what’s missing. Replace swaps each ticked part for the backup’s. Profile &amp; settings are always overwritten.</p></div>
        <button class="btn primary big" data-act="importGo">Restore selected</button>`;
    } catch { out.innerHTML = `<p class="warn sm">That isn’t a valid Kaeji backup.</p>`; }
    return;
  }
  const units = $('#impUnits').value;
  const { rows, errors } = parseCSV(text);
  const conv1 = (k, v) => (units === 'imperial' ? (k === 'w' ? v / KG_LB : v * CM_IN) : v);
  const clean = rows.map((r) => { const o = { date: r.date }; for (const k of ['w', 'neck', 'waist', 'hip', 'height']) if (r[k] != null) { const m = conv1(k, r[k]); if (m >= LIMITS[k][0] && m <= LIMITS[k][1]) o[k] = Math.round(m * 1000) / 1000; else errors.push(`${C.fmtDate(r.date, { year: true })}: ${k} ${r[k]} is out of range, skipped`); } if (r.note) o.note = r.note; return o; });
  ui.importPreview = { rows: clean };
  const dates = clean.map((r) => r.date).sort();
  const nW = clean.filter((r) => r.w != null).length, nM = clean.filter((r) => r.waist != null).length;
  out.innerHTML = clean.length
    ? `<div class="ok-box"><b>${clean.length}</b> days from ${C.fmtDate(dates[0], { year: true })} to ${C.fmtDate(dates.at(-1), { year: true })} · ${nW} weigh-ins · ${nM} with tape measures</div>
       ${errors.length ? `<details class="errs"><summary>${errors.length} line${errors.length > 1 ? 's' : ''} skipped</summary>${errors.slice(0, 30).map((e) => `<div>${esc(e)}</div>`).join('')}</details>` : ''}
       <button class="btn primary big" data-act="importGo">Import ${clean.length} days</button>`
    : `<p class="warn sm">${esc(errors[0] || 'No rows found')}</p>`;
}
