const version="1717c0641193", assets=["app.js","app.webmanifest","chunk-27DNDZXZ.js","chunk-6HR5AZRO.js","chunk-7CUN4O5H.js","chunk-GS6BGD3S.js","chunk-HUM7MJMV.js","chunk-MJA2MAVN.js","chunk-NCJZAE7I.js","chunk-PI6NLP5D.js","chunk-SXZN2AHH.js","chunk-XX27G4R2.js","chunk-YGADZAPY.js","chunk-ZHTFVABJ.js","chunk-ZSWFTDNM.js","fraunces.woff2","icon-192.png","icon-512.png","icon.svg","index.html","ink-cat.webp","jakarta.woff2","kalam.woff2","notices.txt","studio.css"];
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
