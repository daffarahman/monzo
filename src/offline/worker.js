// The build supplies version, shell and kits. Let the previous worker finish
// serving open tabs before deleting its shell and obsolete model revisions.
const appCache = 'kito-app-' + version;
const kitCache = 'kito-kits-v1';
const routes = /^\/(?:build|hobby-room|my-collections(?:\/[^/]+)?)?\/?$/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(appCache).then((cache) => cache.addAll(
    Object.entries(shell).map(([url, integrity]) => new Request(url, { integrity, cache: 'no-cache' }))
  )));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter((key) => key.startsWith('kito-app-') && key !== appCache);
    await Promise.all(stale.map((key) => caches.delete(key)));
    const cache = await caches.open(kitCache);
    for (const request of await cache.keys()) {
      if (!Object.hasOwn(kits, new URL(request.url).pathname)) await cache.delete(request);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  const path = request.mode === 'navigate' && routes.test(pathname) ? '/index.html' : pathname;
  if (path === '/offline-kits.json') {
    event.respondWith(Response.json({ kits, kitCache }));
    return;
  }
  const cacheName = Object.hasOwn(shell, path) ? appCache : Object.hasOwn(kits, path) ? kitCache : null;
  if (!cacheName) return;
  event.respondWith(caches.match(path, { cacheName }).catch(() => null).then((cached) => cached || fetch(request)));
});
