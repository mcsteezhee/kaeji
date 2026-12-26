// Kaeji · food logging through the user's own AI app (ChatGPT, Claude, Gemini…).
// Kaeji never talks to an AI itself: it hands the user an instruction to paste into their AI,
// and reads back the one machine-readable line the AI adds at the end of its reply.

export const AIS = [
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai/new' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app' },
  { id: 'other', name: 'your AI', chip: 'Other', url: null }, // any other chat AI: kaeji just copies the prompt
];

// Which weekday the calorie week starts on (0 Sun … 6 Sat). Chosen in Settings; by default it follows the
// weekly measurement day, so measuring on a Sunday starts a fresh week. Without a weekly measurement
// day (daily tape, or weight-only) it falls back to the weight-average week.
export const calWeekStart = (p) => p.kcalWeekStart ?? (p.trackMode !== 'weight' && p.measureFreq === 'weekly' ? p.measureDay : p.weekStart);

export const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snacks']];

// Where a copied meal most likely comes from, as { date, meal }, or null: the closest meal before it that day, else the
// rest of that day, else the same meal on an earlier day. dates: that day, then the days before it.
export function likelyCopy(food, dates, meal) {
  const ids = MEALS.map((m) => m[0]), at = ids.indexOf(meal), has = (date, m) => food?.[date]?.some((x) => x.meal === m);
  const m = [...ids.slice(0, at).reverse(), ...ids.slice(at + 1)].find((x) => has(dates[0], x));
  if (m) return { date: dates[0], meal: m };
  const date = dates.slice(1).find((d) => has(d, meal));
  return date ? { date, meal } : null;
}

// The week's balance: what was eaten under (+) or over (−) the goal on past days with food logged, plus all the extra burn.
// days: [{ past, logged, kcal, burn }], g: the daily goal.
export function weekBalance(days, g) {
  const food = days.filter((x) => x.past && x.logged).reduce((a, x) => a + (g - x.kcal), 0);
  const burn = days.reduce((a, x) => a + (x.burn || 0), 0);
  return { food, burn, total: food + burn };
}

export function mealFor(date = new Date()) {
  const h = date.getHours();
  return h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
}

export const PROMPT = `I'm logging food in my calorie tracker, kaeji. I'll attach a photo of what I ate (or describe it).

1. Name each food and give the portion in grams. If I tell you a weight, use it exactly and don't re-estimate it. Only estimate what I didn't weigh. If something is hard to judge (cooking oil, sauces, hidden portions), make your best guess and say what you assumed.
2. Give me a short, readable breakdown with calories, protein, carbs and fat.
3. Finish with a code block (so I can tap its copy button) containing exactly one line in this format:

\`\`\`
KAEJI {"items":[{"name":"Chicken breast","g":120,"kcal":198,"p":37,"c":0,"f":4}]}
\`\`\`

g is the edible portion in grams; if I weighed something with bone, skin or shell, work out the edible part and put it in g, with a short "note" such as "100g with bone, about 70g edible". kcal is the calories for that portion; p, c and f are grams of protein, carbs and fat. Use plain numbers. Put every food in "items".`;

// The prompt, plus what the user typed about the meal, as the sentence they saw. when: "Lunch today was".
export function buildPrompt(words, when = 'I ate') {
  const w = String(words || '').trim();
  return w ? `${PROMPT}\n\n${when} ${w}\n\nOnly weights I state here are exact (say if you take each as raw or cooked, with or without bone). Estimate the portion of anything I gave no weight for.` : PROMPT;
}

// What to say once food is logged, in two parts. had: the meal had food before. total, left and eaten: numbers ready to show, left is
// null without a goal. day: "today", "yesterday" or "on Thu, 24 Dec".
export function loggedText({ meal, had, total, left, over, eaten, day }) {
  const name = MEALS.find((m) => m[0] === meal)[1], many = meal === 'snack';
  return { head: `${name} ${had ? (many ? 'are now' : 'is now') : many ? 'were' : 'was'} ${total}.`,
    rest: left == null ? `${eaten} eaten ${day}.` : `${left} ${over ? 'over' : 'left'} ${day}.` };
}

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
  return { items: [], error: 'Couldn’t find the kaeji line. Tap copy on the code block at the end of the reply (it starts with KAEJI), or copy the whole reply.' };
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
  if (x.note) it.note = String(x.note).trim().slice(0, 80);
  return it;
}

export const totals = (items) => items.reduce((a, x) => ({ kcal: a.kcal + (x.kcal || 0), p: a.p + (x.p || 0), c: a.c + (x.c || 0), f: a.f + (x.f || 0) }), { kcal: 0, p: 0, c: 0, f: 0 });

