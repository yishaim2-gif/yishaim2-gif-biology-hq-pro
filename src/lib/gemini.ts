import { getSetting, readDb } from "./db";
import { bridgeIntercept, getBridgeStore } from "./ai-bridge";
import { recordProviderStat, scrubPiiForFreeTier, trimTextToTokenBudget } from "./ai-router-meta";

export interface InlineAttachment {
  mimeType: string;
  data: string; // base64 without data: prefix
}

export interface GeminiContentPart {
  text?: string;
  inlineData?: InlineAttachment;
}

export interface GeminiMessage {
  role: "user" | "model";
  parts: GeminiContentPart[];
}

export interface GeminiCallOptions {
  apiKeyOverride?: string;
  groqKeyOverride?: string;
  engineOverride?: "groq" | "gemini";
  modelOverride?: string;
  systemInstruction: string;
  contents: GeminiMessage[];
  jsonMode?: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  thinkingBudget?: number;
  timeoutMs?: number;
}

export interface GeminiCallResult {
  text: string;
  modelUsed: string;
  endpointUsed:
    | "ai-studio"
    | "vertex-express"
    | "puter"
    | "groq"
    | "openrouter"
    | "cloudflare"
    | "sambanova";
}

// v3.8.0 Smart Failover Chains (Text vs Vision)
export const TEXT_GEMINI_CHAIN = [
  "gemini-3.5-flash-lite",
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemma-4",
] as const;

export const VISION_GEMINI_CHAIN = [
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemma-4",
] as const;

export const MODELS = TEXT_GEMINI_CHAIN;

export const GROQ_TEXT_MODELS = ["qwen3.8-27b", "gpt-oss-120b"] as const;
export const GROQ_TEXT_MODEL = GROQ_TEXT_MODELS[0];
export const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

export const OPENROUTER_TEXT_MODELS = ["google/gemma-4-26b-a4b-it:free"] as const;
export const OPENROUTER_VISION_MODELS = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
] as const;

export const SAMBANOVA_VISION_MODEL = "gemma-4-31B-it";
export const CLOUDFLARE_TEXT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export const FALLBACK_TO_PUTER_CODE = "BIOHQ_FALLBACK_TO_PUTER";

export const ACADEMIC_GUARDRAIL = `אתה מורה בכיר ומעריך בגרות מוסמך לביולוגיה 5 יח"ל בישראל (שאלון עיוני 043381 + מעבדה 043386 + ביוחקר) לפי תכנית קמפוס IL (התא 1–12, גוף האדם 101–108, אקולוגיה 201–206, ונושאי העמקה 301–323).
כללים מחייבים:
1. שמור תמיד על שיח אקדמי, מדעי, מדויק ושמרני לחלוטין בהתאם לתכנית הלימודים הרשמית בישראל.
2. התמקד בביולוגיה של התא, ביוכימיה, אנזימים, נשימה ופוטוסינתזה, גנטיקה, גוף האדם בדגש הומאוסטזיס, אקולוגיה, בקרת גנים, חיידקים ונגיפים, ופיזיולוגיה השוואתית.
3. השתמש בטרמינולוגיה מדויקת של משרד החינוך (למשל: הומאוסטזיס, משוב שלילי, מפל ריכוזים, קרום בררני, אוסמוזה, פלזמוליזה, טורגור, דנטורציה, אתר פעיל, תצמיד אנזים-סובסטרט, גורם מגביל, אנרגיית שפעול, אופרון, יחס שטח פנים לנפח, ביומסה, ברירה טבעית).
4. כתוב בעברית תקנית, ברורה ותמציתית.
5. איסור מוחלט על תחביר LaTeX או סימני דולר ($ / $$ / \\text / \\mathrm / \\ce) — השתמש אך ורק בתווי Unicode נקיים (למשל: ATP, CO₂, O₂, H₂O, NAD⁺, C₆H₁₂O₆, 37°C, 60°C, →, ←).
6. לעולם אל תחשוף מזהי קוד פנימיים באנגלית (כגון gene_regulation, comparative_physiology, exam_sim_mini או sprint) — כתוב תמיד את השם המלא בעברית.`;

export function resolveGeminiApiKey(override?: string): string {
  const fromOverride = override?.trim();
  if (fromOverride) return fromOverride;
  const fromDb = getSetting("gemini_api_key")?.trim();
  if (fromDb) return fromDb;
  return process.env.GEMINI_API_KEY?.trim() || "";
}

