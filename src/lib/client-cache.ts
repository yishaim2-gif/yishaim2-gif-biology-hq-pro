"use client";

/**
 * Lightweight optimistic localStorage cache + in-flight GET request deduplication.
 * Prevents duplicate /api/chat, /api/settings, /api/exams, /api/bagrut, /api/study-plan hits on load
 * and renders cached data immediately while silently refreshing from the cloud.
 */

const CACHE_PREFIX = "biohq_swr_v1:";

interface CacheEnvelope<T> {
  ts: number;
  data: T;
}

const inflight = new Map<string, Promise<unknown>>();
const memoryCache = new Map<string, CacheEnvelope<unknown>>();

export function readCache<T>(key: string, maxAgeMs = 1000 * 60 * 60 * 24): T | null {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const mem = memoryCache.get(fullKey);
  if (mem && Date.now() - mem.ts <= maxAgeMs) {
    return mem.data as T;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== "number") return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    memoryCache.set(fullKey, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): void {
  const fullKey = `${CACHE_PREFIX}${key}`;
  const env: CacheEnvelope<T> = { ts: Date.now(), data };
  memoryCache.set(fullKey, env);
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(fullKey, JSON.stringify(env));
  } catch {
    // ignore quota exceeded
  }
}

export function invalidateCache(keyOrPrefix: string): void {
  const fullPrefix = `${CACHE_PREFIX}${keyOrPrefix}`;
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(fullPrefix)) memoryCache.delete(k);
  }
  if (typeof window === "undefined") return;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(fullPrefix)) localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}

/**
 * Deduplicates simultaneous GET requests to the same URL so multiple mounted components
 * share a single network round-trip.
 */
export async function dedupFetchJson<T>(url: string, opts?: { cacheKey?: string; forceFresh?: boolean; init?: RequestInit }): Promise<T> {
  const dedupKey = url;
  if (!opts?.forceFresh) {
    const existing = inflight.get(dedupKey);
    if (existing) return existing as Promise<T>;
  }

  const p = (async () => {
    try {
      const res = await fetch(url, { cache: "no-store", ...(opts?.init || {}) });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as T;
      if (opts?.cacheKey) writeCache(opts.cacheKey, data);
      return data;
    } finally {
      inflight.delete(dedupKey);
    }
  })();

  inflight.set(dedupKey, p);
  return p;
}
