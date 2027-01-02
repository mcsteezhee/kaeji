# Working on kaeji

- No build step. Files in `src/` are served exactly as written, as ES modules. Don't add a bundler or framework without asking.
- Where things go: pure logic in `src/lib/` (no DOM), screens and sheets in `src/features/<area>/`, shared app plumbing in `src/app/`. Styles live in `src/styles/`, in number order.
- Tests sit next to the code in `__tests__/` folders and use `node:test`. Add one when you change maths or parsing.
- Before committing, run `npm run check` (lint + tests). Lint must stay at zero errors and zero warnings.
- Every release: bump `APP_VERSION` (src/app/state.js), `VERSION` (sw.js) and `version` (package.json). New files must be added to `ASSETS` in sw.js.
- Never commit personal data: exports and `*.private.*` files are git-ignored.
- What people log (weight, tape, body fat, food and later cycle and gym) stays on the device. No accounts.
- Food search sends the typed words to our Supabase food database (`src/features/food/online.js`) and, for packaged foods, the two-letter country worked out from the time zone (approved 1 Jan 2027), and for a scanned packet only the number of its barcode, never a picture (approved 1 Jan 2027). Nothing else. The app must keep working without it. Only the publishable key may be in the repo.
- Minimal usage tracking is planned, not built (see `TODO.md`). It may count active users and send an age band and gender, nothing else: never anything people log, an exact age, a name or an email. Ask before adding more to it, before adding any other network call, and before using an analytics or ads SDK.
- iOS comes first. One `src/` serves iOS, Android and the website; never fork it. An Android fix must not change how iOS looks or behaves: keep it small and in `src/app/android.js` (or `android/`), behind the platform check. If Android can't be fixed without touching shared code, ask first.
- Check visible changes in the iPhone simulator before merging. If Android could be affected, check its emulator too.
- Several sessions share this Mac. When a check is done, shut down the simulators and emulators you booted (`xcrun simctl shutdown <udid>`, `adb -s emulator-XXXX emu kill`), and only yours. Reuse one that's already running instead of booting another, and keep at most one iPhone and one Android up unless both sizes are needed.
- Never merge a pull request until every check has finished and passed (`gh pr checks <number>`). GitHub doesn't enforce this on the current plan, so check it each time. Don't skip or weaken a failing check to get it through.
- When asked to push and merge, check it yourself first, in this order: read the full diff, run `npm run check` and `npm run screens`, try the changed screens in the iPhone simulator (and the Android emulator if it could be affected), push, wait for every check to pass, then merge. After merging, confirm the checks on `main` and the live site's version. If anything fails or can't be tested, stop and say so instead of merging.
- Only notes changed (`.md` files at the top of the project, or `docs/`): `npm run screens` and the simulators can be skipped. GitHub skips its screen tests and Android build by itself (`.github/needs-app-checks.sh`), and shows them as skipped. Still read the diff, run `npm run check`, and wait for the other checks.
