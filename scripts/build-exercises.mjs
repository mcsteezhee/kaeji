// Turns hasaneyldrm/exercises-dataset (data/raw/exercises.json) into src/data/exercises.js, the exercise list that ships
// with the app. Run by hand: `node scripts/build-exercises.mjs`. Get the raw file first (17 MB, git-ignored):
//   curl -L --create-dirs -o data/raw/exercises.json https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/7455efa/data/exercises.json
//
// Only names, equipment and muscle groups are used, under the MIT licence. Its pictures and GIFs belong to Gym visual and
// are NOT covered by that licence: never copy, ship or link to them.
// Each exercise keeps the dataset's number as its id ("ex-0198"), so routines and logged sets keep pointing at the right one.
import { readFile, writeFile } from 'node:fs/promises';

const RAW = new URL('../data/raw/exercises.json', import.meta.url);
const OUT = new URL('../src/data/exercises.js', import.meta.url);

// The ones most people do, in the order they are offered before anyone searches: [number, name, ...other names people type].
export const POPULAR = [
  ['0025', 'Bench press', 'barbell bench press'], ['0043', 'Squat', 'barbell squat', 'back squat'], ['0032', 'Deadlift', 'barbell deadlift'],
  ['0085', 'Romanian deadlift', 'rdl', 'barbell romanian deadlift'], ['0198', 'Lat pulldown', 'cable pulldown'], ['1457', 'Overhead press', 'ohp', 'military press', 'barbell shoulder press'],
  ['1350', 'Seated row', 'machine row'], ['0861', 'Cable seated row'], ['0327', 'Chest-supported row', 'csr', 'incline dumbbell row'], ['0027', 'Barbell row', 'bent-over row'],
  ['0292', 'One-arm dumbbell row', 'single-arm row'], ['0606', 'T-bar row'], ['0238', 'Straight-arm pulldown'], ['0652', 'Pull-up'], ['1326', 'Chin-up'], ['0017', 'Assisted pull-up'],
  ['0314', 'Incline dumbbell press'], ['0289', 'Dumbbell bench press', 'dumbbell press'], ['0047', 'Incline bench press', 'incline barbell press'], ['0577', 'Machine chest press'],
  ['1299', 'Machine incline chest press'], ['0748', 'Smith machine bench press'], ['0596', 'Machine fly', 'pec deck', 'chest fly'], ['0227', 'Cable fly', 'cable crossover'], ['0308', 'Dumbbell fly'],
  ['0251', 'Chest dip'], ['0662', 'Push-up', 'press-up'], ['0405', 'Dumbbell shoulder press', 'seated dumbbell press'], ['0603', 'Machine shoulder press'],
  ['0334', 'Lateral raise', 'side raise', 'dumbbell lateral raise'], ['0584', 'Machine lateral raise'], ['0178', 'Cable lateral raise'], ['0602', 'Machine reverse fly', 'rear delt fly', 'reverse pec deck'],
  ['0233', 'Rope rear delt row', 'face pull'], ['0383', 'Dumbbell reverse fly', 'rear delt fly'], ['0095', 'Barbell shrug'], ['0406', 'Dumbbell shrug'],
  ['0739', 'Leg press'], ['1425', 'Single-leg press', 'one-leg press'], ['0743', 'Hack squat'], ['0042', 'Front squat'], ['1760', 'Goblet squat'], ['0770', 'Smith machine squat'],
  ['0585', 'Leg extension', 'quad extension'], ['0586', 'Lying leg curl', 'hamstring curl'], ['0599', 'Seated leg curl', 'hamstring curl'], ['1459', 'Dumbbell Romanian deadlift', 'dumbbell rdl'],
  ['1409', 'Barbell glute bridge', 'hip thrust'], ['0410', 'Dumbbell split squat', 'bulgarian split squat'], ['0336', 'Dumbbell lunge'], ['1460', 'Walking lunge'],
  ['0597', 'Hip abduction machine', 'abductor'], ['0598', 'Hip adduction machine', 'adductor'], ['0605', 'Standing calf raise', 'machine calf raise'], ['0594', 'Seated calf raise'], ['0773', 'Smith machine calf raise'],
  ['0294', 'Dumbbell curl', 'biceps curl'], ['0031', 'Barbell curl', 'biceps curl'], ['0313', 'Hammer curl'], ['0868', 'Cable curl'], ['0447', 'EZ-bar curl'], ['0592', 'Machine preacher curl'], ['0372', 'Dumbbell preacher curl'],
  ['0201', 'Triceps pushdown', 'cable pushdown'], ['0200', 'Rope pushdown', 'triceps rope pushdown'], ['0194', 'Overhead triceps extension'], ['0060', 'Skull crusher', 'lying triceps extension'], ['0030', 'Close-grip bench press'], ['0814', 'Triceps dip'],
  ['0472', 'Hanging leg raise'], ['0175', 'Cable crunch'], ['0274', 'Crunch'], ['0687', 'Russian twist'], ['2135', 'Weighted plank'],
];

