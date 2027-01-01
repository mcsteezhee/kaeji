// Offline support. Bump VERSION on every deploy so installed apps download the new files.
const VERSION = 'kaeji-v1.86.1';
// Every file the app needs offline. tests/sw-assets.test.js fails if a file is missing here.
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/src/main.js',
  '/assets/body/back-red.webp',
  '/assets/body/back.webp',
  '/assets/body/front-red.webp',
  '/assets/body/front.webp',
  '/assets/fonts/archivo.woff2',
  '/assets/fonts/inter.woff2',
  '/assets/fonts/martian-mono.woff2',
  '/assets/icons/icon-180.png',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  '/assets/icons/icon.svg',
  '/src/app/android.js',
  '/src/app/events.js',
  '/src/app/metrics.js',
  '/src/app/pager.js',
  '/src/app/swipe-back.js',
  '/src/app/plus-menu.js',
  '/src/app/render.js',
  '/src/app/keyboard.js',
  '/src/app/sheets.js',
  '/src/app/state.js',
  '/src/app/top-bar.js',
  '/src/app/units.js',
  '/src/components/chart.js',
  '/src/components/digits.js',
  '/src/components/figure.js',
  '/src/components/icons.js',
  '/src/data/exercises.js',
  '/src/data/figure.js',
  '/src/data/foods.js',
  '/src/data/muscles.js',
  '/src/data/sources.js',
  '/src/lib/backup.js',
  '/src/lib/calc.js',
  '/src/lib/csv.js',
  '/src/lib/feedback.js',
  '/src/lib/cycles.js',
  '/src/lib/exercise-ai.js',
  '/src/lib/foods.js',
  '/src/lib/pet.js',
  '/src/lib/scale.js',
  '/src/lib/units.js',
  '/src/lib/streak.js',
  '/src/lib/pager.js',
  '/src/lib/notes.js',
  '/src/lib/store.js',
  '/src/lib/start.js',
  '/src/lib/top.js',
  '/src/lib/training.js',
  '/src/styles/01-base.css',
  '/src/styles/02-layout.css',
  '/src/styles/03-today.css',
  '/src/styles/04-controls.css',
  '/src/styles/05-chart.css',
  '/src/styles/06-forms.css',
  '/src/styles/07-sheets.css',
  '/src/styles/08-splash.css',
  '/src/styles/09-learn.css',
  '/src/styles/10-food.css',
  '/src/styles/11-trends-range.css',
  '/src/styles/12-food-pickers.css',
  '/src/styles/14-pet.css',
  '/src/styles/15-streak.css',
  '/src/styles/16-log-sheet.css',
  '/src/styles/17-weight-sheet.css',
  '/src/styles/18-training.css',
  '/src/features/food/ai-flow.js',
  '/src/features/food/burn.js',
  '/src/features/food/calendar.js',
  '/src/features/food/copy.js',
  '/src/features/food/food.js',
  '/src/features/food/item.js',
  '/src/features/food/list.js',
  '/src/features/food/log-sheet.js',
  '/src/features/food/model.js',
  '/src/features/food/online.js',
  '/src/features/food/saved.js',
  '/src/features/food/swipe.js',
  '/src/features/food/target.js',
  '/src/features/food/week.js',
  '/src/features/learn/bf-tips.js',
  '/src/features/learn/navy-guide.js',
  '/src/features/log/import.js',
  '/src/features/log/log.js',
  '/src/features/log/scale.js',
  '/src/features/log/week-entry.js',
  '/src/features/onboarding/onboarding.js',
  '/src/features/pet/art.js',
  '/src/features/pet/motion.js',
  '/src/features/pet/pet.js',
  '/src/features/pet/scenes.js',
  '/src/features/streak/streak.js',
  '/src/features/settings/export.js',
  '/src/features/settings/feedback.js',
  '/src/features/settings/settings.js',
  '/src/features/settings/sources.js',
  '/src/features/today/today-sheets.js',
  '/src/features/today/today.js',
  '/src/features/today/top.js',
  '/src/features/training/actions.js',
  '/src/features/training/alert.js',
  '/src/features/training/book.js',
  '/src/features/training/card.js',
  '/src/features/training/cycles.js',
  '/src/features/training/describe.js',
  '/src/features/training/exercise.js',
  '/src/features/training/finish.js',
  '/src/features/training/home.js',
  '/src/features/training/lift.js',
  '/src/features/training/muscles.js',
  '/src/features/training/pad.js',
  '/src/features/training/pages.js',
  '/src/features/training/pick.js',
  '/src/features/training/routine.js',
  '/src/features/training/sheets.js',
  '/src/features/training/places.js',
  '/src/features/training/training.js',
  '/src/features/training/workout.js',
  '/src/features/trends/history.js',
  '/src/features/trends/trends.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Cache first: the app opens instantly and works offline.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req.mode === 'navigate' ? '/index.html' : req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); } catch { return (await cache.match('/index.html')) || Response.error(); }
  })());
});
