const CACHE_NAME = 'onda-studio-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['./manifest.webmanifest']).catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never serve stale HTML or cache-busted verification URLs
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.searchParams.has('cb')) {
    event.respondWith(
      fetch(req).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Opportunistically cache hashed Vite assets and CC0/Salamander audio samples
  const isAsset =
    url.origin === self.location.origin &&
    (url.pathname.includes('/assets/') || url.pathname.includes('/icons/') || url.pathname.includes('/worklets/'));
  const isAudioCdn =
    url.hostname.includes('cdn.jsdelivr.net') ||
    url.hostname.includes('raw.githubusercontent.com');

  if (isAsset || isAudioCdn) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok && (resp.type === 'basic' || resp.type === 'cors')) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
  }
});
