// Service worker : appli utilisable hors ligne (coquille + Ciqual + SDK Firebase en cache)
const CACHE = 'reflex-v4.0.0';
const APP = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/store.js', './js/categories.js', './js/util.js', './js/off.js', './js/referentiel.js', './js/ticket.js', './js/foyer.js', './js/icones.js', './js/scanner.js', './js/firebase-config.js',
  './js/vendor/zxing.min.js', './data/referentiel.json',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // SDK Firebase : cache d'abord (version figée dans l'URL)
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res;
    })));
    return;
  }
  if (url.origin !== location.origin) return; // Open Food Facts, Firestore… : réseau direct
  // Bibliothèques (lecteur de tickets ≈ 9 Mo) et pictogrammes : cache d'abord, téléchargés une seule fois
  if (url.pathname.includes('/js/vendor/') || url.pathname.includes('/icones/')) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Fichiers de l'appli : réseau d'abord (mises à jour immédiates), cache si hors ligne
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))));
});
