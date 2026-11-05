import { initializeApp, getApps } from "firebase/app";
import {
  initializeAuth,
  getAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  connectAuthEmulator,
} from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  connectFirestoreEmulator,
  terminate,
  clearIndexedDbPersistence,
} from "firebase/firestore";

export const firebaseConfig = {
  apiKey: "AIzaSyCe0SRnXJw5Fnjk57zSy2OOP1-XVjL2h24",
  authDomain: "ardy-chat.firebaseapp.com",
  projectId: "ardy-chat",
  storageBucket: "ardy-chat.firebasestorage.app",
  messagingSenderId: "918849102102",
  appId: "1:918849102102:web:ced5da217bdc207d55b037",
};
// Reuse SDK instances during hot reloads instead of configuring another cache.
const previousApp = getApps().find(
  (candidate) => candidate.name === "[DEFAULT]",
);
const app = previousApp || initializeApp(firebaseConfig);
let isolated = false;
try {
  isolated = window.self === window.top;
} catch {
  /* Cross-origin preview. */
}
export const auth = previousApp
  ? getAuth(app)
  : initializeAuth(app, {
      persistence: isolated
        ? [
            indexedDBLocalPersistence,
            browserLocalPersistence,
            inMemoryPersistence,
          ]
        : inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
export const db = previousApp
  ? getFirestore(app)
  : initializeFirestore(app, {
      localCache: isolated
        ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        : memoryLocalCache(),
    });
// Production hosts can never select the emulators. The loopback exception lets
// us test the exact built PWA, including offline boot, against local test data.
export const emulator =
  (import.meta.env.DEV || location.hostname === "127.0.0.1") &&
  new URLSearchParams(location.search).has("emulator");
if (emulator && !previousApp) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
export const login = () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
};
export { onAuthStateChanged, signOut };

// Raw binary for Firestore `bytes` fields, already base64-encoded.
export class Base64Bytes {
  constructor(base64) {
    this.base64 = base64;
  }
}
function encodeValue(value) {
  if (value === null) return { nullValue: null };
  if (value instanceof Base64Bytes) return { bytesValue: value.base64 };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number")
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  if (Array.isArray(value))
    return { arrayValue: { values: value.map(encodeValue) } };
  return {
    mapValue: {
      fields: Object.fromEntries(
        Object.entries(value).map(([key, val]) => [key, encodeValue(val)]),
      ),
    },
  };
}
// REST mutations never enter Firestore's offline write queue. A failed send stays
// in the composer, and can only be retried by the person who wrote it.
export async function write(
  path,
  data,
  { remove = false, merge = false, timeout: limit = 12000 } = {},
) {
  if (!navigator.onLine)
    throw new Error(
      "You’re offline. Conversations are read-only until you reconnect.",
    );
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error("Sign in to continue.");
  const token = await currentUser.getIdToken();
  if (auth.currentUser?.uid !== currentUser.uid)
    throw new Error("Your account changed. Try again after signing in.");
  const origin = emulator
    ? "http://127.0.0.1:8080"
    : "https://firestore.googleapis.com";
  const base = `${origin}/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${path}`;
  const masks = merge
    ? "?" +
      Object.keys(data)
        .map((k) => "updateMask.fieldPaths=" + encodeURIComponent(k))
        .join("&")
    : "";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), limit);
  try {
    const response = await fetch(base + masks, {
      method: remove ? "DELETE" : "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: remove ? undefined : JSON.stringify(encodeValue(data).mapValue),
      signal: controller.signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const error = new Error(
        body.error?.message || `Request failed (${response.status}).`,
      );
      error.code =
        body.error?.status === "PERMISSION_DENIED"
          ? "permission-denied"
          : body.error?.status;
      throw error;
    }
    return remove ? null : response.json();
  } finally {
    clearTimeout(timeout);
  }
}

// Guarded per-account offline archive. It degrades to memory in embedded previews
// or privacy modes. Never share one user's history with another signed-in account.
let memory = new Map();
let cachePromise;
function cacheDB() {
  if (!isolated) return Promise.resolve(null);
  if (!cachePromise)
    cachePromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open("ardy-offline-v1", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("snapshots");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  return cachePromise;
}
export async function cacheGet(key) {
  const cache = await cacheDB();
  if (!cache) return memory.get(key);
  return new Promise((resolve) => {
    try {
      const req = cache
        .transaction("snapshots")
        .objectStore("snapshots")
        .get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}
export async function cacheSet(key, value) {
  memory.set(key, value);
  const cache = await cacheDB();
  if (!cache) return;
  await new Promise((resolve) => {
    try {
      const tx = cache.transaction("snapshots", "readwrite");
      tx.objectStore("snapshots").put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    } catch {
      resolve();
    }
  });
}
export async function cacheClear() {
  memory.clear();
  const cache = await cacheDB();
  if (cache)
    await new Promise((resolve) => {
      const tx = cache.transaction("snapshots", "readwrite");
      tx.objectStore("snapshots").clear();
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
}
export async function clearDeviceHistory() {
  await cacheClear();
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch {
    /* Another tab can hold the database open; tell the user in UI. */
  }
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_MEDIA" });
  } catch {}
}
