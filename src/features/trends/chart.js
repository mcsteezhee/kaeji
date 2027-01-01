// The chart on Trends. It is either one line with its own scale, or several: laid over each other, as the change since the first day or in
// kg, or a row each. draw() gives what stays the same, read(day) what follows the finger. Every layer shares one x for the days, so whatever
// else belongs to dates (such as a period later on) can be drawn under the lines with the same X.
import { esc } from '../../app/state.js';
import * as T from '../../lib/trends.js';
import { fromUnit, toUnit } from '../../lib/units.js';
import { axisText, isMass, moved, reading, readingText, withUnit } from './items.js';
import { say, sayEnd, sayLong } from './range.js';

const LEFT = 18, TOP = 14, BOTTOM = 206, HEIGHT = 216, MOST = 3, LANE = 68; // MOST: lines over each other before their numbers get one line each, so the chart stays in sight
const f = (n) => n.toFixed(1);
const dot = (x, y) => `M${f(x)} ${f(y)}h.01`;
const svg = (w, h, inner) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`;
const dash = (c) => `<i class="an-dash" style="--c:${c}"></i>`;

// The path of a line, and apart from it the dotted part over a break.
function paths(pts, X, Y, level) {
  const P = pts.map((p) => [X(p.d), Y(p.v)]);
  if (level) return { line: T.steps(P), gaps: '' };
  const cut = pts.map((p, i) => i > 0 && !!p.cut);
  return { line: T.smooth(P, cut), gaps: pts.map((p, i) => (i && p.cut === 'break' ? T.straight([P[i - 1], P[i]]) : '')).join('') };
}

// items: what is on. rows: a row each. inKg: weights are drawn as they are, in mass ('kg' or 'lb'), where that is possible. solo: they are all one exercise,
// flip: an item whose numbers are below zero so that less is higher, and are shown without the minus.
// so their place is enough to tell them apart, and each workout is drawn as it was.
export function makeChart({ items, from, to, end, W, hit, rows, inKg, mass, solo, ticks }) {
  const list = items.map((x) => { const day = T.within(x.line, from, to), calm = solo ? day : x.calm(from, to); return { ...x, pts: calm, days: x.body ? day : calm }; });
  const ok = list.filter((x) => x.pts.length > 1), miss = list.filter((x) => x.pts.length < 2);
  const one = list.length === 1 && T.within(list[0].line, from, to).length ? list[0] : null;
  // Weights of one exercise on two machines don't compare, unless they are all there is to see.
  const same = ok.filter((x) => !x.kind), twice = same.some((x) => x.id && same.some((y) => y !== x && y.id === x.id)), canMass = same.length > 1 && same.every(isMass) && (solo || !twice), inMass = canMass && !!inKg;
  const away = one || inMass ? [] : T.dwarfing(same.map((x) => Math.abs(x.pts.at(-1).v / x.pts[0].v - 1) * 100)).map((i) => same[i]).filter((x) => !x.body), share = same.filter((x) => !away.includes(x));
  const slim = share.length > MOST, inRows = !!rows, over = one ? [] : share.length > 1 && !inRows ? share : [], lanes = one ? [] : ok.filter((x) => !over.includes(x));
  const R = one ? W - 58 : W - 64, X = (d) => LEFT + ((d - from) / (to - from)) * (R - LEFT), dayAt = (x) => Math.round(Math.min(to, Math.max(from, from + ((x - LEFT) / (R - LEFT)) * (to - from))));
  const hot = over.some((x) => x.key === hit) ? hit : null, dim = (x) => hot && x.key !== hot;
  const canToggle = !one && share.length > 1;
  const out = { one, over, lanes, miss, away, broke: false, switched: false, inRows, inMass: inMass && over.length > 0, canToggle, canMass: canToggle && canMass && !inRows && !solo };

  let Y = null, ends = [], main = ''; // the big chart: one line, or those over each other
  const scaled = (x) => (inMass ? x.pts.map((p) => ({ ...p, v: toUnit(mass, fromUnit(x.unit, p.v)) })) : T.asChange(x.pts));
  const alone = one && T.within(one.line, from, to), lines = one ? [{ ...one, pts: alone, days: alone }] : over.map((x) => ({ ...x, pts: scaled(x) }));
  if (lines.length) {
    const raw = one?.key === 'w' ? T.within(one.all, from, to) : [], swing = raw.length ? T.usualSwing(raw, lines[0].pts) : null, change = !one && !inMass;
    const all = [...lines.flatMap((x) => x.pts.map((p) => p.v)), ...raw.map((p) => p.v), ...(swing ? lines[0].pts.flatMap((p) => [p.v - swing, p.v + swing]) : []), ...(change ? [0] : [])];
    let lo = Math.min(...all), hi = Math.max(...all); const least = one ? one.least : 4;
    if (hi - lo < least) { const m = (lo + hi) / 2; lo = m - least / 2; hi = m + least / 2; }
    const pad = Math.max((hi - lo) * 0.08, 0.15); lo -= pad; hi += pad;
    Y = (v) => TOP + ((hi - v) / (hi - lo)) * (BOTTOM - TOP);
    const t = T.ticks(lo, hi, one || inMass ? 3.5 : 2.4, !!one?.kind), level = one?.kind === 'level', topmost = t.at.at(-1);
    const grid = `<path class="an-grid" d="${t.at.map((v) => `M${LEFT} ${f(Y(v))}H${f(R)}`).join('')}"/>${change ? `<path class="an-zero" d="M${LEFT} ${f(Y(0))}H${f(R)}"/>` : ''}`;
    const band = swing == null ? '' : parts(lines[0].pts).map((p) => `<path class="an-band" d="${T.smooth(p.map((q) => [X(q.d), Y(q.v + swing)]))}${T.smooth(p.map((q) => [X(q.d), Y(q.v - swing)]).reverse()).replace('M', 'L')}Z"/>`).join('');
    const body = [...lines].sort((a, b) => (a.key === hot) - (b.key === hot)).map((x) => {
      const p = paths(x.pts, X, Y, level), sole = x.pts.length < 2;
      return `<g style="--c:${x.color}" class="${dim(x) ? 'dim' : ''} ${x.key === hot ? 'hot' : ''}">${sole ? '' : `<path class="an-gap" d="${p.gaps}"/><path class="an-line" d="${p.line}"/>`}${level || solo ? `<path class="an-dots" d="${x.pts.map((q) => dot(X(q.d), Y(q.v))).join('')}"/>` : ''}</g>`;
    }).join('');
    // Where body fat went from the tape to a scale, or back: the two can be a few points apart.
    const way = [...new Map(lines.flatMap((x) => x.pts.filter((p, i) => i && p.cut === 'way').map((p) => [p.d, p.s]))).entries()];
    out.switched = way.length > 0;
    const ways = way.map(([d]) => `<path class="an-way" d="M${f(X(d))} ${TOP}V${BOTTOM}"/>`).join('');
    const reps = level && lines[0].pts.every((p, i) => !i || X(p.d) - X(lines[0].pts[i - 1].d) >= 17) ? lines[0].pts.map((p) => `<span class="an-reps" style="left:${f(X(p.d))}px;top:${f(Y(p.v) - 20)}px">${p.reps}</span>`).join('') : '';
    const unit = (v) => (one ? (one.unit === '%' ? '%' : '') : change ? '%' : v === topmost ? ` ${mass}` : '');
    const axis = t.at.filter((v) => (one?.flip ? v <= 0 : !change || v)).map((v) => `<span class="an-y" style="${one ? 'right:18px' : `left:${LEFT}px`};top:${f(Y(v) - (one ? 7 : 16))}px">${axisText(one?.flip ? Math.abs(v) : v, t.dp, change)}${unit(v)}</span>`).join('');
    main = `<div class="an-big" style="height:${HEIGHT}px">${svg(W, HEIGHT, grid + band + (raw.length ? `<path class="an-raw" d="${raw.map((q) => dot(X(q.d), Y(q.v))).join('')}"/>` : '') + ways + body)}${axis}${reps}${way.map(([d, s]) => `<span class="an-wl" style="${X(d) > W / 2 ? `right:${f(W - X(d) + 5)}px` : `left:${f(X(d) + 5)}px`};top:${BOTTOM - 16}px">${s === 'device' ? 'Scale or scan' : 'Tape'}</span>`).join('')}<div data-live="main"></div></div>`;
    // Labels at the end of each line, moved apart where they would touch.
    ends = one ? [] : lines.map((x) => ({ x, y: Y(x.pts.at(-1).v), text: inMass ? f(x.pts.at(-1).v) : moved(x, x.days[0].v, x.days.at(-1).v) })).sort((a, b) => a.y - b.y);
    const room = Math.min(15, (BOTTOM - TOP) / (ends.length - 1)); ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + room); });
    for (let i = ends.length - 1; i >= 0; i--) ends[i].y = Math.min(ends[i].y, i === ends.length - 1 ? BOTTOM : ends[i + 1].y - room);
  }
  out.broke = [...lines, ...lanes].some((x) => x.kind !== 'level' && x.pts.some((p, i) => i && p.cut === 'break'));

  // The name of a line with its numbers. They change under the finger, so each has a place of its own and nothing moves.
  const name = (x) => (solo && x.place ? x.place : x.title || x.name), under = (x) => (solo ? '' : x.place);
  const head = (x) => `${dash(x.color)}<span class="an-n"><b>${esc(name(x))}</b>${under(x) ? `<small class="an-pl">${esc(under(x))}</small>` : ''}<small data-live="a ${esc(x.key)}"></small><small data-live="b ${esc(x.key)}"></small></span><span class="an-v" data-live="v ${esc(x.key)}"></span>${slim ? `<b class="an-m" data-live="m ${esc(x.key)}"></b>` : ''}`;
  const rowsOut = lanes.map((x) => {
    const { pts } = x, v = pts.map((p) => p.v), mid = (Math.max(...v) + Math.min(...v)) / 2, sp = Math.max(Math.max(...v) - Math.min(...v), x.least), y = (n) => LANE / 2 - ((n - mid) / sp) * (LANE - 20), p = paths(pts, X, y, x.kind === 'level');
    return { x, y, pts, html: `<div class="an-lane" style="--c:${x.color}"><div class="an-r">${head(x)}</div><div class="an-lg" style="height:${LANE}px">${svg(W, LANE, `<path class="an-gap" d="${p.gaps}"/><path class="an-line" d="${p.line}"/>`)}<div data-live="l ${esc(x.key)}"></div></div></div>` };
  });
  const xs = ticks.map(([d, text]) => [Math.max(X(d), text.startsWith('Week') ? 38 : 0), text]).filter(([x]) => x > 30).map(([x, text]) => `<span style="left:${f(x)}px">${text}</span>`).join(''), dates = `<div class="an-x">${xs}</div>`;
  const gap = miss.map((x) => { const n = T.within(x.all, from, to), word = x.body ? 'reading' : 'workout'; return `<div class="an-miss">${dash(x.color)}<span><b>${esc(x.name)}</b>${n.length ? `One ${word} in these dates, ${readingText(x, n[0])}. Two make a line.` : `No ${word}s in these dates.`}</span></div>`; }).join('');
  const plot = one || ok.length ? `<div class="an-plot">${main}${main && lanes.length ? dates : ''}${rowsOut.map((r) => r.html).join('')}${main && lanes.length ? '' : dates}<div class="an-cur" hidden></div>
      <input type="range" min="${from}" max="${to}" value="${to}" aria-label="Read a day on the chart" data-read></div>` : '';
  const link = (act, text) => `<button class="an-link" data-act="${act}">${text}</button>`;
  out.html = `<section class="an-panel">${one ? '' : `<div class="an-ph"><h2 data-live="when"></h2><span>${canToggle ? link('anRows', inRows ? 'Overlay' : 'As rows') : ''}${out.canMass ? link('anKg', inMass ? 'In %' : `In ${mass}`) : ''}</span></div>`}
    ${over.length ? `<div class="an-tb ${slim ? 'slim' : ''}">${over.map((x) => `<button class="an-r ${dim(x) ? 'dim' : ''}" data-act="anPick" data-k="${esc(x.key)}" aria-pressed="${x.key === hot}">${head(x)}</button>`).join('')}</div>` : ''}${plot}${one ? '' : gap}</section>`;

  const at = (x, day) => ({ a: x.days[0], z: day == null ? x.days.at(-1) : T.nearest(x.days, day) });
  // How high a line is at a day.
  const heightAt = (l, d) => {
    const i = l.pts.findIndex((p) => p.d >= d); if (i < 1) return Y(l.pts.at(i).v);
    const [p, q] = [l.pts[i - 1], l.pts[i]]; return Y(p.v + ((q.v - p.v) * (d - p.d)) / (q.d - p.d));
  };
  const spoken = (x, day) => { const { z } = at(x, day); return `${x.name} ${readingText(x, z)}`; };
  // day: where the finger is, or null for the latest.
  out.read = (box, day) => {
    const live = (k) => box.querySelector(`[data-live="${CSS.escape(k)}"]`), put = (k, html) => { const e = live(k); if (e) e.innerHTML = html; };
    put('when', day == null ? 'Latest' : sayLong(day));
    if (live('main')) {
      const dots = lines.map((x) => { const { z } = at(x, day), lead = one || x.key === 'w' ? 'lead' : '', c = `${lead} ${dim(x) ? 'dim' : ''}`, d = dot(X(z.d), one ? Y(z.v) : heightAt(x, z.d)); return `<path class="an-end ${c}" style="--c:${x.color}" d="${d}"/><path class="an-pip ${c}" d="${d}"/>`; }).join('');
      live('main').innerHTML = svg(W, HEIGHT, dots) + ends.map((e) => `<span class="an-e ${dim(e.x) || day != null ? 'dim' : ''}" style="left:${W - 53}px;top:${f(e.y - 7)}px">${e.text}</span>`).join('');
    }
    for (const x of [...over, ...lanes]) {
      const { a, z } = at(x, day), r = reading(x, z), now = `${sayLong(z.d)}${z.where ? `, ${esc(z.where)}` : ''}`, all = `<b>${moved(x, a.v, x.days.at(-1).v)}</b> overall`;
      put(`a ${x.key}`, day == null ? now : `${now}: <b>${moved(x, a.v, z.v)}</b> by then`);
      put(`b ${x.key}`, day == null ? `${all}, since ${say(a.d)}` : `${all}, to ${sayEnd(end)}`);
      put(`v ${x.key}`, `<b>${r.big}</b> ${r.unit}${r.was ? `<small>${r.was}</small>` : ''}`);
      put(`m ${x.key}`, moved(x, a.v, z.v));
    }
    for (const r of rowsOut) { const z = day == null ? r.pts.at(-1) : T.nearest(r.pts, at(r.x, day).z.d); put(`l ${r.x.key}`, svg(W, LANE, `<path class="an-end" d="${dot(X(z.d), r.y(z.v))}"/>`)); }
    const cur = box.querySelector('.an-cur'); if (!cur) return;
    cur.hidden = day == null; if (day != null) cur.style.left = `${f(X(day))}px`;
    const input = box.querySelector('[data-read]'); if (day != null) input.value = day; input.setAttribute('aria-valuetext', `${day == null ? say(to) : sayLong(day)}: ${[...lines, ...lanes].map((x) => (one ? `${x.name} ${withUnit(x, at(lines[0], day).z.v)}` : spoken(x, day))).join(', ')}`);
  };
  out.dayAt = dayAt;
  out.hero = (day) => at(lines[0], day);
  // Which line was tapped.
  out.near = (x, y) => {
    if (!over.length || y > HEIGHT) return null;
    if (x > R + 6) { const e = ends.reduce((p, q) => (Math.abs(q.y - y) < Math.abs(p.y - y) ? q : p)); return Math.abs(e.y - y) < 26 ? e.x.key : null; }
    const [k, far] = lines.map((l) => [l.key, Math.abs(heightAt(l, from + ((x - LEFT) / (R - LEFT)) * (to - from)) - y)]).sort((p, q) => p[1] - q[1])[0]; return far < 30 ? k : null;
  };
  return out;
}
// The stretches of a line between its breaks.
function parts(pts) {
  const out = [[]]; pts.forEach((p, i) => { if (i && p.cut) out.push([]); out.at(-1).push(p); });
  return out.filter((p) => p.length > 1);
}
// end: with a dot on the last one. It then keeps its shape, or the dot would be an oval.
export const spark = (pts, from, to, least, end) => {
  const x = (p) => 2 + ((p.d - from) / (to - from || 1)) * (end ? 82 : 84), y = (p) => 13 - ((p.v - mid) / sp) * 20;
  const v = pts.map((p) => p.v), lo = Math.min(...v), hi = Math.max(...v), sp = Math.max(hi - lo, least), mid = (lo + hi) / 2;
  return `<svg class="an-sp" viewBox="0 0 88 26" ${end ? '' : 'preserveAspectRatio="none"'} aria-hidden="true"><path d="${T.straight(pts.map((p) => [x(p), y(p)]))}"/>${end ? `<circle cx="${x(pts.at(-1)).toFixed(1)}" cy="${y(pts.at(-1)).toFixed(1)}" r="3"/>` : ''}</svg>`;
};
