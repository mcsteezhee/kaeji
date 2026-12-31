// A number in the digits of a bathroom scale: seven parts each, the ones that are off still faintly there. Drawn, so it needs no font.
const ON = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const T = 4.4, W = 20, H = 36, h = H / 2, g = 0.55; // thickness, width, height, middle, gap between parts
const LEAN = 5, TALL = 46; // room for the lean at the top, and how high it is on screen
const n = (x) => +x.toFixed(2);
const hz = (y) => [[T / 2 + g, y], [T + g, y - T / 2], [W - T - g, y - T / 2], [W - T / 2 - g, y], [W - T - g, y + T / 2], [T + g, y + T / 2]];
const vt = (x, a, b) => [[x, a + g], [x + T / 2, a + T / 2 + g], [x + T / 2, b - T / 2 - g], [x, b - g], [x - T / 2, b - T / 2 - g], [x - T / 2, a + T / 2 + g]];
const PART = { a: hz(T / 2), b: vt(W - T / 2, T / 2, h), c: vt(W - T / 2, h, H - T / 2), d: hz(H - T / 2), e: vt(T / 2, h, H - T / 2), f: vt(T / 2, T / 2, h), g: hz(h) };

// text: a number as it is shown, without its unit. The comma in thousands is left out. least: with fewer digits than this, unlit ones
// come first, so the unit keeps its place while the number moves. data-n is the number that is drawn, for the tests.
export function digits(text, least = 0) {
  const chars = [...text.replace(/[^\d.]/g, '')], count = (l) => l.filter((c) => c !== '.').length;
  while (count(chars) < least) chars.unshift(' ');
  let x = 0, out = '';
  for (const c of chars) {
    if (c === '.') { out += `<rect x="${n(x - 1.6)}" y="${n(H - 4.6)}" width="4.6" height="4.6" rx=".8"/>`; x += 5.4; continue; }
    for (const [k, points] of Object.entries(PART)) out += `<polygon data-p="${k}" ${ON[c]?.includes(k) ? '' : 'opacity=".1" '}points="${points.map(([a, b]) => `${n(x + a)},${n(b)}`).join(' ')}"/>`;
    x += W + T;
  }
  const wide = n(x - T + LEAN);
  return `<svg class="h-dg" data-n="${chars.join('').trim()}" width="${n(wide * TALL / H)}" height="${TALL}" viewBox="0 0 ${wide} ${H}" preserveAspectRatio="xMinYMax" fill="currentColor" aria-hidden="true"><g transform="translate(${LEAN}) skewX(-7)">${out}</g></svg>`;
}
