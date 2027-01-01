# Handoff: the new Home, with What's moving

Agreed with the owner on 1 Jan 2027, against 1.95.0. Nothing is built yet. Follow `CLAUDE.md` throughout.

Pictures (drawings, not the app; all numbers are made up):

- `home-moving-1-light.webp`: Home, Edit with everything open, Edit with Lifts folded, Edit with a date picked
- `home-moving-2-dark.webp`: Home and Edit in dark
- `home-moving-3-cases.webp`: five pinned, nine pinned, and the Calories card in each case

Drawings to tap through (needs the owner's Claude login): https://claude.ai/artifact/UruguZX7aZfiYKytkQTcJ1, the page "Home A, cobalt". Where they and this file differ, this file wins.

## Home, from top to bottom

1. The black top block, as it is. Only its "since" date changes, see Dates.
2. Calories
3. Next workout
4. Weight this week
5. What's moving
6. The US Navy method

As they are now: a running workout stays at the top, the first-use screens, "Also in kaeji", and what changes when calories or the gym is at the top (`eatenTodayHTML`, the quiet training card).

**Leaves Home:** the four tiles, the Progress card, the goal card, the logo, "kaeji, like kg", "What you log stays on this device", Share feedback and Report a problem. The last three are in Settings already. FFMI moves to Trends, under the measurements.

### Calories

The card as it is, with protein, carbs and fat under the bar: "57 of 150 g" with a goal for it, "57 g" without. Without a calorie goal: "1,020 kcal eaten" and no bar. No macro row when the food has calories only. The flame stays. The bar stays black; the three dots use `macColor`.

### Next workout

Title "Next workout", at the right the training cycle and its week. Then the routine's picture, its name, "Last time: squat 120 kg × 8" and Start. Keep what the card can do today: choosing another routine, choosing the gym, opening the logbook.

### Weight this week

The line and its dots in cobalt. Today's dot is a small ring (radius 3.25, line 1.75, the card's colour inside), the other dots have radius 2.5. Today's date stays in its black box. The average moves to the right of the title. Keep the arrows to other weeks and the "Measure today" button, which the drawing leaves out.

### The US Navy method

For everyone, also those who use a scale or a scan. No line above the title. Title "The US Navy method", under it "Why a tape is the cheapest way, and how to measure". The tips for scales and scans stay reachable from Settings. Check what the guide's own button does for someone with a scale: it says "Log measurements" there.

## What's moving

Heading "What's moving", beside it "since 12 Oct", at the right "Edit".

**Without pins**, up to three lines: the goal, one body change, one lift. Only a change larger than the normal swing counts. "Holding steady" when nothing moves. The card is hidden with less than about three weeks of data.

**With pins**, any number. Pinned lines come first, in the order of the Edit list, and always show, also when steady. Up to three, kaeji fills the rest, skipping a kind that is pinned already (goal, body, lift).

**How they look**

- Up to three lines: a sentence, a small line under it, and the chart.
- Four or more: slim lines with name, small chart, number and change. The goal has no chart there.
- Eight or more: the first six, then "Show all 9" and "Show fewer".
- Long names of exercises wrap to two lines.
- A lift that began after the start date says so: "Since 27 Oct. Now 114 kg, 1-rep max", or a small "since 27 Oct" under its name in a slim line.
- Protein is always the last seven days, and says "Your goal is 150 g" only with a goal. The goal counts from its own start. Neither follows the start date.
- No pin icon on Home.
- Tapping the goal's line edits the goal (`openGoal`, `openGoalW`).

## Edit

A sheet with the title "What's moving" (20px) and Done. Keep the top low: padding 13px 18px 3px.

**Dates:** one row, 1M 3M 6M 1Y All and a calendar icon. The icon opens the phone's own calendar. A picked date takes the icon's place as a black "16 Nov". It always runs up to today.

- 3M to begin with. 1M to 1Y count back from today, so they move along each day. A picked date stays.
- Never before the first entry, and a picked date is at least a week ago.
- It sets the "since" of What's moving and of the top block. Trends keeps its own dates: neither changes the other.
- Home shows the date that was picked, and compares with the average of that week.

