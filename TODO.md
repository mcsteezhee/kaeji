# To do before the store releases

Found in the iOS check on 22 Dec 2026 (1.41.0) and put off on purpose. Work through these before the App Store or Google Play release.

## Backup and CSV export do nothing in the store apps

- **Problem:** `download()` in `src/features/settings/export.js` uses a download link. The website is fine, but the iOS app's web view ignores it: "Back up" says "Backup downloaded" and saves nothing (seen on iPhone and iPad simulators). Android does the same (checked on the emulator). All three exports use it: backup, measurements CSV, food CSV.
- **iOS fix, ready:** local branch `claude/ios-backup-share` (commit "Save backups and CSV exports through the share sheet in the iOS app") uses `navigator.share` with a file. The share sheet opened with the right file in the simulator; finishing a save and restoring from it is untested.
- **Android:** its web view has no `navigator.share`. Use `@capacitor/filesystem` (write to the cache folder) with `@capacitor/share`. That pair also works on iOS, so it could replace the branch above.

## Storage can be cleared by the phone

- **Problem:** everything is in `localStorage` (`src/lib/store.js`). In a store app the phone may clear it when space runs low, and with backups broken there is no way back.
- **Idea:** keep the data in native storage (`@capacitor/preferences`, or a file through `@capacitor/filesystem`) in the store apps, and `localStorage` on the website. Native reads are async, so `load()` has to finish before the first render. Copy existing `localStorage` data across once.
- **Decide too:** Android's `allowBackup` is on (Capacitor's default), so Android may include app data in the user's own Google backup, as iCloud does on iPhone. Check this against the privacy wording.

## Settings wording in the store apps

- "Kept only in this browser on this device" should not say browser.
- "Check for updates", its note about the home screen, and the refresh button at the top only reload the app. Hide them; the stores handle updates.
- `appMeta()` reports "browser" in feedback emails; it should say it is the app.

## Android display glitch on the food page (open)

- **Seen:** on the Android 17 emulator (web view 145), parts of the background around the cards on the calorie page are black or show pieces of other parts of the page. Steady, light mode, with both hardware and software graphics. Today and Trends measured clean.
- **Known:** the page itself paints correctly (a DevTools screenshot is clean), and a plain test page in the same web view is clean. Changing the layout moves the glitch. Repainting the background does not help. `will-change: transform` on `.view` clears it at the top of the page but not when scrolled, so it is not a fix.
- **Next:** try the same APK on a real phone or an Android 16 emulator, to learn whether it is kaeji or this emulator.
- Also seen once: a black screen on the first launch right after the emulator started. Five cold starts after that were fine.

## Test on real phones

- iPhone: Copy & open ChatGPT and coming back, the feedback email, an older iOS (15.4 is the minimum).
- Android: how swiping feels, coming back from the real ChatGPT app with a photo, the feedback email, and the display glitch below.

## Google Play release

- Signing key: create an upload key, keep it out of git and backed up.
- `versionCode` / `versionName` in `android/app/build.gradle`, and the iOS version, are still 1 / 1.0.
- Personal developer accounts made after 13 Nov 2023 need 12 testers for 14 days in a row before release.
