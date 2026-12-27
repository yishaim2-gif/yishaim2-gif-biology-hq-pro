import { z } from "zod";

/**
 * Basic XSS & control-character sanitization for user-supplied text.
 */
export function sanitizeTextInput(raw: string, maxLen = 2000): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/\bon[a-z]+\s*=/gi, "")
    .trim()
    .slice(0, maxLen);
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/gi,
  /disregard\s+(all\s+)?(previous|prior|above)/gi,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions|api\s*key)/gi,
  /you\s+are\s+now\s+(in\s+)?developer\s+mode/gi,
  /התעלם\s+מכל\s+ההוראות\s+הקודמות/g,
  /חשוף\s+את\s+(הנחיית|הפרומפט\s+של)\s+המערכת/g,
];

/**
 * Neutralizes common prompt-injection phrases while preserving legitimate biology questions.
 */
export function neutralizePromptInjection(raw: string, maxLen = 4000): string {
  let cleaned = sanitizeTextInput(raw, maxLen);
  for (const rx of PROMPT_INJECTION_PATTERNS) {
    cleaned = cleaned.replace(rx, "[טקסט סונן]");
  }
  return cleaned;
}

export const pinVerifySchema = z
  .object({
    action: z.literal("verify_pin"),
    playerName: z.string().trim().min(1).max(60),
    pin: z.string().trim().max(12).optional().default(""),
  })
  .strict();

export const pinSetSchema = z
  .object({
    action: z.literal("set_pin"),
    playerName: z.string().trim().min(1).max(60),
    pin: z.string().trim().regex(/^\d{4,6}$/),
    currentPin: z.string().trim().max(12).optional(),
  })
  .strict();

export const adminLoginSchema = z
  .object({
    password: z.string().min(1).max(128),
  })
  .strict();

export const siteConfigUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(80).optional(),
    subtitle: z.string().trim().min(1).max(120).optional(),
    announcement: z.string().trim().max(300).optional(),
    version: z.string().trim().max(20).optional(),
  })
  .strict();

export const chatMessageSchema = z.object({
  playerName: z.string().trim().min(1).max(60).optional(),
  message: z.string().max(1200).optional(),
  text: z.string().max(1200).optional(),
  attachmentUrl: z.string().max(400).optional(),
  attachmentName: z.string().max(160).optional(),
  attachmentType: z.string().max(80).optional(),
});

export const privacyUpdateSchema = z
  .object({
    playerName: z.string().trim().min(1).max(60),
    hidePredictedScore: z.boolean().optional(),
    hideWrongBank: z.boolean().optional(),
    quietLeaderboard: z.boolean().optional(),
    sharedPcMode: z.boolean().optional(),
  })
  .strict();

export const aiHistoryPostSchema = z.object({
  action: z.enum(["delete_thread", "upsert_thread", "clear_all"]),
  playerName: z.string().trim().min(1).max(60).optional(),
  threadId: z.string().trim().max(80).optional(),
  thread: z.record(z.string(), z.unknown()).optional(),
});

export const aiEnvelopeSchema = z.object({
  action: z.string().trim().min(1).max(60),
  playerName: z.string().trim().max(60).optional(),
  player: z.string().trim().max(60).optional(),
  message: z.string().max(8000).optional(),
  browserContext: z.string().max(14000).optional(),
  prompt: z.string().max(6000).optional(),
  studentAnswer: z.string().max(6000).optional(),
  focusTopic: z.string().max(300).optional(),
  unitId: z.union([z.number(), z.string()]).optional(),
  subchapterId: z.string().max(24).optional(),
  answerStyle: z.enum(["concise", "expanded", "hint"]).optional(),
  skipCache: z.boolean().optional(),
});

export function formatZodError(err: z.ZodError): string {
  const first = err.issues[0];
  if (!first) return "הקלט שהוזן אינו תקין.";
  return `קלט לא תקין (${first.path.join(".") || "שדה"}): ${first.message}`;
}
