// ─────────────────────────────────────────────────────────────────────────────
// SERVICE WORKER  •  FinCalc PWA
//
// Strategy:
//   - API calls (/api/*): always network, never cache
//   - Navigation requests: network-first, fallback to /index.html (SPA)
//   - Everything else (JS, CSS, fonts, images): cache-first, populate on use
//
// Cache is versioned — bump CACHE_NAME to bust stale assets on deploy.
// ─────────────────────────────────────────────────────────────────────────────

const CACHE_NAME = "fincalc-v1";

self.addEventListener("install", () => {
  // Activate immediately without waiting for existing tabs to close
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  // Remove caches from previous versions
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const { request } = e;
  const url = new URL(request.url);

  // Only handle GET requests to our own origin
  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  // Never cache API calls — always go to the network
  if (url.pathname.startsWith("/api/")) return;

  // Navigation (HTML) — network-first, fallback to index.html for client-side routing
  if (request.mode === "navigate") {
    e.respondWith(
      fetch(request).catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Static assets — cache-first, populate cache on first fetch
  e.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(c => c.put(request, clone));
        }
        return response;
      });
    })
  );
});
