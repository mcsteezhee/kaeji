# kaeji

**Body fat from a tape measure, and a calorie calculator that uses your own AI.**

No frills. No BS. No account, no subscription, no ads, no tracking. Your data never leaves your phone.

**Live:** https://kaeji.vercel.app (add it to your home screen; it works offline)

## Why kaeji is different

- **Not an AI wrapper.** Most calorie apps resell an AI behind a subscription. Kaeji doesn't call any AI at all. You snap your meal in the AI app you already use (ChatGPT, Claude, Gemini or any other), paste its reply back, and kaeji reads one line from it. You keep your AI; kaeji just does the counting.
- **Body fat for the price of a tape measure.** The US Navy method turns neck and waist (plus hip for women) into body fat %, fat mass and lean mass. No smart scale, no clinic.
- **Calories in weeks, not days.** Go over on Monday and kaeji quietly lowers the rest of the week's target so the week still adds up.
- **Nothing to sign up for.** No server, no database, no analytics. Everything lives in your browser's storage; export a backup whenever you like.

## What it does

- **Today:** body fat with its category, the fat/lean split, this week's weigh-ins, weekly average, progress, FFMI and goals.
- **Trends:** weekly or daily charts over 1W, 2W, 3W, 1M, 3M, 6M, YTD, 1Y, all time or custom dates. *Values* shows each scale in its own panel; *Change %* overlays them. History of every week sits under Trends.
- **Calorie calculator:** a daily target (worked out with Mifflin-St Jeor or Katch-McArdle, from your own AI, or typed in), a countdown as you eat, and a weekly budget that balances a big day across the rest of the week.
- **Your AI, not ours:** food is logged through the AI app the user already has (ChatGPT, Claude, Gemini or any other). Kaeji copies a prompt, the user pastes the AI's reply back, and kaeji reads one line from it. Kaeji itself never calls an AI or any server.
- **Settings:** profile, units, routine, formula, calorie and macro targets, CSV import/export, full backup and restore, light and dark mode.

## Maths

- Men: `BF% = 495 / (1.0324 − 0.19077·log10(waist − neck) + 0.15456·log10(height)) − 450`
- Women: `BF% = 495 / (1.29579 − 0.35004·log10(waist + hip − neck) + 0.22100·log10(height)) − 450`
- Fat mass = weight × BF% · Lean mass = weight − fat mass. By default, weight is the average of that week's weigh-ins.

## Privacy

No server, no database. Vercel only hosts the static files. All data is stored in the browser's localStorage on your device. Export backups from Settings.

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
    render.js           header band, current screen, bottom nav
    events.js           every tap / change / submit, through one actions table
    sheets.js           bottom sheets
    metrics.js          the charted metrics, colours per theme, theme switch
    units.js            metric / imperial conversion and number formatting
  lib/                no UI: pure logic
    calc.js             US Navy maths, weekly averages, trends, dates
    store.js            localStorage (the only storage)
  components/
    chart.js            the line-chart engine used by Trends and the week chart
    icons.js            UI icons and the custom nav icons
  features/           one folder per area of the app
    today/  trends/  food/  log/  learn/  settings/  onboarding/
    food/model.js       AI prompt, reply parser, BMR / target maths (tested)
    */__tests__/        unit tests next to the code they test
  styles/             CSS split by area, loaded in number order
tests/                project-level checks (offline cache, versions)
scripts/serve.mjs     local preview server
```

## Develop

You need Node.js 22.

```bash
npm install      # dev tools only: ESLint
npm run dev      # http://localhost:8765
npm test         # unit tests (node:test, no extra libraries)
npm run lint     # ESLint, including undefined-name checks
```

CI runs lint and tests on every pull request (`.github/workflows/ci.yml`).

## Release

1. Bump the version in **three** places: `APP_VERSION` in `src/app/state.js`, `VERSION` in `sw.js`, and `version` in `package.json`. A test fails if `sw.js` and the app disagree.
2. Adding a file under `src/` or `assets/`? Add it to `ASSETS` in `sw.js`, or the installed app breaks offline. A test lists anything missing.
3. Merge to `main`; Vercel deploys it. `.vercelignore` keeps tooling and tests out of the deployment.

## Towards the App Store

The code is laid out so it can be wrapped as a native app later (for example with Capacitor, which ships this same web code inside an iOS app). Things Apple will look at:

- **Real functionality** (guideline 4.2): a native wrapper should add something a website can't, such as Apple Health sync for weight, or reminders.
- **Privacy** (5.1): a privacy policy URL and an accurate privacy label. Kaeji collects nothing, which makes this simple; keep it that way.
- **Health claims** (1.4.1): body-fat and calorie numbers are estimates. The app already says so; keep that wording.

**Never commit personal data.** `.gitignore` blocks Kaeji exports and `*.private.*` files.
