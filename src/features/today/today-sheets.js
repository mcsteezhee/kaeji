// Sheets opened from Today: body-fat categories and goals.
import * as C from '../../lib/calc.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { P, measured } from '../../app/state.js';
import { imp, mU, nd, rawW } from '../../app/units.js';

export function openScale() {
  const p = P(), cur = measured().at(-1);
  const sex = p.sex === 'female' ? 'female' : 'male';
  const cats = C.CATEGORIES[sex], max = sex === 'female' ? 45 : 40, min = cats[0][1];
  const bf = cur?.bf;
  const idx = bf == null ? -1 : cats.findIndex(([n]) => n === C.categoryOf(p.sex, bf));
  const pos = bf == null ? null : Math.max(0, Math.min(1, (bf - min) / (max - min))) * 100;
  const rows = cats.map(([n, lo], i) => {
    const hi = cats[i + 1]?.[1];
    return `<div class="sc-row ${i === idx ? 'on' : ''}"><span>${n}${i === cats.length - 1 ? '<small> (ACE: “Obese”)</small>' : ''}</span><b>${hi ? `${lo}–${hi - 1}%` : `${lo}%+`}</b>${i === idx ? '<em>You</em>' : '<em></em>'}</div>`;
  }).join('');
  let near = '';
  if (idx >= 0) {
    const lo = cats[idx][1], up = cats[idx + 1]?.[1];
    const parts = [];
    if (idx > 0) parts.push(`<b>${nd(bf - lo)}</b> pts to <b>${cats[idx - 1][0]}</b> (under ${lo}%)`);
    if (up) parts.push(`<b>${nd(up - bf)}</b> pts above you is <b>${cats[idx + 1][0]}</b> (${up}%)`);
    near = `<p class="sc-near">You’re at <b>${nd(bf)}%</b>, in <b>${cats[idx][0]}</b>. ${parts.join(' · ')}.</p>`;
  }
  openSheet(`${sheetHead('Body-fat categories', `American Council on Exercise (ACE) · ${sex === 'female' ? 'women' : 'men'}`)}
    ${near}
    ${pos != null ? `<div class="sc-gauge">${cats.map(([n, lo], i) => `<div class="gseg ${i === idx ? 'on' : ''}" style="flex:${(cats[i + 1]?.[1] ?? max) - lo}"></div>`).join('')}<i class="gmark" style="left:${pos}%"></i></div>` : ''}
    <div class="sc-table">${rows}</div>
    <div class="guide"><p class="muted sm">These are general ranges, the same at every age. ${cur?.src === 'device' ? 'Scales and scans differ by device, and home scales can be several points off' : 'The tape method is typically within about ±3–4 points for one person'}, so near a boundary you could be in either band. Your trend over weeks matters more than the label.</p></div>`);
}

export function openGoal() {
  openSheet(`<form data-form="goal">${sheetHead('Body-fat goal')}
    <label class="field"><span class="lab">Target body fat</span><div class="inp xl"><input name="g" inputmode="decimal" value="${P().goalBF ?? ''}" placeholder="${P().sex === 'female' ? '22' : '15'}" autofocus><span class="suf">%</span></div>
    <span class="hint">Your goal weight is worked out from your current lean mass.</span></label>
    <div class="row-btns">${P().goalBF ? '<button type="button" class="btn ghost" data-act="clearGoal">Remove goal</button>' : ''}<button class="btn primary big grow" type="submit">Save goal</button></div></form>`);
}

export function openGoalW() {
  const g = P().goalW;
  openSheet(`<form data-form="goalW">${sheetHead('Goal weight')}
    <label class="field"><span class="lab">Target weight</span><div class="inp xl"><input name="g" inputmode="decimal" value="${g ? rawW(g) : ''}" placeholder="${imp() ? '170' : '75'}" autofocus><span class="suf">${mU()}</span></div>
    <span class="hint">Progress and the estimated date use your weekly average weight.</span></label>
    <div class="row-btns">${g ? '<button type="button" class="btn ghost" data-act="clearGoalW">Remove goal</button>' : ''}<button class="btn primary big grow" type="submit">Save goal</button></div></form>`);
}
