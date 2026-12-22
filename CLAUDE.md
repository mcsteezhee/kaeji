# Working on kaeji

- No build step. Files in `src/` are served exactly as written, as ES modules. Don't add a bundler or framework without asking.
- Where things go: pure logic in `src/lib/` (no DOM), screens and sheets in `src/features/<area>/`, shared app plumbing in `src/app/`. Styles live in `src/styles/`, in number order.
- Tests sit next to the code in `__tests__/` folders and use `node:test`. Add one when you change maths or parsing.
- Before committing, run `npm run check` (lint + tests). Lint must stay at zero errors and zero warnings.
- Every release: bump `APP_VERSION` (src/app/state.js), `VERSION` (sw.js) and `version` (package.json). New files must be added to `ASSETS` in sw.js.
- Never commit personal data: exports and `*.private.*` files are git-ignored.
- All data stays on the device. Don't add network calls, analytics or accounts.
- iOS comes first. One `src/` serves iOS, Android and the website; never fork it. An Android fix must not change how iOS looks or behaves: keep it small and in `src/app/android.js` (or `android/`), behind the platform check. If Android can't be fixed without touching shared code, ask first.
- Check visible changes in the iPhone simulator before merging. If Android could be affected, check its emulator too.
- Never merge a pull request until every check has finished and passed (`gh pr checks <number>`). GitHub doesn't enforce this on the current plan, so check it each time. Don't skip or weaken a failing check to get it through.
- When asked to push and merge, check it yourself first, in this order: read the full diff, run `npm run check` and `npm run screens`, try the changed screens in the iPhone simulator (and the Android emulator if it could be affected), push, wait for every check to pass, then merge. After merging, confirm the checks on `main` and the live site's version. If anything fails or can't be tested, stop and say so instead of merging.
