/* Caché acotada al sitio. Las sesiones y los datos siguen a cargo de Firebase. */
const scope = self.registration.scope;
const cacheName = 'papelcalc-static-v2-' + scope;
const entry = new URL('index.html', scope).href;
const assets = new Set(['manifest.json', 'icon-192.png', 'icon-512.png'].map(path => new URL(path, scope).href));
const scripts = new Set([
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
]);

async function remember(cache, key, response) {
  if (!response.ok || response.redirected) return;
  const mime = response.headers.get('content-type') || '';
  if (key === entry && !mime.includes('text/html')) return;
  if (scripts.has(key) && !mime.includes('javascript')) return;
  await cache.put(key, response.clone());
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // La falta de un recurso de terceros no impide abrir la caja local.
    await Promise.allSettled([entry, ...assets, ...scripts].map(async url => {
      const res = await fetch(url, { credentials: 'omit', cache: 'no-cache' });
      await remember(cache, url, res);
    }));
  })());
});

self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  url.hash = '';
  const page = req.mode === 'navigate' && (url.href === scope || url.href === entry);
  if (!page && !assets.has(url.href) && !scripts.has(url.href)) return;
  const key = page ? entry : url.href;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName).catch(() => null);
    if (!cache) return fetch(req);
    // Los módulos con versión fija se reutilizan. Para el HTML se prefiere la red.
    if (scripts.has(key)) {
      const script = await cache.match(key);
      if (script) return script;
    }
    try {
      const res = await fetch(req);
      await remember(cache, key, res).catch(() => {});
      return res;
    } catch (error) {
      const copy = await cache.match(key);
      if (copy) return copy;
      throw error;
    }
  })());
});
