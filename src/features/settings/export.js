// CSV and JSON export.
import { state } from '../../lib/store.js';
import { D } from '../../app/state.js';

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
  const lines = ['date,weight_kg,neck_cm,waist_cm,hip_cm,height_cm,body_fat_pct,fat_mass_kg,lean_mass_kg,note'];
  for (const d of D.days) lines.push([d.date, r3(d.w), r3(d.neck), r3(d.waist), r3(d.hip), state.entries[d.date].height ?? '', r3(d.bf), r3(d.fm), r3(d.lbm), d.note ? `"${d.note.replace(/"/g, "'")}"` : ''].join(','));
  return lines.join('\n');
}