export function resolveGroqApiKey(override?: string): string {
  const fromOverride = override?.trim();
  if (fromOverride) return fromOverride;
  const fromDb = getSetting("groq_api_key")?.trim();
  if (fromDb) return fromDb;
  return process.env.GROQ_API_KEY?.trim() || "";
}

function resolveOpenRouterApiKey(): string {
  return process.env.OPENROUTER_API_KEY?.trim() || getSetting("openrouter_api_key")?.trim() || "";
}

function resolveSambaNovaApiKey(): string {
  return process.env.SAMBANOVA_API_KEY?.trim() || getSetting("sambanova_api_key")?.trim() || "";
}

function resolveCloudflareConfig(): { accountId: string; apiToken: string; model: string } | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || "";
  if (!accountId || !apiToken) return null;
  const model = process.env.CLOUDFLARE_AI_MODEL?.trim() || CLOUDFLARE_TEXT_MODEL;
  return { accountId, apiToken, model };
}

function getEffectiveSystemInstruction(base: string): string {
  const custom = readDb().siteConfig?.aiSystemPrompt?.trim();
  const merged = custom ? `${base}\n\nהנחיות נוספות ממנהל המגמה:\n${custom}` : base;
  return scrubPiiForFreeTier(merged);
}

function sanitizeContents(contents: GeminiMessage[]): GeminiMessage[] {
  return contents.map((m) => ({
    role: m.role,
    parts: m.parts.map((p) => (p.text ? { text: scrubPiiForFreeTier(p.text) } : p)),
  }));
}

function contentsHaveImage(contents: GeminiMessage[]): boolean {
  return contents.some((m) => m.parts.some((p) => p.inlineData && p.inlineData.mimeType.startsWith("image/")));
}

function isFailoverStatus(status: number): boolean {
  return status === 429 || status === 503 || status === 502 || status === 504 || status === 404;
}

