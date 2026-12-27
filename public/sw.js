const APP_VERSION = "3.8.0";
const CACHE_NAME = "biohq-pro-v3.8.0";
// Critical: never reload automatically when connectivity returns mid-answer!
const RELOAD_ON_ONLINE = false;
const STATIC_ASSETS = [
  "/",
  "/manifest.json",
  "/icons/icon-192.png",
  "/brand-banner.webp",
  "/icons/icon-512.png",
  "/apple-touch-icon.png",
];
const IDB_NAME = "biohq_sw_cache_v1";
const IDB_STORE = "api_responses";
const OFFLINE_API_PATHS = ["/api/summaries", "/api/flashcards", "/api/exams", "/api/questions"];

function openSwIdb() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putIdbResponse(key, response) {
  try {
    const db = await openSwIdb();
    if (!db) return;
    const bodyText = await response.clone().text();
    const contentType = response.headers.get("content-type") || "application/json";
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ bodyText, contentType, savedAt: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage errors
  }
}

async function getIdbResponse(key) {
  try {
    const db = await openSwIdb();
    if (!db) return null;
    const entry = await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    if (!entry) return null;
    return new Response(entry.bodyText, {
      status: 200,
      headers: { "Content-Type": entry.contentType, "X-BioHQ-Offline-Cache": "1" },
    });
  } catch {
    return null;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Only remove obsolete biohq-pro caches; NEVER touch IndexedDB or user offline data stores
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("biohq-pro-") && k !== CACHE_NAME).map((k) => caches.delete(k))
      );
      await self.clients.claim();
      const clients = await self.clients.matchAll({ type: "window" });
      for (const client of clients) {
        client.postMessage({
          type: "BIOHQ_SW_UPDATED",
          version: APP_VERSION,
          reloadOnOnline: RELOAD_ON_ONLINE,
        });
      }
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Offline-first IndexedDB fallback for 80 summaries, flashcards, exams, and question bank
  const isOfflineContentApi = OFFLINE_API_PATHS.some((p) => url.pathname === p);
  if (isOfflineContentApi) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            void putIdbResponse(url.pathname + url.search, res);
          }
          return res;
        })
        .catch(async () => {
          const cached = await getIdbResponse(url.pathname + url.search);
          if (cached) return cached;
          const baseCached = await getIdbResponse(url.pathname);
          if (baseCached) return baseCached;
          return new Response(JSON.stringify({ offline: true }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        })
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  const isHtmlNav =
    req.mode === "navigate" ||
    (req.headers.get("accept") || "").includes("text/html");

  if (isHtmlNav) {
    // Network-First with cache App Shell fallback (never strands offline students)
    event.respondWith(
      fetch(new Request(req, { cache: "no-store" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/")))
    );
    return;
  }

  // Network-First with cache fallback for static assets
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => undefined);
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