const KIT = {
  barbell: 'Barbell', 'olympic barbell': 'Barbell', 'ez barbell': 'Barbell', 'trap bar': 'Barbell', dumbbell: 'Dumbbells', cable: 'Cable', 'leverage machine': 'Machine', 'sled machine': 'Machine',
  'smith machine': 'Smith machine', 'body weight': 'Bodyweight', assisted: 'Bodyweight', kettlebell: 'Kettlebell', band: 'Band', 'resistance band': 'Band',
};
export const KITS = ['Barbell', 'Dumbbells', 'Machine', 'Cable', 'Smith machine', 'Bodyweight', 'Kettlebell', 'Band', 'Other'];

// Cardio and stretches have no weight and reps to log. The rest are poses and drills.
const SKIP = /stretch|toe touch|circle(?!r)|\bpose\b|boxing|upward facing dog|^sphinx|^quads$|^potty|quick feet|ski ergometer|hands bike|battling ropes|wind sprints|balance board|march sit|catch and overhead|run release|figure 8$/;
const skip = (x) => x.category === 'cardio' || SKIP.test(x.name);

// Spelling, camera angles, "v. 2" and equipment words that people don't say.
const FIXES = [
  [/\s*\((?:male|female|back pov|side pov)\)|\s+male$/g, ''], [/\s*-?\s*v\. ?\d/g, ''], [/_shoulder$/, ''], [/\b([ty])-raise\b/g, (_, l) => `${l.toUpperCase()}-raise`], [/45в°|45 degrees/g, '45°'],
  [/\brevers\b/g, 'reverse'], [/\brevers grip\b/g, 'reverse-grip'], [/\bsitted\b/g, 'seated'], [/\brollerout\b/g, 'rollout'], [/\brollerer\b/g, 'roller'], [/\bpeacher\b/g, 'preacher'], [/\bhyght /g, ''], [/\bdepresor\b/g, 'depressor'],
  [/\bflyes\b/g, 'fly'], [/\bhug keens\b/g, 'hug knees'], [/\bfixed back\b/g, 'fixed-back'], [/\btricep\b/g, 'triceps'], [/\bbicep\b/g, 'biceps'], [/\bextention\b/g, 'extension'], [/\bside bent\b/g, 'side bend'],
  [/\bone legged\b|\bone leg\b|\bsingle leg\b/g, 'single-leg'], [/\bone arm\b|\bsingle arm\b/g, 'one-arm'], [/\btwo arm\b/g, 'two-arm'], [/\b(close|wide|narrow|reverse|neutral|underhand|overhand|parallel|mixed|hammer|palm-in) grip\b/g, '$1-grip'],
  [/\bbent over\b/g, 'bent-over'], [/\bstiff leg\b/g, 'stiff-leg'], [/\bstraight (arm|leg)\b/g, 'straight-$1'], [/\bstep up\b/g, 'step-up'], [/\bpull up\b/g, 'pull-up'], [/\bpush up\b/g, 'push-up'],
  [/\blateral pulldown\b/g, 'lat pulldown'], [/\bexercise ball\b/g, 'stability ball'], [/\bez[- ]?(?:barbell|bar)\b/g, 'EZ-bar'], [/\bsz-bar\b/g, 'EZ-bar'], [/\bt[- ]bar\b/g, 'T-bar'], [/\bv-bar\b/g, 'V-bar'], [/\bjm\b/g, 'JM'],
  [/\b(arnold|romanian|zottman|zercher|bradford|jefferson|pendlay|russian|turkish|cuban|thibaudeau|pallof|svend|tate|scott|cossack|hindu|korean|janda|gironda)\b/g, (w) => w[0].toUpperCase() + w.slice(1)],
  [/^lever (?=.*\bmachine\b)/, ''], [/^(?:lever|machine) (?:machine )?/, 'machine '], [/^sled /, ''], [/^smith (?:machine )?/, 'Smith machine '], [/^hack (?=calf|single-leg)/, 'hack squat machine '],
];
export function tidyName(raw) {
  let s = raw.toLowerCase();
  for (const [re, to] of FIXES) s = s.replace(re, to);
  s = s.replace(/\s+/g, ' ').trim();
  return s[0].toUpperCase() + s.slice(1);
}

