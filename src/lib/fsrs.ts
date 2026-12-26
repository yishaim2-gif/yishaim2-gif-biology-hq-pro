/**
 * Pure TypeScript FSRS-4.5-inspired spaced-repetition scheduler (0 native deps).
 * Runs seamlessly alongside SM-2 without overwriting SM-2 history.
 */

export type FsrsRating = "again" | "hard" | "good" | "easy";

export interface FsrsState {
  stability: number; // days until retrievability drops to 90%
  difficulty: number; // 1 (easiest) to 10 (hardest)
  reps: number;
  lapses: number;
  intervalDays: number;
  dueAt: string; // ISO
  lastRatedAt: string; // ISO
  targetRetention: number; // 0.80 - 0.97 (marathon mode = 0.95)
}

export const DEFAULT_FSRS_RETENTION = 0.9;
export const MARATHON_FSRS_RETENTION = 0.95;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Retrievability curve: R(t, S) = (1 + t / (9 * S))^-1 */
export function fsrsRetrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + Math.max(0, elapsedDays) / (9 * stability), -1);
}

/** Optimal next interval (days) for target retention R: I = 9 * S * (1/R - 1) */
function nextIntervalFromStability(stability: number, targetRetention: number): number {
  const r = clamp(targetRetention, 0.8, 0.97);
  const raw = 9 * stability * (1 / r - 1);
  return Math.max(0.5, Math.round(raw * 2) / 2); // round to 0.5-day steps for precision
}

export function computeNextFsrs(
  prev: FsrsState | undefined,
  rating: FsrsRating,
  targetRetention = DEFAULT_FSRS_RETENTION,
  nowMs = Date.now()
): FsrsState {
  const rTarget = clamp(targetRetention, 0.8, 0.97);
  const nowIso = new Date(nowMs).toISOString();

  // Initial stability (days) per grade for brand-new cards (calibrated for Bagrut study horizon)
  if (!prev || prev.stability <= 0) {
    const initS: Record<FsrsRating, number> = {
      again: 0.4,
      hard: 1.2,
      good: 3.0,
      easy: 7.0,
    };
    const initD: Record<FsrsRating, number> = {
      again: 7.2,
      hard: 6.0,
      good: 4.8,
      easy: 3.2,
    };
    const stability = initS[rating];
    const difficulty = initD[rating];
    const intervalDays =
      rating === "again"
        ? 0
        : rating === "hard"
          ? 0.5
          : Math.max(1, Math.round(nextIntervalFromStability(stability, rTarget)));
    const dueMs = rating === "again" ? nowMs + 10 * 60_000 : nowMs + intervalDays * 86_400_000;
    return {
      stability: +stability.toFixed(2),
      difficulty: +difficulty.toFixed(2),
      reps: rating === "again" ? 0 : 1,
      lapses: rating === "again" ? 1 : 0,
      intervalDays,
      dueAt: new Date(dueMs).toISOString(),
      lastRatedAt: nowIso,
      targetRetention: rTarget,
    };
  }

  const elapsedDays = Math.max(
    0,
    (nowMs - new Date(prev.lastRatedAt || nowIso).getTime()) / 86_400_000
  );
  const R = fsrsRetrievability(elapsedDays, prev.stability);

  // Update difficulty toward mean reversion
  const dDelta: Record<FsrsRating, number> = {
    again: +1.1,
    hard: +0.45,
    good: -0.1,
    easy: -0.7,
  };
  const nextD = clamp(prev.difficulty + dDelta[rating] * 0.9 + (5 - prev.difficulty) * 0.08, 1.0, 10.0);

  let nextS = prev.stability;
  let nextReps = prev.reps;
  let nextLapses = prev.lapses;
  let intervalDays = 0;

  if (rating === "again") {
    // Lapse: shrink stability but retain partial memory trace
    nextS = Math.max(0.4, prev.stability * 0.32 * Math.pow(11 - nextD, 0.08));
    nextLapses += 1;
    nextReps = 0;
    intervalDays = 0;
  } else {
    const hardPenalty = rating === "hard" ? 0.72 : 1.0;
    const easyBonus = rating === "easy" ? 1.45 : 1.0;
    const recallGain =
      Math.exp(1.25) *
      (11 - nextD) *
      Math.pow(prev.stability, -0.18) *
      (Math.exp(0.75 * (1 - R)) - 1 + 0.38) *
      hardPenalty *
      easyBonus;
    nextS = clamp(prev.stability * (1 + Math.max(0.18, recallGain * 0.14)), 0.5, 365);
    nextReps += 1;
    const rawInt = nextIntervalFromStability(nextS, rTarget);
    intervalDays = rating === "hard" ? Math.max(0.5, Math.round(rawInt * 0.8 * 2) / 2) : Math.max(1, Math.round(rawInt));
  }

  const dueMs = rating === "again" ? nowMs + 10 * 60_000 : nowMs + intervalDays * 86_400_000;
  return {
    stability: +nextS.toFixed(2),
    difficulty: +nextD.toFixed(2),
    reps: nextReps,
    lapses: nextLapses,
    intervalDays,
    dueAt: new Date(dueMs).toISOString(),
    lastRatedAt: nowIso,
    targetRetention: rTarget,
  };
}

export function isFsrsDueNow(state: FsrsState | undefined, nowMs = Date.now()): boolean {
  if (!state) return true;
  const ms = new Date(state.dueAt).getTime();
  return Number.isNaN(ms) || ms <= nowMs;
}

export function formatFsrsRetention(r: number): string {
  return `${Math.round(clamp(r, 0.8, 0.97) * 100)}%`;
}
