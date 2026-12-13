/* Service worker: with a connection, every request goes to the network first and the cache is
   only the fallback, so a new deploy shows up on the next open without a reinstall.
   Only images and icons are served cache-first.
   The whole shell (pages, scripts, styles, data) is precached under the build's cache name,
   so the app always boots from the cache if the network is slow or missing, and a first open
   right after a deploy can never leave a page without its JavaScript. */
const VERSION = 'sd-__BUILD__';
const OFFLINE = '/offline.html';
const SHELL = [
  '/', '/index.html', '/search.html', '/offers.html', '/submit.html', '/offline.html',
  '/manifest.webmanifest',
  '/assets/styles.css', '/assets/app.js', '/assets/store.js', '/assets/search.js',
  '/assets/arabic.js', '/assets/csv.js', '/assets/pwa.js', '/assets/admin.js',
  '/data/config.js', '/data/businesses.json',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png', '/icons/favicon-32.png'
];
/* a navigation that hangs should fall back quickly; an asset gets longer, because a slow
   phone connection must not be allowed to leave the page without its script */
const NAV_TIMEOUT = 8000;
const ASSET_TIMEOUT = 20000;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    /* one by one: a single missing file must not stop the rest of the shell landing */
    await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

function withTimeout(request, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(request, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

async function networkFirst(request, opts) {
  const cache = await caches.open(VERSION);
  const timeout = (opts && opts.timeout) || ASSET_TIMEOUT;
  const offlineFallback = !!(opts && opts.offline);
  try {
    const fresh = await withTimeout(request, timeout);
    if (fresh && (fresh.ok || fresh.type === 'opaque')) cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    /* nothing cached: give the network one more go with no timer, so a slow connection
       ends with the real file instead of a broken page */
    try {
      const retry = await fetch(request);
      if (retry && retry.ok) cache.put(request, retry.clone());
      return retry;
    } catch (err2) {
      if (offlineFallback) {
        const off = await cache.match(OFFLINE);
        if (off) return off;
      }
      return Response.error();
    }
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) cache.put(request, fresh.clone());
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname.endsWith('.supabase.co')) {
    event.respondWith(networkFirst(req, { timeout: NAV_TIMEOUT }));
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, { timeout: NAV_TIMEOUT, offline: true }));
    return;
  }
  if (url.origin !== location.origin) return;

  /* only the artwork is allowed to come from the cache first */
  if (/\.(png|jpe?g|webp|svg|ico|woff2?)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  /* every page asset and every data file is fetched fresh, cached for the fallback */
  event.respondWith(networkFirst(req, { timeout: ASSET_TIMEOUT }));
});
