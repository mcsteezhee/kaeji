# Working on kaeji

- No build step. Files in `src/` are served exactly as written, as ES modules. Don't add a bundler or framework without asking.
- Where things go: pure logic in `src/lib/` (no DOM), screens and sheets in `src/features/<area>/`, shared app plumbing in `src/app/`. Styles live in `src/styles/`, in number order.
- Tests sit next to the code in `__tests__/` folders and use `node:test`. Add one when you change maths or parsing.
- Before committing, run `npm run check` (lint + tests). Lint must stay at zero errors and zero warnings.
- Every release: bump `APP_VERSION` (src/app/state.js), `VERSION` (sw.js) and `version` (package.json). New files must be added to `ASSETS` in sw.js.
- Never commit personal data: exports and `*.private.*` files are git-ignored.
- All data stays on the device. Don't add network calls, analytics or accounts.
