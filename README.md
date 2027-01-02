# kaeji

**Body fat from a tape measure, and a calorie calculator that uses your own AI.**

No frills. No BS. No account, no subscription. What you log stays on your phone.

**Live:** https://kaeji.vercel.app (add it to your home screen; it works offline)

## Why kaeji is different

- **Not an AI wrapper.** Most calorie apps resell an AI behind a subscription. Kaeji doesn't call any AI at all. You snap your meal in the AI app you already use (ChatGPT, Claude, Gemini or any other), paste its reply back, and kaeji reads one line from it. You keep your AI; kaeji just does the counting.
- **Body fat for the price of a tape measure.** The US Navy method turns neck and waist (plus hip for women) into body fat %, fat mass and lean mass. No smart scale, no clinic.
- **Calories in weeks, not days.** Go over on Monday and kaeji quietly lowers the rest of the week's goal so the week still adds up.
- **Nothing to sign up for.** No account. Everything you log lives in your browser's storage; export a backup whenever you like.

## What it does

- **Today:** body fat with its category, the fat/lean split, this week's weigh-ins (log weight and tape from here), today's calories, weekly average, progress, FFMI and goals.
- **Trends:** every measurement and every lift on one page. Switch on as many as you like: one shows its own scale, more lie over each other as % change (or in kg, when they are all weights) or get a row each. Drag to see what you weighed or lifted on any day, tap a line to pick it out. Lifts have a search and are sorted by routine. Lifts go by the heaviest set, an estimated 1RM or the total. A machine has a line for each gym, or one for all. The dates are 1M to all time, your own, or a training cycle. Under it: what a change was made of, the weekly pace, energy burned, strength for your weight, bests and sets per muscle. History of every week is under All readings.
- **Calorie calculator:** a daily goal (worked out with Mifflin-St Jeor or Katch-McArdle, from your own AI, or typed in), a countdown as you eat, and a weekly budget that balances a big day across the rest of the week.
- **The + button:** logs food, weight or a workout from any screen.
- **Food list:** search about 2,700 Singapore foods and drinks (hawker dishes, kopi and teh, snacks, basics) from HPB's SG FoodID, pick a portion, and log it. Change any food's calories and kaeji uses your numbers from then on. The list ships with the app, so search works offline. With internet, kaeji's food database is searched too.
- **Your AI, not ours:** food is logged through the AI app the user already has (ChatGPT, Claude, Gemini or any other). Kaeji copies a prompt, the user pastes the AI's reply back, and kaeji reads one line from it. Kaeji itself never calls an AI.
- **Training:** routines with your own names, last time's weights beside today's, a rest timer with an alert and free-text notes. Warm-ups have their own rest and count for nothing. The logbook has a line for each day, each lift has a chart, on assisted machines less help counts as better, and a body figure shows which muscles you train. About 1,180 exercises ship with the app; any of them can be changed, and you can add your own. A card on Home shows the week and what is next, and becomes the workout while one runs.
- **Settings:** profile, units, routine, formula, calorie and macro goals, CSV import/export, full backup and restore, light and dark mode.

## Maths

- Men: `BF% = 495 / (1.0324 − 0.19077·log10(waist − neck) + 0.15456·log10(height)) − 450`
- Women: `BF% = 495 / (1.29579 − 0.35004·log10(waist + hip − neck) + 0.22100·log10(height)) − 450`
- Fat mass = weight × BF% · Lean mass = weight − fat mass. By default, weight is the average of that week's weigh-ins.

## Privacy

What people log stays on the device, in the browser's localStorage, and nothing is tracked today. A scanned packet sends the number of its barcode; the camera's picture never leaves the phone. Otherwise the one thing sent is what is typed in the food search: those words go to kaeji's food database (Supabase, in Ireland) to find more matches, with the country (such as SG, from the phone's time zone) so that packaged foods sold there come first, and with no name or id. As with any website, the server sees the internet address the request comes from. Minimal usage tracking (active users, age band, gender) is planned: see `TODO.md`. Vercel only hosts the static files. Export backups from Settings.

## Project structure

