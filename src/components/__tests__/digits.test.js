import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digits } from '../digits.js';

// The lit parts of each digit, in order. All seven are always drawn.
const lit = (svg) => {
  const parts = [...svg.matchAll(/<polygon data-p="(\w)" (opacity="\.1" )?/g)].map(([, k, off]) => (off ? '' : k));
  assert.equal(parts.length % 7, 0);
  return Array.from({ length: parts.length / 7 }, (_, i) => parts.slice(i * 7, i * 7 + 7).join(''));
};
const drawn = (svg) => svg.match(/data-n="([^"]*)"/)[1], width = (svg) => +svg.match(/ width="([\d.]+)" height="46"/)[1];

test('each digit lights its own parts', () => {
  assert.deepEqual(lit(digits('0123456789')), ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']);
});

test('the point is a square of its own, and thousands have no comma', () => {
  const w = digits('304.40'); assert.equal(lit(w).length, 5); assert.equal(w.match(/<rect /g).length, 1); assert.equal(drawn(w), '304.40');
  const k = digits('1,080'); assert.equal(lit(k).length, 4); assert.ok(!k.includes('<rect ')); assert.equal(drawn(k), '1080');
});

test('every digit is equally wide, so a number that moves keeps its place', () => {
  assert.equal(width(digits('11.1')), width(digits('88.8')));
  const short = digits('420', 4); assert.equal(width(short), width(digits('1020'))); assert.deepEqual(lit(short), ['', 'bcfg', 'abdeg', 'abcdef']); assert.equal(drawn(short), '420');
  assert.equal(width(digits('1020', 3)), width(digits('1020')));
});

test('it is hidden from screen readers', () => assert.match(digits('0'), /aria-hidden="true"/));
