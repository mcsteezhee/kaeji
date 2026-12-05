# Kaeji

Body-composition tracker as an offline web app (PWA). Log your weight daily or weekly, take tape measurements (neck and waist, plus hip for women) on your measurement day, and Kaeji works out **body fat %**, **fat mass** and **lean mass** with the US Navy method, then charts them over time.

## What it does

- **Today:** your body fat with its category, the fat/lean split, this week's weigh-ins (tap any day to fill it in), weekly average, progress since you started, weekly pace, FFMI, and a body-fat goal with goal weight and an estimated date.
- **Trends:** weekly or daily view, 1M–All ranges, any combination of metrics. *Values* mode shows each scale in its own panel on a shared timeline. *Change %* mode overlays everything on one axis so you can see body fat, fat mass and lean mass move together. Drag to read values; a table view is available.
- **History:** every week with its averages. Add or edit any past day, or back-fill a whole week at once.
- **Settings:** sex, height, units (kg/cm or lb/in), weigh-in and measurement routine, which weight feeds fat/lean mass (week average, 7-day rolling, or same day), formula variant, CSV import/export, full backup and restore.
- **Refresh button** (top right): checks for a new version and reloads. You never need to re-add the app to your home screen.

## Maths

- Men: `BF% = 495 / (1.0324 − 0.19077·log10(waist − neck) + 0.15456·log10(height)) − 450`
- Women: `BF% = 495 / (1.29579 − 0.35004·log10(waist + hip − neck) + 0.22100·log10(height)) − 450`
- Fat mass = weight × BF% · Lean mass = weight − fat mass. By default, weight is the average of that week's weigh-ins.

## Privacy

No server, no database. Vercel only hosts the static files. All data is stored in the browser's localStorage on your device. Export backups from Settings.

## Develop and deploy

No build step: `python3 -m http.server 8765`, then open http://localhost:8765.

On every update, bump `VERSION` in `sw.js` and `APP_VERSION` in `js/app.js`, or installed apps keep the cached version. Deploy with `npx vercel deploy --prod --yes`.

**Never commit personal data.** `.gitignore` blocks Kaeji exports and `*.private.*` files.
