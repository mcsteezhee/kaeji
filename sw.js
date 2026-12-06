// Offline support. Bump VERSION on every deploy so installed apps download the new files.
const VERSION = 'kaeji-v1.12.1-preview';
const ASSETS = [
  '/', '/index.html', '/manifest.webmanifest', '/css/app.css',
  '/js/app.js', '/js/calc.js', '/js/chart.js', '/js/store.js', '/js/icons.js', '/js/food.js',
  '/fonts/inter.woff2', '/fonts/archivo.woff2', '/fonts/martian-mono.woff2',
  '/icons/icon.svg', '/icons/icon-180.png', '/icons/icon-192.png', '/icons/icon-512.png',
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
