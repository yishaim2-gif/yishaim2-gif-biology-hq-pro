"use client";

/**
 * Hybrid AI client (v3.2)
 * - Default: Puter.js (https://js.puter.com/v2/) — zero API keys required.
 * - Alternatives: Groq (llama-3.3-70b-versatile) & Google Gemini (gemini-3.5-flash-lite / gemini-3.8-flash).
 */

import {
  bumpLocalAiClientStat,
  computeClientQuestionHash,
  getClientAiCache,
  setClientAiCache,
} from "./ai-cache-client";

export type AiEngine = "puter" | "groq" | "gemini";

export const PUTER_MODELS: Array<{ id: string; label: string }> = [
  { id: "gpt-4o-mini", label: "GPT-4o mini (מהיר ויציב — מומלץ)" },
  { id: "claude-3-5-sonnet", label: "Claude 3.5 Sonnet (Anthropic — עמוק ומדויק)" },
  { id: "gemini-2.5-flash", label: "Gemini via Puter (מהיר)" },
];

export const GEMINI_MODELS: Array<{ id: string; label: string }> = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (ברירת מחדל — טקסט מהיר)" },
  { id: "gemini-helium", label: "Gemini Helium (מומלץ ל-Vision וגרפים)" },
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (חזק ומדויק)" },
  { id: "gemma-4", label: "Gemma 4 (גיבוי חינמי מהיר)" },
];

export const GROQ_MODELS: Array<{ id: string; label: string }> = [
  { id: "qwen3.8-27b", label: "Qwen 3.8 27B (מהיר וחינמי — עד 3.5K טוקנים)" },
  { id: "gpt-oss-120b", label: "GPT-OSS 120B (עמוק ומהיר)" },
  { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout Vision (תמיכה בתמונות)" },
];

export const DEFAULT_MODELS_BY_ENGINE: Record<AiEngine, string> = {
  puter: "gpt-4o-mini",
  groq: "qwen3.8-27b",
  gemini: "gemini-3.5-flash-lite",
};

export const AI_MODELS = PUTER_MODELS;
export const DEFAULT_MODEL = DEFAULT_MODELS_BY_ENGINE.puter;
const PUTER_FALLBACK_CHAIN = ["gpt-4o-mini", "claude-3-5-sonnet", "gemini-2.5-flash"];

const ENGINE_KEY = "biohq_ai_engine";
const MODEL_KEY_PREFIX = "biohq_ai_model_";
const LEGACY_MODEL_KEY = "biohq_ai_model";
const PERSONAL_GEMINI_KEY = "biohq_personal_gemini_key";
const PERSONAL_GROQ_KEY = "biohq_personal_groq_key";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    puter?: any;
  }
}

export function getDefaultModelForEngine(engine: AiEngine): string {
  return DEFAULT_MODELS_BY_ENGINE[engine] || DEFAULT_MODELS_BY_ENGINE.puter;
}

function isModelCompatibleWithEngine(model: string, engine: AiEngine): boolean {
  const m = model.trim();
  if (!m) return false;
  if (engine === "puter") return PUTER_FALLBACK_CHAIN.includes(m);
  if (engine === "gemini") return /^(gemini-|gemma-)/i.test(m);
  // groq: disallow gemini / claude / gpt names
  return !/^(gemini|claude|gpt-)/i.test(m);
}

export function getAiEngine(defaultFromSite?: AiEngine): AiEngine {
  if (typeof window === "undefined") return defaultFromSite || "puter";
  const v = localStorage.getItem(ENGINE_KEY);
  if (v === "groq" || v === "gemini" || v === "puter") return v;
  if (v === "server") return "gemini";
  return defaultFromSite || "puter";
}
export function setAiEngine(engine: AiEngine) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ENGINE_KEY, engine);
}
export function getAiModel(engine?: AiEngine): string {
  const eng = engine || getAiEngine();
  const fallback = getDefaultModelForEngine(eng);
  if (typeof window === "undefined") return fallback;
  const stored = localStorage.getItem(`${MODEL_KEY_PREFIX}${eng}`) || localStorage.getItem(LEGACY_MODEL_KEY) || "";
  return isModelCompatibleWithEngine(stored, eng) ? stored.trim() : fallback;
}
export function setAiModel(model: string, engine?: AiEngine) {
  if (typeof window === "undefined") return;
  const eng = engine || getAiEngine();
  const next = model.trim();
  const safe = isModelCompatibleWithEngine(next, eng) ? next : getDefaultModelForEngine(eng);
  localStorage.setItem(`${MODEL_KEY_PREFIX}${eng}`, safe);
}

