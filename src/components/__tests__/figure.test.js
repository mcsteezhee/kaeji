// Every muscle has its place on the body. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PIECES, SHAPES } from '../../data/figure.js';
import { MUSCLES } from '../../data/muscles.js';
import { figureKey, figurePart, figureThumb } from '../figure.js';

// The corners of a muscle's shape, in the units of the body.
const box = (d) => { const p = d.match(/-?[\d.]+ -?[\d.]+/g).map((x) => x.split(' ').map(Number)), at = (i) => p.map((q) => q[i]); return [Math.min(...at(0)), Math.min(...at(1)), Math.max(...at(0)), Math.max(...at(1))]; };

test('every muscle can be lit and tapped on the side it is mostly on', () => {
  for (const m of MUSCLES) { assert.ok(SHAPES[m.side][m.id]?.length > 20, m.id); assert.ok(PIECES[m.side][m.id]?.length, m.id); }
});

test('the page of a muscle shows all of it, and its small picture most of it', () => {
  for (const m of MUSCLES.filter((x) => x.minor || ['rhomboids', 'forearms'].includes(x.id))) {
    const [x0, y0, x1, y1] = box(SHAPES[m.side][m.id]), view = (html) => html.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    const [x, y, w, h] = view(figurePart(m.id)); assert.ok(x0 >= x && y0 >= y && x1 <= x + w && y1 <= y + h, `${m.id}: ${[x0, y0, x1, y1]} in ${[x, y, w, h]}`);
    const [, ty, , th] = view(figureThumb([m.id])); assert.ok((Math.min(y1, ty + th) - Math.max(y0, ty)) / (y1 - y0) > .7, `${m.id} small`);
  }
});

test('the key explains blue only when a muscle under others is lit', () => {
  assert.doesNotMatch(figureKey(['lats', 'biceps']), /Underneath/); assert.match(figureKey(['lats', 'rhomboids']), /Underneath/);
  assert.match(figureThumb(['rhomboids']), /class="fg-main fg-under"/); assert.doesNotMatch(figureThumb(['lats']), /fg-under/);
});
