// CSV and JSON export.
import { state } from '../../lib/store.js';
import { I } from '../../components/icons.js';
import { PARTS, buildBackup, describeBackup } from '../../lib/backup.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { D, ui } from '../../app/state.js';

/* ============================== export ============================== */

export function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export function csvText() {
  const r3 = (v) => (v == null ? '' : +v.toFixed(2));
  // method: where body fat came from, 'tape' (worked out from neck and waist) or 'scan' (typed in from a scale or scan)
  const lines = ['date,weight_kg,neck_cm,waist_cm,hip_cm,height_cm,body_fat_pct,fat_mass_kg,lean_mass_kg,method,note'];
  for (const d of D.days) lines.push([d.date, r3(d.w), r3(d.neck), r3(d.waist), r3(d.hip), state.entries[d.date].height ?? '', r3(d.bf), r3(d.fm), r3(d.lbm), { tape: 'tape', device: 'scan' }[d.src] || '', d.note ? `"${d.note.replace(/"/g, "'")}"` : ''].join(','));
  return lines.join('\n');
}

// One tick box per part of a backup: what it holds, and a checkbox to include it.
export const partRows = (parts, name) => `<div class="chk-list">${parts.map((p) => `<label class="chk"><input type="checkbox" name="${name}" value="${p.id}" checked><span><b>${p.label}</b><small>${p.detail}</small></span></label>`).join('')}</div>`;

export function openBackup() {
  ui.sheet = 'backup';
  const parts = describeBackup(buildBackup(state, PARTS.map((p) => p[0])));
  openSheet(`${sheetHead('Back up', 'Choose what to save')}
    ${partRows(parts, 'bpart')}
    <button class="btn primary big" data-act="backupGo">${I.download} Download backup</button>
    <p class="muted sm">To bring it back, use <b>Import / restore</b>. You can restore just some of the parts.</p>`);
}
