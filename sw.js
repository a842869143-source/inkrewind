const version="ae4cedaac938", assets=["app.js","app.webmanifest","chunk-2GCI5GGK.js","chunk-5FSFZVPB.js","chunk-6HR5AZRO.js","chunk-7CUN4O5H.js","chunk-ATVB6ILT.js","chunk-F5EKVREO.js","chunk-HUM7MJMV.js","chunk-JZ2F3QNU.js","chunk-MJA2MAVN.js","chunk-SWRPD63U.js","chunk-T24FQKXR.js","chunk-XXP2QLFN.js","chunk-YGADZAPY.js","chunk-ZSWFTDNM.js","fraunces.woff2","icon-192.png","icon-512.png","icon.svg","index.html","ink-cat.webp","jakarta.woff2","kalam.woff2","notices.txt","studio.css"];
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

// Limit the reply to a boolean and this registration's own published assets.
// The UI must not advertise offline use after a cache entry has been evicted.
self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (event.data !== 'inkrewind:offline-status' || !port) return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(active);
        const present = new Set((await cache.keys()).map((request) => request.url));
        port.postMessage([...known].every((url) => present.has(url)));
      } catch {
        port.postMessage(false);
      } finally {
        port.close();
      }
    })(),
  );
});
