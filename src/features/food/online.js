// Looks for foods in kaeji's food database (Supabase), beside the list that ships with the app.
// Only the words typed in the food search are sent: no name, no id, and nothing people log. When there is no internet or no
// answer, the search goes on with the phone's own list.
import { fromServer } from '../../lib/foods.js';

const SERVER = 'https://razbpovjlnlcvnrhbuum.supabase.co';
// Made to be public: it can search the food list and change nothing (supabase/migrations).
const KEY = 'sb_publishable_h1HoWLYEg51u98kGrngTFg_3xOpo7gO';
const PAUSE = 300, PATIENCE = 4000, REST = 30000; // ms: wait for typing to stop, for an answer, and after a failure

const answers = new Map(); // what was searched for → foods
let now = null, timer = 0, call = null, restUntil = 0;

export const answerTo = (phrase) => answers.get(phrase) || [];
export const isAsking = (phrase) => now === phrase;

// Asks for a phrase (as norm() writes it) once typing stops. done() runs when the answer is in, or won't come.
export function askOnline(phrase, done) {
  if (now === phrase) return;
  clearTimeout(timer); call?.abort(); now = call = null;
  if (phrase.length < 2 || answers.has(phrase) || navigator.onLine === false || Date.now() < restUntil) return;
  now = phrase;
  timer = setTimeout(async () => {
    const mine = call = new AbortController(), late = setTimeout(() => mine.abort(), PATIENCE);
    let foods = null;
    try {
      const r = await fetch(`${SERVER}/rest/v1/rpc/search_foods`, { method: 'POST', signal: mine.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ q: phrase, max_rows: 100 }) });
      if (r.ok) foods = fromServer(await r.json());
    } catch { /* offline, too slow, or typing went on */ }
    clearTimeout(late);
    if (call !== mine) return; // something else is being searched for by now
    now = call = null;
    if (foods) answers.set(phrase, foods); else restUntil = Date.now() + REST;
    done();
  }, PAUSE);
}
