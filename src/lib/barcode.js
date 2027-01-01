// Reads the barcode on a packet (EAN-13, UPC-A and EAN-8) from lines of brightness. Pure logic, no DOM.
// A digit is seven units wide and made of two bars and two spaces. Their widths are compared with the digit's own width, so the
// distance to the packet doesn't matter. The last digit checks the others, and the camera (scan.js) wants the same answer twice.
const WIDTHS = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map((s) => [...s].map(Number));
const FLIPPED = WIDTHS.map((w) => [...w].reverse());
// The first digit of an EAN-13 isn't drawn: it is in which of the next six are flipped.
const FIRST = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];

export const checkDigit = (digits) => (10 - ([...digits].reverse().reduce((a, c, i) => a + c * (i % 2 ? 1 : 3), 0) % 10)) % 10;
export const isBarcode = (code) => /^(\d{8}|\d{12,13})$/.test(code) && checkDigit(code.slice(0, -1)) === +code.at(-1);
// As the database keeps them: 13 digits, with zeros in front.
export const fullCode = (code) => code.padStart(13, '0');

// The places where a line goes from light to dark or back, between pixels, so narrow bars keep their width. Light differs along a
// packet, so each place is compared with what is around it. near: how far around, in pixels; close by is better for a blurred line.
function edges(line, near) {
  const n = line.length, sum = new Float64Array(n + 1), reach = near || Math.max(8, Math.round(n / 24)), own = near ? 1 : 0.75;
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + line[i];
  let lo = 255, hi = 0; for (const v of line) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo < 24) return null;
  const level = (i) => { const a = Math.max(0, i - reach), b = Math.min(n, i + reach + 1); return ((sum[b] - sum[a]) / (b - a)) * own + ((hi + lo) / 2) * (1 - own); };
  const at = []; let was = line[0] - level(0), dark = was < 0;
  const starts = dark;
  for (let i = 1; i < n; i++) {
    const now = line[i] - level(i);
    if (now < 0 !== dark) { at.push(i - 1 + was / (was - now)); dark = !dark; }
    was = now;
  }
  return { at, starts };
}

// The digit whose widths are nearest, and how far off it is. Blur makes bars thinner and spaces wider, or the other way round, but a
// bar and the space beside it keep their width together, so those pairs count most.
function digit(runs, i, flips) {
  const total = runs[i] + runs[i + 1] + runs[i + 2] + runs[i + 3]; let best = null;
  for (const [flip, table] of flips ? [[0, WIDTHS], [1, FLIPPED]] : [[0, WIDTHS]]) {
    for (let d = 0; d < 10; d++) {
      const w = table[d], miss = (k) => (runs[i + k] / total) * 7 - w[k]; let off = 0;
      for (let k = 0; k < 4; k++) { off += Math.abs(miss(k)) * 0.3; if (k < 3) { const x = Math.abs(miss(k) + miss(k + 1)); off += x; if (x > 0.7) off += 9; } }
      if (!best || off < best.off) best = { d, flip, off };
    }
  }
  return best;
}
const even = (runs, i, n, unit) => { for (let k = 0; k < n; k++) if (Math.abs(runs[i + k] / unit - 1) > 0.75) return false; return true; };

// half: how many digits are on each side of the middle.
function read(runs, i, half) {
  const count = 3 + half * 4 + 5 + half * 4 + 3; if (i + count > runs.length) return null;
  let width = 0; for (let k = 0; k < count; k++) width += runs[i + k];
  const unit = width / (half * 14 + 11), middle = i + 3 + half * 4, right = middle + 5;
  if (!even(runs, i, 3, unit) || !even(runs, middle, 5, unit) || !even(runs, right + half * 4, 3, unit)) return null;
  if (i > 0 && runs[i - 1] < unit * 3) return null; // there is white before the first bar
  let code = '', flips = '', off = 0;
  for (let k = 0; k < half * 2; k++) {
    const at = k < half ? i + 3 + k * 4 : right + (k - half) * 4, wide = (runs[at] + runs[at + 1] + runs[at + 2] + runs[at + 3]) / unit;
    if (wide < 5.4 || wide > 8.6) return null;
    const x = digit(runs, at, k < half && half === 6); off += x.off;
    if (x.off > 2.4) return null;
    code += x.d; if (k < half) flips += x.flip;
  }
  if (off / (half * 2) > 1.25) return null;
  if (half === 6) { const first = FIRST.indexOf(flips); if (first < 0) return null; code = first + code; }
  return isBarcode(code) ? code : null;
}

// The barcode along one line of brightness (0 to 255), in either direction, or null.
export function readLine(line) {
  const back = Array.from(line).reverse();
  for (const near of [0, 9, 6, 4]) for (const l of [line, back]) {
    const e = edges(l, near); if (!e || e.at.length < 30) continue;
    const runs = [e.at[0]]; for (let i = 1; i < e.at.length; i++) runs.push(e.at[i] - e.at[i - 1]);
    for (let i = e.starts ? 0 : 1; i < runs.length; i += 2) { const code = read(runs, i, 6) || read(runs, i, 4); if (code) return code; }
  }
  return null;
}

// Looks along lines across a picture ({ data: RGBA, width, height }): level ones first, then tilted ones. Each is the average of a few
// beside it, which takes out the camera's grain. Returns the code that was read most, or null.
export function readPicture({ data, width, height }) {
  const votes = new Map(), line = new Float32Array(width);
  const grey = (x, y) => { const i = (y * width + x) * 4; return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11; };
  for (const slope of [0, 0.12, -0.12, 0.27, -0.27]) {
    for (const part of [0.5, 0.38, 0.62, 0.26, 0.74, 0.14, 0.86]) {
      let seen = true;
      for (let x = 0; x < width; x++) {
        const y = Math.round(part * height + (x - width / 2) * slope); let v = 0, n = 0;
        for (let k = -1; k <= 1; k++) if (y + k >= 0 && y + k < height) { v += grey(x, y + k); n++; }
        line[x] = n ? v / n : 255;
        if (!n && x > width * 0.25 && x < width * 0.75) { seen = false; break; }
      }
      const code = seen && readLine(line); if (!code) continue;
      votes.set(code, (votes.get(code) || 0) + 1);
      if (votes.get(code) > 1) return code;
    }
  }
  return [...votes.keys()].length === 1 ? [...votes.keys()][0] : null;
}
