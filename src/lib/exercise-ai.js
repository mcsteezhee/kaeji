// Finding an exercise's muscles with the user's own AI app: the prompt to copy, and reading the reply. Pure logic, no DOM.
// The reply ends in a block of plain lines ("Main: Rear delts, Middle traps"), so people can read it too.
import { GROUPS, MUSCLES } from '../data/muscles.js';

const OPENING = 'I\'m adding an exercise to my workout tracker, kaeji.', START = 'KAEJI EXERCISE';

// words: how the user does it, as typed. name: what they call it, if they said.
export function exercisePrompt(words, name = '') {
  return `${OPENING} This is how I do it:

"${words.trim()}"${name ? `\n\nI call it "${name}".` : ''}

Work out which muscles it trains. Choose only from this list, spelled exactly like this:
${MUSCLES.map((m) => m.name).join(', ')}.

1. Tell me in two sentences what it trains and why. If my words could mean two different exercises, ask me first.
2. Finish with a code block (so I can tap its copy button) in exactly this format, each part on its own line:

\`\`\`
${START}
Name: a short name for the exercise
Main: 1 to 4 muscles from the list, separated by commas
Helping: up to 5 muscles from the list, or none
\`\`\``;
}

const plain = (s) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const one = (s) => plain(s).replace(/s$/, ''); // "Dumbbell" is as good as "Dumbbells"
const BY_NAME = new Map(MUSCLES.map((m) => [one(m.name), [m.id]]));
// A whole part of the body in one word, where that is clear.
for (const g of GROUPS.filter((x) => ['Chest', 'Neck', 'Quads', 'Hamstrings', 'Calves'].includes(x))) BY_NAME.set(one(g), MUSCLES.filter((m) => m.group === g).map((m) => m.id));
for (const [name, id] of [['glutes', 'glute-max'], ['upper calves', 'upper-calf'], ['lower calves', 'lower-calf'], ['forearms', 'forearms'], ['forearm flexors', 'forearms'], ['grip', 'forearms'], ['inner thigh', 'inner-thigh'], ['adductors', 'inner-thigh'], ['serratus anterior', 'serratus'], ['tibialis anterior', 'tibialis'], ['shins', 'tibialis'], ['neck flexors', 'neck-front'], ['neck extensors', 'neck-back']]) BY_NAME.set(one(name), [id]);

const listed = (s = '') => s.split(/[,;]/).map((x) => x.trim()).filter((x) => x && !/^(none|n\/?a|[-–—])\.?$/i.test(x));
const KEYS = ['Main words', 'Helping words', 'Name', 'Main', 'Helping', 'With', 'Count']; // the last ones are only in replies to an older prompt
// The parts of one block, { name, main, … }. What comes first counts, as people may copy text that stands after it.
function partsOf(block) {
  const out = {};
  // On one line, as some apps copy it: every part starts a new one.
  for (const line of block.replace(new RegExp(`\\s(${KEYS.join('|')}):`, 'g'), '\n$1:').split('\n')) {
    const m = line.replace(/[*`>]/g, '').trim().match(new RegExp(`^[-•\\s]*(${KEYS.join('|')})\\s*:(.*)$`, 'i'));
    if (m) out[m[1].toLowerCase()] ??= m[2].trim();
  }
  return out;
}
function muscles(text) {
  const ids = [], unknown = [];
  for (const x of listed(text)) { const hit = BY_NAME.get(one(x)); if (hit) ids.push(...hit); else unknown.push(x); }
  return { ids: [...new Set(ids)], unknown };
}
const unquote = (s = '') => s.replace(/^["“”'‘’]+|["“”'‘’]+$/g, '').trim();

// { ex: { name, main, help }, unknown: names kaeji doesn't have }, or { error }:
// 'own' for kaeji's own prompt, 'muscles' when none is known, 'none' when there is no block.
export function readExercise(text) {
  const t = String(text || '').replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n'), blocks = t.split(new RegExp(START, 'i')).slice(1);
  for (const block of blocks.reverse()) { // the last one: the AI may have corrected itself
    const p = partsOf(block), main = muscles(p.main), help = muscles(p.helping);
    if (!main.ids.length) continue;
    return { ex: { name: unquote(p.name).slice(0, 60), main: main.ids, help: help.ids.filter((m) => !main.ids.includes(m)) }, unknown: [...main.unknown, ...help.unknown].map((x) => x.slice(0, 40)) };
  }
  return { error: t.includes(OPENING) ? 'own' : blocks.length ? 'muscles' : 'none' };
}