// The dataset names broad muscles ("pectorals", "delts"). The figure has 37 parts, so the exercise's own name picks the part.
// Anything not here has no part on the figure (ankles, feet, shins) and is left out.
const PARTS = {
  lats: ['lats'], 'latissimus dorsi': ['lats'], back: ['lats', 'rhomboids', 'mid-traps'], 'upper back': ['rhomboids', 'mid-traps'], rhomboids: ['rhomboids'],
  spine: ['lower-back'], 'lower back': ['lower-back'], 'levator scapulae': ['upper-traps'], sternocleidomastoid: ['upper-traps'], 'rotator cuff': ['rotator-cuff'], 'rear deltoids': ['rear-delts'],
  biceps: ['biceps'], brachialis: ['biceps'], triceps: ['triceps'], forearms: ['forearms'], 'wrist flexors': ['forearms'], 'wrist extensors': ['forearms'], wrists: ['forearms'], hands: ['forearms'], 'grip muscles': ['forearms'],
  'upper chest': ['upper-chest'], 'lower abs': ['lower-abs'], core: ['upper-abs', 'lower-abs', 'obliques'], abdominals: ['upper-abs', 'lower-abs'], obliques: ['obliques'], 'serratus anterior': ['serratus'],
  quads: ['rectus-femoris', 'outer-quad', 'inner-quad'], quadriceps: ['rectus-femoris', 'outer-quad', 'inner-quad'], 'hip flexors': ['hip-flexors', 'rectus-femoris'],
  hamstrings: ['outer-hamstring', 'inner-hamstring'], glutes: ['glute-max'], abductors: ['glute-med'], adductors: ['inner-thigh'], 'inner thighs': ['inner-thigh'], groin: ['inner-thigh'], soleus: ['lower-calf'],
};
export function partsOf(muscle, name, target) {
  const n = name.toLowerCase(), pull = ['lats', 'upper back', 'biceps', 'spine'].includes(target), push = ['pectorals', 'triceps'].includes(target);
  switch (muscle) {
    case 'pectorals': case 'chest':
      if (muscle === 'chest') return ['upper-chest', 'mid-chest', 'lower-chest'];
      if (/incline(?!.*push-?\s?up)|low fly|upper chest|decline push/.test(n)) return ['upper-chest'];
      if (/decline|dip|incline.*push|high pulley/.test(n)) return ['lower-chest'];
      return ['mid-chest', 'lower-chest'];
    case 'delts': case 'deltoids': case 'shoulders':
      if (/rotation|cuban|w-press/.test(n)) return ['rotator-cuff'];
      if (/rear|reverse fly|face pull|bent-?\s?over/.test(n) || (muscle !== 'delts' && pull)) return ['rear-delts'];
      if (muscle !== 'delts' && push) return ['front-delts'];
      if (/lateral|side|upright|full can|iron cross|y-raise/.test(n) && !/to front/.test(n)) return ['side-delts'];
      if (/front|forward/.test(n)) return ['front-delts'];
      return ['front-delts', 'side-delts'];
    case 'traps': case 'trapezius':
      if (/shrug|upright|raise|high pull|carry/.test(n)) return ['upper-traps'];
      return /row|rear|reverse fly|fly/.test(n) ? ['mid-traps', 'lower-traps'] : ['upper-traps', 'mid-traps'];
    case 'abs':
      if (/leg.*raise|knee raise|hip raise|reverse crunch|pike|knees to|flutter|butt-ups|pull-in|leg pull/.test(n)) return ['lower-abs'];
      if (/oblique|side bend|twist|side crunch|cross body|air bike|side plank/.test(n)) return ['obliques', 'upper-abs'];
      return /plank|rollout|dead bug|l-sit|v-sit|v-up|jackknife/.test(n) ? ['upper-abs', 'lower-abs'] : ['upper-abs'];
    case 'calves': return target === 'calves' && /seated/.test(n) ? ['lower-calf'] : ['upper-calf', 'lower-calf'];
    default: return PARTS[muscle] || [];
  }
}

// Where the dataset names one main muscle and there are more.
// Squat, Front squat, Hack squat, Smith machine squat and Leg press train the quads as much as the glutes.
const ALSO_MAIN = Object.fromEntries(['0043', '0042', '0743', '0770', '0739'].map((id) => [id, ['quads']]));

