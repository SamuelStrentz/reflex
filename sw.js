// Service worker : appli utilisable hors ligne (coquille + Ciqual + SDK Firebase en cache)
const CACHE = 'reflex-v12.0.0';
const PARTAGE = 'reflex-partage'; // photo de ticket partagée depuis la galerie, en attente de lecture
const APP = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/store.js', './js/categories.js', './js/util.js', './js/off.js', './js/referentiel.js', './js/ticket.js', './js/foyer.js', './js/icones.js', './js/notifs.js', './js/migration.js', './js/marques.js', './js/conservation.js', './js/scanner.js', './js/firebase-config.js',
  './js/vendor/zxing.min.js', './data/referentiel.json',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable.png', './icons/badge-96.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PARTAGE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Partage Android (« Partager » → Reflex) : la photo est mise de côté, puis l'appli s'ouvre et lance la lecture du ticket
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/partage')) {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData();
        const f = fd.getAll('ticket').find((x) => x && x.size);
        if (f) {
          const c = await caches.open(PARTAGE);
          await c.put('./partage-ticket', new Response(f, { headers: { 'content-type': f.type || 'image/jpeg', 'x-nom': encodeURIComponent(f.name || 'ticket.jpg') } }));
        }
      } catch (err) { /* rien à lire : l'appli s'ouvre normalement */ }
      return Response.redirect(new URL('./?partage=1', self.registration.scope).href, 303);
    })());
    return;
  }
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

// ---------- Notifications (entrées de stock des autres membres du foyer) ----------
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corps: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'Reflex', {
    body: d.corps || '',
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    tag: 'reflex-entree',
    renotify: true,
    data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = e.notification.data?.url || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if ('focus' in c) { c.navigate?.(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
