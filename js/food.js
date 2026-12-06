// Kaeji · food logging through the user's own AI app (ChatGPT, Claude, Gemini…).
// Kaeji never talks to an AI itself: it hands the user an instruction to paste into their AI,
// and reads back the one machine-readable line the AI adds at the end of its reply.

export const AIS = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app' },
];

export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snacks']];

export function mealFor(date = new Date()) {
  const h = date.getHours();
  return h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
}

export const PROMPT = `I'm logging food in my calorie tracker, kaeji. I'll attach a photo of what I ate (or describe it).

1. Name each food and estimate the portion in grams. If something is hard to judge (cooking oil, sauces, hidden portions), make your best guess and say what you assumed.
2. Give me a short, readable breakdown with calories, protein, carbs and fat.
3. End your reply with exactly one line in this format, all on a single line:

KAEJI {"items":[{"name":"Chicken breast","g":120,"kcal":198,"p":37,"c":0,"f":4}]}

g is the portion in grams; kcal is the calories for that portion; p, c and f are grams of protein, carbs and fat. Use plain numbers. Put every food in "items".`;

// Find the KAEJI line (or any {"items":[…]} object) anywhere in a pasted reply.
export function parseReply(text) {
  if (!text) return { items: [], error: 'Nothing pasted yet.' };
  const t = String(text)
    .replace(/[“”″]/g, '"').replace(/[‘’]/g, "'")
    .replace(/ /g, ' ');
  const starts = [];
  const k = t.search(/KAEJI\s*[:=]?\s*\{/i);
  if (k >= 0) starts.push(t.indexOf('{', k));
  for (let i = t.indexOf('{"items"'); i >= 0; i = t.indexOf('{"items"', i + 1)) starts.push(i);
  for (const s of starts) {
    const obj = balanced(t, s);
    if (!obj) continue;
    try {
      const j = JSON.parse(obj);
      const items = (Array.isArray(j) ? j : j.items || []).map(clean).filter(Boolean);
      if (items.length) return { items };
    } catch { /* try the next candidate */ }
  }
  return { items: [], error: 'Couldn’t find the kaeji line. Make sure you copied the whole reply, including the line that starts with KAEJI.' };
}

function balanced(t, s) {
  let depth = 0, str = false, esc = false;
  for (let i = s; i < t.length; i++) {
    const ch = t[i];
    if (str) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') { depth--; if (depth === 0) return t.slice(s, i + 1); }
  }
  return null;
}

const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null; };

function clean(x) {
  if (!x || typeof x !== 'object') return null;
  const name = String(x.name || x.food || '').trim().slice(0, 60);
  const it = { name, g: num(x.g ?? x.grams), kcal: num(x.kcal ?? x.calories), p: num(x.p ?? x.protein), c: num(x.c ?? x.carbs), f: num(x.f ?? x.fat) };
  if (!name || it.kcal == null) return null;
  for (const m of ['p', 'c', 'f']) if (it[m] == null) it[m] = 0;
  return it;
}

export const totals = (items) => items.reduce((a, x) => ({ kcal: a.kcal + (x.kcal || 0), p: a.p + (x.p || 0), c: a.c + (x.c || 0), f: a.f + (x.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });
