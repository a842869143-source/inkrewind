const version="4d2dd641b00e", assets=["app.js","app.webmanifest","chunk-5CNBKIPU.js","chunk-AWMS5TQF.js","chunk-ENQCF5G3.js","chunk-GCISHPJL.js","chunk-OOJM4CTU.js","chunk-PBVUFA4U.js","chunk-ROWD6XRC.js","chunk-VOHQMMNT.js","fraunces.woff2","icon-192.png","icon-512.png","icon.svg","index.html","ink-cat.webp","jakarta.woff2","kalam.woff2","notices.txt","studio.css"];
// Cache only the published shell. No images, frames, user URLs or signaling requests.
const prefix = 'inkrewind:' + self.registration.scope + ':';
const active = prefix + version;
const root = new URL('./', self.registration.scope).href;
const known = new Set(assets.map((name) => root + name));
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(active)
      .then((cache) =>
        cache.addAll([...known].map((url) => new Request(url, { cache: 'reload' }))),
      ),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== active) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(root)) return;
  url.search = '';
  url.hash = '';
  const key = url.href === root ? root + 'index.html' : url.href;
  if (!known.has(key)) return;
  event.respondWith(
    caches.open(active).then(async (cache) => (await cache.match(key)) || fetch(event.request)),
  );
});
