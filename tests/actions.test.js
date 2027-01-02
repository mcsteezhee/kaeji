// A button whose action isn't in the table does nothing when tapped, without an error. This finds them in Training's pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

test('every button in Training does something', () => {
  const files = readdirSync(new URL('../src/features/training', import.meta.url)).filter((f) => f.endsWith('.js'));
  const code = files.map((f) => read(`features/training/${f}`)).join('\n'), table = read('features/training/actions.js') + read('features/training/describe.js') + read('features/training/cycles.js') + read('features/training/past.js') + read('features/training/hold.js') + read('app/events.js');
  // data-act="…" in the pages, and names handed on: chips(…, 'trKit'), figureMap(…, 'trTapPart'), [['trSaveYes', 'Yes']], row('trExUp', …)
  const used = new Set([...code.matchAll(/data-act="(\w+)"/g), ...code.matchAll(/'(tr[A-Z]\w+)', ?(?!\w*'?-)/g)].map((m) => m[1]));
  const forms = new Set(['trNote', 'trName', 'trQ', 'trEx', 'trAsk', 'trMore', 'trRest', 'trPad', 'trHow', 'trReEx', 'trCell', 'trPlace', 'trChanged', 'trTime', 'trPastNew']); // also names of sheets and fields
  const missing = [...used].filter((a) => !new RegExp(`^  ${a}: `, 'm').test(table) && !forms.has(a));
  assert.deepEqual(missing, []);
  for (const a of ['trPad', 'trNote', 'trMore', 'trRest']) assert.match(table, new RegExp(`^  ${a}: `, 'm'));
});
