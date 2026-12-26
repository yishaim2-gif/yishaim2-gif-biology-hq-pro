import { getSetting, readDb } from "./db";
import { bridgeIntercept, getBridgeStore } from "./ai-bridge";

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
  endpointUsed: "ai-studio" | "vertex-express" | "puter" | "groq";
}

// Server-side Gemini fallback chain (editable via custom model in Settings; supports GEMINI_API_KEY in Vercel env)
export const MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash",
] as const;
export const GROQ_TEXT_MODEL = "llama-3.3-70b-versatile";
export const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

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

function getEffectiveSystemInstruction(base: string): string {
  const custom = readDb().siteConfig?.aiSystemPrompt?.trim();
  return custom ? `${base}\n\nהנחיות נוספות ממנהל המגמה:\n${custom}` : base;
}

async function callGroq(options: GeminiCallOptions, modelOverride?: string): Promise<GeminiCallResult> {
  const apiKey = resolveGroqApiKey(options.groqKeyOverride);
  if (!apiKey) {
    throw new Error("חסר מפתח Groq API. הזן מפתח חינמי מ-console.groq.com בהגדרות AI או עבור למנוע Puter.js.");
  }

  let hasImage = false;
  const messages: Array<{ role: string; content: unknown }> = [
    {
      role: "system",
      content:
        getEffectiveSystemInstruction(options.systemInstruction) +
        (options.jsonMode ? "\nהחזר אך ורק JSON תקין ללא טקסט נוסף." : ""),
    },
  ];

  for (const msg of options.contents) {
    const role = msg.role === "model" ? "assistant" : "user";
    const parts: Array<Record<string, unknown>> = [];
    for (const part of msg.parts) {
      if (part.inlineData && part.inlineData.mimeType.startsWith("image/")) {
        hasImage = true;
        parts.push({
          type: "image_url",
          image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` },
        });
      } else if (part.inlineData) {
        parts.push({
          type: "text",
          text: "(קובץ PDF צורף — לניתוח PDF ישיר מומלץ להשתמש במנוע Puter.js או Gemini)",
        });
      } else if (part.text) {
        parts.push({ type: "text", text: part.text });
      }
    }
    const onlyText = parts.every((p) => p.type === "text");
    messages.push({
      role,
      content: onlyText ? parts.map((p) => String(p.text || "")).join("\n\n") : parts,
    });
  }

  const chosenModel = hasImage
    ? GROQ_VISION_MODEL
    : modelOverride && !modelOverride.startsWith("gemini")
      ? modelOverride
      : GROQ_TEXT_MODEL;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 60000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: chosenModel,
        messages,
        temperature: options.temperature ?? (options.jsonMode ? 0.3 : 0.45),
        max_tokens: Math.min(options.maxOutputTokens ?? 1536, 2048),
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const rawText = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(rawText);
        if (parsed?.error?.message) msg = `${msg}: ${parsed.error.message}`;
      } catch {
        // ignore
      }
      throw new Error(`שגיאת Groq (${chosenModel}): ${msg}`);
    }
    const data = JSON.parse(rawText);
    const text = String(data?.choices?.[0]?.message?.content || "").trim();
    if (!text) throw new Error("Groq החזיר תשובה ריקה.");
    return { text, modelUsed: chosenModel, endpointUsed: "groq" };
  } finally {
    clearTimeout(timeout);
  }
}

function getEndpointOrder(): Array<{
  type: "ai-studio" | "vertex-express";
  buildUrl: (model: string, key: string) => string;
}> {
  const aiStudio = {
    type: "ai-studio" as const,
    buildUrl: (model: string, key: string) =>
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
  };
  const vertexExpress = {
    type: "vertex-express" as const,
    buildUrl: (model: string, key: string) =>
      `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
  };
  return [aiStudio, vertexExpress];
}

export async function callGemini(options: GeminiCallOptions): Promise<GeminiCallResult> {
  // 1. Puter.js client-side bridge
  const bridged = bridgeIntercept({
    ...options,
    systemInstruction: getEffectiveSystemInstruction(options.systemInstruction),
  });
  if (bridged) {
    return { text: bridged.text, modelUsed: bridged.modelUsed, endpointUsed: "puter" };
  }

  // 2. Groq engine if requested
  const store = getBridgeStore();
  const activeEngine = options.engineOverride || (store?.engine === "groq" ? "groq" : "gemini");
  if (activeEngine === "groq") {
    return callGroq(
      { ...options, groqKeyOverride: options.groqKeyOverride || store?.groqKeyOverride },
      options.modelOverride || store?.model
    );
  }

  // 3. Google Gemini API
  const apiKey = resolveGeminiApiKey(options.apiKeyOverride || store?.apiKeyOverride);
  if (!apiKey) {
    throw new Error(
      "מנוע Gemini דורש מפתח API. עבור בהגדרות למנוע Puter.js (חינמי וללא מפתח) או הזן מפתח Google AI Studio / Groq."
    );
  }

  const endpoints = getEndpointOrder();
  const customModel = (options.modelOverride || store?.model || "").trim();
  const isValidCustomGemini = Boolean(customModel) && /^gemini-/i.test(customModel);
  const modelChain = Array.from(
    new Set([
      ...(isValidCustomGemini ? [customModel] : []),
      ...MODELS,
    ])
  );
  const errors: string[] = [];
  const effectiveSystem = getEffectiveSystemInstruction(options.systemInstruction);

  for (const model of modelChain) {
    for (const endpoint of endpoints) {
      const url = endpoint.buildUrl(model, apiKey);
      const body: Record<string, unknown> = {
        systemInstruction: {
          role: "system",
          parts: [{ text: effectiveSystem }],
        },
        contents: options.contents,
        generationConfig: {
          temperature: options.temperature ?? (options.jsonMode ? 0.35 : 0.45),
          maxOutputTokens: Math.min(options.maxOutputTokens ?? 1536, 2048),
          ...(options.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      };

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 60000);
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        const rawText = await response.text();
        if (!response.ok) {
          let errMsg = `HTTP ${response.status}`;
          try {
            const parsedErr = JSON.parse(rawText);
            if (parsedErr?.error?.message) errMsg = `${errMsg}: ${parsedErr.error.message}`;
          } catch {
            if (rawText) errMsg = `${errMsg}: ${rawText.slice(0, 180)}`;
          }
          errors.push(`[${endpoint.type}/${model}] ${errMsg}`);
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

        return { text, modelUsed: model, endpointUsed: endpoint.type };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`[${endpoint.type}/${model}] ${message}`);
      }
    }
  }

  throw new Error(
    `הקריאה למנוע ה-AI נכשלה בכל המודלים. בדוק את תקינות המפתח או עבור ל-Puter.js.\nפירוט: ${errors.slice(0, 4).join(" | ")}`
  );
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
