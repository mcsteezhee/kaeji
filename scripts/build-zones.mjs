// Writes src/data/zones.js: which country each time zone is in. Run by hand, on a Mac or Linux, when countries change their zones.
// From the tz database, which is in the public domain. Older names, such as Asia/Calcutta, count too, as phones still use them.
import { readFileSync, writeFileSync } from 'node:fs';

const read = (f) => readFileSync(`/usr/share/zoneinfo/${f}`, 'utf8').split('\n');
const canonical = (z) => { try { return new Intl.DateTimeFormat('en', { timeZone: z }).resolvedOptions().timeZone; } catch { return null; } };
const of = new Map(read('zone.tab').filter((l) => l && l[0] !== '#').map((l) => { const [code, , zone] = l.split('\t'); return [zone, code]; }));
const same = new Map([...of].map(([zone, code]) => [canonical(zone), code]));
for (const l of read('tzdata.zi')) if (l.startsWith('L ')) { const zone = l.split(' ')[2], code = same.get(canonical(zone)); if (code && !of.has(zone)) of.set(zone, code); }
const by = {};
for (const [zone, code] of of) (by[code] ||= []).push(zone);
writeFileSync(new URL('../src/data/zones.js', import.meta.url), `// Made by scripts/build-zones.mjs from the tz database (public domain): the time zones of each country.
export const ZONES = {
${Object.keys(by).sort().map((c) => `  ${c}: '${by[c].sort().join(' ')}',`).join('\n')}
};
`);
