// Barcodes are drawn here the way they are printed, then blurred, tilted, shaded and made grainy like a phone's picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDigit, fullCode, isBarcode, readLine, readPicture } from '../barcode.js';

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map((s) => s.replace(/./g, (c) => 1 - c)), G = R.map((s) => [...s].reverse().join(''));
const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const bars = (c) => (c.length === 8 ? `101${[...c.slice(0, 4)].map((d) => L[d]).join('')}01010${[...c.slice(4)].map((d) => R[d]).join('')}101`
  : `101${[...c.slice(1, 7)].map((d, i) => (FIRST[c[0]][i] === 'L' ? L : G)[d]).join('')}01010${[...c.slice(7)].map((d) => R[d]).join('')}101`);
let seed = 7; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// unit: pixels per narrow bar. Each pixel is the average of a few points, as in a camera.
function picture(code, { unit = 3, tilt = 0, blur = 0, grain = 0, shade = 0, dark = 30, light = 225, upside = false, width = 480, height = 160 } = {}) {
  const b = bars(code), w = b.length * unit, data = new Uint8ClampedArray(width * height * 4), spread = [-1, -0.5, 0, 0.5, 1];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let v = 0;
    for (const s of spread) {
      const px = x + s * (0.5 + blur), cx = (px - width / 2) * Math.cos(tilt) + (y - height / 2) * Math.sin(tilt) + w / 2, cy = (y - height / 2) * Math.cos(tilt) - (px - width / 2) * Math.sin(tilt);
      const at = upside ? w - cx : cx; v += Math.abs(cy) < 55 && at >= 0 && at < w && b[Math.floor(at / unit)] === '1' ? dark : light;
    }
    v = (v / spread.length) * (1 - shade * (x / width)) + (random() - 0.5) * grain;
    data.set([v, v, v, 255], (y * width + x) * 4);
  }
  return { data, width, height };
}

test('the last digit checks the others', () => {
  assert.equal(checkDigit('955600133099'), 4);
  assert.deepEqual(['9556001330994', '9556001330995', '96385074', '036000291452', '123', '95560013309x4'].map(isBarcode), [true, false, true, true, false, false]);
  assert.equal(fullCode('96385074'), '0000096385074');
});

test('reads EAN-13, UPC-A (as 13 digits) and EAN-8, also upside down', () => {
  for (const code of ['9556001330994', '5010029000016', '0036000291452', '4006381333931', '8888082168519', '96385074']) {
    assert.equal(readPicture(picture(code)), code); assert.equal(readPicture(picture(code, { upside: true })), code, `${code} upside down`);
  }
});

test('reads it tilted, blurred, grainy, in uneven light and far away', () => {
  const code = '9556001330994';
  for (const how of [{ tilt: 0.1 }, { tilt: -0.25 }, { tilt: 0.3 }, { blur: 1 }, { grain: 50 }, { shade: 0.6 }, { dark: 90, light: 160 }, { unit: 1.7, width: 400 }, { unit: 2.3, tilt: 0.15, blur: 0.5, grain: 30, shade: 0.4 }])
    assert.equal(readPicture(picture(code, how)), code, JSON.stringify(how));
});

test('never makes one up', () => {
  const noise = { width: 480, height: 160, data: Uint8ClampedArray.from({ length: 480 * 160 * 4 }, () => random() * 255) };
  assert.equal(readPicture(noise), null);
  assert.equal(readLine(new Float32Array(480).fill(128)), null);
  let wrong = 0; for (let i = 0; i < 1500; i++) { const line = []; while (line.length < 480) { const v = line.length % 2 ? 30 : 220, n = 2 + Math.floor(random() * 11); for (let k = 0; k < n; k++) line.push(random() < 0.5 ? v : 250 - v); } if (readLine(line)) wrong++; }
  assert.equal(wrong, 0);
});
