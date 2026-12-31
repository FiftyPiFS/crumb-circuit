// Keeps a copy of the site in the browser, so the game opens and plays without a connection.
// After changing any file listed below, run `node tools/make-sw.mjs`. Until you do, returning players keep the old files.
const FILES = /* files */ {
  "404.html": "sha256-R0rWvWR/V4XZmdZD/y35blWL2EjMy40eXdHyVmFG/H0=",
  "fonts/figtree-500.woff2": "sha256-Y9U2KGk17lDP3Ttg4KYY1g8rktimdWgaFMifdEUAq7Q=",
  "fonts/figtree-800.woff2": "sha256-/kq6oBqWIapCmosR2Li26aAiHNpREIiE/rOOrxO0KpY=",
  "fonts/titan-one.woff2": "sha256-BTjh7ZvXPngAGT4dVYLs0ojX0dvvefgXD/ALt7EjbNE=",
  "img/apple-touch-icon.png": "sha256-LIH4cOlFP+KSMWtUhaVhtqKLSZoRgGAVkHkO3pydGKI=",
  "img/bath.webp": "sha256-Yzf3yX13AoM5GmQQP3DK3UeGSaxmiNqGHhxJ3sTtY1U=",
  "img/bench.webp": "sha256-Q79Po+ewfraMssUhiXyR+l10GeA6pKj2e+lq6ZvEldk=",
  "img/box-back.webp": "sha256-d/xidKe4nmTO6ZHPamc7H0S9Ukk7aWfKnqdhBHClYQ4=",
  "img/box-front.webp": "sha256-2B3eqDQoyZz/nVi2zTtzXBWt3ZJghoDvMAq3oO3xiMQ=",
  "img/box-spine.webp": "sha256-p/NLA8Cv/0E+uC3LNIiTbZ2M+4919itS6ku5oGWcvyg=",
  "img/breakfast.webp": "sha256-83dFcZExrGo7vh4J09fFX2UcqRbsJx2JXiN2tH9UhtA=",
  "img/carpet.webp": "sha256-/VN05aHXmijlfIITqEPLi/1WnM6JF/rCgh2UUYisRDw=",
  "img/desk.webp": "sha256-f86R27FtfCZ1pld3tAWdN03V87pgYViZasiA/prhNVY=",
  "img/garden.webp": "sha256-jNe/fvD21jyL/O5gWUJ+bNEIqv2rpcLkXkcGOwxwyys=",
  "img/house.webp": "sha256-hrXaMbe6+OKcJipL0P3ONN2ILInRnAiYLI+9IOgXQ0s=",
  "img/icon-192.png": "sha256-EfI8LS2i3yPaX8XJRyQPJ4/UVqbU/5lCrL/3lwlFsu4=",
  "img/icon-512.png": "sha256-1U6NPmYmFIjH0RsjuCd8pOQzPu+EbaDN2Bh5mOrsnCw=",
  "img/icon-maskable-512.png": "sha256-TMuthltu0oT8emSsIFsSUB033Z+EACM7D0uObXUhVJ8=",
  "img/icon.png": "sha256-RiaS+aMwDwyj8XtsMaOqxdB2TUaTqMeWtVFxfYFG/z4=",
  "img/icon.svg": "sha256-pZiR9Ib8NlY4iQ2bgbykJNpukpU6notR0r3k04DGPpM=",
  "img/pond.webp": "sha256-13bcPabLoVxxt81Re1bxNVpst1/pgtHoOMPc/ZwIWD0=",
  "img/pool.webp": "sha256-gHxe7jtXJAxmElBAywdg3VDcGlJGQl2q6FjVjtZI+Pw=",
  "img/poster.webp": "sha256-/Kf8pyr6IlCkWomFk0Kl3CT0WHhZTddNyaM/m+6/ilE=",
  "img/sand.webp": "sha256-AkTYfrxXCC8qGZrwEPZoYt9hb3YOGQ2t2FePWhu2M60=",
  "img/sink.webp": "sha256-d56LGMU3E7btSK7CCEzz9bG0dpEwr2IHj35tPuSjOBA=",
  "": "sha256-Jm0g/4Zmp1QnRIr4FI5arQPlmAV0m8DZpxENcZjHvcs=",
  "manifest.webmanifest": "sha256-QglUeXIN0gMNoxIBAZwpqICmJMmlxu60rFD2CoUhEh0=",
  "play/audio.js": "sha256-1zVcgoQOw7CmjvwFyCc64I6tv7QOvDZOEvKuNTO/xBw=",
  "play/config.js": "sha256-ec6CD7H59Z3Oz9Y3HndVlgqLJLpw+2rG7zxxi7s132U=",
  "play/cups.js": "sha256-oj8/0K35Di8N96pNJgpFftozdIpaTFPufWHvgm7b6wI=",
  "play/decor.js": "sha256-KSb5fR4s2vHlPDtGN6CUHnP3rGv8Y/TzJB/NwiXamN8=",
  "play/": "sha256-soI6Ga08t9LV6bsPQaEM7uYsQ8/SkNkV7rs40+NpPd0=",
  "play/main.js": "sha256-J62t3m1juwqa5m+bsgHeZYFBvK7nmH/oEU/AqwsGFwY=",
  "play/plans.js": "sha256-6irtJurpqvyCieIddL64WGYvOVL/y1hidKNm6SOg9ec=",
  "play/quality.js": "sha256-pOawqUbJ7pTxnBfNFtwK2IKJYxVxWx42fvCRO8MoWVU=",
  "play/sim.js": "sha256-OdjwWs/IJDY+2ehAPdFaM4uH0zNW1tv48rW2KbttuYg=",
  "play/track.js": "sha256-fVGl298tUaSPHT4X/kTRIZEzZKe3gNr/9vVnrKhErRs=",
  "play/vendor/three.core.min.js": "sha256-YboN8AWwWZE2HQQNj/Zw4arf0M567r0f2wcllXqJV94=",
  "play/vendor/three.tsl.min.js": "sha256-0dqZ7Z1oz17H2A2AsLp2YLzQIylrmEIuRLac4pr8mLA=",
  "play/vendor/three.webgpu.min.js": "sha256-QWQQQhN2fc9pM/hglqjyXZO5VyPass9CDiyzIJBnaY8=",
  "play/view.js": "sha256-FDG+OG59F/zEZV/seAG/g8v2dbhmxPZgt87enY8oC8M=",
  "play/world.js": "sha256-2jN2RpJRaU0hkXdaLm6VtIycA2RQiasQ4Jpc3e4NsS8=",
  "play/worlds.js": "sha256-iBP6WittXcwxLo+UpktL3ex0V/3ptevFhq6EgnST/JQ=",
  "pwa.js": "sha256-3chQZGg/dWJEzksQ8rGevtLYqhmqFaRQWtPB/a5PtRc=",
  "rooms.js": "sha256-ctOpbgNjpjT4KNVVo4OSNxJi5BYjsfxbDrpD8QfKhe8="
} /* end */;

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
