// ─────────────────────────────────────────────────────────────────────────────
// SERVICE WORKER  •  FinCalc PWA
//
// Strategy:
//   - API calls (/api/*): always network, never cache
//   - Navigation requests: network-first, fallback to /index.html (SPA)
//   - Everything else (JS, CSS, fonts, images): cache-first, populate on use
//
// Pre-cache: app shell URLs are fetched and cached at install time so the
// app loads offline even after a fresh install.
//
// Updates: the SW does NOT auto-activate on install. Instead it waits for
// the app to send { type: "SKIP_WAITING" } (triggered by the update toast),
// then reloads. This prevents mid-session disruption.
// ─────────────────────────────────────────────────────────────────────────────

const CACHE_NAME = "fincalc-v2";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.png",
  "/FINCALC_dark.png",
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))
    // No skipWaiting() here — update toast handles activation.
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// App sends { type: "SKIP_WAITING" } when the user taps the update toast.
self.addEventListener("message", e => {
  if (e.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", e => {
  const { request } = e;
  const url = new URL(request.url);

  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  // Never cache API calls — always go to the network
  if (url.pathname.startsWith("/api/")) return;

  // Navigation (HTML) — network-first, fallback to cached index.html for SPA routing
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
