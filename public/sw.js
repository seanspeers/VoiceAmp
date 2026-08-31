const CACHE_PREFIX = 'voiceamp-static-';
const CACHE_NAME = `${CACHE_PREFIX}v2-direct-audio`;

async function precacheApplication() {
  const cache = await caches.open(CACHE_NAME);
  const scopeUrl = new URL('./', self.location.href);
  const indexUrl = new URL('./index.html', scopeUrl);
  const indexResponse = await fetch(indexUrl, { cache: 'reload' });
  if (!indexResponse.ok) throw new Error('VoiceAmp shell could not be cached.');
  const markup = await indexResponse.clone().text();
  await cache.put(indexUrl, indexResponse.clone());
  await cache.put(scopeUrl, indexResponse);

  const assetUrls = new Set([
    new URL('./manifest.webmanifest', scopeUrl).href,
    new URL('./favicon.svg', scopeUrl).href,
    new URL('./icon-192.png', scopeUrl).href,
    new URL('./icon-512.png', scopeUrl).href,
  ]);
  for (const match of markup.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const assetUrl = new URL(match[1], indexUrl);
    if (assetUrl.origin === scopeUrl.origin && assetUrl.pathname.startsWith(scopeUrl.pathname)) assetUrls.add(assetUrl.href);
  }
  await cache.addAll([...assetUrls]);
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheApplication().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)));
        }
        return response;
      }).catch(() => {
        if (event.request.mode === 'navigate') return caches.match(new URL('./index.html', self.location.href));
        throw new Error('VoiceAmp is offline and this asset is not cached.');
      });
    }),
  );
});
