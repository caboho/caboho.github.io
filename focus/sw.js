// Offline cache for pasario.
// Pages: network first (so updates show up), cached copy when offline.
// Built files have content hashes in their names, so cache first is safe for them.
const CACHE = 'ffc-v3';
const SHELL = './index.html';
const NAV_WAIT_MS = 1000;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', SHELL])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // The published build's stamp is always read from the network, never kept: it is how a loaded app learns it is stale.
  if (new URL(req.url).pathname.endsWith('/version.json')) return;

  if (req.mode === 'navigate') {
    // no-cache: always ask the server whether the page changed, so a new version shows on the next open. But wait for it
    // at most 1 s when a saved copy exists (30 Nov 2026: a cold start sat on a blank screen while the server answered);
    // the answer still updates the saved copy, and the app's own check offers "Update app now" if the build changed.
    const net = fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(SHELL, copy));
      }
      return res;
    });
    event.waitUntil(net.then(() => undefined, () => undefined));
    event.respondWith(
      caches.match(SHELL).then((saved) => {
        if (!saved) return net;
        const later = new Promise((resolve) => setTimeout(() => resolve(saved), NAV_WAIT_MS));
        return Promise.race([net.catch(() => saved), later]);
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
