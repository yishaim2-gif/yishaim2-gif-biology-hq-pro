import { readAiTelemetryAsync, writeAiTelemetryAsync } from "./ai-router-meta";

/**
 * Per-request hard cap & daily per-user AI token quota persisted in isolated biohq_state[ai_telemetry_v1].
 * Keeps cloud AI usage bounded without racing against the main DB or user PINs.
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
  const telemetry = await readAiTelemetryAsync();
  const limit = getDailyTokenLimit();
  const used = Math.max(0, Number(telemetry.dailyQuota?.[getUsageKey(playerName)] || 0) || 0);
  const remaining = Math.max(0, limit - used);
  return { allowed: used < limit, used, limit, remaining };
}

export async function recordAiTokenUsage(playerName: string, tokensUsed: number): Promise<void> {
  if (!playerName || !Number.isFinite(tokensUsed) || tokensUsed <= 0) return;
  const rounded = Math.min(8000, Math.max(1, Math.round(tokensUsed)));
  const key = getUsageKey(playerName);
  try {
    await writeAiTelemetryAsync((row) => {
      if (!row.dailyQuota) row.dailyQuota = {};
      const prev = Math.max(0, Number(row.dailyQuota[key] || 0) || 0);
      row.dailyQuota[key] = prev + rounded;
    });
  } catch {
    // Non-fatal telemetry write
  }
}
