# Handoff: the top of Today

Agreed with the owner on 31 Dec 2026, on top of 1.78.0 (#109). Built in 1.79.0. The iPhone simulator and the Android emulator still have to be checked (Release, step 3). Follow `CLAUDE.md` throughout.

The look of the block was changed in 1.81.0: see `home-top-scale.md`, which wins over this file on layout, number and sizes.

**In this folder**
- `home-top-1-body-weight.webp`: body fat, losing weight, gaining weight, no goal, body fat not measured yet.
- `home-top-2-food-gym.webp`: food only, gym only, food and gym, first day, the longest pill ("Above average").
- `home-top-3-choose.webp`: weight only, the first body-fat reading, Settings on Automatic, calories chosen, Today after that.
- `home-top-4-close-up.webp`: the ten blocks at twice the size.
- The same, moving (needs the owner's Claude login): https://claude.ai/artifact/BquRYtvb24TDa1qQ2VwYHq, pages "White bar" and "Choose the top".

The drawings are a guide for look, order and wording. Where they differ from this file, this file wins. All numbers in them are made up.

## The idea

A much smaller black block with one number, for everyone, whatever they track. Today only people who log weight get one.

What the owner turned down, so don't bring it back: the ruler and the five-part gauge, lettering that changes with the level, a graph, body models, the logo, glows and patterns in the background, violet or other colours in the bar, a white number, red.

## The block

One layout for all: number and unit, a quiet label, a glass pill at the right, a thin bar, one line of small text.

| Shows | Number and label | Pill (what it opens) | Bar | Line under it |
|---|---|---|---|---|
| Body fat | 16.9% body fat | Level, with five marks and yours lit (`bfScale`) | fat lime, lean white | change this week · change since the first week in the range |
| Weight, with a goal | 78.1 kg weekly average | 3.1 kg to go (`goalW`) | way to the goal: white on grey | change vs last week · change since the first week in the range |
| Weight, no goal | same | Set a goal (`goalW`) | none | same |
| Weight, tracks body fat but has no reading yet | same | See your level, five unlit marks (log sheet with measuring, as the button there does now) | none | same |
| Food | 1,080 kcal left today | flame and days (`streak`) | eaten: white on grey | eaten · goal, or workouts this week if they also use the gym |
| Food, no calorie goal | 1,020 kcal eaten today | Set a goal (`target`) | none | the streak |
| Gym | 3 workouts this week | play mark and the next routine (same as Start on the Training card) | seven days, trained ones white | sets · what is up on last week, or last week's number while this one is behind |
| Nothing logged yet | Day 1 | Add weight, Add food or New routine: the first thing they picked | none | Your numbers show up here. |

- **Tapping the level opens today's "Body-fat categories" sheet exactly as it is.** The owner asked for no change there.
- Losing and gaining look the same: arrows stay neutral, no green or red.
- The first body-fat reading has nothing to compare: "First reading. Changes show from the next one."
- Goal reached: full bar, pill "Goal reached". Use the sums `weightGoalHTML` already has, so the bar and the goal card always agree.
- Over the calorie goal: "120 kcal over today", full bar. No workouts this week: 0.
- No streak: no flame. The pill is then "Add food".
- While a workout runs its card stays on top as now, and the gym pill is hidden.

### Sizes and colours (at 390 wide)

Since 1.81.0, with the scale digits of `home-top-scale.md`.

- Whole block: 152 high with a bar and 136 without, measured from the top of the page without the phone's status bar.
- Block: the same black as now (`--band`), light and dark. Rounded 24 at the bottom corners. No tape marks. 7 above the columns, 18 at the sides, 15 at the bottom.
- Two columns, 66 high and at least 8 apart. Left: the number and its unit, with the label under it. Right, lined up at the right edge: the pill, with the small lines at the bottom, 1 apart.
- Number: drawn as scale digits, 46 high, lime, parts that are off at 10%. No comma in thousands. Unit in `--sans`, 17px, 600, 78% wide, lime, 7 after the digits on the same bottom line. Label 12.5px, quiet.
- Pill: 26 high, fully round, 12px, 600, white text, 9 to 10px of space at the left and 8 at the right. `background: linear-gradient(180deg, rgba(255,255,255,.17), rgba(255,255,255,.05)); box-shadow: inset 0 0 0 1px rgba(255,255,255,.17), inset 0 1px 0 rgba(255,255,255,.22)`. No `backdrop-filter` needed. Small arrow at the end (b5b5b5). The area to tap is at least 44 high.
- The five marks: 3px wide, 3px apart, 6px high at 38% white. Yours is lime, 11px high.
- Bar: 12px under the columns, 4px high, 3px between parts. White is f3f3f3, grey is 22% white.
- Small lines: 12.5px, numbers in white. Whole sentences wrap to two lines.
- Must fit without wrapping or cutting numbers: 320 and 375 wide, pounds, two decimals, kilojoules, long routine names (cut these with …), and larger text on the phone. If it is too tight, the digits get smaller; the number is never cut or wrapped.

**Fat turns lime and lean white on this block only.** They are the other way round today, so change `--fat` and its partner where they are used on black, check every other place that shows both on black, and leave the charts and white cards alone.

## What shows, and choosing it

- New profile field, for example `top: null`. `null` is Automatic. It goes through backup and restore like the rest of the profile, and old profiles and backups get `null`.
- **Automatic:** the first they have of body fat, weight, food, gym. Body fat steps back to weight when the newest reading is more than 8 weeks old, and returns with the next one.
- **A choice always wins** over Automatic, also after a new body-fat reading. If the chosen one can't show (nothing logged, or body fat is switched off), use Automatic but keep the choice.
- Put this in `src/lib/` as pure functions with tests.
- **Settings:** a new first card, "Top of Today", as drawn: a live preview, then Automatic, Body fat, Weight, Calories left, Workouts, each with today's value. Those without data say "Not logged yet" and can't be picked. Radio buttons for screen readers.
- **Message:** the first time a body-fat reading takes the top from something else, show "Body fat now shows at the top" with a Change button that opens this card. Once ever, only on Automatic, and never just because the app was updated.

## The rest of Today

Nothing shows twice, and nothing goes missing:
- Food on top: the Calories card goes, and today's meals take its place ("Eaten today"). Otherwise the Calories card stays as it is.
- Gym on top: the Training card stays, without "This week: 3 workouts, 24 sets".
- Body fat measured but not on top: it gets a tile beside Weight.
- Everything else stays.

## Movement

Once, about a second, the first time a **new** number is on screen after logging. Never on opening the app, changing page or scrolling. If it was logged on another page, it plays on the next visit to Today, once.

- **Body fat and weight** settle like a scale: `end + a * exp(-3.4t) * cos(13t)`, t in seconds, until 1.25. `a` is 1.2 for body fat and 0.8 kg for weight (converted for pounds). The bar follows the number.
- **Food** counts from the old number to the new one in 0.9s, slowing down, with the bar and "eaten".
- **Gym** switches from 2 to 3 while that day fills in, in half a second (it rolled before 1.81.0).
- First day: still.
- Reduced motion: no movement. Screen readers hear only the final number. The width must not jump while it moves.
- Editing something old that doesn't change the number: no movement.

## Also check

- Swiping between Today, Food and Gym: the block shrinks and grows with the finger (`src/app/pager.js`), now with different heights.
- The blob keeps clear of the block and the names at the top (`src/features/pet/pet.js`).
- Black goes up behind the clock on Today for everyone now, also on the first day (`src/app/top-bar.js`, `topOf` in `render.js`).
- Remove the styles and code the old block leaves unused.

## Release

1. Build it on this branch as one release, 1.79.0 (or the next free number).
2. Tests for the maths and the choosing. Screen tests for all eight rows of the table, the setting, the message, and that movement only plays after logging.
3. `npm run check` and `npm run screens`, then the iPhone simulator with each kind of user, light and dark. Then the Android emulator: this is shared code.
4. Update `docs/handoff/look/look.md`: the top of Today, fat and lean on black, where lime goes.
5. Show the owner in the simulator. Open a pull request or merge only when they ask.
