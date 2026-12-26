# Handoff: new Home, Trends and + layout ("layout F")

Agreed on 26 Dec 2026. Nothing is built yet: this branch only adds this handoff. Follow `CLAUDE.md` throughout.

- Picture: `docs/handoff/layout-f.png` (Home, + open, + then Food, Food page)
- Clickable mockup, bottom row "F" (needs the owner's Claude login): https://claude.ai/artifact/TGXfoeL2DqzazQW2SoyYJS

The mockup is a guide for layout. Where it differs from this file or from real app content, this file and the app win.

## The idea

Each thing has one job:

| | Job |
|---|---|
| Home | See today. Tap the Food card to open Food |
| Trends | See progress over time |
| + | Log something, from any page |
| Gear, top right | Settings |

## What to build

### 1. Bottom of the screen
- Remove the full-width bar. Home and Trends become a small floating group on the left. + floats on its own on the right, with clear space between.
- Home and Trends have an icon and a visible label. Home gets a new house icon in the `NAV` style (`src/components/icons.js`). Keep the name "Trends", not "Analytics".
- The tab you are on is quiet grey, not volt, so + is the only bright thing there. Trends stays lit on History too.
- + has no visible label. Its accessible name is "Log food or weight".
- Mockup sizes at 390 wide: group 64 high, 16 from the left, corner radius 22, white with a thin line and a soft shadow; + is 72 × 64, 16 from the right, radius 22, volt with the ink edge and hard shadow it has now. Both sit 24 from the screen's bottom edge. On iPhones with a home indicator, use the safe area and don't add 24 on top of all of it.
- Content scrolls behind them. Add a soft fade from the page background and enough space at the end of each page (`#app` padding in `01-base.css`).

### 2. The + menu
A stack above +, right-aligned. From the bottom up, so the most used is nearest the thumb:

1. **Food**, "Add what you ate": opens the Log food sheet, as now (`foodLog`)
2. **Weight**, "Add today's weigh-in": opens the weight sheet, as now (`log`)
3. **Gym**, "Coming soon"
4. **Period**, "Coming soon"

- Gym and Period are greyed with a dashed edge and do nothing. Use `disabled` buttons, and make sure press-and-slide can't light or choose them.
- Keep how + works today: tap then tap, or press, slide and let go; Escape and the dimmed area close it. While open, + shows ×, and the Home and Trends group is dimmed too.

### 3. The top
- A gear replaces the refresh button on every page and opens Settings (`I.settings` exists). Keep the light/dark button. "Check for updates" stays in Settings.
- Food and Settings get a back arrow to Home and their name as the title. Use an arrow with a shaft: Food's "previous day" button right below is a plain chevron, and two alike are confusing.
- Home stays lit on Food. Nothing is lit on Settings.

### 4. Names
- "Calorie calculator" becomes "Food" as the page title and in labels inside the app. "Today" becomes "Home" for the tab; the date in the header stays.
- The card on Home is headed "Food", with "1,680 kcal left" (or kJ: use `eU()`) and a chevron.
- Leave the README, the page description and onboarding wording alone: they describe the feature.

## Easy to miss

1. **Food must always be reachable.** With no calorie goal, the Home card opens the goal sheet instead of Food (`foodTodayHTML()` in `food.js`). That was fine with a Food tab. Now the card must always open Food; the Food page already offers "Set a calorie goal". Keep the streak flame on the card opening the streak.
2. **The menu's dimmed area is `position: fixed` inside `.nav`.** A `transform`, `filter` or `backdrop-filter` on `.nav` would trap it. One safe way: keep `.nav` as a see-through full-width container that ignores taps, with the group and + inside it taking them. That also keeps the selectors in `plus-menu.js`, `android.js` and the tests working.
3. **The blob** keeps clear of the bottom with `innerHeight - 120` in `pet.js`. Check that this still clears the floating buttons, with the home indicator too.
4. **The toast** sits at `92px` plus the safe area (`07-sheets.css`). It must clear + and the group, Undo included.
5. **The screen tests** open Food and Settings through `.nav [data-tab]` (the `tab()` helper in `e2e/screens.mjs`). Those buttons move, so update the helper: Food through its Home card, Settings through the gear. Don't weaken any test.
6. **`goBack()` in `android.js`** already goes from Food and Settings to Home. Update its comment, which says Today.

## Not in this update
- No Gym or Period page, data, Home card or Trends tab. Frames F5 and F6 in the mockup are for later.
- The "Weight this week" card stays as it is, with its week arrows and tappable days.
- No new network calls, frameworks or build step.

## Tests to add (`e2e/screens.mjs`)
- With no calorie goal, the Home card opens Food.
- The gear opens Settings, and the back arrow returns to Home.
- Gym and Period show "Coming soon", and tapping them or sliding onto them does nothing.
- The bottom group and + don't overlap at 320 wide, and the open menu fits a 320 × 568 screen.

## Check
1. `npm run check` and `npm run screens`.
2. In the iPhone simulator, on a small phone and one with a home indicator: Home, Food, Trends, History, Settings, + open, the Log food and weight sheets, a toast with Undo, and the end of each page. Do it in light and dark. Dark has not been designed: the group has to stand out on black, and + must stay the brightest thing.
3. The same main screens in the Android emulator, as shared code changes. Include its Back button and the + menu. The black background on some pages is a known emulator glitch (see `TODO.md`).
4. Weight-only mode, and a new user with nothing logged.

## Release
- Bump to 1.46.0 in `src/app/state.js`, `sw.js` and `package.json` (and its lock file). Add any new file to `ASSETS` in `sw.js`.
- Add to `TODO.md`: before the App Store release, build Gym and Period or hide their "Coming soon" lines. Apple can reject apps that show unfinished features.
- Delete `docs/handoff/` before merging.
- Show the owner the result in the simulator first. Open a pull request or merge only when they ask.
