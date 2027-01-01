# To do before the store releases

Found in the iOS check on 22 Dec 2026 (1.41.0) and put off on purpose. Work through these before the App Store or Google Play release.

## Before launch: data and the database, in this order (noted 2 Jan 2027)

Details are in the sections below.

1. [ ] **Keep logs safe on the phone.** See "Storage can be cleared by the phone".
2. [ ] **Make Back up and the CSV exports work in the store apps.** See "Backup and CSV export do nothing in the store apps".
3. [ ] **Move Supabase to a paid plan.** The free one pauses after about a week without use, and has 500 MB (about 255 MB used on 1 Jan 2027).
4. [ ] **Take the food list out of the app.** Only after the paid plan. See "Before launch: take the food list out of the app".
5. [ ] **Anonymous usage counts,** ready by launch so there are numbers from day one. See "Minimal usage tracking".
6. [ ] **Decide on food reports.** See "Food reports".

**Stays out of the database:**

- **The exercise list** (`src/data/exercises.js`). It is about 18 KB compressed, the Gym code reads it directly, and it has to work in a gym with bad signal. Videos or animations would be different: keep those in file storage and download them when an exercise is opened.
- **What people log.** Backup or sync through a server would need accounts and break the promise that logs stay on the device.

## Food reports: "this food is wrong" or "food missing" (idea, 2 Jan 2027, not approved)

- **Goal:** people help correct the food database, around launch.
- **Ask before building:** it sends something new, so it needs a yes first, and a change to the food search rule in `CLAUDE.md`.
- **Decide:** what a report holds (the food, what is wrong, perhaps the right numbers), with no name or id, and how spam is kept out.
- **Change with it:** the privacy policy, and the App Store and Google Play privacy forms.

## New look: icon, opening screen and blob

- The black and white look with lime details was built in 1.56.0. Its rules are in `docs/handoff/look/look.md`; follow them for new features.
- The logo, app icon and opening screen were done in 1.77.0. **Before release:** a trademark check of the logo and the name. **Still to decide:** whether the blob character stays. It is switched off since 1.78.1 (`BLOB` in `src/features/pet/pet.js`); all its code and tests are still there. If it comes back: since 1.81.0 it has no room to stand under a block with a bar at the top of Today.

## Backup and CSV export do nothing in the store apps

- **Problem:** `download()` in `src/features/settings/export.js` uses a download link. The website is fine, but the iOS app's web view ignores it: "Back up" says "Backup downloaded" and saves nothing (seen on iPhone and iPad simulators). Android does the same (checked on the emulator). All four exports use it: backup, measurements CSV, food CSV, training spreadsheet.
- **iOS fix, ready:** local branch `claude/ios-backup-share` (commit "Save backups and CSV exports through the share sheet in the iOS app") uses `navigator.share` with a file. The share sheet opened with the right file in the simulator; finishing a save and restoring from it is untested.
- **Android:** its web view has no `navigator.share`. Use `@capacitor/filesystem` (write to the cache folder) with `@capacitor/share`. That pair also works on iOS, so it could replace the branch above.

## Storage can be cleared by the phone

- **Problem:** everything is in `localStorage` (`src/lib/store.js`). In a store app the phone may clear it when space runs low, and with backups broken there is no way back.
- More serious since Training (1.51.0): a year of workouts could go.
- **Idea:** keep the data in native storage (`@capacitor/preferences`, or a file through `@capacitor/filesystem`) in the store apps, and `localStorage` on the website. Native reads are async, so `load()` has to finish before the first render. Copy existing `localStorage` data across once.
- **Decide too:** Android's `allowBackup` is on (Capacitor's default), so Android may include app data in the user's own Google backup, as iCloud does on iPhone. Check this against the privacy wording.

## Minimal usage tracking (decided 22 Dec 2026, not built)

- **Goal:** know how many people use kaeji, and roughly who, to show sponsors. Only active users, age band and gender. Never anything people log.
- **Idea:** the app sends "active today / this week / this month" once per period with the age band and gender. No user id is needed to count people that way.
- **Decide:** where the counts are kept (it could share the food search server), and whether it is opt-in. Some countries need consent first, and age and gender sit next to health data here.
- **Ask for the details:** age is only asked in the calorie goal, and sex only for body fat (it is male/female for the formulas, not gender). Offer "Prefer not to say".
- **Change before it ships:** "Your data stays on this device" (`brandFoot()` in `today.js`), "your data stays on your device" in `index.html`, the onboarding wording, the README, a privacy policy, the App Store privacy label and Google Play's Data safety form.

