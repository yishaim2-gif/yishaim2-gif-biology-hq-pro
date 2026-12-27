"use client";

/**
 * Client-side SHA-256 question cache in IndexedDB + per-provider telemetry.
 * Ensures repeated identical Campus IL questions hit local cache instantly (0 credits).
 */

const CACHE_DB_NAME = "biohq_ai_cache_v1";
const CACHE_STORE = "qa_entries";
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const LOCAL_STATS_KEY = "biohq_ai_client_stats_v1";

export interface LocalAiCacheEntry {
  hash: string;
  reply: string;
  modelUsed: string;
  endpointUsed?: string;
  createdAt: number;
}

export interface LocalAiProviderCounts {
  puter: number;
  cache: number;
  offline: number;
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(CACHE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.createObjectStore(CACHE_STORE, { keyPath: "hash" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function computeClientQuestionHash(parts: {
  question: string;
  browserContext?: string;
  mode?: string;
  answerStyle?: string;
  quickAction?: string;
  hasImage?: boolean;
}): Promise<string | null> {
  if (parts.hasImage || typeof window === "undefined" || !window.crypto?.subtle) return null;
  const q = (parts.question || "").replace(/\s+/g, " ").trim().toLowerCase();
  const c = (parts.browserContext || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 1200);
  if (q.length < 8 && c.length < 40) return null;
  const payload = JSON.stringify({
    v: 1,
    q,
    c,
    m: parts.mode || "full",
    s: parts.answerStyle || "concise",
    a: parts.quickAction || "",
  });
  const encoded = new TextEncoder().encode(payload);
  const digest = await window.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function getClientAiCache(hash: string): Promise<LocalAiCacheEntry | null> {
  if (!hash) return null;
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CACHE_STORE, "readonly");
      const req = tx.objectStore(CACHE_STORE).get(hash);
      req.onsuccess = () => {
        const entry = req.result as LocalAiCacheEntry | undefined;
        if (!entry || Date.now() - entry.createdAt > CACHE_TTL_MS) {
          resolve(null);
          return;
        }
        resolve(entry);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setClientAiCache(entry: LocalAiCacheEntry): Promise<void> {
  if (!entry.hash || !entry.reply) return;
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CACHE_STORE, "readwrite");
      tx.objectStore(CACHE_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getLocalAiClientStats(): LocalAiProviderCounts {
  if (typeof window === "undefined") return { puter: 0, cache: 0, offline: 0 };
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<LocalAiProviderCounts>;
      return {
        puter: Number(p.puter || 0),
        cache: Number(p.cache || 0),
        offline: Number(p.offline || 0),
      };
    }
  } catch {
    // ignore
  }
  return { puter: 0, cache: 0, offline: 0 };
}

export function bumpLocalAiClientStat(kind: keyof LocalAiProviderCounts): void {
  if (typeof window === "undefined") return;
  try {
    const cur = getLocalAiClientStats();
    cur[kind] = (cur[kind] || 0) + 1;
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(cur));
  } catch {
    // ignore
  }
}