// The dataset has one name for all of the forearm and none for the finer muscles, so what an exercise is decides. By name, and for the odd ones by
// how the dataset says to do it. What it rests on:
// - Leg raises work the iliacus and sartorius more than sit-ups do, and sit-ups the rectus femoris. A crunch works none of them: Andersson 1997, doi 10.1007/s004210050135.
// - The brachioradialis works in a curl with any grip: Coratella 2023, doi 10.3390/sports11030064. It is a main muscle where the grip takes work off the biceps.
// - The serratus works hard in a push-up, hardest in a push-up plus: Calatayud 2014, doi 10.3810/psm.2014.11.2097, Ludewig 2004, doi 10.1177/0363546503258911.
//   It also turns the shoulder blade up when the arms go overhead. Nothing was found that measures it in a pullover, so it isn't named there.
// - Lifting the head back works the splenius and semispinalis, not the traps: Conley 1997, doi 10.1007/s004210050186.
const QUADS = ['rectus-femoris', 'outer-quad', 'inner-quad'], HAMS = ['outer-hamstring', 'inner-hamstring'];
const RAISE = /leg[- ].*raise|knee raise|hanging pike|leg pull|pull-in|tuck reverse crunch/, CRUNCH = /crunch|^curl-up|^quarter sit-up|fallout/, LEGS_MOVE = /reverse|bicycle|tuck|groin|jack/;
const OVERHEAD = /press|jerk|thruster|overhead carry/, GRIPPED = /deadlift|rack pull|shrug|kettlebell.*(swing|clean|snatch)|power clean|snatch|dumbbell clean$|clean and press/, NOT_GRIPPED = /^band|gripless|front squat/;
const STRAIGHT = /straight-arm|straight arm|lever$|pullover|scapula/; // the elbow doesn't bend
const CLEAN = { main: HAMS, help: ['glute-max', ...QUADS, 'upper-traps', 'front-delts', 'forearms'] };
const AS_DONE = { // filed under a muscle that isn't what moves the weight
  '0518': CLEAN, '0526': CLEAN, '0525': CLEAN,
  1421: { main: ['triceps'], help: ['mid-chest', 'lower-chest', 'front-delts', 'serratus'] },
  2133: { main: ['forearms', 'upper-traps'], help: [...QUADS, 'glute-max', 'upper-calf', 'lower-calf', 'upper-abs', 'lower-abs', 'obliques'] },
  '0399': { main: ['forearms', 'forearm-extensors'], help: [] },
};
function wrist(n) {
  if (/roller/.test(n)) return { main: ['forearms', 'forearm-extensors'], help: [] };
  if (/supination/.test(n)) return { main: ['forearm-extensors'], help: ['biceps'] }; // the supinator lies among them
  if (/reverse|palms down/.test(n)) return { main: ['forearm-extensors'], help: [] };
  return { main: ['forearms'], help: /neutral/.test(n) ? ['forearm-extensors'] : [] };
}
export function finer(id, name, target, main, help) {
  const n = name.toLowerCase();
  if (AS_DONE[id]) return AS_DONE[id];
  if (target === 'forearms' || /wrist curl/.test(n)) return wrist(n);
  const drop = (...out) => { help = help.filter((m) => !out.includes(m)); }, add = (...more) => { help = [...help, ...more]; };
  if (target === 'biceps') {
    const over = /reverse|zottman/.test(n);
    if (over || /hammer/.test(n)) main = [...main, 'brachioradialis']; else add('brachioradialis');
    if (over) add('forearm-extensors');
  }
  if (['lats', 'upper back'].includes(target) && help.includes('biceps') && !STRAIGHT.test(n)) add('brachioradialis'); // the elbow bends
  if (target === 'abs') {
    if (RAISE.test(n)) { main = [...main, 'hip-flexors']; drop(...QUADS); } else if (CRUNCH.test(n) && !LEGS_MOVE.test(n)) drop('hip-flexors', 'rectus-femoris');
  }
  if (/push-up plus/.test(n)) main = [...main, 'serratus'];
  else if ((/push-up/.test(n) && ['pectorals', 'triceps'].includes(target)) || (OVERHEAD.test(n) && target === 'delts')) add('serratus');
  if (GRIPPED.test(n) && !NOT_GRIPPED.test(n)) add('forearms');
  if (/gripless/.test(n)) drop('forearms');
  if (/sumo|cossack|lateral lunge/.test(n)) add('inner-thigh');
  return { main, help };
}

