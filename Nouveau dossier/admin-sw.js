// Service worker de l'appli admin Captivo (limité au panel admin).
// Réseau d'abord : toujours la dernière version ; copie de secours si pas de connexion.
const CACHE = 'captivo-admin-v1';
const SHELL = ['./admin.html', './css/style.css?v=2', './js/config.js?v=2', './js/admin.js?v=3', './img/favicon.svg', './img/app/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('captivo-admin-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Ne jamais mettre en cache les appels à Supabase ni les requêtes autres que GET.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res.ok) { const c = await caches.open(CACHE); c.put(e.request, res.clone()); }
      return res;
    } catch (_) {
      const hit = await caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
      return hit || new Response('Pas de connexion internet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
