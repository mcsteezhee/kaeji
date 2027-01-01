// The charts on Trends. A panel is either one line with its own scale, or several: laid over each other as the change since the first day,
// or a row each. draw() gives what stays the same, read(day) what follows the finger. Every layer shares one x for the days, so whatever
// else belongs to dates (such as a period later on) can be drawn under the lines with the same X.
import { esc } from '../../app/state.js';
import * as T from '../../lib/trends.js';
import { axisText, diffText, fromTo, pctText, withUnit } from './items.js';
import { say, sayLong } from './range.js';

const LEFT = 18, TOP = 26, BOTTOM = 218, HEIGHT = 228, MOST = 4; // MOST: lines over each other before they get a row each
const f = (n) => n.toFixed(1);
const dot = (x, y) => `M${f(x)} ${f(y)}h.01`;
const svg = (w, h, inner, cls = '') => `<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`;
const dash = (c) => `<i class="an-dash" style="--c:${c}"></i>`;

// The path of a line, and apart from it the dotted part over a break.
function paths(pts, X, Y, level) {
  const P = pts.map((p) => [X(p.d), Y(p.v)]);
  if (level) return { line: T.steps(P), gaps: '' };
  const cut = pts.map((p, i) => i > 0 && !!p.cut);
  return { line: T.smooth(P, cut), gaps: pts.map((p, i) => (i && p.cut === 'break' ? T.straight([P[i - 1], P[i]]) : '')).join('') };
}

