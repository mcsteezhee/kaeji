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
| Header, every page | 111111 | 0c0c0c |
| Training's top block | dcdcdb | 232323 |

Data keeps its own colours, as before the new look: fat and lean mass, protein, carbs and fat, and every line in Trends (`PAL` in `src/app/metrics.js`). Don't turn these grey. On Home's black header, fat and lean use their brighter dark-mode colours in both modes.

## Where lime goes
- Your number: the main figure on Home, LEFT on Food, today's weight, and the outline and word of the body-fat pill.
- What you've done: ticks, workout days (a lime tick on black; in dark mode a black tick on lime), the range marker.
- The one thing to tap next: the + button and the save bar ("Log dinner").
- The icons in the + menu, lime on black.
- Lime is a fill under black text, or lettering on black. Never lime text on white.

## Buttons
- Main: solid black, white text. In dark mode, near-white with black text.
- Second: card colour with a solid 1.5px outline.
- Chosen tab or range: solid black (near-white in dark mode). The bottom bar's chosen tab in dark mode is 3a3a3a.
- Arrow buttons: card colour with a thin outline, not grey. On the black header, a see-through white with white icons.

## Training
Keep the 1.55.0 page as it is, with worked muscles in red. Only its stone block changes, from bluish to neutral.

## What goes
The lime header, thick black outlines, chunky shadows, lime meal tags and the glow.

## Not decided yet
- The app icon and the opening screen. Both still use the earlier lime (d4ff3a), so the phone's own launch screen runs into ours without a jump. Change them together: `08-splash.css`, `LaunchScreen.storyboard`, `capacitor.config.json` and the icons.
- Whether the blob character stays.
