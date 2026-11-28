/* ═════════ VEROQUEST PWA · Service Worker ═════════ */
const CACHE_NAME = 'veroquest-v3-r1';
const OFFLINE_URL = '/app/';

const PRECACHE = [
  '/app/',
  '/app/index.html',
  '/app/manifest.json',
  '/app/icons/icon-192.png',
  '/app/icons/icon-512.png',
  '/app/icons/icon-maskable.png',
  '/app/icons/apple-touch-icon.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700;900&family=Manrope:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap'
];

/* 1. Установка — кэшируем всё нужное */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(err => {
        console.warn('[SW] Precache failed (some resources may be unavailable offline):', err);
        return self.skipWaiting();
      })
  );
});

/* 2. Активация — удаляем старые кэши */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

/* 3. Перехват запросов — стратегия "cache first, network fallback" */
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Навигационные запросы (переходы между страницами) — показываем офлайн-страницу
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          // Обновляем кэш свежей версией
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
          return resp;
        })
        .catch(() => caches.match(OFFLINE_URL))
    );
    return;
  }

  // Шрифты Google — кэшируем надолго
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(event.request).then(cached => {
        return cached || fetch(event.request).then(resp => {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
          return resp;
        });
      })
    );
    return;
  }

  // Всё остальное — cache first, network fallback
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(resp => {
        // Кэшируем только успешные ответы того же домена
        if (resp.ok && url.origin === location.origin) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return resp;
      }).catch(() => {
        // Для картинок — заглушка
        if (event.request.destination === 'image') {
          return caches.match('/app/icons/icon-192.png');
        }
      });
    })
  );
});

/* 4. Сообщение от приложения — принудительное обновление кэша */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});