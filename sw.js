/* Cronos Plan · service worker: permite usar la app instalada sin internet.
   Red primero (siempre la versión más nueva) y, sin conexión, la copia guardada. */
const CACHE = 'cronosplan-v39';
const SHELL = ['./', './index.html', './app.js?v=39', './archivo.js?v=39', './informe.js?v=39', './nube.js?v=39', './styles.css?v=39', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './lib/leaflet/leaflet.js', './lib/leaflet/leaflet.css'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; // mapas y otros sitios: directo a la red
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match('./index.html'))));
});
