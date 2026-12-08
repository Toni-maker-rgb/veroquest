const CACHE_NAME = 'veroquest-v4-r10';
const OFFLINE_URL = './';
const PRECACHE = [
  './', './index.html',
  './sanitize.js',
  './tombstones.js',
  './pro.js', './wave2.js', './pro-pub.json', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable.png', './icons/apple-touch-icon.png'
];
let IS_UPDATE = false;

self.addEventListener('install', (event) => {
  IS_UPDATE = !!self.registration.active;
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(PRECACHE.map((u) => cache.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => {
        if (!IS_UPDATE) return;
        return self.clients.matchAll().then((cs) => {
          cs.forEach((c) => c.postMessage({ type: 'SW_UPDATED', cache: CACHE_NAME }));
        });
      })
  );
});

function openMedia() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('veroquest-media', 1);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('ph')) db.createObjectStore('ph', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function dayStrLocal() {
  const d = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  const x = new Date(d * 86400000);
  return x.getUTCFullYear() + '-' + String(x.getUTCMonth() + 1).padStart(2, '0') + '-' + String(x.getUTCDate()).padStart(2, '0');
}
async function handleSharePhoto(req) {
  let n = 0;
  try {
    const fd = await req.formData();
    const files = fd.getAll('photos');
    const db = await openMedia();
    const day = dayStrLocal();
    for (const f of files) {
      if (!f || typeof f === 'string' || !f.type || f.type.indexOf('image/') !== 0 || f.size > 15 * 1024 * 1024) continue;
      await new Promise((res, rej) => {
        const t = db.transaction('ph', 'readwrite');
        t.objectStore('ph').put({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), day, ts: Date.now(), w: 0, h: 0, size: f.size, cap: 'share', blob: f });
        t.oncomplete = res; t.onerror = () => rej(t.error);
      });
      n++;
    }
    db.close();
  } catch (e) {}
  return Response.redirect('./?shared=' + n, 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.searchParams.get('share') === 'photo') {
    event.respondWith(handleSharePhoto(req));
    return;
  }
  if (req.method !== 'GET') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        return resp;
      }).catch(() => caches.match(req).then((r) => r || caches.match(OFFLINE_URL)))
    );
    return;
  }

  const isCode = url.origin === location.origin && (url.pathname.endsWith('.js') || url.pathname.endsWith('.json'));
  if (isCode) {
    event.respondWith(
      fetch(req).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return resp;
      }).catch(() => caches.match(req).then((r) => r || new Response('', { status: 504 })))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok && (url.origin === location.origin || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com'))) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return resp;
      }).catch(() => {
        if (req.destination === 'image') return caches.match('./icons/icon-192.png');
        return new Response('', { status: 504 });
      });
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});