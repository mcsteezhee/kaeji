// What someone picked on the first page, and what follows from it. Pure logic, no DOM.
export const PICKS = ['weight', 'bf', 'food', 'gym'];

// Body fat needs the weight too, so only its absence means weight only. how: 'full' (tape) or 'device' (scale or scan).
export const modeFor = (picks, how) => (!picks.includes('bf') ? 'weight' : how === 'device' ? 'device' : 'full');

// Pounds and inches for a phone in the United States. The language alone isn't enough: "English" on an iPhone is en-US anywhere.
export const US = /^(US\/|Pacific\/Honolulu$|America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Indiana\/|Indianapolis$|Kentucky\/|Louisville$|North_Dakota\/))/;
export const startUnits = (lang, zone) => (/-US$/i.test(lang || '') && US.test(zone || '') ? 'imperial' : 'metric');

// Which parts Home shows: what was picked, and anything used since. Profiles from before the picks (null) show all of it.
export function shownOn({ profile: p, entries, food, workouts, routines }) {
  const has = (o) => Object.keys(o || {}).length > 0, on = (k) => !p.picks || p.picks.includes(k);
  return {
    weight: on('weight') || p.trackMode !== 'weight' || has(entries),
    food: on('food') || !!p.kcalGoal || has(food),
    gym: on('gym') || has(workouts) || has(routines),
  };
}
