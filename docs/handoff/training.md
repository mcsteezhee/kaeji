# Handoff: Training

Agreed on 27 Dec 2026, on top of 1.50.0 (#76). Nothing is built yet: this branch only adds this folder. Follow `CLAUDE.md` throughout.

**In this folder**
- `training-1` to `training-5` `.png`: every screen, at 390 wide.
- `files/exercises.js`, `files/muscles.js`, `files/build-exercises.mjs`: finished, ready to move into the app (part 1).
- `files/prototype.html`: the mockup's source, for exact sizes, colours and wording. It runs only inside the mockup tool: read it, don't ship it or copy its structure.
- Clickable mockup (needs the owner's Claude login): https://claude.ai/artifact/MfrKoWRawt8RbzxHkUYdMT

The mockup is a guide for look, order and wording. Where it differs from this file or from how the app already works, this file and the app win. All numbers in it are made up.

## The idea

Log a workout as fast as in a spreadsheet, see last time's numbers beside today's, and see which muscles you train.

What the owner asked for, and has turned down:
- **Calm and grown-up.** White page, black buttons, thin lines. The owner found the first versions "too much lime", "kiddish" and "caveman-ish". So: no lime header here (the one page that differs from the rest), and volt only on worked muscles, ticks, the New best dot and the + button.
- **Simple weight and reps.** No plate drawings, no sliding tape, no plate calculator.
- **Own names.** Routines are called what the person types ("Back day"), never A, B, C.
- **Notes are free text,** and can be long. No suggested notes or pills.
- **Slim buttons.** 44 high, not taller.
- **Our own figure.** Never use the dataset's pictures or GIFs: they belong to Gym visual and are not licensed to us.

## Build it in three pull requests

One at a time, each working and released by itself. Show the owner each one in the simulator. Open a pull request or merge only when they ask.

1. **Data and storage.** The list, the muscles, the maths, storage and backup. The + menu's "Gym" becomes "Training", still "Coming soon". Nothing else shows.
2. **Log a workout.** Training home, routines, picking, own exercises, logging, finishing. The menu line starts to work.
3. **Look back.** Logbook, one lift, muscles, one muscle, spreadsheet export.

In 2, leave out tabs and links that lead to 3 (the Logbook and Muscles tabs, and tapping a muscle).

## Part 1: data and storage

### Move the files
| From `docs/handoff/files/` | To |
|---|---|
| `build-exercises.mjs` | `scripts/build-exercises.mjs` |
| `exercises.js` | `src/data/exercises.js` |
| `muscles.js` | `src/data/muscles.js` |
| `exercises-dataset-LICENSE.txt` | `assets/licences/exercises-dataset.txt` |

- `exercises.js` is generated: change the script and run it again, never the file. The script's header has the download command; the raw file is git-ignored.
- 1,168 exercises: `{ id: 'ex-0198', name, kit, main: [part ids], help: [part ids], aka? }`. The first `POPULAR_COUNT` are the popular ones, in the order to show before anyone searches.
- Show `CREDIT` in Settings beside the food list's, and keep the licence file: the MIT licence asks for both.
- **The muscle choices are the dataset's, on purpose.** Glutes lead in squats and Romanian deadlifts, and rows don't list the lats. The owner knows and said to keep it, because people can edit any exercise. Don't "correct" them.
- The dataset only knows broad muscles, so `partsOf()` picks the part from the exercise's name (incline → upper chest). Two additions of ours: teres major helps wherever the lats lead, and serratus is shown as obliques because the figure has no serratus.
- Left out: cardio, stretches, poses, and copies that differed only by camera angle or version.

### Storage (`src/lib/store.js`)
Add to `fresh()` and `replaceAll()`. `load()` already fills in what older data lacks. Don't change any existing key.

```js
routines: [{ id, name, exs: [{ ex, sets: 3, rest: 120, note: '' }] }],
workouts: { 'YYYY-MM-DD': [{ id, routine, name, gym, secs, note, exs: [{ ex, name, note, sets: [{ w, r }] }] }] },
exOwn:    [{ id: 'own-…', name, kit, main, help, count }],
exEdits:  { [exercise id]: { name?, kit?, main?, help?, count? } },   // only what was changed, like foodEdits
gyms:     [{ id, name }],
live:     null | { …a workout, start, pausedAt, pausedMs, restEnd, open, at: [a, b] },
```

- Weight is always stored in kg. Show and type it through `lib/units.js`, like body weight.
- `count`: `'wr'` weight and reps (the default), `'side'` weight per side, `'r'` reps only, `'t'` time held in seconds. `sets` keep `t` in place of `r` for time. From the list, Bodyweight exercises start as `'r'` and planks and holds as `'t'`. People can still add weight to them.
- A workout keeps the exercise's name as it was, so deleting or renaming one never breaks the logbook.
- `live` is saved on every change. If iOS closes Kaeji mid-workout, it is all there on reopening.

### Pure logic (`src/lib/training.js`, with tests)
- `exerciseOf(id)`: list, own and edits in one place. Unknown ids fall back to the saved name.
- `searchExercises()`: use `norm()` and the scoring in `lib/foods.js`; share it rather than copying. Search names, `aka`, equipment and muscle names. At most 40 results, then "Showing 40 of 212. Search or pick a part to narrow it down."
- `lastTime(ex, gym)`: the sets of the latest earlier session. For `Machine`, only from the same gym, because the same machine feels different elsewhere. Everything else: any gym.
- `isBest(session, earlier)`: heavier than ever before, or as heavy as the heaviest with more reps in one set. Never on the first session. Reps only: most reps. Time: longest. Machines are compared within the same gym.
- `muscleSets(workouts, from, to)`: each set counts 1 for every main part and ½ for every helping part.
- `oneRepMax(w, r)`: `w × (1 + r / 30)`, to the nearest 0.5; for one rep, the weight itself.
- `elapsed(live, now)` and `restLeft(live, now)`: worked out from saved times, never by counting ticks, or they stop when the phone locks.
- `trainingCsv()`: one row per set: date, routine, exercise, equipment, set, weight_kg, reps, seconds, gym, note.

### Backup (`src/lib/backup.js`)
Two new parts: "Workouts" (`workouts`) and "Routines and exercises" (`routines`, `exOwn`, `exEdits`, `gyms`). Never `live`. Merging keeps what is there and adds what is missing, by id. Older backups must still restore.

## Part 2: log a workout

### The + menu
- In `navHTML()` (`src/app/render.js`): **"Training"**, "Log a workout", `data-pm="training"`. With a workout running: "Back day, 24:10" as the second line. It opens the Training page. Add "training" to the +'s `aria-label`.
- Leave Period as it is. `e2e/screens.mjs` checks both "Coming soon" lines: update it for Training only.

### Training home (`ui.tab = 'training'`)
- Like Food: a back arrow to Home, and Home lit at the bottom. The mockup leaves the arrow out. White header with the thin grey tape edge.
- **Up next:** the routine done longest ago (never done comes first), its muscle groups, the figure with only main muscles lit, Start and Edit. With a workout running: "Continue workout".
- **This week:** follows `profile.weekStart`. Today has a ring; a day with a workout gets a small volt dot under it.
- **Routines:** tap to edit. No routines yet: one line, "Set up your first routine", and New routine as the black button.

### Routine
- The name is a large text field. It saves as you go; leaving an empty, unnamed one removes it. Named by nobody but filled: "Untitled".
- Each exercise: sets − / +, move up, remove (with Undo). Rest starts at 2:00; let people change it from the rest time shown while logging.
- Delete the routine at the bottom, with Undo. Past workouts stay.

### Pick exercises
- Search, then body part, then the finer part. Tick several, then "Add 3 exercises". The thumbnail opens the exercise guide.
- Thumbnails light only main muscles. The 40 rows each hold a figure: draw each part's path once (`<symbol>` and `<use>`) so scrolling stays smooth on an older iPhone.
- No match: "Create "…"", with the name carried over.

### Exercise guide, own and edited exercises
- Figure front and back, Main bright and Helping softer, with both listed.
- **Edit** opens the same form as "Your own exercise", filled in. It works on every exercise in the list and saves to `exEdits`. When something was changed, add "Back to the original".
- **Your own** says Yours on the list. Swipe it left there to delete it, or use its sheet in a routine or its form (since 1.82.0). Undo puts it back in every routine, and past workouts keep it.
- Tapping a muscle: once for main, twice for helping, a third time clears it. A name and one main muscle are needed. The parts are small, so also list them as buttons under the figure; that is what screen readers use.

### Logging
- One exercise open at a time. When its last set is ticked, the next opens.
- Untouched sets show last time's numbers in grey, or today's previous set once there is one. Ticking accepts them. Tapping "Last time" copies it.
- Tapping weight or reps opens our own number pad: two boxes, −5 −2.5 +2.5 +5 (reps: −1 +1), Next, then Done, which also ticks the set. In pounds: −10 −5 +5 +10. Never the phone's keyboard here.
- Ticking starts the rest bar: −15, +15, Skip. No sound or notification when it ends (that needs a plugin: ask first).
- **Note:** free text. "Show this every time" keeps it with the exercise in this routine; off keeps it with today. Earlier notes are listed under it.
- **Gym:** tap to switch, add or rename one. Only one gym, or none named: hide the line.
- Swap replaces the exercise in this workout, not in the routine.
- **Finish:** ticked sets only. "3 sets aren't ticked and won't be saved." Nothing ticked: offer to discard. The summary shows minutes, sets, total weight, muscles worked, and each best set against last time, with New best.
- After saving: Training home, and a toast with Undo. A workout belongs to the day it started.
- If sets, exercises or their order changed, ask once: "Update Back day too?" Yes or No.

## Part 3: look back

- **Logbook** (changed in 1.80.0): one routine at a time, a line for each of its last four workouts under every exercise, newest first, arrows for older ones. Always weight × reps: "80 × 8, 8, 7", or "60 × 10  70 × 8" when the weight changes. The best day says Best; one that isn't on the page is under the name. Warm-ups are left out until "Show warm-ups". "+5 kg" is newest against oldest shown. A missed exercise says "skipped". Tap a name for the lift. Tap a day for its sets and notes, and from there open that workout, to edit or delete it (with Undo).
- **One lift** (1.90.0): a name in the logbook has a small chart and an arrow, and opens the exercise: Heaviest set, Est. 1RM, Total, each with a line that explains it, on the chart of Trends (`src/features/trends/chart.js`). One workout: the number only. It opens on the cycle the logbook is in, else 3M, else All when there are fewer than two workouts in those. The dates show once the exercise is over a month old, and the list and the small chart follow them (`liftSpan` in `src/lib/trends.js`). "Compare with your weight" opens Trends with both.
- **Assisted exercises** (1.95.0): on 11 exercises the weight is help, so less is better (`helpsYou` in `src/lib/training.js`). A best, "2.5 kg less" and the charts go by the least help, and help isn't in a workout's total. The exercise page has Least help and, on the 8 machines where you lift all of yourself (`liftsSelf`), You lifted: your weight minus the help, for days with a weigh-in within a month. Trends goes by that too, and leaves the others out. Your own exercises say it with "The weight helps you" at the bottom of the form (`helps`).
- **Best since** (1.90.0): on the finish page and in that list, when nothing as heavy was lifted for three months. Not for a New best, and not on the first workout back.
- **Muscles:** last week, or last 4 weeks. Four shades, scaled to the most-trained part. What wasn't trained, then every part with its sets. Tap one for its page. Lowercase it in the sentence, but not in a list.
- **Save a copy:** Spreadsheet (`trainingCsv()`) and the full backup. Leave out "Bring in an old sheet" until the owner asks.

## Before this reaches the App Store or Google Play

From `TODO.md`, and more serious once workouts are in here:
- Exports and backups save nothing in the store apps.
- The phone may clear `localStorage`. A year of workouts could go.

The website can have Training first. Tell the owner before a store release if these are still open. When Training works, update "Gym and Period in the + menu" in `TODO.md`.

## Sizes (at 390 wide)

Page title 26, Up next 32, section headings 16, body 15, small text 13.5, never under 12.5. Weight and reps 21 in the row and 38 in the pad. Rows 56 to 68 high. Anything tapped is at least 44 high, and every field's text at least 16, or iOS zooms in. Side margin 20. Headings in Inter 700, numbers in Archivo at 82% width, 650 weight. Worked muscles `--volt`; helping `#95a94e` light, `#9db25a` dark; other muscles `#5b5e65` and `#6b6f77`; outline `#d3d5d9` and `#2a2c30`. Styles go in a new `src/styles/18-training.css`, linked from `index.html`.

## Easy to miss

1. All of it works offline, with no network calls and no new packages.
2. Everything people type goes through `esc()`: routine names, own exercises, notes, gyms.
3. Two workouts in one day, a workout across midnight, and starting one while another runs ("Continue" or "Finish it first").
4. The pad and rest bar sit above the home indicator, and nothing hides behind the + button.
5. Android's Back closes the pad or note first, then leaves the workout running.
6. Volt on white can't be read as text. It is only ever a fill, with ink on it or a thin dark ring.
7. Dark mode was drawn for logging only. Use the colour variables for the rest.

## Tests

- **Data:** ids unique, every part id exists, every exercise has a main muscle, no name twice, the credit is there. Follow `tests/foods-data.test.js`. For the script: `tidyName()` and `partsOf()`.
- **Logic:** `isBest` (heavier, same weight with more reps, same again, first session, another gym), `lastTime` across gyms, half sets, the timer through a pause and a locked phone, pounds there and back, the CSV with commas and quotes in a note.
- **Storage:** old data loads, old backups restore, merging adds without doubling.
- **`e2e/screens.mjs`:** make a routine, log it, finish, and see it in the logbook; reload mid-workout and carry on; edit a list exercise's muscles and see it on the figure; Undo after saving; every page fits 320 × 568, light and dark.

## Check

1. `npm run check` and `npm run screens`.
2. iPhone simulator, a small phone and one with a home indicator, light and dark: a whole workout, locking the phone during a rest, closing Kaeji mid-workout and reopening.
3. Android emulator: the same, plus its Back button.
4. Pounds, no routines, one exercise, a 60-character name, a very long note.

## Release and rollback

- Each pull request bumps the version in `src/app/state.js`, `sw.js`, `package.json` and its lock file, and adds new files to `ASSETS` in `sw.js`.
- Tell the owner each pull request's number, and add how to undo it to `TODO.md`, as was done for Log food (#71). Undoing the code must leave saved workouts in storage untouched.
- Delete `docs/handoff/` in the last pull request, not before.

## Not in this update

Cardio, stretches, supersets, how-to instructions, rest alerts, bringing in an old spreadsheet, sharing, accounts.

## Warm-ups (1.80.0)

- "Add warm-up" is above set 1, as many as wanted, and goes away once a set is done. They have a line like a set's, without a number.
- Their rest is 1:00 unless changed with the button beside them. It is kept in the routine, like the rest after a set.
- They come back next time with their numbers. Skipping them once doesn't lose them, skipping them twice in a row does.
- Saved beside the sets (`warm`), so totals, muscles, bests, charts and "Last time" never count them.
- With left and right apart, a warm-up is still one line.
- Not in it: warm-up weights worked out from the working weight, and other kinds of sets.
