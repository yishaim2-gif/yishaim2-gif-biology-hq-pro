import crypto from "crypto";
import { isSupabaseConfigured, loadStateRow, loadStateRowWithStatus, upsertStateRow } from "./supabase";

export type AiProviderId =
  | "gemini"
  | "groq"
  | "openrouter"
  | "cloudflare"
  | "sambanova"
  | "puter"
  | "cache";

export interface AiProviderStats {
  counts: Record<AiProviderId, number>;
  lastProvider?: string;
  lastModel?: string;
  updatedAt: string;
}

export interface AiTelemetryRow {
  providerStats?: AiProviderStats;
  dailyQuota?: Record<string, number>;
  updatedAt: string;
}

export const AI_TELEMETRY_ROW_ID = "ai_telemetry_v1";
const CACHE_ROW_ID = "ai_cache_v1";
const MAX_CACHE_ENTRIES = 120;
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface ServerAiCacheEntry {
  hash: string;
  reply: string;
  modelUsed: string;
  endpointUsed: string;
  createdAt: number;
  hits: number;
}

type ServerAiCacheMap = Record<string, ServerAiCacheEntry>;

const memoryCache = new Map<string, ServerAiCacheEntry>();
let telemetryMemCache: AiTelemetryRow = {
  dailyQuota: {},
  updatedAt: new Date().toISOString(),
};
let statsCache: AiProviderStats = {
  counts: {
    gemini: 0,
    groq: 0,
    openrouter: 0,
    cloudflare: 0,
    sambanova: 0,
    puter: 0,
    cache: 0,
  },
  updatedAt: new Date().toISOString(),
};

/** Load isolated AI telemetry row (never touches main or auth_pins_v1). */
export async function readAiTelemetryAsync(): Promise<AiTelemetryRow> {
  if (isSupabaseConfigured()) {
    const res = await loadStateRowWithStatus<AiTelemetryRow>(AI_TELEMETRY_ROW_ID);
    if (res.status === "ok" && res.data && typeof res.data === "object") {
      telemetryMemCache = {
        providerStats: res.data.providerStats,
        dailyQuota: res.data.dailyQuota && typeof res.data.dailyQuota === "object" ? res.data.dailyQuota : {},
        updatedAt: res.data.updatedAt || new Date().toISOString(),
      };
      return telemetryMemCache;
    }
  }
  return telemetryMemCache;
}

/** Save isolated AI telemetry row (non-fatal if offline). */
export async function writeAiTelemetryAsync(
  mutator: (row: AiTelemetryRow) => void
): Promise<AiTelemetryRow> {
  const current = await readAiTelemetryAsync();
  const next: AiTelemetryRow = {
    providerStats: current.providerStats
      ? {
          counts: { ...current.providerStats.counts },
          lastProvider: current.providerStats.lastProvider,
          lastModel: current.providerStats.lastModel,
          updatedAt: current.providerStats.updatedAt,
        }
      : undefined,
    dailyQuota: { ...(current.dailyQuota || {}) },
    updatedAt: new Date().toISOString(),
  };
  mutator(next);
  // Keep only last 4 days of quota keys to keep the row tiny
  const cutoffDate = new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10);
  for (const key of Object.keys(next.dailyQuota || {})) {
    const datePart = key.split(":")[1] || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && datePart < cutoffDate) {
      delete next.dailyQuota![key];
    }
  }
  telemetryMemCache = next;
  if (isSupabaseConfigured()) {
    await upsertStateRow(AI_TELEMETRY_ROW_ID, next, 1);
  }
  return next;
}

/**
 * Removes emails, Israeli ID numbers (9 digits with optional separators),
 * and phone numbers before sending prompts to free-tier external AI providers.
 */
