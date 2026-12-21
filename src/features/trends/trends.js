// The Trends chart: ranges, metrics, values / change %, data table.
import { state } from '../../lib/store.js';
import { mountChart } from '../../components/chart.js';
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { M, PRESETS, dev, metricKeys, wo } from '../../app/metrics.js';
import { $, D, P, rt, ui } from '../../app/state.js';
import { conv, dp, lU, mU, n1, nd, nk, toMass, unitOf } from '../../app/units.js';

/* ---------- trends ---------- */
export const RANGES = [['1w', '1W', 7], ['2w', '2W', 14], ['3w', '3W', 21], ['1m', '1M', 31], ['3m', '3M', 92], ['6m', '6M', 183], ['ytd', 'YTD', null], ['1y', '1Y', 366], ['all', 'All', null], ['custom', 'Custom', null]];
export const SHORT = ['1w', '2w', '3w']; // too few weeks for a weekly line, so these always draw daily
export const effView = () => (SHORT.includes(state.ui.range) ? 'daily' : state.ui.view);
// Start of a preset range, counted back from today (YTD = 1 January this year).
export function rangeStart(r, today = C.todayKey()) {
  if (r === 'ytd') return today.slice(0, 4) + '-01-01';
  const d = RANGES.find((x) => x[0] === r)?.[2];
  return d ? C.addDays(today, -(d - 1)) : null;
}
// The week the Today screen compares against, following the date range chosen on Trends.
export function rangeBaseline(weeks, cur) {
  const u = state.ui;
  const from = u.range === 'custom' ? u.from : rangeStart(u.range);
  return C.baselineWeek(weeks, cur, from, P().weekStart);
}
export const dataSpan = () => (D.days.length ? [D.days[0].date, D.days.at(-1).date] : [C.todayKey(), C.todayKey()]);

export const viewSwitch = () => `<div class="seg sm vsw">${[['trends', 'Charts'], ['history', 'History']].map(([t, l]) => `<button class="chip ${ui.tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}">${l}</button>`).join('')}</div>`;

export function trendsHTML() {
  const u = state.ui;
  const keys = metricKeys();
  u.metrics = u.metrics.filter((k) => keys.includes(k));
  if (wo() && !u.metrics.length) u.metrics = ['w'];
  const chip = (act, val, cur, label) => `<button class="chip ${cur === val ? 'on' : ''}" data-act="${act}" data-v="${val}">${label}</button>`;
  const presetOn = (ks) => { const a = ks.filter((k) => keys.includes(k)); return a.length === u.metrics.length && a.every((k) => u.metrics.includes(k)); };
  return viewSwitch() + `
    <div class="controls">
      <div class="seg sm">${SHORT.includes(u.range) ? `<button class="chip" disabled title="Short ranges show every day">Weekly</button><button class="chip on" disabled>Daily</button>` : chip('view', 'weekly', u.view, 'Weekly') + chip('view', 'daily', u.view, 'Daily')}</div>
    </div>
    <div class="rbar" role="group" aria-label="Date range">${RANGES.filter(([v]) => v !== 'custom').map(([v, l]) => `<button class="rb ${u.range === v ? 'on' : ''}" data-act="range" data-v="${v}" aria-pressed="${u.range === v}">${l}</button>`).join('')}<button class="rb rb-cal ${u.range === 'custom' ? 'on' : ''}" data-act="range" data-v="custom" aria-label="Custom dates" aria-pressed="${u.range === 'custom'}">${I.calendar}</button></div>
    ${u.range === 'custom' ? (() => {
      const lo = dataSpan()[0], today = C.todayKey(), now = u.to === 'now';
      return `<div class="custom-range">
        <label class="cr-pill"><small>From</small><b>${C.fmtDate(u.from, { year: true })}</b><input type="date" value="${u.from}" min="${lo}" max="${today}" data-act-change="rangeFrom" aria-label="From date"></label>
        <span class="cr-arrow">→</span>
        <label class="cr-pill"><small>To</small><b>${now ? 'Now' : C.fmtDate(u.to, { year: true })}</b><input type="date" value="${now ? today : u.to}" min="${lo}" max="${today}" data-act-change="rangeTo" aria-label="To date"></label>
      </div>
      <div class="cr-quick"><span>Jump to</span>
        <button class="link ${u.from === lo ? 'on' : ''}" data-act="rangeStart">First entry</button>
        <button class="link ${now ? 'on' : ''}" data-act="rangeNow">Today</button></div>`;
    })() : ''}
    ${wo() ? '' : `<div class="presets">${PRESETS.map(([n, ks], i) => (ks.filter((k) => keys.includes(k)).length < 2 ? '' : `<button class="preset ${presetOn(ks) ? 'on' : ''}" data-act="preset" data-i="${i}">${n}</button>`)).join('')}</div>
    <div class="mchips" role="group" aria-label="Metrics on the chart">${keys.map((k) => `<button class="mchip ${u.metrics.includes(k) ? 'on' : ''}" data-act="metric" data-k="${k}" aria-pressed="${u.metrics.includes(k)}" style="--c:${M[k].color}"><i></i>${M[k].label}</button>`).join('')}</div>`}
    <section class="card chart-card">
      <div class="card-h"><div class="seg sm">${chip('mode', 'values', u.mode, 'Values')}${chip('mode', 'change', u.mode, 'Change %')}</div>
        <button class="icon-btn sm ${u.table ? 'on' : ''}" data-act="table" aria-label="Show data table">${I.table}</button></div>
      <div id="chart" class="chart"></div>
      <p class="muted sm chart-note" id="chartNote"></p>
    </section>
    <div id="dtable"></div>`;
}

