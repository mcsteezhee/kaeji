// For body fat typed in from a scale or scan: how to get readings you can compare week to week.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { openSheet, sheetHead } from '../../app/sheets.js';
import { P } from '../../app/state.js';

export function openBfTips() {
  const p = P();
  openSheet(`${sheetHead('Steady body-fat readings', 'For an InBody, DEXA, smart scale or calipers')}
    <div class="learn">
    <section class="ln-sec">
      <span class="eyebrow">01 · Same conditions</span>
      <h3>Measure the same way each time</h3>
      <ul class="ln-tips">
        <li>Same time of day: the morning, after the bathroom and before eating or drinking${p.measureFreq === 'weekly' ? `, on the same day each week (you picked ${C.DOW[p.measureDay]})` : ''}.</li>
        <li>Same hydration. A hard workout, alcohol, a salty meal or a lot of water the day before can move a scale or InBody reading by a few points.</li>
        <li>Same device. Different machines can disagree by 3–5 points for the same person, so stick with one.</li>
      </ul>
    </section>
    <section class="ln-sec">
      <span class="eyebrow">02 · Read the trend</span>
      <h3>One reading is a guess; the line is the answer</h3>
      <p>Smart scales and InBody machines bounce around from day to day. Kaeji averages each week’s readings, so log as often as you measure and watch the weekly line.</p>
      <p>A DEXA scan is more precise but usually only every 2–3 months. Log it on the day you get it, and the chart joins your scans with a line.</p>
    </section>
    <section class="ln-sec">
      <span class="eyebrow">03 · The maths</span>
      <h3>From body fat to fat and lean mass</h3>
      <p>Fat mass = weight × body fat %. Lean mass = weight − fat mass. Kaeji uses your weekly average weight, so a heavy day doesn’t skew it.</p>
    </section>
    </div>`);
}

// Small card on Today that opens the tips.
export const bfTipsCard = () => `<button class="ln-card" data-act="bfTips">
  <span class="ln-card-f">${I.bolt}</span>
  <span class="ln-card-t"><span class="eyebrow">Body fat from your scale or scan</span><b>Steady readings</b><small>Same time, same hydration, same device</small></span>${I.chev}</button>`;