export function makePanel({ id, title, items, from, to, W, hit, rows, alone, ticks, wide }) {
  const list = items.map((x) => ({ ...x, pts: x.calm(from, to) })), ok = list.filter((x) => x.pts.length > 1), miss = list.filter((x) => x.pts.length < 2);
  const one = alone && list.length === 1 && T.within(list[0].line, from, to).length ? list[0] : null;
  const same = ok.filter((x) => !x.kind), ends = same.map((x) => Math.abs(x.pts.at(-1).v / x.pts[0].v - 1) * 100);
  const away = id === 'lifts' ? T.dwarfing(ends).map((i) => same[i]) : [], share = same.filter((x) => !away.includes(x));
  const crowd = share.length > MOST || share.some((x) => x.c < 0), inRows = crowd || !!rows, over = one ? [] : share.length > 1 && !inRows ? share : [], lanes = one ? [] : ok.filter((x) => !over.includes(x));
  const mixed = over.length > 0 || !!wide, R = one ? W - 58 : mixed ? W - 64 : W - 120, // wide: as wide as the chart next to it, so a day is at the same place in both
     X = (d) => LEFT + ((d - from) / (to - from)) * (R - LEFT), dayAt = (x) => Math.round(Math.min(to, Math.max(from, from + ((x - LEFT) / (R - LEFT)) * (to - from))));
  const hot = ok.some((x) => x.key === hit) ? hit : null, pickable = over.some((x) => x.key === hot), dim = (x) => pickable && x.key !== hot;
  const out = { id, one, over, lanes, miss, away, crowd, broke: false, switched: false, canToggle: !one && share.length > 1 && !crowd, inRows };

  let Y = null, ends2 = [], main = ''; // the big chart: one line, or those over each other
  const lines = one ? [{ ...one, pts: T.within(one.line, from, to) }] : over.map((x) => ({ ...x, real: x.pts, pts: T.asChange(x.pts) }));
  if (lines.length) {
    const raw = one?.key === 'w' ? T.within(one.all, from, to) : [], swing = raw.length ? T.usualSwing(raw, lines[0].pts) : null;
    const all = [...lines.flatMap((x) => x.pts.map((p) => p.v)), ...raw.map((p) => p.v), ...(one ? [] : [0])];
    let lo = Math.min(...all), hi = Math.max(...all); const least = one ? one.least : 4;
    if (hi - lo < least) { const m = (lo + hi) / 2; lo = m - least / 2; hi = m + least / 2; }
    const pad = Math.max((hi - lo) * 0.08, 0.15); lo -= pad; hi += pad;
    Y = (v) => TOP + ((hi - v) / (hi - lo)) * (BOTTOM - TOP);
    const t = T.ticks(lo, hi, one ? 3.5 : 2.4, !!one?.kind), level = one?.kind === 'level';
    const grid = `<path class="an-grid" d="${t.at.map((v) => `M${LEFT} ${f(Y(v))}H${f(R)}`).join('')}"/>${one ? '' : `<path class="an-zero" d="M${LEFT} ${f(Y(0))}H${f(R)}"/>`}`;
    const band = swing == null ? '' : parts(lines[0].pts).map((p) => `<path class="an-band" d="${T.smooth(p.map((q) => [X(q.d), Y(q.v + swing)]))}${T.smooth(p.map((q) => [X(q.d), Y(q.v - swing)]).reverse()).replace('M', 'L')}Z"/>`).join('');
    const body = [...lines].sort((a, b) => (a.key === hot) - (b.key === hot)).map((x) => {
      const p = paths(x.pts, X, Y, level), sole = x.pts.length < 2;
      return `<g style="--c:${one ? 'var(--tx)' : x.color}" class="${dim(x) ? 'dim' : ''} ${x.key === hot ? 'hot' : ''}">${sole ? '' : `<path class="an-gap" d="${p.gaps}"/><path class="an-line" d="${p.line}"/>`}${level ? `<path class="an-dots" d="${x.pts.map((q) => dot(X(q.d), Y(q.v))).join('')}"/>` : ''}</g>`;
    }).join('');
    // Where body fat went from the tape to a scale, or back: the two can be a few points apart.
    const way = [...new Map(lines.flatMap((x) => x.pts.filter((p, i) => i && p.cut === 'way').map((p) => [p.d, p.s]))).entries()];
    out.switched = way.length > 0;
    const ways = way.map(([d, s]) => `<path class="an-way" d="M${f(X(d))} ${TOP}V${BOTTOM}"/>`).join('');
    const reps = level && lines[0].pts.every((p, i) => !i || X(p.d) - X(lines[0].pts[i - 1].d) >= 17) ? lines[0].pts.map((p) => `<span class="an-reps" style="left:${f(X(p.d))}px;top:${f(Y(p.v) - 20)}px">${p.reps}</span>`).join('') : '';
    const axis = t.at.filter((v) => one || v).map((v) => `<span class="an-y" style="${one ? 'right:18px' : `left:${LEFT}px`};top:${f(Y(v) - (one ? 7 : 16))}px">${axisText(v, t.dp, !one)}${one && one.unit !== '%' ? '' : '%'}</span>`).join('');
    main = `<div class="an-big" style="height:${HEIGHT}px">${svg(W, HEIGHT, grid + band + (raw.length ? `<path class="an-raw" d="${raw.map((q) => dot(X(q.d), Y(q.v))).join('')}"/>` : '') + ways + body)}${axis}${reps}${way.map(([d, s]) => `<span class="an-wl" style="${X(d) > W / 2 ? `right:${f(W - X(d) + 5)}px` : `left:${f(X(d) + 5)}px`};top:${BOTTOM - 16}px">${s === 'device' ? 'Scale or scan' : 'Tape'}</span>`).join('')}<div data-live="main"></div></div>`;
    // Labels at the end of each line, moved apart where they would touch.
    ends2 = one ? [] : lines.map((x) => ({ x, y: Y(x.pts.at(-1).v), text: id === 'body' ? withUnit(x, x.real.at(-1).v) : `${pctText(x, x.real[0].v, x.real.at(-1).v)}` })).sort((a, b) => a.y - b.y);
    ends2.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends2[i - 1].y + 15); });
    for (let i = ends2.length - 1; i >= 0; i--) ends2[i].y = Math.min(ends2[i].y, i === ends2.length - 1 ? BOTTOM : ends2[i + 1].y - 15);
  }
  out.broke = [...lines, ...lanes].some((x) => x.kind !== 'level' && x.pts.some((p, i) => i && p.cut === 'break'));

  const laneH = lanes.length === 1 && !mixed ? 110 : 70;
  const rowsOut = lanes.map((x) => {
    const long = hot === x.key && x.name.length > 24, h = laneH + (long ? 20 : 0), v = x.pts.map((p) => p.v), hi = Math.max(...v), lo = Math.min(...v), mid = (hi + lo) / 2, tall = laneH - 38, sp = Math.max(hi - lo, x.least), top = long ? 48 : 28;
    const y = (n) => top + 5 + (tall - 10) / 2 - ((n - mid) / sp) * (tall - 10), p = paths(x.pts, X, y, x.kind === 'level');
    return { x, h, y, html: `<div class="an-lane ${mixed ? 'mixed' : ''} ${long ? 'long' : ''}" style="height:${h}px;--c:${x.color}">${svg(W, h, `<path class="an-gap" d="${p.gaps}"/><path class="an-line" d="${p.line}"/>`)}<div data-live="${esc(x.key)}"></div></div>` };
  });
  const xs = ticks.map(([d, text]) => [Math.max(X(d), text.startsWith('Week') ? 38 : 0), text]).filter(([x]) => x > 30).map(([x, text]) => `<span style="left:${f(x)}px">${text}</span>`).join('');
  const gap = miss.map((x) => { const n = T.within(x.all, from, to), word = x.body ? 'reading' : 'workout'; return `<div class="an-miss">${dash(x.color)}<span><b>${esc(x.name)}</b>${n.length ? `One ${word} in these dates, ${withUnit(x, n[0].v)}. Two make a line.` : `No ${word}s in these dates.`}</span></div>`; }).join('');
  const plot = one || ok.length ? `<div class="an-plot" data-plot="${id}">${main || '<div class="an-strip"></div>'}${rowsOut.map((r) => r.html).join('')}<div class="an-cur" hidden><b></b></div><div class="an-x">${xs}</div>
      <input type="range" min="${from}" max="${to}" value="${to}" aria-label="Read a day on the ${title.toLowerCase()} chart" data-read></div>` : '';
  out.html = `<section class="an-panel" data-panel="${id}">${one ? '' : `<div class="an-ph"><h2>${title}<span data-live="when"></span></h2>${out.canToggle ? `<button class="an-link" data-act="anRows" data-k="${id}">${inRows ? 'Overlay' : 'As rows'}</button>` : ''}</div>`}
    ${over.length ? '<div class="an-tb" data-live="table"></div>' : ''}${plot}${one ? '' : gap}</section>`;

  const at = (x, day) => { const p = x.real || x.pts, z = day == null ? p.at(-1) : T.nearest(p, day); return { a: p[0], z, drawn: x.pts[p.indexOf(z)] }; };
  const big = (x, a, z) => (id === 'body' || x.kind ? diffText(x, a.v, z.v) : pctText(x, a.v, z.v));
  // How high a line is at x.
  const heightAt = (l, x) => {
    const d = from + ((x - LEFT) / (R - LEFT)) * (to - from), i = l.pts.findIndex((p) => p.d >= d); if (i < 1) return Y(l.pts.at(i).v);
    const [p, q] = [l.pts[i - 1], l.pts[i]]; return Y(p.v + ((q.v - p.v) * (d - p.d)) / (q.d - p.d));
  };
  // The name of the picked line, in the place where it covers the least of it.
  function tag(day) {
    const x = lines.find((q) => q.key === hot), { a, z } = at(x, day), n = x.name.length, mid = day == null ? LEFT + (R - LEFT) / 2 : X(day);
    const tall = (w) => 36 + 19 * Math.ceil((n * 7.6) / (w - 50)); let best = null;
    for (const w of n > 25 ? [Math.min(306, W - 26), 248, 214] : [Math.max(206, 60 + n * 8)]) for (let px = LEFT; px <= W - 8 - w; px += 4) {
      const h = tall(w); let t = Infinity, b = -Infinity; for (let i = 0; i <= 12; i++) { const q = px - 8 + ((w + 16) * i) / 12; if (q > R + 4) continue; const y = heightAt(x, Math.max(LEFT, q)); t = Math.min(t, y); b = Math.max(b, y); }
      for (const [y, bad] of [[t - 10 - h, Math.max(0, 22 - (t - 10 - h))], [b + 10, Math.max(0, b + 10 + h - HEIGHT)]]) { const cost = bad * 50 + Math.abs(px + w / 2 - mid) + (y < t ? 0 : 12); if (!best || cost < best.cost) best = { cost, px, w, y: Math.max(22, Math.min(HEIGHT - h, y)) }; }
    }
    return `<div class="an-tag" style="left:${best.px}px;top:${f(best.y)}px;width:${best.w}px">${dash(x.color)}<b>${esc(x.name)}</b><span>${day == null ? fromTo(x, a.v, z.v) : `${say(z.d)}: ${withUnit(x, z.v)}`}, ${big(x, a, z)}</span></div>`;
  }
  // day: where the finger is, or null for the latest.
  out.read = (root, day) => {
    const box = root.querySelector(`[data-panel="${id}"]`), live = (k) => box?.querySelector(`[data-live="${CSS.escape(k)}"]`);
    if (!box) return;
    if (live('when')) live('when').textContent = day == null ? '' : ` to ${sayLong(day)}`;
    if (live('main')) {
      const dots = lines.map((x) => { const { drawn } = at(x, day); return `<path class="an-end ${one || x.key === 'w' ? 'lead' : ''} ${dim(x) ? 'dim' : ''}" style="--c:${one ? 'var(--tx)' : x.color}" d="${dot(X(drawn.d), Y(drawn.v))}"/><path class="an-pip ${one || x.key === 'w' ? 'lead' : ''} ${dim(x) ? 'dim' : ''}" d="${dot(X(drawn.d), Y(drawn.v))}"/>`; }).join('');
      live('main').innerHTML = svg(W, HEIGHT, dots) + (day == null ? ends2.map((e) => `<span class="an-e ${dim(e.x) ? 'dim' : ''}" style="left:${W - 53}px;top:${f(e.y - 7)}px">${e.text}</span>`).join('') : '') + (pickable ? tag(day) : '');
    }
    if (live('table')) {
      const tall = over.some((x) => x.name.length > 17);
      live('table').innerHTML = [...lines].sort((p, q) => q.pts.at(-1).v - p.pts.at(-1).v).map((x) => { const { a, z } = at(x, day); return `<button data-act="anPick" data-p="${id}" data-k="${esc(x.key)}" aria-pressed="${x.key === hot}" class="${dim(x) ? 'dim' : ''} ${tall ? 'tall' : ''}">${dash(x.color)}<span>${esc(x.name)}</span><small>${fromTo(x, a.v, z.v)}</small><b>${big(x, a, z)}</b></button>`; }).join('');
    }
    for (const r of rowsOut) {
      const { a, z } = at(r.x, day);
      live(r.x.key).innerHTML = `${svg(W, r.h, `<path class="an-end" d="${dot(X(z.d), r.y(z.v))}"/>`)}<div class="an-ln">${dash(r.x.color)}<b>${esc(r.x.name)}</b><small>${fromTo(r.x, a.v, z.v)}</small></div><strong>${diffText(r.x, a.v, z.v)}</strong>`;
    }
    const cur = box.querySelector('.an-cur'); if (!cur) return;
    cur.hidden = day == null;
    if (day != null) {
      cur.style.left = `${f(X(day))}px`; const b = cur.firstChild; b.textContent = sayLong(day);
      const w = b.offsetWidth; b.style.left = `${f(Math.min(W - 8 - w, Math.max(8, X(day) - w / 2)) - X(day))}px`;
    }
    const input = box.querySelector('[data-read]'); if (day != null) input.value = day; input.setAttribute('aria-valuetext', `${day == null ? say(to) : sayLong(day)}: ${[...lines, ...lanes].map((x) => `${x.name} ${withUnit(x, at(x, day).z.v)}`).join(', ')}`);
  };
  out.dayAt = dayAt;
  out.hero = (day) => at(lines[0], day);
  // Which line was tapped.
  out.near = (x, y) => {
    if (one) return null;
    if (over.length && y < HEIGHT) {
      if (x > R + 6) { const e = ends2.reduce((p, q) => (Math.abs(q.y - y) < Math.abs(p.y - y) ? q : p)); return Math.abs(e.y - y) < 26 ? e.x.key : null; }
      const [k, far] = lines.map((l) => [l.key, Math.abs(heightAt(l, x) - y)]).sort((p, q) => p[1] - q[1])[0]; return far < 30 ? k : null;
    }
    let t = over.length ? HEIGHT : 24; for (const r of rowsOut) { if (y < t + r.h) return r.x.key; t += r.h; }
    return null;
  };
  return out;
}
// The stretches of a line between its breaks.
function parts(pts) {
  const out = [[]]; pts.forEach((p, i) => { if (i && p.cut) out.push([]); out.at(-1).push(p); });
  return out.filter((p) => p.length > 1);
}
export const spark = (pts, from, to, least) => {
  const v = pts.map((p) => p.v), lo = Math.min(...v), hi = Math.max(...v), sp = Math.max(hi - lo, least), mid = (lo + hi) / 2;
  return `<svg class="an-sp" viewBox="0 0 88 26" preserveAspectRatio="none" aria-hidden="true"><path d="${T.straight(pts.map((p) => [2 + ((p.d - from) / (to - from)) * 84, 13 - ((p.v - mid) / sp) * 20]))}"/></svg>`;
};
