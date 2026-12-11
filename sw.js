const CACHE_NAME = 'simulador-rx-uiavsec-v4';
const ARCHIVOS_CACHE = [
  './',
  './index.html',
  './login.html',
  './admin.html',
  './css/estilos.css',
  './js/app.js',
  './js/admin.js',
  './js/auth.js',
  './manifest.json',
  './icono.ico',
  './img/favicon.ico',
  './img/android-chrome-192x192.png',
  './img/android-chrome-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ARCHIVOS_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).catch(() => caches.match('./index.html'));
    })
  );
});
