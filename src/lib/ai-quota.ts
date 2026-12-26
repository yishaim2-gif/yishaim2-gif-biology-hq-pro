import { readDbAsync, updateDbAsync } from "./db";

/**
 * Per-request hard cap & daily per-user AI token quota persisted in biohq_state.
 * Keeps cloud AI usage bounded while allowing local rubric/quiz fallback to keep working.
 */

export const HARD_MAX_OUTPUT_TOKENS = 2048;

export function getDailyTokenLimit(): number {
  const fromEnv = Number(process.env.AI_DAILY_TOKEN_LIMIT);
  if (Number.isFinite(fromEnv) && fromEnv >= 1000 && fromEnv <= 500_000) {
    return Math.round(fromEnv);
  }
  return 24_000;
}

function getUsageKey(playerName: string, dateIso = new Date().toISOString().slice(0, 10)): string {
  return `ai_usage:${dateIso}:${playerName}`;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Conservative estimate suitable for Hebrew + English tokens
  return Math.max(1, Math.ceil(text.length / 3.2));
}

export async function checkDailyAiQuota(playerName: string): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}> {
  const db = await readDbAsync();
  const limit = getDailyTokenLimit();
  const used = Math.max(0, Number(db.settings[getUsageKey(playerName)] || 0) || 0);
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, limit, remaining };
}

export async function recordAiTokenUsage(playerName: string, tokensUsed: number): Promise<void> {
  if (!playerName || !Number.isFinite(tokensUsed) || tokensUsed <= 0) return;
  const rounded = Math.min(8000, Math.max(1, Math.round(tokensUsed)));
  const key = getUsageKey(playerName);
  await updateDbAsync((db) => {
    const prev = Math.max(0, Number(db.settings[key] || 0) || 0);
    db.settings[key] = String(prev + rounded);
  });
}
