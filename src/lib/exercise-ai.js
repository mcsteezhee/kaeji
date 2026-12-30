// Finding an exercise's muscles with the user's own AI app: the prompt to copy, and reading the reply. Pure logic, no DOM.
// The reply ends in a block of plain lines ("Main: Rear delts, Middle traps"), so people can read it too.
import { GROUPS, MUSCLES } from '../data/muscles.js';
import { COUNTS, KITS, withPer } from './training.js';

const OPENING = 'I\'m adding an exercise to my workout tracker, kaeji.', START = 'KAEJI EXERCISE';

// words: how the user does it, as typed. name: what they searched for, if they did.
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
With: the equipment
Count: how it is counted
Main words: my words that point to the main muscles
Helping words: my words that point to the helping ones, or none
\`\`\`

With is one of: ${KITS.map((k) => (k === 'Dumbbells' ? 'One dumbbell, Two dumbbells, One dumbbell each side' : k)).join(', ')}. Count is one of: ${COUNTS.map((c) => c[1]).join(', ')}. For the last two lines, copy a few of my words exactly as I wrote them.`;
}

const plain = (s) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const one = (s) => plain(s).replace(/s$/, ''); // "Dumbbell" is as good as "Dumbbells"
const BY_NAME = new Map(MUSCLES.map((m) => [one(m.name), [m.id]]));
// A whole part of the body in one word, where that is clear.
for (const g of GROUPS.filter((x) => ['Chest', 'Quads', 'Hamstrings', 'Calves'].includes(x))) BY_NAME.set(one(g), MUSCLES.filter((m) => m.group === g).map((m) => m.id));
for (const [name, id] of [['glutes', 'glute-max'], ['upper calves', 'upper-calf'], ['lower calves', 'lower-calf']]) BY_NAME.set(one(name), [id]);

const listed = (s = '') => s.split(/[,;]/).map((x) => x.trim()).filter((x) => x && !/^(none|n\/?a|[-–—])\.?$/i.test(x));
const KEYS = ['Main words', 'Helping words', 'Name', 'Main', 'Helping', 'With', 'Count'];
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

// { ex: { name, kit, main, help, count }, words: { main, help }, unknown: names kaeji doesn't have }, or { error }:
// 'own' for kaeji's own prompt, 'muscles' when none is known, 'none' when there is no block.
export function readExercise(text) {
  const t = String(text || '').replace(/\u00a0/g, ' ').replace(/\r\n?/g, '\n'), blocks = t.split(new RegExp(START, 'i')).slice(1);
  for (const block of blocks.reverse()) { // the last one: the AI may have corrected itself
    const p = partsOf(block), main = muscles(p.main), help = muscles(p.helping);
    if (!main.ids.length) continue;
    const kit = p.with || '', single = /^(one|1|a|single) dumbbell/i.test(kit), pair = /^(two|2|(a )?pair of) dumbbell/i.test(kit);
    const ex = {
      name: unquote(p.name).slice(0, 60), kit: single || pair ? 'Dumbbells' : KITS.find((k) => one(k) === one(kit)) || 'Other',
      main: main.ids, help: help.ids.filter((m) => !main.ids.includes(m)), count: COUNTS.find((c) => plain(c[1]) === plain(p.count || ''))?.[0] || 'wr',
    };
    return {
      ex: single && ex.count === 'wr' ? withPer(ex, /each (side|arm|hand|leg)/i.test(kit) ? 'side' : 'total') : ex,
      words: { main: p['main words'] || '', help: p['helping words'] || '' }, unknown: [...main.unknown, ...help.unknown].map((x) => x.slice(0, 40)),
    };
  }
  return { error: t.includes(OPENING) ? 'own' : blocks.length ? 'muscles' : 'none' };
}

// The user's sentence in pieces, [text, 'main' | 'help' | ''], to underline what pointed to the muscles. Only words that are really in it.
export function markWords(sentence, { main = '', help = '' } = {}) {
  const flat = (s) => s.toLowerCase().replace(/[‘’]/g, '\'').replace(/[“”]/g, '"'), all = flat(sentence), kind = Array(sentence.length).fill('');
  const mark = (words, k) => {
    const tries = [words, ...words.split(/[,;]/)].map((w) => flat(unquote(w.trim().replace(/[.…]+$/, ''))));
    const found = (w) => { const i = w.length > 1 ? all.indexOf(w) : -1; if (i < 0) return false; for (let j = i; j < i + w.length; j++) kind[j] ||= k; return true; };
    if (!found(tries[0])) tries.slice(1).forEach(found);
  };
  mark(main, 'main'); mark(help, 'help');
  const out = [];
  for (let i = 0; i < sentence.length; i++) if (out.length && out.at(-1)[1] === kind[i]) out.at(-1)[0] += sentence[i]; else out.push([sentence[i], kind[i]]);
  return out;
}
