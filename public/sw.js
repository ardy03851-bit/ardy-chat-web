const VERSION = "ardy-chat-web-shell-v1.1.0";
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
// Ardy media (photos, GIFs, files) is stored as Firestore chunks on the free
// Spark plan. See src/media.js. Links look like <app>/ardy-media/<32 chars>.
const MEDIA_PATH = /\/ardy-media\/([A-Za-z0-9]{32})$/;
const MEDIA_HOST = "ardy03851-bit.github.io";
const FIRESTORE =
  "https://firestore.googleapis.com/v1/projects/ardy-chat/databases/(default)/documents/ardyMedia/";
const API_KEY = "AIzaSyCe0SRnXJw5Fnjk57zSy2OOP1-XVjL2h24";
const MEDIA_LIMIT = 80;
function bytes(base64) {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
async function assembleMedia(id) {
  const meta = await fetch(`${FIRESTORE}${id}?key=${API_KEY}`);
  if (!meta.ok)
    return new Response("", { status: meta.status === 404 ? 404 : 502 });
  const fields = (await meta.json()).fields || {};
  const chunks = Number(fields.chunks?.integerValue || 0);
  // Fetch in batches: big files spread across hundreds of chunk documents.
  const parts = [];
  for (let start = 0; start < chunks; start += 12) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(12, chunks - start) }, async (_, j) => {
        const response = await fetch(
          `${FIRESTORE}${id}/chunks/${start + j}?key=${API_KEY}`,
        );
        if (!response.ok) throw new Error("incomplete");
        return bytes((await response.json()).fields?.data?.bytesValue || "");
      }),
    );
    parts.push(...batch);
  }
  const type = fields.type?.stringValue || "application/octet-stream";
  const name = (fields.name?.stringValue || "file").replace(/["\\\r\n]/g, "_");
  const inline =
    /^(image|video|audio)\//.test(type) ||
    type === "application/pdf" ||
    type === "text/plain";
  return new Response(new Blob(parts, { type }), {
    status: 200,
    headers: {
      "Content-Type": type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": "bytes",
    },
  });
}
async function serveMedia(req, id) {
  const cache = await caches.open(MEDIA);
  const key = new Request(new URL(`./ardy-media/${id}`, ROOT).href);
  let response = await cache.match(key);
  if (!response) {
    try {
      response = await assembleMedia(id);
    } catch {
      return new Response("", {
        status: 503,
        statusText: "Media not available offline",
      });
    }
    if (!response.ok) return response;
    const keys = await cache.keys();
    if (keys.length >= MEDIA_LIMIT) await cache.delete(keys[0]);
    await cache.put(key, response.clone());
  }
  // Safari plays video/audio only with byte-range support.
  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (!range) return response;
  const blob = await response.blob();
  const start = range[1]
    ? Number(range[1])
    : Math.max(0, blob.size - Number(range[2]));
  const end =
    range[1] && range[2]
      ? Math.min(Number(range[2]), blob.size - 1)
      : blob.size - 1;
  if (start >= blob.size || start > end)
    return new Response("", {
      status: 416,
      headers: { "Content-Range": `bytes */${blob.size}` },
    });
  const headers = new Headers(response.headers);
  headers.set("Content-Range", `bytes ${start}-${end}/${blob.size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(blob.slice(start, end + 1, blob.type), {
    status: 206,
    headers,
  });
}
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
  const media = url.pathname.match(MEDIA_PATH);
  if (media && (url.origin === ROOT.origin || url.hostname === MEDIA_HOST)) {
    event.respondWith(serveMedia(req, media[1]));
    return;
  }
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

// Notifications shown by the app (iPad and iPhone home screen apps must use
// the service worker). Tapping one opens Ardy in the right conversation.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { roomId, channel } = event.notification.data || {};
  const url = new URL("./", self.location.href);
  if (roomId) url.searchParams.set("room", roomId);
  if (channel) url.searchParams.set("channel", channel);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (client.url.startsWith(new URL("./", self.location.href).href)) {
          await client.focus();
          return client.navigate?.(url.href);
        }
      }
      return self.clients.openWindow(url.href);
    })(),
  );
});
