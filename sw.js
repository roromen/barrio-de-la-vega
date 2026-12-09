// sw.js — Service worker de "Barrio de la Vega" (cache-first, sin imágenes externas).
var CACHE = 'barrio-vega-v1';
var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/save.js',
  './js/audio.js',
  './js/map.js',
  './js/player.js',
  './js/crops.js',
  './js/processing.js',
  './js/mixing.js',
  './js/clients.js',
  './js/dealer.js',
  './js/vehicles.js',
  './js/police.js',
  './js/economy.js',
  './js/phone.js',
  './js/main.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // addAll falla entero si falta un archivo; se cachea uno a uno para
      // que el núcleo siga instalándose aunque un módulo futuro falte.
      return Promise.all(ASSETS.map(function (url) {
        return cache.add(url).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request).then(function (response) {
        // Solo cachea respuestas válidas del mismo origen.
        if (response && response.ok && new URL(event.request.url).origin === self.location.origin) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
        }
        return response;
      }).catch(function () {
        // Sin conexión y sin caché: devuelve index si es navegación.
        if (event.request.mode === 'navigate') return caches.match('./index.html');
        return new Response('Sin conexión', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
