// Service worker : l'appli s'ouvre même sans réseau, et reçoit les notifications.
// Stratégie : on essaie toujours le réseau d'abord (pour avoir la dernière version),
// et on se sert de la copie gardée si le réseau ne répond pas.

const VERSION = '1.9.0';
const CACHE = `mon-lycee-${VERSION}`;
const FICHIERS = [
  '/',
  '/css/app.css',
  '/js/app.js',
  '/js/ui.js',
  '/js/store.js',
  '/js/calculs.js',
  '/js/graphiques.js',
  '/js/matieres.js',
  '/js/gamification.js',
  '/js/minuteur.js',
  '/js/agenda-donnees.js',
  '/js/controles.js',
  '/js/parcoursup.js',
  '/js/sport-donnees.js',
  '/js/bulletin.js',
  '/js/vues/verrou.js',
  '/js/vues/accueil.js',
  '/js/vues/notes.js',
  '/js/vues/coach.js',
  '/js/vues/bulletin.js',
  '/js/vues/agenda.js',
  '/js/vues/revisions.js',
  '/js/vues/sport.js',
  '/js/vues/reglages.js',
  '/manifest.webmanifest',
  '/icones/icone-192.png',
  '/icones/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function avecDelai(promesse, ms) {
  return Promise.race([promesse, new Promise((_, ko) => setTimeout(() => ko(new Error('délai')), ms))]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    try {
      const reponse = await avecDelai(fetch(req), 5000);
      if (reponse.ok) {
        const copie = reponse.clone();
        caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copie)).catch(() => {});
      }
      return reponse;
    } catch {
      const enCache = await caches.match(req.mode === 'navigate' ? '/' : req);
      return enCache || new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});

// --- Notifications (nouvelles notes) ---
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titre: 'Mon lycée', corps: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre || 'Mon lycée', {
    body: d.corps || '',
    icon: '/icones/icone-192.png',
    badge: '/icones/icone-192.png',
    tag: d.tag || 'mon-lycee',
    data: { url: d.url || '/#/notes' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const cible = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
    for (const f of fenetres) {
      if ('focus' in f) {
        f.navigate(cible).catch(() => {});
        return f.focus();
      }
    }
    return self.clients.openWindow(cible);
  }));
});