Plain JavaScript modules and CSS, served as-is. There is no build step, so what is in the repo is exactly what runs.

```
index.html            app shell: loads the styles and src/main.js
sw.js                 service worker: offline cache (lists every file)
manifest.webmanifest  install metadata (name, icons, colours)
assets/
  fonts/              self-hosted Inter, Archivo, Martian Mono (+ licences)
  icons/              app icons
src/
  main.js             entry point: first render, splash, service worker
  app/                app-wide pieces
    state.js            profile, derived data, UI state, toast, update checks
    render.js           names at the top, current screen, bottom nav
    top-bar.js          colour behind the phone's clock
    events.js           every tap / change / submit, through one actions table
    sheets.js           bottom sheets
    pager.js            swiping between Today, Calories and Training
    swipe-back.js       iPhone: swiping back from the left edge
    android.js          Android app only: Back button, system bar colours
    metrics.js          the charted metrics, colours per theme, theme switch
    units.js            metric / imperial conversion and number formatting
  lib/                no UI: pure logic
    calc.js             US Navy maths, weekly averages, trends, dates
    store.js            localStorage (the only storage)
    foods.js            food list search, portions and the user's calorie edits
    pager.js            which page a swipe ends on
    training.js         exercises, sets, bests, timers and the training spreadsheet
    trends.js           the lines on Trends and what is worked out from them
  components/
    chart.js            the line-chart engine used by the week chart and Training (Trends has its own)
    figure.js           the body figure, front and back
    icons.js            UI icons and the custom nav icons
  data/foods.js       the starter food list (generated by scripts/build-foods.mjs)
  data/exercises.js   the exercise list (generated by scripts/build-exercises.mjs)
  data/muscles.js     the 37 muscles
  data/figure.js      where they are on the body's pictures (made by scripts/build-figure.py)
  features/           one folder per area of the app
    today/  trends/  food/  log/  learn/  settings/  onboarding/  training/
    food/online.js      searches the food database
    food/model.js       AI prompt, reply parser, BMR / target maths (tested)
    */__tests__/        unit tests next to the code they test
  styles/             CSS split by area, loaded in number order
tests/                project-level checks (offline cache, versions)
scripts/serve.mjs     local preview server
scripts/build-food-sources.mjs   foods from the US, Australia and the UK, for the food database only
scripts/fetch-sgfoodid.mjs, build-foods.mjs  download SG FoodID and build the food list
```

## Develop

You need Node.js 22.

```bash
npm install      # dev tools only: ESLint
npm run dev      # http://localhost:8765
npm test         # unit tests (node:test, no extra libraries)
npm run lint     # ESLint, including undefined-name checks
npm run screens  # main screens in WebKit, the iPhone engine (first: npx playwright install webkit)
```

CI runs lint, tests, the WebKit screens and an Android build on every pull request (`.github/workflows/ci.yml`), and an iOS build when the native project changes (`ios.yml`).

## Food list

`src/data/foods.js` is generated, not written by hand. It holds HPB's [Singapore Food Insights Database (SG FoodID)](https://pphtpc.hpb.gov.sg/web/sgfoodid), reused under its data licence, which asks for an attribution notice (under Sources and credits, at the bottom of Settings) and no suggestion that HPB endorses kaeji.

To refresh it:

1. `node scripts/fetch-sgfoodid.mjs` downloads every food to `data/raw/sgfoodid.json` (git-ignored). The site allows about 60 requests a minute, so this takes about 45 minutes. It resumes if stopped.
2. `node scripts/build-foods.mjs` writes `src/data/foods.js`. Other names people type (such as "CKT") live in `ALIASES` in that script.
3. Put the new date in `src/data/sources.js`. `npm run check` fails if you forget.

Each food's id is HPB's own code (`hpb-F05060020`), so ids stay the same between releases. A user's edits are stored apart from the list, in `foodEdits` (`{ [id]: { kcal, p, c, f } }`, only what they changed), and are included in backups. Logged food copies the numbers into that day, so editing a food never changes past days.

### The food database

