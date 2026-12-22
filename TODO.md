# To do before the store releases

Found in the iOS check on 22 Dec 2026 (1.41.0) and put off on purpose. Work through these before the App Store or Google Play release.

## Backup and CSV export do nothing in the store apps

- **Problem:** `download()` in `src/features/settings/export.js` uses a download link. The website is fine, but the iOS app's web view ignores it: "Back up" says "Backup downloaded" and saves nothing (seen on iPhone and iPad simulators). Android is expected to do the same. All three exports use it: backup, measurements CSV, food CSV.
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

## Test on real phones

- iPhone: Copy & open ChatGPT and coming back, the feedback email, an older iOS (15.4 is the minimum).
- Android: everything. So far it has only been compiled. Look at Back, the status and navigation bars in both themes, the keyboard over sheets, the icon and splash, and swiping foods.

## Google Play release

- Signing key: create an upload key, keep it out of git and backed up.
- `versionCode` / `versionName` in `android/app/build.gradle`, and the iOS version, are still 1 / 1.0.
- Personal developer accounts made after 13 Nov 2023 need 12 testers for 14 days in a row before release.
