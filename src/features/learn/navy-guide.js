// The US Navy method page and its figure.
import { I } from '../../components/icons.js';
import * as C from '../../lib/calc.js';
import { dev, wo } from '../../app/metrics.js';
import { openSheet } from '../../app/sheets.js';
import { P, ui } from '../../app/state.js';

/* ---------- guide ---------- */
// Body figure for the method page: neck, waist and (dashed) hip bands cut out of a solid silhouette.
export function navyFigure(withLabels = true) {
  const fem = (ui.sex || P().sex) === 'female';
  // Athletic figure, double-biceps flex, about 8 heads tall: V-taper torso, arms up.
  const arm = (m) => { const X = (x) => (m ? 140 - x : x); return `
    <path d="M${X(32)} 70 L${X(3)} 78 L${X(7)} 40" class="nf-l"/>
    <ellipse cx="${X(16)}" cy="68" rx="12.5" ry="9.5" transform="rotate(${m ? 18 : -18} ${X(16)} 68)" class="nf-b"/>
    <circle cx="${X(8)}" cy="36" r="8" class="nf-b"/>`; };
  return `<svg class="nf" viewBox="-12 0 ${withLabels ? 252 : 164} 262" aria-hidden="true">
    <circle cx="70" cy="27" r="16" class="nf-b"/>
    <path d="M62 40h16l3 16H59z" class="nf-b"/>
    <path d="M30 63C40 56 55 54 70 54S100 56 110 63C116 68 116 76 113 83L106 102C103 112 100 122 99 132L98 140H42L41 132C40 122 37 112 34 102L27 83C24 76 24 68 30 63Z" class="nf-b"/>
    <circle cx="32" cy="70" r="11" class="nf-b"/><circle cx="108" cy="70" r="11" class="nf-b"/>
    ${arm(false)}${arm(true)}
    <path d="M42 138H98L103 158L99 178H41L37 158Z" class="nf-b"/>
    <path d="M41 176H68L67 212L64 256H50L45 212ZM72 176H99L95 212L90 256H76L73 212Z" class="nf-b"/>
    <line x1="57" x2="83" y1="49" y2="49" class="nf-cut"/>
    <line x1="38" x2="102" y1="128" y2="128" class="nf-cut"/>
    <line x1="34" x2="106" y1="158" y2="158" class="nf-cut nf-dash ${fem ? 'on' : ''}"/>
    ${withLabels ? `<text x="166" y="55" class="nf-t">Neck</text><text x="166" y="134" class="nf-t">Waist</text><text x="166" y="164" class="nf-t ${fem ? '' : 'nf-dim'}">Hip</text><text x="166" y="180" class="nf-s ${fem ? '' : 'nf-dim'}">women</text>` : ''}
  </svg>`;
}