// Not in the dataset, written for kaeji. Their ids start with "kj-", and like the others they never change.
export const OWN = [
  { id: 'kj-tibialis-raise', name: 'Tibialis raise', kit: 'Bodyweight', main: ['tibialis'], help: [], aka: ['toe raise', 'shin raise', 'wall tibialis raise'] },
  { id: 'kj-tib-bar-raise', name: 'Tib bar raise', kit: 'Other', main: ['tibialis'], help: [], aka: ['tibialis bar', 'weighted tibialis raise'] },
  { id: 'kj-band-toe-raise', name: 'Band toe raise', kit: 'Band', main: ['tibialis'], help: [], aka: ['band dorsiflexion', 'ankle dorsiflexion'] },
  { id: 'kj-cable-hip-flexion', name: 'Cable hip flexion', kit: 'Cable', main: ['hip-flexors'], help: ['rectus-femoris'], sided: true, aka: ['cable knee raise', 'cable knee drive'] },
  { id: 'kj-band-knee-raise', name: 'Band standing knee raise', kit: 'Band', main: ['hip-flexors'], help: ['rectus-femoris'], sided: true, aka: ['band hip flexion', 'psoas march'] },
  { id: 'kj-kettlebell-knee-raise', name: 'Kettlebell standing knee raise', kit: 'Kettlebell', main: ['hip-flexors'], help: ['rectus-femoris'], sided: true, aka: ['kettlebell hip flexion'] },
  { id: 'kj-cable-serratus-punch', name: 'Cable serratus punch', kit: 'Cable', main: ['serratus'], help: ['front-delts'], sided: true, aka: ['cable punch', 'scapular protraction'] },
  { id: 'kj-dumbbell-serratus-punch', name: 'Dumbbell serratus punch', kit: 'Dumbbells', main: ['serratus'], help: ['front-delts'], aka: ['lying serratus punch', 'scapular protraction'] },
  { id: 'kj-wall-slide', name: 'Wall slide', kit: 'Bodyweight', main: ['serratus'], help: ['lower-traps', 'front-delts'], aka: ['serratus wall slide', 'scapular wall slide'] },
  { id: 'kj-dead-hang', name: 'Dead hang', kit: 'Bodyweight', main: ['forearms'], help: ['lats'], aka: ['bar hang', 'passive hang'] },
  { id: 'kj-plank', name: 'Plank', kit: 'Bodyweight', main: ['upper-abs', 'lower-abs'], help: ['front-delts', 'lower-back'], aka: ['front plank', 'forearm plank'] },
  { id: 'kj-wall-sit', name: 'Wall sit', kit: 'Bodyweight', main: ['rectus-femoris', 'outer-quad', 'inner-quad'], help: ['glute-max'], aka: ['wall squat hold', 'wall chair'] },
  { id: 'kj-hollow-hold', name: 'Hollow hold', kit: 'Bodyweight', main: ['upper-abs', 'lower-abs'], help: ['hip-flexors', 'rectus-femoris'], aka: ['hollow body hold', 'hollow rock hold'] },
  { id: 'kj-plate-pinch', name: 'Plate pinch', kit: 'Other', main: ['forearms'], help: [], aka: ['pinch grip', 'pinch hold'] },
  { id: 'kj-band-finger-extension', name: 'Band finger extension', kit: 'Band', main: ['forearm-extensors'], help: [], aka: ['finger extensor band'] },
  { id: 'kj-neck-curl', name: 'Neck curl', kit: 'Other', main: ['neck-front'], help: [], aka: ['neck flexion', 'plate neck curl'] },
  { id: 'kj-neck-extension', name: 'Neck extension', kit: 'Other', main: ['neck-back'], help: [], aka: ['plate neck extension'] },
  { id: 'kj-side-neck-raise', name: 'Side neck raise', kit: 'Other', main: ['neck-front', 'neck-back'], help: [], sided: true, aka: ['lateral neck flexion', 'side neck flexion'] },
  { id: 'kj-neck-harness-extension', name: 'Neck harness extension', kit: 'Other', main: ['neck-back'], help: [], aka: ['neck harness'] },
];

// One dumbbell, held in one hand or in both, rather than one in each: by its name, else by how the dataset says to do it.
const ONE_NAME = /one[- ]arm|one hand|goblet|pullover|concentration|single-leg calf|side bend|pull through|single extension/i, TWO_TEXT = /dumbbells|dumbbell in each|each hand/i, ONE_TEXT = /\b(a|one|the) dumbbell\b/i;
export function usesOne(name, how = '') { return ONE_NAME.test(name) || (!TWO_TEXT.test(how) && ONE_TEXT.test(how)); }

