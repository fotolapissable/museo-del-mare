// Service worker di Museo Diffuso del Mare: prima la rete (versione sempre aggiornata), la copia salvata solo senza connessione.
// ATTENZIONE: tutte le app su apps.fotolapissable.it condividono lo stesso spazio nel telefono.
// Qui si cancellano SOLO le vecchie copie di questa app (prefisso), mai quelle delle altre.
const PREFIX = 'museo-del-mare-';
const CACHE = PREFIX + 'v1';
const HOME = './index.html';
const LOCAL = ['./', './index.html', './rilievo.html', './manifest.json', './icon-192.png', './icon-512.png'];
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];
const LIB_HOSTS = ['cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(LOCAL.map((u) => new Request(u, { cache: 'reload' })).concat(LIBS)))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function save(key, resp) {
  const copy = resp.clone();
  return caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {});
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Librerie e caratteri: versioni fisse, prima la copia salvata
  if (LIB_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.match(e.request.url).then((hit) => hit || fetch(e.request.url).then((r) => {
      if (r.ok) e.waitUntil(save(e.request.url, r));
      return r;
    })));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Pagine e file dell'app: rete, poi copia salvata (subito se manca la rete, dopo 5 secondi se e' lentissima)
  const nav = e.request.mode === 'navigate';
  const key = url.origin + url.pathname;
  const saved = () => caches.open(CACHE).then((c) => c.match(key).then((hit) => hit || (nav ? c.match(HOME) : undefined)));
  const net = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    if (r.ok && !r.redirected) e.waitUntil(save(key, r));
    return r;
  }).catch((err) => saved().then((hit) => { if (hit) return hit; throw err; }));
  const slow = new Promise((ok) => setTimeout(() => saved().then((hit) => { if (hit) ok(hit); }), 5000));
  e.respondWith(Promise.race([net, slow]));
});
