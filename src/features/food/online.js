// Looks for foods in kaeji's food database (Supabase), beside the list that ships with the app: basic foods and dishes in one
// table, packaged products from Open Food Facts in another. Each answers for itself, so one that fails doesn't stop the other.
// Only the words typed in the food search are sent, and to the packaged products also the country, so that what is sold there comes
// first: no name, no id, no place within the country, and nothing people log. When there is no internet or no
// answer, the search goes on with the phone's own list.
import { ZONES } from '../../data/zones.js';
import { countryOf, fromServer } from '../../lib/foods.js';

const SERVER = 'https://razbpovjlnlcvnrhbuum.supabase.co';
// Made to be public: it can search the food list and change nothing (supabase/migrations).
const KEY = 'sb_publishable_h1HoWLYEg51u98kGrngTFg_3xOpo7gO';
const PAUSE = 300, PATIENCE = 4000, WAIT = 1000, REST = 30000; // ms: wait for typing to stop, for an answer, for products once the foods are in, and after a failure

const COUNTRY = countryOf(Intl.DateTimeFormat().resolvedOptions().timeZone, ZONES);

const answers = new Map(); // what was searched for → foods
const packs = new Map(); // the same → packaged products
let now = null, going = null, timer = 0, call = null, restUntil = 0;

export const answerTo = (phrase) => answers.get(phrase) || [];
export const packsFor = (phrase) => packs.get(phrase) || [];
export const isAsking = (phrase) => now === phrase;

// Asks for a phrase (as norm() writes it) once typing stops. done() runs when the answer is in, or won't come.
export function askOnline(phrase, done) {
  if (going === phrase) return; // also while only its products are still to come: a tick redraws the list and asks again
  clearTimeout(timer); call?.abort(); now = going = call = null;
  if (phrase.length < 2 || (answers.has(phrase) && packs.has(phrase)) || navigator.onLine === false || Date.now() < restUntil) return;
  now = going = phrase;
  timer = setTimeout(async () => {
    const mine = call = new AbortController(), late = setTimeout(() => mine.abort(), PATIENCE);
    const ask = async (name, asked) => {
      try {
        const r = await fetch(`${SERVER}/rest/v1/rpc/${name}`, { method: 'POST', signal: mine.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
          headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ q: phrase, ...asked }) });
        return r.ok ? fromServer(await r.json()) : null;
      } catch { return null; /* offline, too slow, or typing went on */ }
    };
    const products = ask('search_products', { max_rows: 20, ...(COUNTRY && { near: COUNTRY }) }).then((found) => { if (found || call === mine) packs.set(phrase, found || []); return true; });
    const foods = await ask('search_foods', { max_rows: 100 });
    const both = await Promise.race([products, new Promise((r) => setTimeout(r, WAIT))]);
    if (call !== mine) return; // something else is being searched for by now
    now = null;
    if (foods) answers.set(phrase, foods); else restUntil = Date.now() + REST;
    done();
    if (!both) { await products; if (call === mine) done(); } // slow ones are added when they come
    clearTimeout(late);
    if (call === mine) going = call = null;
  }, PAUSE);
}
