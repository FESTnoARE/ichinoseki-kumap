const CACHE_NAME = "ichinoseki-kumap-shell-v3";
const APP_ROOT = new URL("./", self.registration.scope);
const APP_ROOT_URL = APP_ROOT.toString();
const APP_SHELL = [
  APP_ROOT_URL,
  new URL("manifest.webmanifest", APP_ROOT).toString(),
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Live sighting and locality data must never be replaced by stale cached API responses.
  if (url.pathname.startsWith(new URL("api/", APP_ROOT).pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match(request)) || (await caches.match(APP_ROOT_URL))
      )
    );
    return;
  }

  const isAppAsset = ["style", "script", "image", "font"].includes(request.destination)
    || url.pathname.startsWith(new URL("_next/static/", APP_ROOT).pathname)
    || url.href === new URL("manifest.webmanifest", APP_ROOT).href;
  if (!isAppAsset) return;

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});