export function getPersonalApiKey(engine: "gemini" | "groq"): string {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(engine === "groq" ? PERSONAL_GROQ_KEY : PERSONAL_GEMINI_KEY) || "").trim();
  } catch {
    return "";
  }
}
export function setPersonalApiKey(engine: "gemini" | "groq", key: string) {
  if (typeof window === "undefined") return;
  try {
    const storageKey = engine === "groq" ? PERSONAL_GROQ_KEY : PERSONAL_GEMINI_KEY;
    const trimmed = key.trim();
    if (trimmed) localStorage.setItem(storageKey, trimmed);
    else localStorage.removeItem(storageKey);
  } catch {
    // ignore storage failures
  }
}
export function hasPersonalApiKey(engine: "gemini" | "groq"): boolean {
  return Boolean(getPersonalApiKey(engine));
}
export function maskPersonalKey(key: string): string {
  if (!key) return "";
  if (key.length <= 10) return "••••••";
  return `${key.slice(0, 6)}••••${key.slice(-4)}`;
}

let puterPromise: Promise<any> | null = null;

export function ensurePuter(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("Puter זמין רק בדפדפן."));
  if (window.puter) return Promise.resolve(window.puter);
  if (puterPromise) return puterPromise;
  puterPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.puter.com/v2/";
    script.async = true;
    script.onload = () => (window.puter ? resolve(window.puter) : reject(new Error("Puter.js לא נטען.")));
    script.onerror = () => {
      puterPromise = null;
      reject(new Error("לא ניתן לטעון את Puter.js – בדוק חיבור לאינטרנט."));
    };
    document.head.appendChild(script);
  });
  return puterPromise;
}

export async function isPuterSignedIn(): Promise<boolean> {
  try {
    const p = await ensurePuter();
    return Boolean(p.auth?.isSignedIn?.());
  } catch {
    return false;
  }
}

export async function puterSignIn(timeoutMs = 45_000): Promise<boolean> {
  const p = await ensurePuter();
  if (p.auth?.isSignedIn?.()) return true;
  try {
    await Promise.race([
      p.auth.signIn(),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error("ההתחברות בוטלה או לקחה יותר מדי זמן — נסה שוב כשתרצה.")), timeoutMs)
      ),
    ]);
    return Boolean(p.auth?.isSignedIn?.());
  } catch (err) {
    if (err instanceof Error && err.message.includes("בוטלה")) throw err;
    throw new Error("חלון ההתחברות נסגר לפני האישור — אפשר לנסות שוב בכל רגע.");
  }
}

export async function puterSignOut() {
  const p = await ensurePuter();
  await p.auth?.signOut?.();
}

interface BridgePart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}
interface BridgeMessage {
  role: "user" | "model";
  parts: BridgePart[];
}
export interface ClientAiRequest {
  systemInstruction: string;
  contents: BridgeMessage[];
  jsonMode: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}

const uploadedFiles = new Map<string, string>();

function extFor(mime: string): string {
  if (mime.includes("pdf")) return "pdf";
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  if (mime.startsWith("text/")) return "txt";
  return "bin";
}

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha1Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
}

async function uploadAttachment(p: any, mimeType: string, data: string): Promise<string> {
  const bytes = b64ToBytes(data);
  const hash = await sha1Hex(bytes);
  const cached = uploadedFiles.get(hash);
  if (cached) return cached;
  const name = `biohq_${hash}.${extFor(mimeType)}`;
  const blob = new Blob([bytes], { type: mimeType });
  const item = await p.fs.write(name, blob, { overwrite: true });
  const filePath = item?.path || name;
  uploadedFiles.set(hash, filePath);
  return filePath;
}

