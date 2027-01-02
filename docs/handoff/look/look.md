# Kaeji new look: Black and white, lime number

Chosen by the owner on 27 Dec 2026 and built in 1.56.0. Use these rules for anything new. The values are in `src/styles/01-base.css`.

**In this folder:** `light.webp` and `dark.webp`, pictures of the real app (Home, the + menu, Food, Trends, Training, a workout, logging food).

## What the owner wants
- Professional and elegant, not kiddish. Keep the fonts exactly as they are.
- Black and white, with lime only in small details. No deep green ("looks like environment app").
- Buttons must not look "drowned out" in the greys.

## Colours

| | Light | Dark |
|---|---|---|
| Page | f0f0f0 | 0c0c0c |
| Card | fcfcfc | 181818 |
| Quiet fill | e4e4e4 | 282828 |
| Text | 111111 | f3f3f3 |
| Quiet text | 636363 | 969696 |
| Lime | bcff00 | bcff00 |
| Top of Today | 111111 | 0c0c0c |
| Training's top block | dcdcdb | 232323 |

At the top of Today, fat is lime and lean white. In the charts it is the other way round: on dark cards fat is white and lean lime, on white cards black (111111) and a darker lime (6b9400), because white and lime don't show there. On Food, protein is teal, carbs amber and fat violet (`macColor` in `src/app/metrics.js`): never black, which is the calories. The lines on Trends have two sets of their own, at the top of `src/styles/13-trends.css`: weight is always the ink, the other measurements wine, grey and sky, and lifts blue, red, teal and amber. A colour stays with a line while it is on, and no line is lime.

## Where lime goes
- Your number: the main figure on Home, LEFT on Food, today's weight.
- What you've done: ticks, workout days (a lime tick on black; in dark mode a black tick on lime), the range marker.
- The mark or level in the pill at the top of Today, and the short line under the open page's name there (in dark mode, on every page).
- The one thing to tap next: the + button and the save bar ("Log dinner").
- The icons in the + menu, lime on black.
- Lime is a fill under black text, or lettering on black. Never lime text on white.

## Buttons
- Main: solid black, white text. In dark mode, near-white with black text.
- Second: card colour with a solid 1.5px outline.
- Chosen tab or range: solid black (near-white in dark mode). The bottom bar's chosen tab in dark mode is 3a3a3a.
- Arrow buttons: card colour with a thin outline, not grey.

## Top of the page
No logo inside the app. The date, Today / Calories / Training in the middle and a plain grey gear, on one 48px row that stays while scrolling. Black only on Today; every other page keeps its own colour, up behind the phone's clock too (`src/app/top-bar.js`). Food has its own date. Light or dark is chosen in Settings.

**The block on Today** (1.79.0, scale digits since 1.81.0, `src/features/today/top.js`): one lime number in the digits of a bathroom scale (drawn in `src/components/digits.js`, the parts that are off at 10%), its label under it, a glass pill and one or two small lines at the right, and a 4px bar under both (white on grey; body fat lime and white), the same for everyone. Plain black, no fade behind it. No ruler, gauge, logo, glow or pattern. These digits are only for this block; every other number keeps the number font. The number moves once after something new was logged, never otherwise. Which number it is can be chosen in Settings.

**The week's weights** (1.86.0, `docs/handoff/weight-week.md`): dates, a thin straight line and the numbers, in black and grey only. Today is a solid date and an open ring, never a lime circle. A missed day is a dashed +.

## Training
Its header has the page's own colour. Worked muscles stay red and the first page keeps its stone block, in neutral grey.

## What goes
The lime header, thick black outlines, chunky shadows, lime meal tags and the glow.

## Logo (chosen 31 Dec 2026)
- A leaning k drawn as one line, with a lime arm, flat cut ends and a curved slit under the arm. On its own on the icon; beside an upright "kaeji" on the opening screen. Source: `assets/icons/icon.svg`.
- The icon and the opening screen are true black (000000, since 1.103.0; 111111 looked grey against the edge of the phone), so the phone's own launch screen runs into ours without a jump. Change them together: `08-splash.css`, `LaunchScreen.storyboard`, `capacitor.config.json`, `ic_launcher_background.xml`, `index.html`, `manifest.webmanifest`, `top-bar.js` and the icons.

## Not decided yet
- Whether the blob character stays. Switched off since 1.78.1, see `TODO.md`.