## Before launch: take the food list out of the app (decided 1 Jan 2027)

- **Goal:** new users no longer download `src/data/foods.js` (about 330 KB). Food search uses the food database only.
- **First:** move Supabase to a paid plan, as a paused database would then mean no food search at all.
- **Remove:** `src/data/foods.js`, its line in `ASSETS` (`sw.js`), and `loadFoods()` and the phone's own search in `src/features/food/list.js`. `scripts/build-foods.mjs` should then write the seed for Supabase directly, and `tests/foods-data.test.js` should check that.
- **Search without internet stops working.** Say so on the search page, and still offer recent foods, saved meals and "Enter manually".
- **Keep a copy of each food someone logs or corrects** on their phone, or changing its amount and their own numbers won't work offline. Logged days are safe: they already hold their own numbers. People who used the old list need this too.
- **Change with it:** the food search rule in `CLAUDE.md`, and "works offline" in the README.

## Food search in the store forms

- The words typed in the food search go to Supabase (1.84.0), and the country with them (1.92.0), with no name or id. Say so in the privacy policy, and check it against the App Store privacy label and Google Play's Data safety form.
- The free Supabase plan pauses a project that is not used for about a week. Move to a paid plan before the store release.
- **Barcode scanner:** it sends the barcode's number, never a picture. Both stores ask about the camera: it is only used to read barcodes, on the phone.

## After launch: a daily limit on food lookups (decided 1 Jan 2027, not built)

- **Why:** someone could spam the barcode scanner or the food search with a script and use up Supabase's monthly data (5 GB on the free plan). Lookups could then stop for everyone until the next month. It costs nothing on the free plan; on Pro, keep the Spend Cap on.
- **Idea, no accounts needed:** count lookups per internet address in the database, about 300 barcodes a day and more for typed searches. Keep it generous, as people on one network can share an address.
- **Ask before building:** it would store a scrambled address and a count, deleted every day. Say so in Settings.
- **If that isn't enough:** Apple's App Attest and Google's Play Integrity, which check that a request comes from the real app. They don't cover the website.

## Period in the + menu

- The menu lists it as "Coming soon" (`navHTML()` in `src/app/render.js`). Before the App Store release, build it or hide that line: Apple can reject apps that show unfinished features.

## Settings wording in the store apps

- "Kept only in this browser on this device" should not say browser.
- "Check for updates" and its note about the home screen only reload the app. Hide them; the stores handle updates.
- `appMeta()` reports "browser" in feedback emails; it should say it is the app.

## Android display glitch (very likely the emulator; confirm on a phone)

- **Seen:** on this Mac's Android 16 and 17 emulators, the background around the cards on the calorie page is black or shows pieces of other parts of the page. On Settings the header repeats or rows go missing, and Trends does the same at 320 wide.
- **Cause:** the emulator loses what is already drawn when the web view smooths curves (MSAA). On Android 16, starting the web view with `--gpu-rasterization-msaa-sample-count=0` makes all of these pages perfect (checked at 411 and 320 wide on 1.45.7); without it the glitch returns. kaeji's styles are not at fault.
- **To test on an emulator without it** (Google APIs image, not Google Play): `adb root`, then `adb shell "echo '_ --gpu-rasterization-msaa-sample-count=0' > /data/local/tmp/webview-command-line"`, and restart kaeji.
- **Seen again on 1 Jan 2027** (1.88.0, Android 17, 412 wide): after scrolling down Trends and picking a routine, the "Lifts" heading isn't drawn, though the page has it in the right place. Settings is worse. The same with the emulator's software graphics (`-gpu swiftshader`). That emulator is a Google Play image, so the setting above could not be tried.
- **Left to do:** look at the calorie page, Settings and Trends (pick a routine under Lifts) once on a real Android phone.
- **Tried and dropped:** `will-change` on `.view` leaves a stray strip between cards. On each card it clears the calorie page and Settings, but adds a glitch to Trends. It only moves the problem.
- Also seen once: a black screen on the first launch right after the emulator started. Five cold starts after that were fine.

