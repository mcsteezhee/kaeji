// Reads a spreadsheet of weigh-ins (CSV, or rows pasted from Sheets or Excel). Pure: no DOM.
import { parseDate, parseNum } from './calc.js';

// Values come back as written, in the spreadsheet's own units; the import screen converts and range-checks them.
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
  const col = { date: find('date', 'day'), w: find('weight', 'wt', 'kg', 'lb'), neck: find('neck'), waist: find('waist', 'abdom', 'belly'), hip: find('hip'), height: find('height'),
    bf: find('body fat', 'body_fat', 'bodyfat', 'bf', 'fat %', 'fat%', 'pbf'), method: find('method', 'source'), note: find('note', 'comment') };
  if (col.date < 0) return { rows: [], errors: ['No “date” column in the header row'] };
  const rows = [], errors = [];
  lines.slice(1).forEach((l, i) => {
    const c = split(l);
    const date = parseDate(c[col.date]);
    if (!date) { if (c.some((x) => x)) errors.push(`Line ${i + 2}: can’t read date “${c[col.date] || ''}”`); return; }
    const r = { date };
    // Body fat is a reading from a scale or scan, unless the row says kaeji worked it out from the tape (our own export).
    const tapeRow = col.method >= 0 && /tape/i.test(c[col.method] || '');
    for (const k of ['w', 'neck', 'waist', 'hip', 'height', 'bf']) {
      if (col[k] < 0 || (k === 'bf' && tapeRow)) continue;
      const v = parseNum((c[col[k]] || '').replace(/[^\d.,-]/g, ''));
      if (v != null && !Number.isNaN(v) && v > 0) r[k] = v;
    }
    if (col.note >= 0 && c[col.note]) r.note = c[col.note];
    if (Object.keys(r).length > 1) rows.push(r);
  });
  return { rows, errors };
}