export function seriesFor(k, view, t0, t1) {
  const inR = (t) => t >= t0 && t <= t1;
  if (view === 'weekly') {
    const rows = D.weeks.filter((w) => w[k] != null && inR(w.t));
    return { pts: rows.map((w) => ({ t: w.t, v: conv(k, w[k]), row: w })), dots: [] };
  }
  if (k === 'w') {
    const rows = D.days.filter((d) => d.w != null && inR(d.t));
    return { pts: rows.map((d) => ({ t: d.t, v: toMass(d.trend), row: d })), dots: rows.map((d) => ({ t: d.t, v: toMass(d.w), row: d, raw: true })) };
  }
  const rows = D.days.filter((d) => d[k] != null && inR(d.t));
  return { pts: rows.map((d) => ({ t: d.t, v: conv(k, d[k]), row: d })), dots: [] };
}

export function mountTrends() {
  const u = state.ui;
  const el = $('#chart'), note = $('#chartNote');
  const view = effView();
  const src = view === 'weekly' ? D.weeks : D.days;
  const allT = src.map((r) => r.t);
  if (!u.metrics.length) { el.innerHTML = `<div class="chart-empty">Pick at least one metric above.</div>`; note.textContent = ''; renderTable([], 0, 0); return; }
  if (!allT.length) { el.innerHTML = `<div class="chart-empty">No data yet. Log a weigh-in to start your chart.</div>`; return; }
  const tMax = Math.max(...allT);
  // weekly points sit on the week's last day, so start the axis at the first week's first day
  const tMin = view === 'weekly' ? Math.min(...D.weeks.map((w) => C.toT(w.start))) : Math.min(...allT);
  const today = C.todayKey(), rs = rangeStart(u.range, today);
  // Presets count back from today. Weekly points sit on a week's last day, so a weekly range runs to the end of this week.
  let t0 = rs ? C.toT(view === 'weekly' ? C.weekStartOf(rs, P().weekStart) : rs) : tMin;
  let t1 = rs ? Math.max(C.toT(today), view === 'weekly' ? Math.min(tMax, C.toT(C.addDays(C.weekStartOf(today, P().weekStart), 6))) : 0) : tMax;
  if (u.range === 'all') t1 = Math.max(tMax, view === 'weekly' ? tMax : C.toT(today));
  if (u.range === 'custom' && u.from && u.to) {
    const to = u.to === 'now' ? C.todayKey() : u.to; // "Now" always means today, so it keeps moving forward
    t0 = C.toT(u.from);
    // weekly points sit on the week's last day, so stretch the end to cover the week that contains "To"
    t1 = view === 'weekly' ? C.toT(C.addDays(C.weekStartOf(to, P().weekStart), 6)) : C.toT(to);
    if (view === 'weekly') t0 = C.toT(C.weekStartOf(u.from, P().weekStart));
  }
  if (t1 - t0 < 6 * C.DAY) { t0 -= 3 * C.DAY; t1 += 3 * C.DAY; }

  const series = u.metrics.map((k) => ({ k, ...seriesFor(k, view, t0, t1) }));
  // Where body fat switched between the tape and a scale or scan: a dashed line, since the two can differ by a few points.
  const marks = [];
  if (u.metrics.some((k) => ['bf', 'fm', 'lbm'].includes(k))) {
    const ms = src.filter((r) => r.src && r.bf != null && r.t >= t0 && r.t <= t1);
    for (let i = 1; i < ms.length; i++) if (ms[i].src !== ms[i - 1].src) marks.push({ t: ms[i].t, label: ms[i].src === 'device' ? 'Scale/scan' : 'Tape' });
  }
  const fmtDec = (k, v) => `${nk(k, v)}${unitOf(k) === '%' ? '%' : ' ' + unitOf(k)}`;
  const sgn = (v, d = 1) => `${v > 0 ? '+' : ''}${n1(v, d)}`;
  const tipFor = (k) => (t, q) => {
    const r = q.row;
    let s = fmtDec(k, q.raw ? toMass(r.w) : conv(k, view === 'weekly' ? r[k] : k === 'w' ? r.w : r[k]));
    if (k === 'w' && view === 'weekly') s += ` · ${r.n} weigh-in${r.n === 1 ? '' : 's'}`;
    if (k === 'w' && view === 'daily') s += ` · 7-day ${nd(toMass(r.trend))}`;
    if (q.chg != null) s += k === 'bf' ? ` · ${sgn(q.pts, dp())} pts (${sgn(q.chg)}%)` : ` (${sgn(q.chg)}%)`;
    return s;
  };
  let panels;
  if (u.mode === 'change') {
    const base = Math.min(...series.filter((s) => s.pts.length).map((s) => s.pts[0].t));
    const sr = series.map((s) => {
      const b = s.pts[0]?.v;
      const ch = (q) => ({ ...q, v: ((q.v / b) - 1) * 100, chg: ((q.v / b) - 1) * 100, pts: q.v - b });
      // Body fat is itself a percentage, so its label speaks in points; the line still sits at its relative change.
      const endLabel = s.k === 'bf' ? (q) => [`Body fat ${sgn(q.chg, 0)}%`, `${sgn(q.pts, dp())} pts`] : null;
      return { key: s.k, label: M[s.k].label, short: M[s.k].short, color: M[s.k].color, dash: M[s.k].dash, pts: b ? s.pts.map(ch) : [], dots: b ? s.dots.map(ch) : [], tip: tipFor(s.k), endLabel };
    });
    panels = [{ title: 'Relative change', sub: Number.isFinite(base) ? (view === 'weekly' ? `since week of ${C.fmtDate(C.toKey(new Date(base - 6 * C.DAY)))}` : `since ${C.fmtDate(C.toKey(new Date(base)))}`) : '', zero: true, height: 300, fmt: (v) => `${v > 0 ? '+' : ''}${n1(v)}%`, series: sr }];
  } else {
    const groups = [['pct', 'Body fat', '%'], ['mass', 'Mass', mU()], ['len', 'Tape', lU()]];
    const used = groups.filter(([g]) => series.some((s) => M[s.k].group === g));
    // Same unit, but very different levels (e.g. lean 66 kg vs fat 16 kg) would flatten both lines on one scale,
    // so such series get their own panel. Series whose ranges sit close together share one.
    const toS = (s) => ({ key: s.k, label: M[s.k].label, short: M[s.k].short, color: M[s.k].color, dash: M[s.k].dash, pts: s.pts, dots: s.dots, tip: tipFor(s.k) });
    const ext = (s) => { const v = [...s.pts, ...s.dots].map((q) => q.v); return v.length ? [Math.min(...v), Math.max(...v)] : null; };
    panels = [];
    for (const [g, title, unit] of used) {
      const clusters = [];
      for (const s of series.filter((x) => M[x.k].group === g)) {
        const e = ext(s);
        const fit = e && clusters.find((c) => {
          const lo = Math.min(c.lo, e[0]), hi = Math.max(c.hi, e[1]);
          return hi - lo <= 2.5 * Math.max(c.span, e[1] - e[0], 0.8);
        });
        if (fit) { fit.lo = Math.min(fit.lo, e[0]); fit.hi = Math.max(fit.hi, e[1]); fit.span = Math.max(fit.span, e[1] - e[0]); fit.s.push(s); }
        else clusters.push({ lo: e ? e[0] : 0, hi: e ? e[1] : 0, span: e ? e[1] - e[0] : 0, s: [s] });
      }
      for (const c of clusters) panels.push({
        title: c.s.length === 1 && clusters.length > 1 ? M[c.s[0].k].label : title, sub: unit,
        fmt: (v) => `${n1(v, g === 'len' ? 1 : dp())}${unit === '%' ? '%' : ''}`, series: c.s.map(toS),
      });
    }
    const hEach = [0, 290, 220, 180, 160][panels.length] || 140;
    panels.forEach((p) => { p.height = hEach; });
  }
  // Ticks on real calendar points: days for short ranges, week starts for a few months, month starts beyond that.
  const spanD = (t1 - t0) / C.DAY, k0 = C.toKey(new Date(t0)), xt = [];
  let fmtX;
  if (spanD <= 24) {
    const step = Math.ceil((spanD + 1) / 7);
    for (let d = k0; C.toT(d) <= t1; d = C.addDays(d, step)) xt.push(C.toT(d));
    fmtX = spanD <= 8 ? (t) => C.DOW[C.dow(C.toKey(new Date(t)))].slice(0, 3) : (t) => C.fmtDate(C.toKey(new Date(t)));
  } else if (spanD <= 120) {
    const step = 7 * Math.ceil(spanD / 7 / 5);
    for (let d = C.weekStartOf(C.addDays(k0, 6), P().weekStart); C.toT(d) <= t1; d = C.addDays(d, step)) xt.push(C.toT(d));
    fmtX = (t) => C.fmtDate(C.toKey(new Date(t)));
  } else {
    const months = Math.round(spanD / 30.4), step = [1, 2, 3, 4, 6, 12, 24].find((m) => months / m <= 5) || 24;
    let y = +k0.slice(0, 4), m = +k0.slice(5, 7); // first month start after t0
    if (k0.slice(8) !== '01') m += 1;
    for (;;) { if (m > 12) { y += Math.floor((m - 1) / 12); m = ((m - 1) % 12) + 1; } const t = Date.UTC(y, m - 1, 1); if (t > t1) break; xt.push(t); m += step; }
    const yrs = new Set(xt.map((t) => new Date(t).getUTCFullYear())).size > 1;
    fmtX = (t) => { const d = new Date(t); return d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }) + (yrs && d.getUTCMonth() === 0 ? ` ’${String(d.getUTCFullYear()).slice(2)}` : ''); };
  }
  const fmtTip = (t) => {
    const k = C.toKey(new Date(t));
    if (view === 'weekly') { const w = D.weeks.find((x) => x.t === t); return w ? `Week ${C.fmtRange(w.start, w.end)}` : C.fmtDate(k, { year: true }); }
    return C.fmtDate(k, { wd: true, year: true });
  };
  rt.disposeChart = mountChart(el, { t0, t1, fmtX, fmtTip, panels, marks, xTicks: xt.length >= 2 ? xt : null, mr: u.mode === 'change' && u.metrics.includes('bf') ? 96 : 84 });
  const basis = { week: 'that week’s average weight', trail7: 'the 7-day average weight', day: 'that day’s weight' }[P().weightBasis];
  const chgNote = u.mode === 'change'
    ? ` Lines show relative change, so kg, cm and % can be compared on one chart.${u.metrics.includes('bf') ? ' Body fat is labelled in percentage points (20% → 15% is −5 pts), with its relative change beside it.' : ''}` : '';
  note.innerHTML = (view === 'weekly'
    ? `Each point is one ${C.DOW[P().weekStart]}–${C.DOW[(P().weekStart + 6) % 7]} week: average weight${wo() ? '' : dev() ? ', plus body-fat readings averaged over the week' : ', plus tape measures averaged over the week'}. Drag across the chart to read values.`
    : `Dots are single weigh-ins; the weight line is a 7-day average. Fat and lean mass use ${basis}. Drag across the chart to read values.`) + chgNote
    + (SHORT.includes(u.range) && !wo() && P().measureFreq === 'weekly' ? ` You measure ${dev() ? 'body fat' : 'the tape'} weekly, so short ranges show one body-fat reading per week.` : '')
    + (marks.length ? ' The dashed line marks where you switched between the tape and a scale or scan, so readings either side aren’t directly comparable.' : '');
  renderTable(series, t0, t1);
}