/* ---------- daily calorie target ----------
   BMR: Mifflin-St Jeor (weight, height, age, sex), or Katch-McArdle when lean mass is known (370 + 21.6 × LBM).
   Maintenance (TDEE) = BMR × activity factor. Target = maintenance − deficit, with ~7,700 kcal per kg of body weight.
   The activity factor is the least certain input, so kaeji later checks it against what the scale actually does. */
export const ACTIVITY = [
  [1.2, 'Sedentary', 'Desk job, little walking. Pick this if you sit most of the day, even if you train.'],
  [1.375, 'Lightly active', 'On your feet a fair bit, or exercise 1–3 days a week on top of a desk job'],
  [1.55, 'Moderately active', 'Exercise 3–5 days a week, or an active job'],
  [1.725, 'Very active', 'Hard training 6–7 days a week, or a physical job'],
  [1.9, 'Extra active', 'Physical job plus hard training'],
];
export const KCAL_PER_KG = 7700, KCAL_PER_LB = 3500;
// Weekly goals, stored as kg/week. Pound goals are stored so lb × 3,500 kcal matches kg × 7,700 exactly.
const KG = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1], LB = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
export const lbToRate = (lb) => (lb * KCAL_PER_LB) / KCAL_PER_KG;
export const rateToLb = (rate) => Math.round(((rate * KCAL_PER_KG) / KCAL_PER_LB) * 100) / 100;
const fmt = (v, u) => (v === 0 ? 'Maintain' : `${v < 0 ? 'Lose' : 'Gain'} ${Math.abs(v)} ${u}/week`);
export const rates = (imperial) => (imperial ? LB.map((v) => [lbToRate(v), fmt(v, 'lb')]) : KG.map((v) => [v, fmt(v, 'kg')]));
// The option closest to a stored rate (after switching units the exact value may not be in the list).
export const nearestRate = (list, rate) => list.reduce((b, o) => (Math.abs(o[0] - (rate ?? 0)) < Math.abs(b[0] - (rate ?? 0)) ? o : b), list[0])[0];
// "0.5 kg" or "1 lb" for a stored rate.
export const rateText = (rate, imperial) => (imperial ? `${Math.abs(rateToLb(rate))} lb` : `${Math.abs(rate)} kg`);

export const bmrMifflin = (sex, kg, cm, age) => 10 * kg + 6.25 * cm - 5 * age + (sex === 'female' ? -161 : 5);
export const bmrKatch = (lbm) => 370 + 21.6 * lbm;

export function target({ bmr, act, rate }) {
  const tdee = bmr * act;
  const delta = (rate * KCAL_PER_KG) / 7;
  return { tdee, delta, kcal: Math.round((tdee + delta) / 50) * 50 };
}

/* Reality check: from logged intake and the weight trend, what does maintenance actually look like?
   maintenance ≈ average intake − (weight change per day × 7,700). Needs enough logged days to mean anything. */
export function observed(foodByDay, trendPoints, days = 21, today) {
  const t1 = Date.parse(today + 'T00:00:00Z'), t0 = t1 - days * 864e5;
  const logged = Object.entries(foodByDay).filter(([d, its]) => { const t = Date.parse(d + 'T00:00:00Z'); return t > t0 && t <= t1 && its.length; });
  const pts = trendPoints.filter((p) => p.t > t0 && p.t <= t1);
  if (logged.length < 10 || pts.length < 8) return { ok: false, logged: logged.length, need: 10 };
  const intake = logged.reduce((a, [, its]) => a + totals(its).kcal, 0) / logged.length;
  const n = pts.length, mx = pts.reduce((a, p) => a + p.t, 0) / n, my = pts.reduce((a, p) => a + p.v, 0) / n;
  const slope = pts.reduce((a, p) => a + (p.t - mx) * (p.v - my), 0) / pts.reduce((a, p) => a + (p.t - mx) ** 2, 0); // kg per ms
  const perDay = slope * 864e5;
  return { ok: true, logged: logged.length, intake, perWeek: perDay * 7, tdee: intake - perDay * KCAL_PER_KG };
}

// Reads the KAEJI {"kcal":…, "protein":…} line from the AI's target reply.
export function parseTarget(text) {
  const t = String(text || '').replace(/[\u201C\u201D]/g, '"');
  const k = t.search(/KAEJI\s*[:=]?\s*\{/i);
  const starts = k >= 0 ? [t.indexOf('{', k)] : [];
  for (let i = t.indexOf('{"kcal"'); i >= 0; i = t.indexOf('{"kcal"', i + 1)) starts.push(i);
  for (const s of starts) {
    const o = balanced(t, s); if (!o) continue;
    try { const j = JSON.parse(o); const kcal = num(j.kcal ?? j.calories); if (kcal >= 800 && kcal <= 6000) return { kcal, protein: num(j.protein ?? j.p) }; } catch { /* next */ }
  }
  return null;
}