export function openGuide() {
  const p = P();
  const cost = [
    ['DEXA scan', 'Clinic visit, paid for each scan', '$$$'],
    ['Bod Pod or underwater weighing', 'Lab visit, paid for each test', '$$$'],
    ['Smart scale', 'Buy a device; readings move with how hydrated you are', '$$'],
    ['Skinfold calipers', 'Cheap tool, but needs a practised hand', '$'],
  ];
  const steps = [
    ['Height', 'Once, standing straight without shoes. Kaeji remembers it.'],
    ['Neck', 'Just below the voice box (Adam’s apple), tape sloping slightly down towards the front.'],
    ['Waist', 'Men: level with the navel. Women: at the narrowest point, usually just above the navel. Relaxed, at the end of a normal breath out. Don’t suck in.'],
    ['Hip', 'Around the widest part of the buttocks, feet together.', 'Women'],
  ];
  const cta = !p.sex || !p.height ? `<button class="btn primary big" data-act="closeSheet">Got it</button>` : wo()
    ? `<button class="btn primary big" data-act="enableBF">${I.tape} Turn on body-fat tracking</button>`
    : dev() ? `<button class="btn primary big" data-act="guideTape">${I.tape} Measure with a tape instead</button>` // "Log measurements" would ask for the scale's number
    : `<button class="btn primary big" data-act="guideLog">${I.tape} Log measurements</button>`;
  openSheet(`<div class="learn">
    <div class="ln-hero">
      <button class="icon-btn ln-x" data-act="closeSheet" aria-label="Close">${I.x}</button>
      <div class="ln-hero-g">
        <div>
          <span class="eyebrow">Free body-fat estimate</span>
          <h2>The US Navy method</h2>
          <p>Measure neck and waist (plus hip for women) with a tape.</p>
          <p>Kaeji works out body fat %, fat mass and lean mass.</p>
          <p>Free and done at home, with no special device.</p>
        </div>
        ${navyFigure()}
      </div>
      <p class="ln-note">It’s an estimate, so track the trend rather than one reading.</p>
    </div>

    <section class="ln-sec">
      <span class="eyebrow">01 · Why a tape</span>
      <h3>The cheapest way to estimate body fat</h3>
      <p>Most methods need a clinic, a lab or a gadget. This one needs a tape measure, which costs a few dollars if you don’t already own one. Kaeji does the maths.</p>
      <div class="ln-cmp">
        ${cost.map(([n, d, c]) => `<div class="ln-row"><span><b>${n}</b><small>${d}</small></span><em>${c}</em></div>`).join('')}
        <div class="ln-row ln-win"><span><b>US Navy tape method</b><small>A tape measure and kaeji</small></span><em>Free</em></div>
      </div>
      <p class="muted sm">Lab scans are more precise for a single reading. The tape wins on cost and convenience, and measured the same way each week it shows clearly whether you’re losing fat.</p>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">02 · What to measure</span>
      <h3>A few numbers, two minutes</h3>
      <ol class="ln-steps">${steps.map(([n, d, tag]) => `<li><b>${n}${tag ? ` <em class="ln-tag">${tag}</em>` : ''}</b><span>${d}</span></li>`).join('')}</ol>
      <p class="muted sm">The formula for women uses waist + hip − neck, so the hip is only needed for women.</p>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">03 · Get consistent readings</span>
      <h3>Same tape, same time, same spot</h3>
      <ul class="ln-tips">
        <li>Measure in the morning, after the bathroom and before eating, on the same day each week${p.measureFreq === 'weekly' ? ` (you picked ${C.DOW[p.measureDay]} in Settings)` : ''}.</li>
        <li>Tape snug on bare skin, level, without pressing in.</li>
        <li>Measure 2–3 times and use the average.</li>
        <li>Weigh in every morning too: Kaeji uses your weekly average weight for fat and lean mass.</li>
      </ul>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">04 · How accurate it is</span>
      <h3>Good for trends, rough for a single number</h3>
      <p>For one person, tape methods are typically within about <b>±3–4 percentage points</b> of lab methods. The error tends to stay the same week to week, so the <b>direction</b> of your line is more reliable than any one reading.</p>
      <p class="muted sm">It can read less accurately for very muscular or very lean people, and for people who carry fat in an unusual pattern.</p>
    </section>

    <section class="ln-sec">
      <span class="eyebrow">05 · The maths</span>
      <h3>Where it comes from</h3>
      <p>Developed by Hodgdon and Beckett at the US Naval Health Research Center in the 1980s, and used by the US military for body-composition standards. Kaeji uses the metric form${p.formula === 'imperial' ? ' by default (you’ve chosen the imperial form in Settings)' : ''}, with measurements in cm${p.units === 'imperial' ? ' (kaeji converts your inches for you)' : ''}:</p>
      <p class="ln-f">Men</p><code>BF% = 495 / (1.0324 − 0.19077·log₁₀(waist − neck) + 0.15456·log₁₀(height)) − 450</code>
      <p class="ln-f">Women</p><code>BF% = 495 / (1.29579 − 0.35004·log₁₀(waist + hip − neck) + 0.22100·log₁₀(height)) − 450</code>
      <p>Fat mass = weight × BF% · Lean mass = weight − fat mass.</p>
      <p class="muted sm">FFMI = lean mass ÷ height² (m). The “normalised” figure adjusts it to a 1.8 m height so people of different heights can compare.</p>
    </section>
    <div class="ln-cta">${cta}</div>
  </div>`, 'full');
}

// Small teaser card that opens the method page.
export const methodCard = () => `<button class="ln-card" data-act="guide">
  <span class="ln-card-f">${navyFigure(false)}</span>
  <span class="ln-card-t"><b>The US Navy method</b><small>Why a tape is the cheapest way, and how to measure</small></span>${I.chev}</button>`;
