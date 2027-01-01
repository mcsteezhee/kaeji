// Kaeji · calculations. Everything is stored in metric (kg, cm) and converted only for display.

export const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

/* ---------- dates: plain 'YYYY-MM-DD' keys, math in UTC so time zones never shift a day ---------- */
export const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const toKey = (dt) => dt.toISOString().slice(0, 10);
export const toT = (s) => toDate(s).getTime();
export const addDays = (s, n) => toKey(new Date(toT(s) + n * DAY));
export const dow = (s) => toDate(s).getUTCDay();
export const daysBetween = (a, b) => Math.round((toT(b) - toT(a)) / DAY);
// The week to compare against for a date range starting at `from` (null = from the very beginning): the first
// of `weeks` that starts on or after the start of the week containing `from`, which is where the Trends chart
// begins. Null when that is the current week itself, since there is nothing to compare.
export function baselineWeek(weeks, cur, from, ws = 1) {
  const b = from ? weeks.find((w) => w.start >= weekStartOf(from, ws)) : weeks[0];
  return b && b !== cur ? b : null;
}
export const weekStartOf = (s, ws = 1) => addDays(s, -((dow(s) - ws + 7) % 7));
export const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const fmtDate = (s, { year = false, wd = false } = {}) => {
  const d = toDate(s);
  const base = `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
  return `${wd ? DOW[d.getUTCDay()].slice(0, 3) + ', ' : ''}${base}${year ? ' ' + d.getUTCFullYear() : ''}`;
};
export const fmtRange = (a, b) => {
  const A = toDate(a), B = toDate(b);
  if (A.getUTCMonth() === B.getUTCMonth()) return `${A.getUTCDate()}–${B.getUTCDate()} ${MON[B.getUTCMonth()]}`;
  return `${A.getUTCDate()} ${MON[A.getUTCMonth()]} – ${B.getUTCDate()} ${MON[B.getUTCMonth()]}`;
};

// The colour of a change: 'good', 'bad' or 'flat' (grey). good: the direction that is good for this metric, 'up', 'down' or 'none'.
// Someone gaining weight on purpose puts on some fat too, so that is grey for them, not bad.
export function changeTone(good, up, gaining = false) {
  if (good === 'none') return 'flat';
  if (up === (good === 'up')) return 'good';
  return gaining && good === 'down' ? 'flat' : 'bad';
}

// How high each day's weight sits on the line, 0 to 1 (null = no weight). A week that barely moves stays nearly level: the scale covers at least 0.6 kg.
export function dayHeights(weights) {
  const got = weights.filter((w) => w != null);
  const lo = Math.min(...got), span = Math.max(...got) - lo, scale = Math.max(span, 0.6);
  return weights.map((w) => (w == null ? null : (w - lo + (scale - span) / 2) / scale));
}
// The line through them: each weight to the next one, as [from, to] by place in the week. gap: there are days without a weight in between.
export function dayLinks(weights) {
  const at = weights.flatMap((w, i) => (w == null ? [] : [i]));
  return at.slice(1).map((to, k) => ({ from: at[k], to, gap: to - at[k] > 1 }));
}

/* Accepts 2025-12-07, 7/12/2025 (day first), 7-Dec-2025, 7 Dec 2025, Dec 7, 2025, and Google Sheets serial numbers. */
export function parseDate(raw) {
  const s = String(raw ?? '').trim().replace(/^"|"$/g, '');
  if (!s) return null;
  let m;
  const ok = (y, mo, d) => {
    if (y < 100) y += 2000;
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    const k = `${y}-${pad(mo)}-${pad(d)}`;
    return toKey(toDate(k)) === k ? k : null;
  };
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return ok(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) return ok(+m[3], +m[2], +m[1]);
  const mi = (t) => MON.findIndex((x) => t.toLowerCase().startsWith(x.toLowerCase())) + 1;
  if ((m = s.match(/^(?:[A-Za-z]+,?\s+)?(\d{1,2})[\s-]+([A-Za-z]{3,})[\s-,]+(\d{2,4})$/))) return ok(+m[3], mi(m[2]), +m[1]);
  if ((m = s.match(/^(?:[A-Za-z]+,?\s+)?([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{2,4})$/))) return ok(+m[3], mi(m[1]), +m[2]);
  if (/^\d{5}(\.\d+)?$/.test(s)) return toKey(new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * DAY));
  return null;
}

// A number typed by a person: '72,4' works too. Blank is null; anything unreadable is NaN.
export const parseNum = (v) => { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return null; const n = parseFloat(s); return Number.isFinite(n) ? n : NaN; };

/* ---------- US Navy body-fat formula ---------- */
// metric: Hodgdon & Beckett (cm).  imperial: the DoD tape-test form (inches). Both are "US Navy"; they differ by a few tenths.
export function navyBF(sex, h, neck, waist, hip, formula = 'metric') {
  if (!sex || !(h > 0 && neck > 0 && waist > 0)) return null;
  const L = Math.log10;
  let bf;
  if (sex === 'female') {
    if (!(hip > 0)) return null;
    const x = waist + hip - neck;
    if (x <= 0) return null;
    bf = formula === 'imperial'
      ? 163.205 * L(x / 2.54) - 97.684 * L(h / 2.54) - 78.387
      : 495 / (1.29579 - 0.35004 * L(x) + 0.221 * L(h)) - 450;
  } else {
    const x = waist - neck;
    if (x <= 0) return null;
    bf = formula === 'imperial'
      ? 86.01 * L(x / 2.54) - 70.041 * L(h / 2.54) + 36.76
      : 495 / (1.0324 - 0.19077 * L(x) + 0.15456 * L(h)) - 450;
  }
  return Number.isFinite(bf) && bf > 0 && bf < 75 ? bf : null;
}

// American Council on Exercise ranges.
export const CATEGORIES = {
  male: [['Essential', 2], ['Athletic', 6], ['Fitness', 14], ['Average', 18], ['Above average', 25]],
  female: [['Essential', 10], ['Athletic', 14], ['Fitness', 21], ['Average', 25], ['Above average', 32]],
};
export const categoryOf = (sex, bf) => {
  const c = CATEGORIES[sex === 'female' ? 'female' : 'male'];
  let r = c[0][0];
  for (const [n, lo] of c) if (bf >= lo) r = n;
  return r;
};

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/* Least-squares slope per day over [{t, v}] (t in ms). */
export function slopePerDay(pts) {
  if (pts.length < 2) return null;
  const xs = pts.map((p) => p.t / DAY), ys = pts.map((p) => p.v);
  const mx = mean(xs), my = mean(ys);
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  return den ? num / den : null;
}

/* ---------- derive daily and weekly series from raw entries ---------- */
export function derive(st) {
  const p = st.profile;
  const fem = p.sex === 'female';
  const keys = Object.keys(st.entries).sort();
  const raw = keys.map((k) => ({ date: k, ...st.entries[k] }));
  const hasTape = (e) => isNum(e.neck) && isNum(e.waist) && (!fem || isNum(e.hip));
  // Body fat comes from the tape (US Navy) or is typed in from a scale or scan (e.bf). Each entry keeps its own
  // source, so switching method never changes past numbers. When a day or week has both, the current method wins.
  const pref = p.trackMode === 'device' ? 'device' : 'tape';

  // weight look-ups
  const wByDate = new Map(raw.filter((e) => isNum(e.w)).map((e) => [e.date, e.w]));
  const avgBetween = (a, b) => {
    const v = [];
    for (let d = a; d <= b; d = addDays(d, 1)) if (wByDate.has(d)) v.push(wByDate.get(d));
    return { avg: mean(v), n: v.length };
  };
  const trail7 = (d) => avgBetween(addDays(d, -6), d);
  const weekAvg = (d) => { const s = weekStartOf(d, p.weekStart); return avgBetween(s, addDays(s, 6)); };
  const weightFor = (d) => {
    if (p.weightBasis === 'day' && wByDate.has(d)) return wByDate.get(d);
    if (p.weightBasis === 'trail7') return trail7(d).avg ?? weekAvg(d).avg;
    return weekAvg(d).avg ?? trail7(d).avg; // 'week' (default)
  };
  const masses = (bf, w) => {
    if (bf == null) return { bf: null, fm: null, lbm: null };
    if (!isNum(w)) return { bf, fm: null, lbm: null };
    const fm = (w * bf) / 100;
    return { bf, fm, lbm: w - fm };
  };
  const pick = (tape, dev) => (dev && (pref === 'device' || !tape) ? 'device' : tape ? 'tape' : null);

  const days = raw.map((e) => {
    const h = isNum(e.height) ? e.height : p.height;
    const t = toT(e.date);
    const d = { date: e.date, t, w: isNum(e.w) ? e.w : null, trend: trail7(e.date).avg, note: e.note || '',
      neck: e.neck ?? null, waist: e.waist ?? null, hip: e.hip ?? null, height: h, bfIn: isNum(e.bf) ? e.bf : null,
      src: pick(hasTape(e), isNum(e.bf)), meas: false, bf: null, fm: null, lbm: null, basisW: null };
    d.meas = d.src != null;
    if (d.meas) {
      d.basisW = weightFor(e.date);
      Object.assign(d, masses(d.src === 'device' ? e.bf : navyBF(p.sex, h, e.neck, e.waist, e.hip, p.formula), d.basisW));
    }
    return d;
  });

  // weeks: average weight of the week; tape measures (or typed-in body fat) averaged over the week's measurement days
  const map = new Map();
  for (const d of days) {
    const s = weekStartOf(d.date, p.weekStart);
    if (!map.has(s)) map.set(s, { start: s, end: addDays(s, 6), days: [] });
    map.get(s).days.push(d);
  }
  const weeks = [...map.values()].sort((a, b) => (a.start < b.start ? -1 : 1)).map((wk) => {
    const ws = wk.days.filter((d) => d.w != null).map((d) => d.w);
    const tape = wk.days.filter((d) => hasTape(d)), dev = wk.days.filter((d) => d.bfIn != null);
    const src = pick(tape.length > 0, dev.length > 0);
    const ms = src === 'device' ? dev : tape;
    const avg = (list, k) => mean(list.map((d) => d[k]).filter(isNum));
    const r = { start: wk.start, end: wk.end, t: toT(wk.end), days: wk.days, n: ws.length, w: mean(ws),
      wMin: ws.length ? Math.min(...ws) : null, wMax: ws.length ? Math.max(...ws) : null,
      neck: avg(tape, 'neck'), waist: tape.length ? avg(tape, 'waist') : avg(wk.days, 'waist'), hip: avg(tape, 'hip'),
      height: avg(tape, 'height') ?? p.height, src, nMeas: ms.length, measDate: ms.at(-1)?.date || null };
    const W = r.w ?? (ms.length ? weightFor(ms.at(-1).date) : null);
    const bf = src === 'device' ? avg(dev, 'bfIn') : src === 'tape' ? navyBF(p.sex, r.height, r.neck, r.waist, r.hip, p.formula) : null;
    Object.assign(r, masses(bf, W));
    return r;
  });

  return { days, weeks, byDate: new Map(days.map((d) => [d.date, d])) };
}
