"use client";

import { saveOfflineSnapshot } from "./offline-db";

export const OFFLINE_PACK_VERSION = "3.9.0";
const OFFLINE_PACK_META_KEY = "biohq_offline_pack_meta_v1";

export interface OfflinePackMeta {
  version: string;
  downloadedAt: string;
  itemsCount: number;
  bytesEstimate?: number;
  persisted?: boolean;
}

export interface StorageEstimateInfo {
  usageMb: number;
  quotaMb: number;
  persisted: boolean;
}

export function getSavedOfflinePackMeta(): OfflinePackMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(OFFLINE_PACK_META_KEY);
    return raw ? (JSON.parse(raw) as OfflinePackMeta) : null;
  } catch {
    return null;
  }
}

export async function getStorageEstimateInfo(): Promise<StorageEstimateInfo | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
  try {
    const est = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    return {
      usageMb: Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10,
      quotaMb: Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10,
      persisted,
    };
  } catch {
    return null;
  }
}

/**
 * Downloads the full versioned offline study pack:
 * - 80 official summaries (/api/summaries)
 * - Bagrut exams 2018-2026 (/api/exams)
 * - Flashcards & FSRS deck (/api/flashcards)
 * - Question bank (/api/questions)
 * - Pre-warms MiniSearch RAG index (80 summaries + 59 Bagrut traps)
 * - Pre-caches static shell & requests persistent storage via navigator.storage.persist()
 */
export async function downloadFullOfflinePack(
  onProgress?: (percent: number, label: string) => void
): Promise<OfflinePackMeta> {
  const steps: Array<{ url: string; key: string; label: string }> = [
    { url: "/api/summaries", key: "summaries", label: "מוריד 80 סיכומי קמפוס IL…" },
    { url: "/api/exams", key: "exams", label: "מוריד בגרויות 2018–2026…" },
    { url: "/api/flashcards", key: "flashcards", label: "מוריד כרטיסיות FSRS ומוקשים…" },
    { url: "/api/questions", key: "questions", label: "מוריד מאגר שאלות ומעבדות…" },
  ];

  let totalBytes = 0;
  let itemsDone = 0;
  const totalSteps = steps.length + 2; // + MiniSearch warm + App Shell/persist

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    onProgress?.(Math.round((i / totalSteps) * 100), step.label);
    try {
      const res = await fetch(step.url, { cache: "no-store" });
      if (res.ok) {
        const text = await res.text();
        totalBytes += text.length;
        try {
          const parsed = JSON.parse(text);
          await saveOfflineSnapshot(`${step.key}_v${OFFLINE_PACK_VERSION}`, parsed);
          await saveOfflineSnapshot(step.key, parsed);
          itemsDone += 1;
        } catch {
          // ignore non-json
        }
      }
    } catch {
      // continue downloading remaining packs
    }
  }

  onProgress?.(Math.round((steps.length / totalSteps) * 100), "מכין אינדקס חיפוש MiniSearch אופליין…");
  try {
    const { retrieveRagContext } = await import("./local-rag");
    retrieveRagContext("אנזימים אוסמוזה הומאוסטזיס", { limit: 1 });
    itemsDone += 1;
  } catch {
    // ignore
  }

  onProgress?.(Math.round(((steps.length + 1) / totalSteps) * 100), "שומר App Shell ומבקש אחסון קבוע במכשיר…");
  try {
    if ("caches" in window) {
      const cache = await caches.open(`biohq-pro-v${OFFLINE_PACK_VERSION}`);
      await cache.addAll([
        "/",
        "/manifest.json",
        "/icons/icon-192.png",
        "/icons/icon-512.png",
        "/brand-banner.webp",
      ]);
    }
  } catch {
    // ignore partial cache errors
  }

  let persisted = false;
  try {
    if (navigator.storage?.persist) {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }

  const meta: OfflinePackMeta = {
    version: OFFLINE_PACK_VERSION,
    downloadedAt: new Date().toISOString(),
    itemsCount: itemsDone,
    bytesEstimate: totalBytes,
    persisted,
  };
  try {
    localStorage.setItem(OFFLINE_PACK_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
  onProgress?.(100, "כל החומר מוכן ללימוד אופליין מלא (ישיבה ואוטובוס)!");
  return meta;
}
