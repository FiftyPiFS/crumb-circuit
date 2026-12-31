// Keeps a copy of the site in the browser, so the game opens and plays without a connection.
// The list is empty here on purpose. tools/make-sw.mjs fills it in each time the site is published.
const FILES = /* files */ {} /* end */;

const CACHE = 'crumb-circuit',
  BASE = new URL('./', self.location).href,
  // The hash is part of the key, so an old and a new version can sit side by side while an update waits.
  key = path => `${BASE}${path}?v=${encodeURIComponent(FILES[path])}`;

self.addEventListener('install', e => e.waitUntil(fill()));
async function fill() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    Object.keys(FILES).map(async path => {
      if (await cache.match(key(path))) return;
      // `integrity` rejects a stale copy from the host's cache. The install then fails, and the browser tries again later.
      const r = await fetch(key(path), { integrity: FILES[path], cache: 'no-cache' });
      if (!r.ok) throw Error(`${r.status} for ${path}`);
      await cache.put(
        key(path),
        new Response(await r.blob(), { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }),
      );
    }),
  );
}

self.addEventListener('activate', e => e.waitUntil(tidy()));
async function tidy() {
  const cache = await caches.open(CACHE),
    keep = new Set(Object.keys(FILES).map(key));
  for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r);
}

self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const r = e.request,
    url = new URL(r.url),
    page = r.mode === 'navigate';
  if (r.method !== 'GET' || !url.href.startsWith(BASE)) return; // world rankings go straight to the network
  let path = (url.origin + url.pathname).slice(BASE.length);
  if (page) path = path.replace(/(^|\/)index\.html$/, '$1');
  if (Object.hasOwn(FILES, path)) e.respondWith(saved(path).then(hit => hit || fetch(r)));
  else if (page) e.respondWith(fetch(r).catch(() => offline(path)));
});
const saved = async path => (await caches.open(CACHE)).match(key(path));
const offline = async path =>
  Object.hasOwn(FILES, path + '/')
    ? Response.redirect(`${BASE}${path}/`)
    : (await saved('404.html')) || Response.error();