function buildOpenAiMessages(
  systemText: string,
  contents: GeminiMessage[],
  opts?: { trimTokens?: number; jsonMode?: boolean }
): Array<{ role: string; content: unknown }> {
  const trimmedSystem = opts?.trimTokens
    ? trimTextToTokenBudget(systemText, Math.floor(opts.trimTokens * 0.4))
    : systemText;

  const sysFinal = trimmedSystem + (opts?.jsonMode ? "\nהחזר אך ורק JSON תקין ללא טקסט נוסף." : "");
  const messages: Array<{ role: string; content: unknown }> = [{ role: "system", content: sysFinal }];

  const perMessageBudget = opts?.trimTokens
    ? Math.max(400, Math.floor((opts.trimTokens * 0.55) / Math.max(1, contents.length)))
    : 0;

  for (const msg of contents) {
    const role = msg.role === "model" ? "assistant" : "user";
    const parts: Array<Record<string, unknown>> = [];
    for (const part of msg.parts) {
      if (part.inlineData && part.inlineData.mimeType.startsWith("image/")) {
        parts.push({
          type: "image_url",
          image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` },
        });
      } else if (part.inlineData) {
        parts.push({ type: "text", text: "(קובץ PDF צורף)" });
      } else if (part.text) {
        const safeText = perMessageBudget
          ? trimTextToTokenBudget(part.text, perMessageBudget)
          : part.text;
        parts.push({ type: "text", text: safeText });
      }
    }
    const onlyText = parts.every((p) => p.type === "text");
    messages.push({
      role,
      content: onlyText ? parts.map((p) => String(p.text || "")).join("\n\n") : parts,
    });
  }
  return messages;
}

async function callOpenAiCompatible(args: {
  url: string;
  apiKey: string;
  model: string;
  endpointName: GeminiCallResult["endpointUsed"];
  messages: Array<{ role: string; content: unknown }>;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  extraHeaders?: Record<string, string>;
}): Promise<GeminiCallResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), args.timeoutMs);
  try {
    const res = await fetch(args.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${args.apiKey}`,
        ...(args.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: args.model,
        messages: args.messages,
        temperature: args.temperature,
        max_tokens: args.maxTokens,
      }),
      signal: controller.signal,
    });
    const rawText = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(rawText);
        if (parsed?.error?.message) msg = `${msg}: ${parsed.error.message}`;
      } catch {
        // ignore
      }
      const err = new Error(`${args.endpointName} (${args.model}): ${msg}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    const data = JSON.parse(rawText);
    const text = String(data?.choices?.[0]?.message?.content || "").trim();
    if (!text) throw new Error(`${args.endpointName} (${args.model}) החזיר תשובה ריקה.`);
    void recordProviderStat(args.endpointName, args.model);
    return { text, modelUsed: args.model, endpointUsed: args.endpointName };
  } finally {
    clearTimeout(timeout);
  }
}

async function tryGroqChain(
  apiKey: string,
  systemText: string,
  contents: GeminiMessage[],
  hasImage: boolean,
  options: GeminiCallOptions,
  errors: string[],
  preferredModel?: string
): Promise<GeminiCallResult | null> {
  if (!apiKey) return null;
  const models = hasImage
    ? [GROQ_VISION_MODEL]
    : Array.from(
        new Set([
          ...(preferredModel && !/^(gemini|gemma-4)/i.test(preferredModel) ? [preferredModel] : []),
          ...GROQ_TEXT_MODELS,
        ])
      );

  // Strict prompt trim under 3500 tokens because of Groq free-tier 8K TPM cap
  const messages = buildOpenAiMessages(systemText, contents, {
    trimTokens: hasImage ? 2800 : 3400,
    jsonMode: options.jsonMode,
  });

  for (const model of models) {
    try {
      return await callOpenAiCompatible({
        url: "https://api.groq.com/openai/v1/chat/completions",
        apiKey,
        model,
        endpointName: "groq",
        messages,
        temperature: options.temperature ?? (options.jsonMode ? 0.3 : 0.4),
        maxTokens: Math.min(options.maxOutputTokens ?? 1200, 1800),
        timeoutMs: options.timeoutMs ?? 45000,
      });
    } catch (err) {
      errors.push(`[groq/${model}] ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return null;
}

async function tryOpenRouterChain(
  apiKey: string,
  systemText: string,
  contents: GeminiMessage[],
  hasImage: boolean,
  options: GeminiCallOptions,
  errors: string[]
): Promise<GeminiCallResult | null> {
  if (!apiKey) return null;
  const models = hasImage ? OPENROUTER_VISION_MODELS : OPENROUTER_TEXT_MODELS;
  const messages = buildOpenAiMessages(systemText, contents, { jsonMode: options.jsonMode });

  for (const model of models) {
    try {
      return await callOpenAiCompatible({
        url: "https://openrouter.ai/api/v1/chat/completions",
        apiKey,
        model,
        endpointName: "openrouter",
        messages,
        temperature: options.temperature ?? (options.jsonMode ? 0.3 : 0.4),
        maxTokens: Math.min(options.maxOutputTokens ?? 1400, 2048),
        timeoutMs: options.timeoutMs ?? 45000,
        extraHeaders: {
          "HTTP-Referer": "https://yishaim2-gif-biology-hq-pro.vercel.app",
          "X-Title": "Biology HQ PRO",
        },
      });
    } catch (err) {
      errors.push(`[openrouter/${model}] ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return null;
}

async function tryCloudflareText(
  systemText: string,
  contents: GeminiMessage[],
  options: GeminiCallOptions,
  errors: string[]
): Promise<GeminiCallResult | null> {
  const cf = resolveCloudflareConfig();
  if (!cf) return null;
  const messages = buildOpenAiMessages(systemText, contents, {
    trimTokens: 3200,
    jsonMode: options.jsonMode,
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 45000);
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${cf.accountId}/ai/run/${cf.model}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cf.apiToken}`,
        },
        body: JSON.stringify({
          messages,
          max_tokens: Math.min(options.maxOutputTokens ?? 1200, 1800),
          temperature: options.temperature ?? 0.35,
        }),
        signal: controller.signal,
      }
    );
    const raw = await res.text();
    if (!res.ok) {
      errors.push(`[cloudflare/${cf.model}] HTTP ${res.status}: ${raw.slice(0, 120)}`);
      return null;
    }
    const data = JSON.parse(raw);
    const text = String(data?.result?.response || "").trim();
    if (!text) return null;
    void recordProviderStat("cloudflare", cf.model);
    return { text, modelUsed: cf.model, endpointUsed: "cloudflare" };
  } catch (err) {
    errors.push(`[cloudflare/${cf.model}] ${err instanceof Error ? err.message : String(err)}`);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function trySambaNovaVision(
  systemText: string,
  contents: GeminiMessage[],
  options: GeminiCallOptions,
  errors: string[]
): Promise<GeminiCallResult | null> {
  const apiKey = resolveSambaNovaApiKey();
  if (!apiKey) return null;
  const messages = buildOpenAiMessages(systemText, contents, { jsonMode: options.jsonMode });
  try {
    return await callOpenAiCompatible({
      url: "https://api.sambanova.ai/v1/chat/completions",
      apiKey,
      model: SAMBANOVA_VISION_MODEL,
      endpointName: "sambanova",
      messages,
      temperature: options.temperature ?? 0.35,
      maxTokens: Math.min(options.maxOutputTokens ?? 1200, 1800),
      timeoutMs: options.timeoutMs ?? 45000,
    });
  } catch (err) {
    errors.push(`[sambanova/${SAMBANOVA_VISION_MODEL}] ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function getEndpointOrder(): Array<{
  type: "ai-studio" | "vertex-express";
  buildUrl: (model: string, key: string) => string;
}> {
  return [
    {
      type: "ai-studio" as const,
      buildUrl: (model: string, key: string) =>
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
    },
    {
      type: "vertex-express" as const,
      buildUrl: (model: string, key: string) =>
        `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
    },
  ];
}

export async function callGemini(options: GeminiCallOptions): Promise<GeminiCallResult> {
  const safeSystem = getEffectiveSystemInstruction(options.systemInstruction);
  const safeContents = sanitizeContents(options.contents);
  const hasImage = contentsHaveImage(safeContents);

  // 1. Puter.js client-side bridge
  const bridged = bridgeIntercept({
    ...options,
    systemInstruction: safeSystem,
    contents: safeContents,
  });
  if (bridged) {
    void recordProviderStat("puter", bridged.modelUsed);
    return { text: bridged.text, modelUsed: bridged.modelUsed, endpointUsed: "puter" };
  }

  const store = getBridgeStore();
  const activeEngine = options.engineOverride || (store?.engine === "groq" ? "groq" : "gemini");
  const groqKey = resolveGroqApiKey(options.groqKeyOverride || store?.groqKeyOverride);
  const geminiKey = resolveGeminiApiKey(options.apiKeyOverride || store?.apiKeyOverride);
  const openRouterKey = resolveOpenRouterApiKey();
  const errors: string[] = [];

  // 2. If Groq was explicitly requested, try Groq first (with automatic failover to rest of router on 429/503)
  if (activeEngine === "groq" && groqKey) {
    const groqHit = await tryGroqChain(
      groqKey,
      safeSystem,
      safeContents,
      hasImage,
      options,
      errors,
      options.modelOverride || store?.model
    );
    if (groqHit) return groqHit;
  }

  // 3. Primary Google Gemini / Gemma chain (different order for Text vs Vision!)
  if (geminiKey) {
    const endpoints = getEndpointOrder();
    const customModel = (options.modelOverride || store?.model || "").trim();
    const isValidCustom = Boolean(customModel) && /^(gemini-|gemma-)/i.test(customModel);
    const defaultChain = hasImage ? VISION_GEMINI_CHAIN : TEXT_GEMINI_CHAIN;
    const modelChain = Array.from(new Set([...(isValidCustom ? [customModel] : []), ...defaultChain]));

    for (const model of modelChain) {
      for (const endpoint of endpoints) {
        const url = endpoint.buildUrl(model, geminiKey);
        const body: Record<string, unknown> = {
          systemInstruction: {
            role: "system",
            parts: [{ text: safeSystem }],
          },
          contents: safeContents,
          generationConfig: {
            temperature: options.temperature ?? (options.jsonMode ? 0.35 : 0.45),
            maxOutputTokens: Math.min(options.maxOutputTokens ?? 1536, 2048),
            ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
          },
        };

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 45000);
        try {
          const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: controller.signal,
          });
          const rawText = await response.text();
          if (!response.ok) {
            let errMsg = `HTTP ${response.status}`;
            try {
              const parsedErr = JSON.parse(rawText);
              if (parsedErr?.error?.message) errMsg = `${errMsg}: ${parsedErr.error.message}`;
            } catch {
              if (rawText) errMsg = `${errMsg}: ${rawText.slice(0, 140)}`;
            }
            errors.push(`[${endpoint.type}/${model}] ${errMsg}`);
            // On 429/503/404 break immediately to next model in failover chain
            if (isFailoverStatus(response.status)) break;
            continue;
          }

          const data = JSON.parse(rawText);
          const text =
            data?.candidates?.[0]?.content?.parts
              ?.map((p: { text?: string }) => p.text || "")
              .join("")
              .trim() || "";
          if (!text) {
            const blockReason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason;
            errors.push(`[${endpoint.type}/${model}] תשובה ריקה (${blockReason || "unknown"})`);
            continue;
          }
          void recordProviderStat("gemini", model);
          return { text, modelUsed: model, endpointUsed: endpoint.type };
        } catch (err) {
          errors.push(`[${endpoint.type}/${model}] ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          clearTimeout(timeout);
        }
      }
    }
  }

  // 4. Secondary Failover Providers (separated by Text vs Vision)
  if (hasImage) {
    // Vision: OpenRouter (gemma-4-31b-it:free / nemotron-3.5-super-vl:free) -> SambaNova (gemma-4-31B-it)
    const orHit = await tryOpenRouterChain(openRouterKey, safeSystem, safeContents, true, options, errors);
    if (orHit) return orHit;

    const snHit = await trySambaNovaVision(safeSystem, safeContents, options, errors);
    if (snHit) return snHit;
  } else {
    // Text: Groq (qwen3.8-27b / gpt-oss-120b, <3500 tokens) -> OpenRouter (gemma-4-26b-a4b-it:free) -> Cloudflare Workers AI
    if (activeEngine !== "groq" && groqKey) {
      const groqHit = await tryGroqChain(groqKey, safeSystem, safeContents, false, options, errors);
      if (groqHit) return groqHit;
    }

    const orHit = await tryOpenRouterChain(openRouterKey, safeSystem, safeContents, false, options, errors);
    if (orHit) return orHit;

    const cfHit = await tryCloudflareText(safeSystem, safeContents, options, errors);
    if (cfHit) return cfHit;
  }

  // 5. Final automatic client-side fallback marker -> Puter.js
  const err = new Error(
    `כל ספקי ה-AI החינמיים בשרת עמוסים כרגע — מעביר אוטומטית ל-Puter.js.\nפירוט: ${errors.slice(0, 4).join(" | ")}`
  ) as Error & { code?: string; fallbackToPuter?: boolean };
  err.code = FALLBACK_TO_PUTER_CODE;
  err.fallbackToPuter = true;
  throw err;
}

export function extractJsonFromAiText<T>(rawText: string): T {
  const cleaned = rawText.trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Strip markdown fences
  }

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim()) as T;
    } catch {
      // fall through
    }
  }

  const firstBracket = cleaned.indexOf("[");
  const firstBrace = cleaned.indexOf("{");
  let start = -1;
  let end = -1;

  if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
    start = firstBracket;
    end = cleaned.lastIndexOf("]");
  } else if (firstBrace !== -1) {
    start = firstBrace;
    end = cleaned.lastIndexOf("}");
  }

  if (start !== -1 && end > start) {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  }

  throw new Error("לא ניתן היה לפענח JSON תקין מתשובת ה-AI.");
}

export interface ValidatedGeneratedQuestion {
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export function validateGeneratedQuestions(raw: unknown): ValidatedGeneratedQuestion[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { questions?: unknown }).questions)
      ? (raw as { questions: unknown[] }).questions
      : [];

  const valid: ValidatedGeneratedQuestion[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const question = typeof obj.question === "string" ? obj.question.trim() : "";
    const explanation = typeof obj.explanation === "string" ? obj.explanation.trim() : "";
    const rawOptions = Array.isArray(obj.options) ? obj.options : [];
    const options = rawOptions
      .map((o) => (typeof o === "string" ? o.trim() : String(o ?? "").trim()))
      .filter((o) => o.length > 0);
    const correctIndex =
      typeof obj.correctIndex === "number"
        ? obj.correctIndex
        : typeof obj.correct_index === "number"
          ? obj.correct_index
          : Number(obj.correctIndex);

    if (
      question.length >= 10 &&
      options.length === 4 &&
      Number.isInteger(correctIndex) &&
      correctIndex >= 0 &&
      correctIndex <= 3 &&
      explanation.length >= 10
    ) {
      valid.push({
        question,
        options: [options[0], options[1], options[2], options[3]],
        correctIndex,
        explanation,
      });
    }
  }
  return valid;
}