export function scrubPiiForFreeTier(input: string): string {
  if (!input) return "";
  return input
    // Email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[מייל הוסר]")
    // Israeli phone numbers (05x-xxxxxxx or +972-5x-xxxxxxx)
    .replace(/(?:\+972|0)[-\s]?5\d[-\s]?\d{3}[-\s]?\d{4}/g, "[טלפון הוסר]")
    // Explicit ID patterns in Hebrew/English (ת"ז 123456789)
    .replace(/(ת\.?ז\.?|תעודת\s*זהות|id\s*#?|מספר\s*זהות)\s*[:#-]?\s*\d{8,9}/gi, "$1 [הוסר]")
    // Standalone 9-digit numbers resembling Israeli IDs (avoid touching years/exam codes like 043381)
    .replace(/\b\d{9}\b/g, "[מספר הוסר]");
}

/**
 * Estimates tokens conservatively for Hebrew + English text and trims prompt text
 * under a strict budget (e.g., 3500 tokens for Groq's 8K TPM cap).
 */
export function estimateTokensRough(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 2.8);
}

export function trimTextToTokenBudget(text: string, maxTokens: number): string {
  if (!text) return "";
  const maxChars = Math.max(400, Math.floor(maxTokens * 2.8));
  if (text.length <= maxChars) return text;
  const head = text.slice(0, Math.floor(maxChars * 0.65));
  const tail = text.slice(-Math.floor(maxChars * 0.3));
  return `${head}\n...[טקסט ארוך קוצר אוטומטית]...\n${tail}`;
}

export function computeQuestionCacheKey(parts: {
  question: string;
  browserContext?: string;
  mode?: string;
  answerStyle?: string;
  quickAction?: string;
  hasImage?: boolean;
}): string | null {
  // Never cache image-dependent prompts solely by text (different graphs can share generic text)
  if (parts.hasImage) return null;
  const normalizedQ = (parts.question || "").replace(/\s+/g, " ").trim().toLowerCase();
  const normalizedCtx = (parts.browserContext || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 1200);
  if (normalizedQ.length < 8 && normalizedCtx.length < 40) return null;

  const payload = JSON.stringify({
    v: 1,
    q: normalizedQ,
    c: normalizedCtx,
    m: parts.mode || "full",
    s: parts.answerStyle || "concise",
    a: parts.quickAction || "",
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

function normalizeProvider(raw: string): AiProviderId {
  const s = raw.toLowerCase();
  if (s.includes("cache")) return "cache";
  if (s.includes("groq")) return "groq";
  if (s.includes("openrouter")) return "openrouter";
  if (s.includes("cloudflare")) return "cloudflare";
  if (s.includes("sambanova")) return "sambanova";
  if (s.includes("puter")) return "puter";
  return "gemini";
}

export async function recordProviderStat(providerOrEndpoint: string, modelUsed?: string): Promise<void> {
  const provider = normalizeProvider(providerOrEndpoint);
  statsCache = {
    counts: {
      ...statsCache.counts,
      [provider]: (statsCache.counts[provider] || 0) + 1,
    },
    lastProvider: provider,
    lastModel: modelUsed || statsCache.lastModel,
    updatedAt: new Date().toISOString(),
  };

  try {
    await writeAiTelemetryAsync((row) => {
      const existing = row.providerStats;
      const nextCounts = {
        gemini: existing?.counts?.gemini || 0,
        groq: existing?.counts?.groq || 0,
        openrouter: existing?.counts?.openrouter || 0,
        cloudflare: existing?.counts?.cloudflare || 0,
        sambanova: existing?.counts?.sambanova || 0,
        puter: existing?.counts?.puter || 0,
        cache: existing?.counts?.cache || 0,
      };
      nextCounts[provider] = (nextCounts[provider] || 0) + 1;
      const merged: AiProviderStats = {
        counts: nextCounts,
        lastProvider: provider,
        lastModel: modelUsed || existing?.lastModel,
        updatedAt: new Date().toISOString(),
      };
      row.providerStats = merged;
      statsCache = merged;
    });
  } catch {
    // non-fatal telemetry failure
  }
}

export async function getServerProviderStats(): Promise<AiProviderStats> {
  try {
    const row = await readAiTelemetryAsync();
    const parsed = row.providerStats;
    if (parsed?.counts) {
      statsCache = {
        counts: {
          gemini: Number(parsed.counts.gemini || 0),
          groq: Number(parsed.counts.groq || 0),
          openrouter: Number(parsed.counts.openrouter || 0),
          cloudflare: Number(parsed.counts.cloudflare || 0),
          sambanova: Number(parsed.counts.sambanova || 0),
          puter: Number(parsed.counts.puter || 0),
          cache: Number(parsed.counts.cache || 0),
        },
        lastProvider: parsed.lastProvider,
        lastModel: parsed.lastModel,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // return memory cache
  }
  return statsCache;
}

export async function getSharedAiCache(hash: string): Promise<ServerAiCacheEntry | null> {
  if (!hash) return null;
  const now = Date.now();
  const mem = memoryCache.get(hash);
  if (mem && now - mem.createdAt < CACHE_TTL_MS) {
    mem.hits += 1;
    return mem;
  }

  try {
    const remote = await loadStateRow<ServerAiCacheMap>(CACHE_ROW_ID);
    const hit = remote?.[hash];
    if (hit && hit.reply && now - hit.createdAt < CACHE_TTL_MS) {
      memoryCache.set(hash, hit);
      return hit;
    }
  } catch {
    // ignore cache miss
  }

  return null;
}

export async function setSharedAiCache(
  hash: string,
  reply: string,
  modelUsed: string,
  endpointUsed: string
): Promise<void> {
  if (!hash || !reply || reply.length < 15) return;
  const entry: ServerAiCacheEntry = {
    hash,
    reply: reply.slice(0, 6000),
    modelUsed,
    endpointUsed,
    createdAt: Date.now(),
    hits: 1,
  };
  memoryCache.set(hash, entry);

  // Prune memory map
  if (memoryCache.size > MAX_CACHE_ENTRIES) {
    const oldest = Array.from(memoryCache.values()).sort((a, b) => a.createdAt - b.createdAt);
    for (const old of oldest.slice(0, memoryCache.size - MAX_CACHE_ENTRIES)) {
      memoryCache.delete(old.hash);
    }
  }

  try {
    const existing = (await loadStateRow<ServerAiCacheMap>(CACHE_ROW_ID)) || {};
    const next: ServerAiCacheMap = { ...existing, [hash]: entry };
    const keys = Object.keys(next);
    if (keys.length > MAX_CACHE_ENTRIES) {
      const sorted = keys.sort((a, b) => (next[a]?.createdAt || 0) - (next[b]?.createdAt || 0));
      for (const k of sorted.slice(0, keys.length - MAX_CACHE_ENTRIES)) {
        delete next[k];
      }
    }
    await upsertStateRow(CACHE_ROW_ID, next);
  } catch {
    // non-fatal
  }
}
