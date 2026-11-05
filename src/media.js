// Ardy media lives in Cloud Firestore instead of Cloud Storage, so photos and
// GIFs work on the free Spark plan (new Storage buckets require Blaze billing).
//
// A file becomes one metadata document plus up to 11 binary chunks:
//   ardyMedia/{id}                 { ownerId, type, name, size, chunks, createdAt }
//   ardyMedia/{id}/chunks/{index}  { data: bytes (<= 960,000 bytes) }
//
// Like a Storage download URL, the unguessable id is the capability: anyone
// holding the exact link can read it, nobody can list, and only the owner
// can create or delete. The public link is served by the service worker
// (public/sw.js); loadMediaURL() is the in-page fallback when no service
// worker controls the page (first visit, previews, local development).
import {
  auth,
  emulator,
  firebaseConfig,
  write,
  Base64Bytes,
} from "./firebase.js";

export const MEDIA_BASE =
  "https://ardy03851-bit.github.io/ardy-chat-web/ardy-media/";
export const CHUNK_BYTES = 960000;
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const ID = /\/ardy-media\/([A-Za-z0-9]{32})(?:[?#].*)?$/;

export function mediaId(url) {
  try {
    return String(url || "").match(ID)?.[1] || null;
  } catch {
    return null;
  }
}
export const mediaURL = (id) => MEDIA_BASE + id;

function docsOrigin() {
  const origin = emulator
    ? "http://127.0.0.1:8080"
    : "https://firestore.googleapis.com";
  return `${origin}/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/ardyMedia/`;
}
async function blobToBase64(blob) {
  // arrayBuffer() is more reliable than FileReader for files restored from
  // IndexedDB (notably Safari/iPadOS).
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Upload a File/Blob and resolve to its public Ardy media link. */
function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function uploadMedia(file, { name = file.name || "file" } = {}) {
  if (!file?.size) throw new Error("Empty files cannot be uploaded.");
  if (file.size > MAX_MEDIA_BYTES)
    throw new Error("That file is too large. The limit is 10 MB.");
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to continue.");
  try {
    file = new Blob([await file.arrayBuffer()], { type: file.type });
  } catch {
    throw new Error("That file couldn’t be read anymore. Choose it again and retry.");
  }
  const id = randomId();
  const chunks = Math.ceil(file.size / CHUNK_BYTES);
  await write(`ardyMedia/${id}`, {
    ownerId: user.uid,
    type: file.type || "application/octet-stream",
    name: String(name).slice(0, 255),
    size: file.size,
    chunks,
    createdAt: Date.now(),
  });
  const indexes = [...Array(chunks).keys()];
  // Two chunk uploads at a time keeps slow connections responsive.
  const workers = Array.from({ length: Math.min(2, chunks) }, async () => {
    while (indexes.length) {
      const index = indexes.shift();
      const slice = file.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES);
      await write(
        `ardyMedia/${id}/chunks/${index}`,
        { data: new Base64Bytes(await blobToBase64(slice)) },
        { timeout: 90000 },
      );
    }
  });
  try {
    await Promise.all(workers);
  } catch (error) {
    deleteMedia(mediaURL(id), chunks).catch(() => {});
    throw error;
  }
  return { id, url: mediaURL(id) };
}

/** Best-effort removal of media you own (frees the free-tier quota). */
export async function deleteMedia(url, knownChunks) {
  const id = mediaId(url);
  if (!id) return;
  let chunks = knownChunks;
  if (!chunks) {
    const response = await fetch(docsOrigin() + id + key());
    if (!response.ok) return;
    chunks = Number((await response.json()).fields?.chunks?.integerValue || 0);
  }
  for (let i = 0; i < chunks; i++)
    await write(`ardyMedia/${id}/chunks/${i}`, null, { remove: true }).catch(
      () => {},
    );
  await write(`ardyMedia/${id}`, null, { remove: true });
}

const key = () => (emulator ? "" : `?key=${firebaseConfig.apiKey}`);
const loaded = new Map();
/** Resolve an Ardy media link to a local blob: URL (in-page fallback). */
export function loadMediaURL(url) {
  const id = mediaId(url);
  if (!id) return Promise.resolve(null);
  if (!loaded.has(id))
    loaded.set(
      id,
      (async () => {
        const base = docsOrigin() + id;
        const metaResponse = await fetch(base + key());
        if (!metaResponse.ok) throw new Error("Media not found.");
        const meta = (await metaResponse.json()).fields || {};
        const chunks = Number(meta.chunks?.integerValue || 0);
        const parts = await Promise.all(
          [...Array(chunks).keys()].map(async (i) => {
            const response = await fetch(`${base}/chunks/${i}${key()}`);
            if (!response.ok) throw new Error("Media is incomplete.");
            const body = await response.json();
            return base64ToBytes(body.fields?.data?.bytesValue || "");
          }),
        );
        const blob = new Blob(parts, {
          type: meta.type?.stringValue || "application/octet-stream",
        });
        return URL.createObjectURL(blob);
      })().catch((error) => {
        loaded.delete(id);
        throw error;
      }),
    );
  return loaded.get(id);
}

// Images whose media link fails (no service worker yet) are hydrated in-page.
export function installMediaFallback(root = document) {
  root.addEventListener(
    "error",
    (event) => {
      const el = event.target;
      if (
        !(el instanceof HTMLImageElement || el instanceof HTMLMediaElement) ||
        el.dataset.ardyMedia
      )
        return;
      const src = el.currentSrc || el.src;
      if (!mediaId(src)) return;
      event.stopImmediatePropagation();
      el.dataset.ardyMedia = "loading";
      loadMediaURL(src)
        .then((blob) => {
          el.dataset.ardyMedia = "ready";
          el.hidden = false;
          el.parentElement?.removeAttribute("data-image-failed");
          el.src = blob;
        })
        .catch(() => {
          el.dataset.ardyMedia = "failed";
          el.hidden = true;
          el.parentElement?.setAttribute("data-image-failed", "true");
        });
    },
    true,
  );
  // Links (open original / file attachments) without a controlling worker.
  root.addEventListener(
    "click",
    (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link || !mediaId(link.href)) return;
      if (
        navigator.serviceWorker?.controller &&
        location.hostname === new URL(MEDIA_BASE).hostname
      )
        return;
      event.preventDefault();
      const tab = window.open("", "_blank");
      loadMediaURL(link.href)
        .then((blob) => {
          if (tab) tab.location.href = blob;
          else location.href = blob;
        })
        .catch(() => tab?.close());
    },
    true,
  );
}