export function renderTable(series, t0, t1) {
  const box = $('#dtable');
  if (!box) return;
  if (!state.ui.table) { box.innerHTML = ''; return; }
  const ks = metricKeys();
  const rows = (effView() === 'weekly' ? D.weeks : D.days).filter((r) => r.t >= t0 && r.t <= t1).slice().reverse();
  const head = `<tr><th>${effView() === 'weekly' ? 'Week' : 'Date'}</th>${ks.map((k) => `<th><i style="background:${M[k].color}"></i>${M[k].short}<small>${unitOf(k)}</small></th>`).join('')}</tr>`;
  const body = rows.map((r) => `<tr><td>${effView() === 'weekly' ? C.fmtRange(r.start, r.end) : C.fmtDate(r.date, { wd: true })}</td>${ks.map((k) => `<td>${r[k] != null ? nk(k, conv(k, r[k])) : '<span class="muted">·</span>'}${k === 'w' && effView() === 'weekly' && r.n ? `<small> ×${r.n}</small>` : ''}</td>`).join('')}</tr>`).join('');
  box.innerHTML = `<section class="card tbl-card"><div class="tbl-wrap"><table class="tbl"><thead>${head}</thead><tbody>${body || `<tr><td colspan="9" class="muted">No rows in this range</td></tr>`}</tbody></table></div></section>`;
}