function extractText(res: any): string {
  if (!res) return "";
  if (typeof res === "string") return res;
  const content = res?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((b: any) => (typeof b === "string" ? b : b?.text || "")).join("");
  }
  if (typeof res.text === "string") return res.text;
  try {
    return String(res);
  } catch {
    return "";
  }
}

export async function runPuterRequest(
  req: ClientAiRequest,
  preferredModel?: string
): Promise<{ text: string; model: string }> {
  const p = await ensurePuter();
  if (!p.auth?.isSignedIn?.()) {
    const ok = await puterSignIn();
    if (!ok) {
      throw new Error("ההתחברות ל-Puter בוטלה — נסה שוב כשתרצה או בחר מנוע AI אחר בהגדרות.");
    }
  }

  const system =
    req.systemInstruction +
    (req.jsonMode
      ? "\n\nחשוב: החזר אך ורק JSON תקין (ללא טקסט נוסף וללא גדרות markdown)."
      : "\n\nעצב את התשובה ב-Markdown קריא (כותרות קצרות, רשימות, **הדגשות**).");

  const buildMessages = async (imageMode: "image_url" | "puter_file") => {
    const out: any[] = [{ role: "system", content: system }];
    for (const msg of req.contents) {
      const blocks: any[] = [];
      for (const part of msg.parts) {
        if (part.inlineData) {
          if (imageMode === "image_url" && part.inlineData.mimeType.startsWith("image/")) {
            blocks.push({
              type: "image_url",
              image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` },
            });
          } else {
            const path = await uploadAttachment(p, part.inlineData.mimeType, part.inlineData.data);
            blocks.push({ type: "file", puter_path: path });
          }
        } else if (part.text) {
          blocks.push({ type: "text", text: part.text });
        }
      }
      const role = msg.role === "model" ? "assistant" : "user";
      const onlyText = blocks.every((b) => b.type === "text");
      out.push({ role, content: onlyText ? blocks.map((b) => b.text).join("\n\n") : blocks });
    }
    return out;
  };

  const hasInlineImage = req.contents.some((m) =>
    m.parts.some((pt) => pt.inlineData && pt.inlineData.mimeType.startsWith("image/"))
  );
  const inlineMessages = await buildMessages("image_url");

  const validPreferred =
    preferredModel && PUTER_FALLBACK_CHAIN.includes(preferredModel) ? preferredModel : DEFAULT_MODEL;
  const chain = Array.from(new Set([validPreferred, ...PUTER_FALLBACK_CHAIN]));
  const errors: string[] = [];
  for (const model of chain) {
    try {
      const res = await p.ai.chat(inlineMessages, false, {
        model,
        normalize: true,
        ...(typeof req.temperature === "number" ? { temperature: req.temperature } : {}),
        ...(req.maxOutputTokens ? { max_tokens: req.maxOutputTokens } : {}),
      });
      const text = extractText(res).trim();
      if (text) return { text, model };
      errors.push(`${model}: תשובה ריקה`);
    } catch (err: any) {
      if (hasInlineImage) {
        try {
          const fileMessages = await buildMessages("puter_file");
          const resFallback = await p.ai.chat(fileMessages, false, {
            model,
            normalize: true,
            ...(typeof req.temperature === "number" ? { temperature: req.temperature } : {}),
            ...(req.maxOutputTokens ? { max_tokens: req.maxOutputTokens } : {}),
          });
          const fbText = extractText(resFallback).trim();
          if (fbText) return { text: fbText, model };
        } catch {
          // continue to next model in fallback chain
        }
      }
      const message = err?.error?.message || err?.message || (typeof err === "string" ? err : JSON.stringify(err));
      errors.push(`${model}: ${String(message).slice(0, 140)}`);
    }
  }
  throw new Error(`Puter AI נכשל בכל המודלים. ${errors.join(" | ")}`);
}

export async function puterAsk(
  system: string,
  prompt: string,
  opts?: { json?: boolean; temperature?: number; image?: string | null }
) {
  const parts: BridgePart[] = [];
  if (opts?.image) {
    const m = opts.image.match(/^data:([^;]+);base64,(.+)$/);
    if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }
  parts.push({ text: prompt });
  return runPuterRequest({
    systemInstruction: system,
    contents: [{ role: "user", parts }],
    jsonMode: Boolean(opts?.json),
    temperature: opts?.temperature,
  });
}

export async function aiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const engine = getAiEngine();
  const model = getAiModel(engine);
  let body: Record<string, unknown> = {};
  try {
    body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  } catch {
    body = {};
  }

  // Client-side IndexedDB SHA-256 cache for identical text-only biology tutor questions
  const isCacheableTutor =
    body.action === "tutor_chat" &&
    body.tutorMode !== "tech" &&
    !body.skipCache &&
    !body.imageDataUrl &&
    Array.isArray(body.history) &&
    body.history.length === 0;

  const clientHash = isCacheableTutor
    ? await computeClientQuestionHash({
        question: typeof body.message === "string" ? body.message : "",
        browserContext: typeof body.browserContext === "string" ? body.browserContext : "",
        mode: typeof body.mode === "string" ? body.mode : "full",
        answerStyle: typeof body.answerStyle === "string" ? body.answerStyle : "concise",
        quickAction: typeof body.quickAction === "string" ? body.quickAction : "",
        hasImage: Boolean(body.imageDataUrl),
      })
    : null;

  if (clientHash) {
    const cached = await getClientAiCache(clientHash);
    if (cached) {
      bumpLocalAiClientStat("cache");
      return new Response(
        JSON.stringify({
          reply: cached.reply,
          modelUsed: `${cached.modelUsed} • מטמון מקומי ⚡`,
          endpointUsed: "cache",
          cacheHit: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  const cacheSuccessIfNeeded = async (res: Response): Promise<Response> => {
    if (!clientHash || !res.ok) return res;
    try {
      const cloned = await res.clone().json();
      if (cloned && typeof cloned.reply === "string" && cloned.reply.length >= 15) {
        void setClientAiCache({
          hash: clientHash,
          reply: cloned.reply,
          modelUsed: String(cloned.modelUsed || model),
          endpointUsed: typeof cloned.endpointUsed === "string" ? cloned.endpointUsed : engine,
          createdAt: Date.now(),
        });
      }
    } catch {
      // ignore non-json responses
    }
    return res;
  };

  const doPost = (payload: Record<string, unknown>) =>
    fetch(url, {
      ...init,
      method: "POST",
      headers: { "Content-Type": "application/json", ...(init.headers || {}) },
      body: JSON.stringify(payload),
    });

  const runPuterBridgeLoop = async (): Promise<Response> => {
    const aiResults: Array<{ text: string; model: string }> = [];
    for (let round = 0; round < 6; round++) {
      const res = await doPost({ ...body, engine: "puter", aiModel: model, aiResults });
      const clone = res.clone();
      let json: any = null;
      try {
        json = await clone.json();
      } catch {
        return res;
      }
      if (!json?.needsClientAi) {
        if (aiResults.length > 0) bumpLocalAiClientStat("puter");
        return cacheSuccessIfNeeded(res);
      }
      try {
        const result = await runPuterRequest(json.request as ClientAiRequest, model);
        aiResults.push(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "שגיאת Puter AI.";
        return new Response(JSON.stringify({ error: message }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    return new Response(JSON.stringify({ error: "יותר מדי סבבי AI בבקשה אחת." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  };

  if (engine === "groq" || engine === "gemini") {
    const personalGemini = engine === "gemini" ? getPersonalApiKey("gemini") : "";
    const personalGroq = engine === "groq" ? getPersonalApiKey("groq") : "";
    const res = await doPost({
      ...body,
      engine,
      aiModel: model,
      ...(personalGemini ? { apiKeyOverride: personalGemini } : {}),
      ...(personalGroq ? { groqKeyOverride: personalGroq } : {}),
    });

    // Automatic client-side failover to Puter.js when all free-tier server providers hit 429/503!
    if (res.status === 503 || res.status === 429) {
      try {
        const errJson = await res.clone().json();
        if (errJson?.fallbackToPuter && !errJson?.quotaExceeded) {
          return runPuterBridgeLoop();
        }
      } catch {
        // return original response
      }
    }
    return cacheSuccessIfNeeded(res);
  }

  return runPuterBridgeLoop();
}
