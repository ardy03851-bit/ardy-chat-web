const VERSION = "ardy-chat-web-shell-v1.0.0";
const MEDIA = "ardy-chat-web-media-v1";
const ROOT = new URL("./", self.location.href);
const core = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./assets/lounge-cover.webp",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await cache.addAll(core.map((path) => new URL(path, ROOT).href));
      // Vite's immutable hashed CSS/JS are discovered from the built index.
      const response = await cache.match(new URL("./index.html", ROOT));
      const html = await response.text();
      const paths = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)]
        .map((match) => new URL(match[1], ROOT))
        .filter((url) => url.origin === ROOT.origin);
      await cache.addAll(paths.map((url) => url.href));
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("ardy-chat-web-shell-") && key !== VERSION)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (event) => {
  if (event.data?.type === "CLEAR_MEDIA") event.waitUntil(caches.delete(MEDIA));
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Never cache auth, Firestore, or API responses in the service worker.
  if (url.origin === ROOT.origin && url.pathname.startsWith(ROOT.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        if (req.mode === "navigate") {
          try {
            const response = await fetch(req);
            if (response.ok) return response;
            return (
              (await cache.match(new URL("./index.html", ROOT))) || response
            );
          } catch {
            return (
              (await cache.match(new URL("./index.html", ROOT))) ||
              new Response("Open Ardy online once before using offline mode.", {
                status: 503,
              })
            );
          }
        }
        const hit = await cache.match(req);
        if (hit) return hit;
        const response = await fetch(req);
        if (response.ok && /\.(js|css|woff2|png|webp)$/.test(url.pathname))
          cache.put(req, response.clone());
        return response;
      })(),
    );
  } else if (
    url.hostname === "firebasestorage.googleapis.com" &&
    /\/o\/ardy(?:%2F|-profiles%2F)/.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA);
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const response = await fetch(req);
          const size = Number(response.headers.get("content-length") || 0);
          if (
            response.ok &&
            response.headers.get("content-type")?.startsWith("image/") &&
            size > 0 &&
            size < 3 * 1024 * 1024
          ) {
            const keys = await cache.keys();
            if (keys.length >= 60) await cache.delete(keys[0]);
            cache.put(req, response.clone());
          }
          return response;
        } catch {
          return new Response("", {
            status: 503,
            statusText: "Image not available offline",
          });
        }
      })(),
    );
  } else if (
    [
      "fonts.googleapis.com",
      "fonts.gstatic.com",
      "api.fontshare.com",
      "cdn.fontshare.com",
    ].includes(url.hostname)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const response = await fetch(req);
          if (response.ok) cache.put(req, response.clone());
          return response;
        } catch {
          return new Response("", {
            status: 503,
            statusText: "Font unavailable offline",
          });
        }
      })(),
    );
  }
});
