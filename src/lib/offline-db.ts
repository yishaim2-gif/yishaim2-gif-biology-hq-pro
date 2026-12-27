"use client";

/**
 * Offline-First IndexedDB cache & idempotent background sync queue for Biology HQ PRO (v3.8.0).
 * - Client-generated UUID (idempotencyKey) on every queued mutation prevents duplicate answers/FSRS reviews.
 * - Cross-tab synchronization via navigator.locks + BroadcastChannel so tabs never double-flush.
 */

const DB_NAME = "biohq_offline_v1";
const DB_VERSION = 1;
const STORE_CONTENT = "content";
const STORE_QUEUE = "syncQueue";
const SYNC_LOCK_NAME = "biohq_offline_sync_lock_v1";
const SYNC_CHANNEL_NAME = "biohq_sync_channel_v1";

export interface OfflineQueueItem {
  id?: number;
  uuid: string;
  url: string;
  method: "POST" | "PATCH" | "PUT";
  body: unknown;
  createdAt: string;
}

function generateUuid(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // fallback
  }
  return `bio-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

let syncChannel: BroadcastChannel | null = null;
function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!syncChannel) {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannel.addEventListener("message", (ev) => {
        if (ev?.data?.type === "QUEUE_UPDATED") {
          void getPendingQueueCount().then((pending) => {
            window.dispatchEvent(
              new CustomEvent("biohq-offline-status", {
                detail: { offline: !navigator.onLine, pending },
              })
            );
          });
        }
      });
    } catch {
      return null;
    }
  }
  return syncChannel;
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
  try {
    getSyncChannel()?.postMessage({ type: "QUEUE_UPDATED", pending });
  } catch {
    // ignore
  }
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
  const uuid = generateUuid();
  const bodyWithUuid =
    body && typeof body === "object" && !Array.isArray(body)
      ? { ...(body as Record<string, unknown>), idempotencyKey: uuid, clientEventId: uuid }
      : body;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      const item: OfflineQueueItem = {
        uuid,
        url,
        method,
        body: bodyWithUuid,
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

async function runFlushUnlocked(): Promise<number> {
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
    const key = item.uuid || generateUuid();
    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify(item.body),
      });
      if (res.ok || res.status === 409 || (res.status >= 400 && res.status < 500)) {
        synced += 1;
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_QUEUE, "readwrite");
          if (item.id !== undefined) tx.objectStore(STORE_QUEUE).delete(item.id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      }
    } catch {
      break;
    }
  }

  const remaining = await getPendingQueueCount();
  emitOfflineStatus(remaining);
  return synced;
}

export async function flushOfflineQueue(): Promise<number> {
  if (typeof window === "undefined" || !navigator.onLine) return 0;
  // Cross-tab lock using navigator.locks so two tabs never send the same mutation twice
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(SYNC_LOCK_NAME, { ifAvailable: true }, async (lock) => {
      if (!lock) return 0;
      return runFlushUnlocked();
    });
  }
  return runFlushUnlocked();
}

if (typeof window !== "undefined") {
  getSyncChannel();
  window.addEventListener("online", () => {
    void flushOfflineQueue();
  });
  window.addEventListener("offline", () => {
    void getPendingQueueCount().then(emitOfflineStatus);
  });
}