// Done with one arm or leg and then the other, where the name doesn't say so. Picked by hand from how the dataset says to do it.
const SIDED = new Set(('0976 2414 1631 0152 0297 0403 0418 ' // concentration curls and extensions
  + '0860 0202 0216 0222 0221 0223 0228 1437 0863 1735 1673 0402 0407 3664 1742 0517 0524 0525 0544 0551 0554 3007 0850 '
  + '0007 0023 0148 0149 0518 0519 0520 0521 0522 0526 0571 0968 1332 2287').split(' ')); // alternating ones

// Done with two kettlebells, or a cable in each hand, where one is the usual. Picked by hand from the name and how the dataset says to do it.
const TWO = new Set(('0527 0528 0529 0530 0547 0553 1345 1438 ' // kettlebells
  + '0153 0154 0155 0158 0170 0171 0179 0185 0188 0225 0227 0240 1269 1270').split(' ')); // cable flys and crossovers

export function buildExercise(x, popular = POPULAR.find((p) => p[0] === x.id)) {
  const name = popular ? popular[1] : tidyName(x.name);
  let main = [x.target, ...(ALSO_MAIN[x.id] || [])].flatMap((m) => partsOf(m, x.name, x.target));
  let help = [...new Set(x.secondary_muscles.flatMap((m) => partsOf(m, x.name, x.target)))];
  // The dataset never names teres major. It works with the lats in every pulldown and row, so it helps wherever they lead.
  if (x.target === 'lats') help.unshift('teres-major');
  ({ main, help } = finer(x.id, name, x.target, main, [...help]));
  const out = { id: `ex-${x.id}`, name, kit: /^lever /.test(x.name) ? 'Machine' : KIT[x.equipment] || 'Other', main, help: [...new Set(help)].filter((m) => !main.includes(m)) };
  if (out.kit === 'Dumbbells' && usesOne(name, x.instructions?.en)) out.one = true;
  if (TWO.has(x.id)) out.two = true;
  if (SIDED.has(x.id)) out.sided = true;
  const aka = popular ? popular.slice(2) : [];
  if (aka.length) out.aka = aka;
  return out;
}

export function buildAll(raw, own = []) {
  const rank = new Map(POPULAR.map((p, i) => [p[0], i])), seen = new Set(), out = [];
  const list = raw.filter((x) => rank.has(x.id) || !skip(x));
  for (const x of raw) if (rank.has(x.id)) seen.add(tidyName(x.name).toLowerCase()); // "Dumbbell hammer curl v. 2" is the popular "Hammer curl" again
  const at = (x) => rank.get(x.id) ?? Infinity;
  // Popular ones first, then by name. Where two end up with the same name, the first stays.
  const all = [...list.map((x) => [at(x), buildExercise(x)]), ...own.map((e) => [Infinity, e])].sort((a, b) => (a[0] === b[0] ? a[1].name.localeCompare(b[1].name) || a[1].id.localeCompare(b[1].id) : a[0] - b[0]));
  for (const [, e] of all) {
    const k = e.name.toLowerCase();
    if ((seen.has(k) && !rank.has(e.id.slice(3))) || !e.main.length) continue;
    seen.add(k); out.push(e);
  }
  return out;
}

async function main() {
  const list = buildAll(JSON.parse(await readFile(RAW, 'utf8')), OWN);
  await writeFile(OUT, `// Generated by scripts/build-exercises.mjs from hasaneyldrm/exercises-dataset, with kaeji's own (ids with "kj-") and its finer muscles. Don't edit by hand.
// ${list.length} exercises. The first ${POPULAR.length} are the popular ones, in the order they are offered. main and help are part ids from src/data/muscles.js. one: done with one dumbbell, not two. two: done with two kettlebells or cables, not one. sided: one side at a time, where the name doesn't say it.
export const CREDIT = 'Exercise names, equipment and muscle groups from Exercises Dataset, © 2026 Hasan Emir Yıldırım, MIT licence.';
export const POPULAR_COUNT = ${POPULAR.length};

export const EXERCISES = [
${list.map((e) => JSON.stringify(e)).join(',\n')},
];
`);
  console.log(`${list.length} exercises`);
}
if (import.meta.url === `file://${globalThis.process?.argv[1]}`) await main();
