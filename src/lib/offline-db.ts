"use client";

/**
 * Offline-First IndexedDB cache & background sync queue for Biology HQ PRO.
 * Caches 80 summaries, flashcards, and 11+ Bagrut exam listings for full offline study,
 * and queues mutating requests to auto-sync to Supabase when connectivity returns.
 */

const DB_NAME = "biohq_offline_v1";
const DB_VERSION = 1;
const STORE_CONTENT = "content";
const STORE_QUEUE = "syncQueue";

export interface OfflineQueueItem {
  id?: number;
  url: string;
  method: "POST" | "PATCH" | "PUT";
  body: unknown;
  createdAt: string;
}

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CONTENT)) {
          db.createObjectStore(STORE_CONTENT);
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: "id", autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineSnapshot(key: string, value: unknown): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CONTENT, "readwrite");
      tx.objectStore(STORE_CONTENT).put({ value, updatedAt: new Date().toISOString() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineSnapshot<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CONTENT, "readonly");
      const req = tx.objectStore(STORE_CONTENT).get(key);
      req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function emitOfflineStatus(pending: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("biohq-offline-status", {
      detail: { offline: !navigator.onLine, pending },
    })
  );
}

export async function getPendingQueueCount(): Promise<number> {
  const db = await openOfflineDb();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).count();
      req.onsuccess = () => resolve(Number(req.result || 0));
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export async function enqueueOfflineMutation(
  url: string,
  method: "POST" | "PATCH" | "PUT",
  body: unknown
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      const item: OfflineQueueItem = {
        url,
        method,
        body,
        createdAt: new Date().toISOString(),
      };
      tx.objectStore(STORE_QUEUE).add(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  const count = await getPendingQueueCount();
  emitOfflineStatus(count);
}

export async function flushOfflineQueue(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  const db = await openOfflineDb();
  if (!db) return 0;

  const items = await new Promise<OfflineQueueItem[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  if (items.length === 0) return 0;

  let synced = 0;
  for (const item of items) {
    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.body),
      });
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        synced += 1;
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_QUEUE, "readwrite");
          if (item.id !== undefined) tx.objectStore(STORE_QUEUE).delete(item.id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch {
      // Stop on first network failure and retry next time online
      break;
    }
  }

  const remaining = await getPendingQueueCount();
  emitOfflineStatus(remaining);
  return synced;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    void flushOfflineQueue();
  });
  window.addEventListener("offline", () => {
    void getPendingQueueCount().then(emitOfflineStatus);
  });
}