**The list:** Body, Lifts, Food and gym. Each has a count, an arrow, and "Pin all" or "Unpin all". Tapping the name folds a group. All are open at first, and what is folded is remembered. Folding doesn't change what is pinned. Each line has its name, its number now, and a pin: outlined when off, filled when on, and then the name is bold.

Everything that can be tapped is at least 44px high. No explaining text anywhere in the sheet.

In Trends, a small text link adds what is being looked at to Home: "Add to Home".

## Colours

- Cobalt `#0047AB`, in dark `#5C8FF2`, on Home's graphs only: the weight line, the small charts, the protein bars, the goal's ring.
- Buttons stay black (white in dark), and + stays lime. The pin is black, white in dark. Never red for a body that changes.
- The eight colours in Trends stay as they are.

**Turned down, so don't bring back:** a pin icon on Home, a boxed or coloured pin, green graphs, a large white dot for today, a date in a box of its own, text that explains pinning, one "Unpin all" for everything, always exactly three lines, "How kaeji measures body fat".

## Where it goes in the code

| What | Where |
| --- | --- |
| The order, and what leaves | `homeHTML`, `homeWeightHTML`, `tilesHTML`, `progressHTML`, `goalHTML`, `weightProgressHTML`, `weightGoalHTML`, `brandFoot`, `methodCard` in `src/features/today/today.js` |
| The estimated date of a goal | inside `goalHTML` and `weightGoalHTML`. Move the sum to `src/lib/` before the cards go |
| The "since" of the top block | `rangeBaseline` in `src/features/today/top.js`. It follows the dates of Trends (`src/features/trends/range.js`), so Home needs its own. Reuse `C.baselineWeek`, `rangeStart` and `firstDay` |
| Calories | `foodTodayHTML` in `src/features/food/food.js` |
| Next workout | `idleCard` in `src/features/training/card.js` |
| The line of the week | `.dl-w` and `.day .dp` in `src/styles/03-today.css` |
| What can be pinned, and its numbers | `bodyItems`, `liftItems`, `diff`, `withUnit` in `src/features/trends/items.js`. `liftItems` follows the "by" chosen in Trends: ask for `'max'` |
| Small charts | `spark` in `src/features/trends/chart.js` |
| The normal swing | `usualSwing` in `src/lib/trends.js` |
| A date input under an icon | `src/features/trends/dates.js`. On an iPhone, don't redraw the input while its calendar is open |
| The Navy card | `methodCard` in `src/features/learn/navy-guide.js`, `.ln-card` in `src/styles/09-learn.css` |

New: the choosing, the dates and the folding as pure logic in `src/lib/`, and the card with its sheet in `src/features/today/`. Add new files to `ASSETS` in `sw.js`.

Keep the pins, the start date and the folded groups in `state.ui`, like the settings of Trends. A backup takes `ui` along with "Profile & settings"; check that restoring does too. A pin for something that is gone is skipped, not an error. Nothing leaves the device.

Remove what nothing uses any more, with its styles. `TODO.md` mentions `brandFoot`: update that line. `e2e/screens.mjs` waits for `.brand-foot`: have it wait for something that stays.

## Tests

- Choosing: no pins, one, three, four, eight; a pin that is steady; a pin for something gone; no goal; no protein goal; only weight; only gym; only food; under three weeks.
- Dates: each range, a picked date, one before the first entry, a year with no data in between, a lift that began later. Changing it leaves Trends alone, and the other way round.
- Folding leaves the pins alone.
- A backup and back keeps the pins and the date.
- A screen test: open Edit, pin a lift, fold Lifts, pick a date, and see them on Home after a reload.

## Release

1. Branch from `main`. The next version after the one on `main`, in the three places.
2. `npm run check` and `npm run screens`.
3. iPhone simulator, light and dark, also at 320 wide and with large text. Above all the calendar icon: it was never tapped on an iPhone.
4. Android emulator: this is shared code.
5. Pull request, every check green, merge, then the checks on `main` and the live version.