## Check with fresh eyes (decided 25 Dec 2026, before the release)

- Run kaeji at the largest text sizes on the iPhone simulator and the Android emulator, and list what breaks.
- Try [mobile-agent-testers](https://github.com/pierridotite/mobile-agent-testers) once: AI testers that use the app like new users. Use a separate private repo and made-up data. Start with Android (iPhone runs use ten times the GitHub minutes). Its Android build uses Java 17 and kaeji needs 21, so give it a ready-made APK.

## Test on real phones

- iPhone: Copy & open ChatGPT and coming back, the feedback email, an older iOS (15.4 is the minimum).
- Android: how swiping feels, coming back from the real ChatGPT app with a photo, the feedback email, and the display glitch below.

## Google Play release

- Signing key: create an upload key, keep it out of git and backed up.
- `versionCode` / `versionName` in `android/app/build.gradle`, and the iOS version, are still 1 / 1.0.
- Personal developer accounts made after 13 Nov 2023 need 12 testers for 14 days in a row before release.

## If users dislike the new Log food flow

- It came in with #71 (1.47.0). The version before is 1.46.0.
- To undo: on a new branch, `git revert` that pull request's merge commit (`git log --oneline --grep "(#71)"`). Then set the version to the next new number, never back to 1.46.0, or phones may keep the old files. Logged food is not affected.
- Remove this note once the flow has settled.

## Rest alert with the phone locked (store apps)

- The beeps only work while Kaeji is on screen: a phone pauses it once it locks. The store apps can set a notification on the phone itself with `@capacitor/local-notifications` when a rest starts, and cancel it on skip, pause or a new time. Nothing leaves the device.
- It is a new package and needs permission to notify, so ask before adding it. The website can't do this without a server.

## Plans from your own AI (must have, decided 31 Dec 2026, not built)

- **Goal:** ask ChatGPT, Claude, Gemini or another AI for a training plan with a prompt Kaeji copies, paste the reply, check it, and it becomes routines. With weeks, it also becomes a training cycle.
- **Drawn:** https://claude.ai/artifact/AZwLKEhGwMuytgUEHCvDMc (the flow, three ideas for the plan page, the format and the prompt). No server or network call.
- **Format:** a `KAEJI PLAN` block of plain lines. Each day is written once, then only the weeks that change, and `END` shows that nothing was cut off.
- **New in the data:** target reps in a routine, and what changes per week in a cycle.
- **Decide first:** which plan page (A in words, B a sheet, C one week at a time), what happens after a missed week, and whether the prompt may include routines and recent lifts (left out for now).
- **Before the screens:** try the prompt in the real ChatGPT, Claude and Gemini.

## Training cycles, what is left

- Built in 1.67.0: a name and dates, used to look through the logbook. The one going on now is on the Gym page (1.68.0) and the Training card on Home (1.69.0).
- Still to do with the Gym trends: one lift with each cycle as a line of its own, all starting at week 1.

## Period tracker on Trends (when it is built)

- Draw the days as bands behind the lines in `src/features/trends/chart.js`: in `makeChart`, next to `grid`, with the same `X(day)` as everything else, and the same in each lane.
- Body weight often rises for a few days around a period. Say so in the note under the chart when one is in view, so it isn't read as fat gained.
- What is logged stays on the device, as everything else.

## Trends, what is left

- Assisted machines (more weight is more help) are left out of Trends. Their bests in Training are counted the wrong way round too: 35 to 20 kg of help should be a best.
- A switch between the tape and a scale is marked on the line, but the change in the list still runs across it.

## If Training has to come out again

- It came in with #77 (1.51.0). The version before is 1.50.0.
- To undo: on a new branch, `git revert` that pull request's merge commit (`git log --oneline --grep "(#77)"`). Then set the version to the next new number, never back to 1.50.0, or phones may keep the old files.
- Saved workouts stay in storage untouched and show again if Training comes back. Only restoring a backup or deleting all data with the older code would drop them.
- Remove this note once Training has settled.
