// Kaeji · SVG line charts. Small multiples that share one time axis and one crosshair.
// One y-scale per panel (never a dual axis). Lines are monotone curves so they never overshoot the data.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function niceTicks(lo, hi, count = 4) {
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const e = raw / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toFixed(6));
  return { lo: a, hi: b, ticks, dec: step >= 1 ? 0 : step >= 0.1 ? 1 : 2 };
}

function monotone(P) {
  const n = P.length;
  if (!n) return '';
  if (n === 1) return `M${P[0][0]},${P[0][1]}`;
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0] || 1e-6; m[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  }
  t[n - 1] = m[n - 2];
  let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(P[i][0] + h).toFixed(1)},${(P[i][1] + t[i] * h).toFixed(1)} ${(P[i + 1][0] - h).toFixed(1)},${(P[i + 1][1] - t[i + 1] * h).toFixed(1)} ${P[i + 1][0].toFixed(1)},${P[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/**
 * mountChart(root, cfg) draws and wires up a chart; returns a dispose function.
 * With cfg.pick(t) one point is always chosen (cfg.at first): straight lines, open dots, no labels at the end and no bubble.
 * cfg = { t0, t1, fmtX(t), fmtTip(t), panels: [{ title, sub, zero, fmt(v), height,
 *         series: [{ key, label, short, color, dash, pts: [{t, v}], dots: [{t, v}], tip(t) }] }] }
 */
export function mountChart(root, cfg) {
  let W = 0;
  const allT = [...new Set(cfg.panels.flatMap((p) => p.series.flatMap((s) => [...s.pts, ...(s.dots || [])].map((q) => q.t))))].sort((a, b) => a - b);
  let geo = [], at = cfg.at;

  function draw() {
    W = Math.max(280, Math.round(root.clientWidth));
    const ml = cfg.ml ?? 42, mr = cfg.mr || 84;
    const pw = W - ml - mr;
    const span = Math.max(1, cfg.t1 - cfg.t0);
    const X = (t) => ml + ((t - cfg.t0) / span) * pw;
    geo = [];
    let html = '';
    cfg.panels.forEach((P, pi) => {
      const last = pi === cfg.panels.length - 1;
      const H = P.height || 200, mt = 14, mb = last ? 28 : 12;
      const ph = H - mt - mb;
      const vals = P.series.flatMap((s) => [...s.pts, ...(s.dots || [])].map((q) => q.v));
      if (P.zero) vals.push(0);
      let { lo, hi, ticks, dec } = vals.length ? (() => {
        let a = Math.min(...vals), b = Math.max(...vals);
        const pad = (b - a) * 0.12 || Math.max(Math.abs(b) * 0.02, 0.5);
        return niceTicks(a - pad, b + pad, H > 180 ? 4 : 3);
      })() : niceTicks(0, 1);
      if (P.floor != null && lo < P.floor) { lo = P.floor; ticks = ticks.filter((v) => v >= lo); }
      const Y = (v) => mt + (1 - (v - lo) / (hi - lo)) * ph;
      geo.push({ Y, X, mt, H, mb, ml, pw });

      let g = '';
      // grid + y labels (recessive)
      for (const v of ticks) {
        const y = Y(v).toFixed(1);
        const isZero = P.zero && Math.abs(v) < 1e-9;
        g += `<line x1="${ml}" x2="${ml + pw}" y1="${y}" y2="${y}" class="${isZero ? 'zl' : 'gl'}"/>`;
        g += `<text x="${ml - 8}" y="${y}" class="yl" text-anchor="end" dominant-baseline="middle">${esc((P.zero && v > 0 ? '+' : '') + v.toFixed(dec))}</text>`;
      }
      // x labels on the bottom panel only
      if (last) {
        const n = cfg.xTicks ? cfg.xTicks.length - 1 : Math.max(2, Math.min(6, Math.floor(pw / 78)));
        for (let i = 0; i <= n; i++) {
          const t = cfg.xTicks ? cfg.xTicks[i] : cfg.t0 + (span * i) / n;
          const anchor = cfg.xTicks ? 'middle' : i === 0 ? 'start' : i === n ? 'end' : 'middle';
          g += `<text x="${X(t).toFixed(1)}" y="${H - 8}" class="xl" text-anchor="${anchor}">${esc(cfg.fmtX(t))}</text>`;
        }
      }
      // method changes: a dashed vertical line on every panel, labelled on the first
      for (const m of cfg.marks || []) {
        if (m.t < cfg.t0 || m.t > cfg.t1) continue;
        const x = X(m.t).toFixed(1);
        g += `<line x1="${x}" x2="${x}" y1="${mt}" y2="${mt + ph}" class="mk"/>`;
        if (pi === 0) g += `<text x="${(+x + 4).toFixed(1)}" y="${mt + 9}" class="mk-t">${esc(m.label)}</text>`;
      }
      if (!vals.length) g += `<text x="${ml + pw / 2}" y="${mt + ph / 2}" class="empty-t" text-anchor="middle">No data in this range</text>`;

      const single = P.series.length === 1;
      const labels = [];
      P.series.forEach((s) => {
        const pts = s.pts.map((q) => [X(q.t), Y(q.v)]);
        if (s.dots?.length) for (const q of s.dots) g += `<circle cx="${X(q.t).toFixed(1)}" cy="${Y(q.v).toFixed(1)}" r="2.4" fill="${s.color}" opacity=".42"/>`;
        if (!pts.length) return;
        if (cfg.pick) {
          g += `<path d="M${pts.map((q) => q.map((n) => n.toFixed(1)).join()).join('L')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`;
          g += s.pts.map((q, i) => `<circle cx="${pts[i][0].toFixed(1)}" cy="${pts[i][1].toFixed(1)}" data-t="${q.t}" class="pt ${q.t === at ? 'on' : ''}"/>`).join('');
          return;
        }
        const d = monotone(pts);
        if (single && pts.length > 1) g += `<path d="${d}L${pts.at(-1)[0].toFixed(1)},${mt + ph}L${pts[0][0].toFixed(1)},${mt + ph}Z" fill="${s.color}" fill-opacity=".07"/>`;
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.25}" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`;
        if (pts.length <= 26) for (const [x, y] of pts.slice(0, -1)) g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${s.color}" class="ring"/>`;
        const [lx, ly] = pts.at(-1);
        g += `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5" fill="${s.color}" class="ring"/>`;
        labels.push({ s, x: lx, y: ly, v: s.pts.at(-1).v });
      });

      // direct labels at the right edge, nudged apart so they never collide
      labels.sort((a, b) => a.y - b.y);
      const gap = 30;
      for (let i = 0; i < labels.length; i++) labels[i].ly = Math.max(labels[i].y, i ? labels[i - 1].ly + gap : mt + 6);
      const maxY = H - mb - 8;
      for (let i = labels.length - 1; i >= 0; i--) labels[i].ly = Math.min(labels[i].ly, i < labels.length - 1 ? labels[i + 1].ly - gap : maxY);
      const lx0 = ml + pw + 10;
      for (const L of labels) {
        if (L.x < ml + pw - 2 || Math.abs(L.ly - L.y) > 2) g += `<path d="M${(L.x + 6).toFixed(1)},${L.y.toFixed(1)}L${lx0 - 4},${L.ly.toFixed(1)}" stroke="${L.s.color}" stroke-width="1" stroke-dasharray="2 3" opacity=".6" fill="none"/>`;
        g += `<rect x="${lx0}" y="${(L.ly - 11).toFixed(1)}" width="3" height="22" rx="1.5" fill="${L.s.color}"/>`;
        const [nm, val] = L.s.endLabel ? L.s.endLabel(L.s.pts.at(-1)) : [L.s.short || L.s.label, P.fmt(L.v)];
        g += `<text x="${lx0 + 9}" y="${(L.ly - 3).toFixed(1)}" class="el-n">${esc(nm)}</text>`;
        if (L.s.box) g += `<rect x="${lx0 + 6}" y="${(L.ly - 1).toFixed(1)}" width="${[...String(val)].reduce((w, ch) => w + (/[,.]/.test(ch) ? 3.4 : ch === '%' ? 10 : 7.6), 8).toFixed(0)}" height="17" rx="4" fill="${L.s.box}"/>`;
        g += `<text x="${lx0 + 9}" y="${(L.ly + 11).toFixed(1)}" class="el-v"${L.s.box ? ' style="fill:#0a0a0a"' : ''}>${esc(val)}</text>`;
      }

      // crosshair layer
      g += `<g class="hov" data-p="${pi}" style="display:none"><line class="hl" y1="${mt}" y2="${mt + ph}"/>${P.series.map((s) => `<circle r="5.5" fill="${s.color}" class="ring hd"/>`).join('')}</g>`;

      html += `<div class="cpanel">${P.title ? `<div class="cpanel-h"><span>${esc(P.title)}</span>${P.sub ? `<span class="muted">${esc(P.sub)}</span>` : ''}</div>` : ''}
        <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(P.title || P.label || 'chart')}">${g}</svg></div>`;
    });
    root.innerHTML = `<div class="chart-in">${html}<div class="ctip" style="display:none"></div></div>`;
  }

  const lookup = cfg.panels.map((P) => P.series.map((s) => new Map([...s.pts, ...(s.dots || [])].map((q) => [q.t, q]))));

  function nearest(t) {
    let lo = 0, hi = allT.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (allT[m] < t) lo = m; else hi = m; }
    return Math.abs(allT[lo] - t) <= Math.abs(allT[hi] - t) ? allT[lo] : allT[hi];
  }

  function show(clientX) {
    if (!allT.length) return;
    const svg = root.querySelector('svg');
    const r = svg.getBoundingClientRect();
    const { ml, pw } = geo[0];
    const x = Math.min(Math.max(clientX - r.left, ml), ml + pw);
    const t = nearest(cfg.t0 + ((x - ml) / pw) * (cfg.t1 - cfg.t0));
    if (t < cfg.t0 - 1 || t > cfg.t1 + 1) return;
    if (cfg.pick) {
      if (t === at) return;
      at = t; root.querySelectorAll('.pt').forEach((c) => c.classList.toggle('on', +c.dataset.t === t)); cfg.pick(t);
      return;
    }
    const sx = geo[0].X(t);
    const rows = [];
    root.querySelectorAll('.hov').forEach((gEl) => {
      const pi = +gEl.dataset.p;
      const P = cfg.panels[pi], G = geo[pi];
      gEl.style.display = '';
      const line = gEl.querySelector('.hl');
      line.setAttribute('x1', sx); line.setAttribute('x2', sx);
      const dots = gEl.querySelectorAll('.hd');
      P.series.forEach((s, si) => {
        const q = lookup[pi][si].get(t);
        const c = dots[si];
        if (q) { c.style.display = ''; c.setAttribute('cx', sx); c.setAttribute('cy', G.Y(q.v)); rows.push({ s, txt: s.tip ? s.tip(t, q) : P.fmt(q.v) }); }
        else c.style.display = 'none';
      });
    });
    const tip = root.querySelector('.ctip');
    tip.innerHTML = `<div class="ctip-h">${esc(cfg.fmtTip(t))}</div>${rows.map((rw) => `<div class="ctip-r"><i style="background:${rw.s.color}"></i><span>${esc(rw.s.label)}</span><b>${esc(rw.txt)}</b></div>`).join('') || '<div class="muted">—</div>'}`;
    tip.style.display = '';
    const tw = tip.offsetWidth;
    let left = sx + 14 + tw > W ? sx - tw - 14 : sx + 14;
    left = Math.max(4, Math.min(left, W - tw - 4)); // keep fully on-screen when wide
    tip.style.left = `${left}px`;
  }
  function hide() {
    root.querySelectorAll('.hov').forEach((g) => { g.style.display = 'none'; });
    const tip = root.querySelector('.ctip'); if (tip) tip.style.display = 'none';
  }

  let hideT;
  const onMove = (e) => { clearTimeout(hideT); show(e.clientX); };
  const onLeave = (e) => { if (e.pointerType === 'mouse') hide(); };
  const onUp = (e) => { if (e.pointerType !== 'mouse') { clearTimeout(hideT); hideT = setTimeout(hide, 2500); } };
  const onOutside = (e) => { if (!root.contains(e.target)) { clearTimeout(hideT); hide(); } };
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerdown', onMove);
  root.addEventListener('pointerleave', onLeave);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  document.addEventListener('pointerdown', onOutside);

  draw();
  let lastW = W;
  const ro = new ResizeObserver(() => { if (Math.abs(root.clientWidth - lastW) > 4) { lastW = root.clientWidth; draw(); } });
  ro.observe(root);
  return () => {
    clearTimeout(hideT); ro.disconnect();
    root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerdown', onMove); root.removeEventListener('pointerleave', onLeave);
    root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp);
    document.removeEventListener('pointerdown', onOutside);
  };
}

/* A tiny one-series sparkline for stat tiles. */
export function sparkline(vals, color, w = 120, h = 34) {
  const v = vals.filter((x) => x != null && Number.isFinite(x));
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), pad = 3;
  const P = v.map((y, i) => [pad + (i / (v.length - 1)) * (w - pad * 2), pad + (1 - (y - lo) / (hi - lo || 1)) * (h - pad * 2)]);
  const d = monotone(P);
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.25" vector-effect="non-scaling-stroke" stroke-linecap="round"/>
  </svg>`;
}
