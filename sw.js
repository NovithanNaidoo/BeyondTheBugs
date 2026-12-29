/* Shows 404.html, in its "no internet" version, when a page cannot be reached.

   This is all it does. It never stores the site's own pages, so a push to
   Netlify shows up straight away as before, and it never touches images,
   scripts, the testing tool's cloud saving or anything other than opening
   a page.

   Raise VERSION whenever 404.html changes, so browsers fetch the new copy. */
const VERSION = 2;
const CACHE = 'btb-offline-' + VERSION;
const PAGE = '/404.html';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const html = await (await fetch(PAGE, { cache: 'reload' })).text();
    // Guards against saving a Wi-Fi sign-in page or an error by mistake.
    if (!html.includes('data-mode="lost">')) throw new Error('404.html not as expected');
    const offline = html.replace('data-mode="lost">', 'data-mode="offline">');
    const cache = await caches.open(CACHE);
    await cache.put(PAGE, new Response(offline, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('btb-offline-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(async () =>
      (await caches.match(PAGE, { cacheName: CACHE })) || Response.error())
  );
});
