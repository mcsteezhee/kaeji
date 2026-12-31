# Handoff: bathroom scale digits at the top of Today

Agreed with the owner on 31 Dec 2026, on top of 1.79.0 (#110). Built in 1.81.0. Follow `CLAUDE.md` throughout.

Picture: `home-top-scale.webp` (every use case, then the whole phone, light and dark). All numbers in it are made up. The third phone, with the grey fade, is the version that was turned down. Where the picture and this file differ, this file wins.

This changes only how the block looks. What it shows, the pills and what they open, the choice in Settings, and when the number moves all stay as `home-top.md` describes.

**Turned down, so don't bring back:** black glass or any other fade behind the block, a bigger black block, the giant poster number, and the list in `home-top.md`.

## Layout

At 390 wide the block is 152 high with a bar and 136 without (now 153 and 136), measured from the top of the page without the phone's status bar.

- Background: the same plain `--band` as now, light and dark.
- Two columns, 66 high, 7 below the names at the top, with 18 at the sides:
  - Left: the number and its unit at the top, the label under it at the bottom.
  - Right, lined up at the right edge: the pill at the top, the small lines at the bottom, one under the other with 1 between them.
- Bar: under both columns, 12 below them. Same bar as now. 15 of space under it, or under the columns when there is no bar.
- Label and small lines: size and colours as now.

## The digits

Drawn as SVG, so no new font. Put the drawing in one small function that takes the text and gives back the SVG. This is what made the picture, in a box 36 high that is then scaled to 46:

```js
const ON = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const T = 4.4, W = 20, H = 36, h = H / 2, g = 0.55; // thickness, width, height, middle, gap between parts
const hz = (y) => `${T / 2 + g},${y} ${T + g},${y - T / 2} ${W - T - g},${y - T / 2} ${W - T / 2 - g},${y} ${W - T - g},${y + T / 2} ${T + g},${y + T / 2}`;
const vt = (x, a, b) => `${x},${a + g} ${x + T / 2},${a + T / 2 + g} ${x + T / 2},${b - T / 2 - g} ${x},${b - g} ${x - T / 2},${b - T / 2 - g} ${x - T / 2},${a + T / 2 + g}`;
const PART = { a: hz(T / 2), g: hz(h), d: hz(H - T / 2), f: vt(T / 2, T / 2, h), b: vt(W - T / 2, T / 2, h), e: vt(T / 2, h, H - T / 2), c: vt(W - T / 2, h, H - T / 2) };
// One digit: all seven parts as polygons, lit ones at full strength and the others at 10%. The next digit starts W + 4.4 further on.
// The point: a square of 4.6 with corners of .8, at x - 1.6 and y H - 4.6. It moves the next digit on by 5.4.
// All of it leans: <g transform="translate(5) skewX(-7)">.
```

- Colour: `--volt`. Unlit parts: the same at 10%.
- Unit: `--sans`, 17px, 600, lime, 7 after the digits, on the same bottom line.
- No comma in thousands here: 1080, not 1,080. Everywhere else, the hidden heading included, keeps it.
- If digits, unit and pill don't fit, make the digits smaller. Never cut or wrap the number, and keep at least 8 between the unit and what is on the right. In the picture, "304.40 lb" beside "105.99 lb to go" just fits at 46.
- The values in the Settings list keep the normal number font. The preview above them shows the new block.

## Cases the picture doesn't show

- **Long sentences at the right** ("First reading. Changes show from the next one.", "Set a goal to see what's left."): too long for the right column on one line. Let them wrap to two lines, lined up at the right, clear of the digits and the label.
- **No pill** (gym on top while a workout runs): the small lines stay at the bottom right.
- **First day:** digits in place of the words "Day 1", which become the label. `0.0` and the unit when the first thing they picked is weight or body fat, `0` and the energy unit for food, `0` for gym. The small line and pill stay.
- **Zero:** 0 workouts, or 0 left, shows a single 0.

## Movement

Same moments and same sums as now: only after something new was logged.

- Weight, body fat and food redraw the digits as the number changes. The parts light up and go out; nothing slides. A digit is always equally wide, so the block must not jump.
- Gym: the digit switches to the new number while the day fills in. The rolling number goes, and so do its styles.
- Reduced motion: no movement. Screen readers still hear only the hidden heading; the SVG is `aria-hidden`.

## Watch out for

- Some screen tests read the number from the text inside `.h-num`. An SVG has no text. Give the tests something to read, such as a `data-` attribute with the number that is drawn, and keep what they check. Don't drop or loosen them.
- A new file needs a line in `ASSETS` in `sw.js`.
- Swiping between Today, Food and Gym (`src/app/pager.js`) shrinks and grows the block.
- Larger text on the phone, and 320 and 375 wide.

## Release

1. Start from the newest `main`, in one release with the next free version number.
2. Tests: the digit drawing (which parts are lit), and screen tests for the cases above.
3. `npm run check` and `npm run screens`, then the iPhone simulator for each kind of user, light and dark, then the Android emulator: this is shared code.
4. Update `look/look.md` and the sizes in `home-top.md`.
5. Show the owner in the simulator. Open a pull request or merge only when they ask.
