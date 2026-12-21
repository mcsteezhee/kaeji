// History: every week with its days.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { M, wo } from '../../app/metrics.js';
import { D, P, esc, ui } from '../../app/state.js';
import { mU, n1, nd, rawW, toLen, toMass } from '../../app/units.js';
import { viewSwitch } from './trends.js';

/* ---------- history ---------- */
export function historyHTML() {
  const weeks = D.weeks.slice().reverse();
  const top = viewSwitch() + `<div class="row-btns"><button class="btn primary" data-act="log">${I.plus} Add a day</button><button class="btn" data-act="week">${I.calendar} Add a full week</button></div>`;
  if (!weeks.length) return top + `<section class="card empty"><p class="muted">Nothing logged yet. Use <b>Add a full week</b> to back-fill past weeks quickly.</p></section>`;
  return top + weeks.map((w, i) => {
    const open = ui.histOpen.has(w.start) || (i === 0 && !ui.histOpen.has('_closed' + w.start));
    const days = w.days.slice().reverse().map((d) => `<button class="hday" data-act="log" data-date="${d.date}">
        <span class="hd-d">${C.fmtDate(d.date, { wd: true })}</span>
        <span class="hd-w">${d.w != null ? `${rawW(d.w)} <small>${mU()}</small>` : '<span class="muted">—</span>'}</span>
        <span class="hd-m">${d.src === 'device' && !wo() ? `${I.bolt} ${nd(d.bf)}%${d.waist != null ? ` · ${n1(toLen(d.waist))}` : ''}` : d.meas && !wo() ? `${I.tape} ${n1(toLen(d.neck))} / ${n1(toLen(d.waist))}${d.hip != null && P().sex === 'female' ? ' / ' + n1(toLen(d.hip)) : ''}` : ''}${d.note ? `<span class="hd-note">${esc(d.note)}</span>` : ''}</span>
        ${I.chev}</button>`).join('');
    return `<section class="card hweek ${open ? 'open' : ''}">
      <button class="hweek-h" data-act="hist" data-s="${w.start}">
        <span class="hw-t"><b>${C.fmtRange(w.start, w.end)}</b><span class="muted sm">${C.toDate(w.end).getUTCFullYear()} · ${w.n} weigh-in${w.n === 1 ? '' : 's'}${w.nMeas && !wo() ? ' · measured' : ''}</span></span>
        <span class="hw-s">
          <span><small>Avg</small>${w.w != null ? nd(toMass(w.w)) : '—'}</span>
          ${wo() ? '' : `<span style="--c:${M.bf.color}"><small>BF</small>${w.bf != null ? nd(w.bf) + '%' : '—'}</span>
          <span><small>Fat</small>${w.fm != null ? nd(toMass(w.fm)) : '—'}</span>
          <span><small>Lean</small>${w.lbm != null ? nd(toMass(w.lbm)) : '—'}</span>`}
        </span></button>
      <div class="hdays">${days}<button class="link pad" data-act="week" data-date="${w.start}">${I.edit} Edit this week</button></div></section>`;
  }).join('');
}
