"use client";

/**
 * Batched 800ms debounced cloud-save queue to minimize Supabase round-trips
 * and coalesce rapid successive writes (e.g., typing notes, toggling multiple checkpoints, rating flashcards).
 */

interface PendingWrite {
  url: string;
  method: "POST" | "PATCH" | "PUT";
  body: unknown;
  timer: number;
  resolvers: Array<(res: Response | null) => void>;
}

const DEFAULT_DEBOUNCE_MS = 800;
const pendingMap = new Map<string, PendingWrite>();

function emitSyncState(state: "saving" | "synced") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("biohq-sync", { detail: { state } }));
}

export function scheduleDebouncedCloudSave(
  key: string,
  url: string,
  body: unknown,
  opts?: { method?: "POST" | "PATCH" | "PUT"; delayMs?: number }
): Promise<Response | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const method = opts?.method || "POST";
  const delayMs = opts?.delayMs ?? DEFAULT_DEBOUNCE_MS;

  return new Promise((resolve) => {
    const existing = pendingMap.get(key);
    if (existing) {
      window.clearTimeout(existing.timer);
      existing.url = url;
      existing.method = method;
      existing.body = body;
      existing.resolvers.push(resolve);
      existing.timer = window.setTimeout(() => void flushCloudSave(key), delayMs);
      return;
    }

    const entry: PendingWrite = {
      url,
      method,
      body,
      resolvers: [resolve],
      timer: window.setTimeout(() => void flushCloudSave(key), delayMs),
    };
    pendingMap.set(key, entry);
  });
}

export async function flushCloudSave(key: string): Promise<void> {
  const entry = pendingMap.get(key);
  if (!entry) return;
  pendingMap.delete(key);
  window.clearTimeout(entry.timer);

  emitSyncState("saving");
  let response: Response | null = null;
  try {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      throw new Error("offline");
    }
    response = await fetch(entry.url, {
      method: entry.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry.body),
    });
    if (!response.ok && response.status >= 500) {
      throw new Error("server_error");
    }
  } catch {
    response = null;
    try {
      const { enqueueOfflineMutation } = await import("./offline-db");
      await enqueueOfflineMutation(entry.url, entry.method, entry.body);
    } catch {
      // ignore if IndexedDB unavailable
    }
  } finally {
    emitSyncState("synced");
  }

  for (const r of entry.resolvers) {
    r(response);
  }
}

export async function flushAllCloudSaves(): Promise<void> {
  const keys = Array.from(pendingMap.keys());
  await Promise.all(keys.map((k) => flushCloudSave(k)));
}

// Automatically flush any queued writes when the student leaves/hides the tab
if (typeof window !== "undefined") {
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && pendingMap.size > 0) {
      void flushAllCloudSaves();
    }
  });
}
