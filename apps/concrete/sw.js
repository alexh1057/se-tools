// Service worker template. The sync script fills in the cache name and the
// precache list (placeholders below) per app. Cache-first for offline use.
const CACHE_NAME = 'concrete-56f5fa70';
const PRECACHE = [
  "./",
  "./app.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./index.html",
  "./manifest.webmanifest",
  "./pages/_form.js",
  "./pages/anchorage.js",
  "./pages/beam.js",
  "./pages/column.js",
  "./pages/slab.js",
  "./vendor/lib/analysis.js",
  "./vendor/lib/ec2.js",
  "./vendor/lib/materials.js",
  "./vendor/lib/rebar.js",
  "./vendor/lib/result.js",
  "./vendor/lib/units.js",
  "./vendor/ui/router.js",
  "./vendor/ui/shell.js",
  "./vendor/ui/styles.css"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request)
        .then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy)).catch(() => {});
          return resp;
        })
        .catch(() => cached);
    })
  );
});
