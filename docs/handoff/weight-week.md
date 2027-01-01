# Handoff: the week's weights as a line

Agreed with the owner on 1 Jan 2027, on top of 1.85.0 (#117). Built in 1.86.0. Checked here in Chromium only: what is left is under Release. Follow `CLAUDE.md` throughout.

Picture: `weight-week.webp`, from the built app: gaps, dark, five digits at 320 wide, measurement day at 320, last week, a wide window.

Drawings (needs the owner's Claude login): https://claude.ai/artifact/UZ3ZLbXqCPTTjqH4mnPEjR, the last row, "Just the average", version B1. Where they and this file differ, this file wins. All numbers in them are made up.

## What changed

The "Weight this week" card on Today (`weekStripHTML` and `daysHTML` in `src/features/today/today.js`, styles in `src/styles/03-today.css`). The card for the first weigh-in uses the same seven days.

From top to bottom: the title with "Average 78.3 kg" under it, the day letters, the dates, the line, the weights.

- **Line:** straight, from weight to weight, in the text colour. Dotted line: the week's average. It only compares days within the week and covers at least 0.6 kg, as the steps did.
- **Today:** its date in a solid box, an open ring on the line, its weight in bold. No lime.
- **Missed day:** a dashed + where the weight goes, and the line is dashed across the gap. Today without a weight: a solid +. Days to come: a dash, can't be tapped.
- **Tapping:** the whole column of a day is one button and opens that day, to add, change or delete. Earlier weeks: the arrow, as before.
- **No weights in the week:** no line, and the card is shorter.
- The measurement-day icon and the "Measure today" button stay.

**Gone:** the row with Avg, Days and vs last week. The average moved under the title and shows for everyone, also with the weight at the top of Today, because it explains the dotted line. The change on last week is still on the Weight tile, for the newest week only.

**Turned down, so don't bring back:** a lime circle for today, a big number for today in this card, a curved line, numbers around the line (five digits collide). The goal bar at the top of Today stays as it is.

## Release

1. Done: version 1.86.0, unit tests for the sums, a screen test for filling in a missed day, `npm run check`.
2. `npm run screens` in WebKit. It could not be installed where this was built. In Chromium everything passes except "tapping an amount selects all of it", which fails there without this change too.
3. iPhone simulator, light and dark: this week, a week with gaps, last week, two decimals over 100 kg, body fat on its measurement day, and the first weigh-in. Look at the dashed and dotted lines: they stretch with the screen (`vector-effect`).
4. Android emulator: this is shared code.
5. Pull request, every check green, merge, then the checks on `main` and the live version.

## Found on the way, fixed in 1.86.1

The goal bar always counted from the first week. Someone who went from 82 down to 75 and then set a goal of 78 was told "Goal reached" at once. Agreed with the owner on 1 Jan 2027 (`goalStart` in `src/lib/top.js`): a goal counts from the weekly average on the day it is set. Moving it on the way, in the same direction, keeps the start. A reached goal, or the other direction, starts again. Goals from before this go on counting from the first week until they start again.