The same list is also in Supabase, with foods from the US (USDA FoodData Central, without branded foods), Australia (AFCD) and the UK (CoFID). Those three are only there: the app never downloads them, just the matches of a search. This way foods can be added or corrected without a release. `src/features/food/online.js` asks it once typing stops. The phone's own matches show at once; the database's are then put among them, best match first, or below them once a food is ticked. On a near tie the foods of the person's own part of the world come first, going by the time zone, which is never sent itself. With no internet, or no answer in 4 seconds, the phone's list is all there is.

- `supabase/migrations/` holds the table, the search and the access rules. The key in the app can read the list and change nothing. Never put the secret key in this repo: it is public.
- `node scripts/build-foods-sql.mjs` writes `supabase/seed.sql` (git-ignored) from `src/data/foods.js`. `npx supabase db push --include-seed --remote` sends it and any new migration; add `--dry-run` to look first.
- `node scripts/build-food-sources.mjs --fetch` downloads the three other tables, checks them and writes `supabase/seed-sources.sql` (git-ignored), which the same push sends. Ids are each table's lasting codes. Put the new date in `src/data/sources.js`.
- Packaged foods from Open Food Facts are in a table of their own, `products`, as its licence (ODbL) covers that table and must not spread to the others: never mix them. `search_products` answers for it, and puts products sold in the person's country first. The app's key can't read the table itself. The cleaned list is not shared and never committed; how it was made is public in `open-food-facts.html` on the website, which the licence asks for. Change that page when the cleaning changes. The credit is under Sources and credits only, to keep the search clean; Open Food Facts prefers it on search screens too, so put it back there if they ask. `node scripts/build-products-sql.mjs <products.csv>` writes the seed files (git-ignored).
- `barcodes` holds more of Open Food Facts, for the scanner only (`find_barcode`): `node scripts/build-barcodes-sql.mjs <codes.csv>` writes its seed files (git-ignored). `src/lib/barcode.js` reads the stripes itself, so no scanning plugin is needed on iOS or Android.
- `src/data/zones.js` says which country a time zone is in (`scripts/build-zones.mjs`).
- Near spellings are compared with every food in the table. That is fine for thousands; before adding millions, give that part of `search_foods` an index too.

## Exercise list

`src/data/exercises.js` is generated too, from exercises-dataset (MIT, licence in `assets/licences/`; the credit is under Sources and credits in Settings). Only names, equipment and muscles are used, never its pictures. `scripts/build-exercises.mjs` says how to download the raw file and builds the list. What people change is kept apart from it, in `exEdits`, and a saved workout keeps each exercise's name as it was.

## Release

1. Bump the version in **three** places: `APP_VERSION` in `src/app/state.js`, `VERSION` in `sw.js`, and `version` in `package.json`. A test fails if `sw.js` and the app disagree.
2. Adding a file under `src/` or `assets/`? Add it to `ASSETS` in `sw.js`, or the installed app breaks offline. A test lists anything missing.
3. Merge to `main`; Vercel deploys it. `.vercelignore` keeps tooling and tests out of the deployment.

## iOS and Android apps

Both wrap this same web code with Capacitor. `ios/` and `android/` hold only the native projects; the web files are copied in and git-ignored.

```bash
npm run ios      # copies the app in and opens Xcode
npm run android  # the same for Android Studio
```

Run it again after changing the web code. (Xcode also copies it on every build; Android Studio doesn't.) CI compiles the Android app on every pull request. `src/app/android.js` handles Android's Back button and system bars. What is left before release is in [TODO.md](TODO.md).

## Towards the App Store

The code is laid out so it can be wrapped as a native app later (for example with Capacitor, which ships this same web code inside an iOS app). Things Apple will look at:

- **Real functionality** (guideline 4.2): a native wrapper should add something a website can't, such as Apple Health sync for weight, or reminders.
- **Privacy** (5.1): a privacy policy URL and an accurate privacy label. Kaeji collects nothing today. The planned usage tracking (see `TODO.md`) has to be declared in both.
- **Health claims** (1.4.1): body-fat and calorie numbers are estimates. The app already says so; keep that wording.

**Never commit personal data.** `.gitignore` blocks Kaeji exports and `*.private.*` files.
