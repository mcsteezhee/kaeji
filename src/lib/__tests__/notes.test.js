import test from 'node:test';
import assert from 'node:assert/strict';
import { noteOf, placeNote, setNote } from '../notes.js';

test('a note belongs to its exercise, and an empty one is gone', () => {
  const st = {}; assert.equal(noteOf(st, 'a'), '');
  setNote(st, 'a', ' Seat 4 '); setNote(st, 'b', 'Slow'); assert.equal(noteOf(st, 'a'), 'Seat 4');
  setNote(st, 'a', '  '); assert.deepEqual(st.exNotes, { b: 'Slow' });
});

test('a note that is moved goes under what is there, and one that stays is replaced', () => {
  const box = (v) => ({ v, get() { return this.v; }, set(t) { this.v = t; } }), today = box('Slow'), all = box('Seat 4');
  placeNote(today, today, ' Slower '); assert.equal(today.v, 'Slower');
  placeNote(today, all, 'Slower'); assert.deepEqual([today.v, all.v], ['', 'Seat 4\nSlower']);
  placeNote(today, all, ''); assert.equal(all.v, 'Seat 4\nSlower');
});
