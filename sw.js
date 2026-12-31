const CACHE_NAME = 'elementales-uv-v1.8.1';
const PRECACHE_URLS = [
  './',
  './index.html',
  './404.html',
  './styles.css',
  './theme-init.js',
  './materials.js',
  './site.js',
  './grades.js',
  './ocr.js',
  './timer.js',
  './manifest.webmanifest',
  './icons/logo-96.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './logo.png',
  './fonts/bricolage-600-latin.woff2',
  './fonts/bricolage-600-latin-ext.woff2',
  './fonts/bricolage-700-latin.woff2',
  './fonts/bricolage-700-latin-ext.woff2',
  './fonts/dm-sans-400-latin.woff2',
  './fonts/dm-sans-400-latin-ext.woff2',
  './fonts/dm-sans-500-latin.woff2',
  './fonts/dm-sans-500-latin-ext.woff2',
  './fonts/dm-sans-700-latin.woff2',
  './fonts/dm-sans-700-latin-ext.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const fresh = fetch(request)
        .then(response => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
