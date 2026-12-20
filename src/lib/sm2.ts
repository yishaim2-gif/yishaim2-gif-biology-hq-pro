export type Sm2Rating = "again" | "hard" | "good" | "easy";

export interface Sm2State {
  reps: number;
  intervalDays: number;
  ease: number;
  dueAt: string; // ISO date-time
  lastRatedAt?: string;
}

export const SM2_RATINGS: Array<{
  id: Sm2Rating;
  label: string;
  tone: string;
}> = [
  { id: "again", label: "שכחתי", tone: "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200" },
  { id: "hard", label: "קשה", tone: "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200" },
  { id: "good", label: "טוב", tone: "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" },
  { id: "easy", label: "קל", tone: "border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200" },
];

/** Lightweight SM-2 calculation tailored for Bagrut flashcards & reinforcement items. */
export function computeNextSm2(prev: Sm2State | undefined, rating: Sm2Rating, nowMs = Date.now()): Sm2State {
  let reps = prev?.reps ?? 0;
  let intervalDays = prev?.intervalDays ?? 0;
  let ease = prev?.ease ?? 2.5;

  if (rating === "again") {
    reps = 0;
    intervalDays = 0;
    ease = Math.max(1.3, +(ease - 0.2).toFixed(2));
  } else if (rating === "hard") {
    // Clear distinction from "good": 12 hours on new/re-learned cards
    reps = reps === 0 ? 1 : reps + 1;
    intervalDays = intervalDays === 0 ? 0.5 : Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(1.3, +(ease - 0.15).toFixed(2));
  } else if (rating === "good") {
    if (reps === 0) intervalDays = 2;
    else if (reps === 1) intervalDays = 4;
    else intervalDays = Math.max(3, Math.round(intervalDays * ease));
    reps += 1;
  } else {
    // easy
    if (reps === 0) intervalDays = 4;
    else if (reps === 1) intervalDays = 7;
    else intervalDays = Math.max(5, Math.round(intervalDays * ease * 1.3));
    reps += 1;
    ease = Math.min(3.0, +(ease + 0.15).toFixed(2));
  }

  // "again" comes back shortly today (10 minutes); 0.5 days = 12 hours
  const dueMs = rating === "again" ? nowMs + 10 * 60_000 : nowMs + intervalDays * 86_400_000;
  return {
    reps,
    intervalDays,
    ease,
    dueAt: new Date(dueMs).toISOString(),
    lastRatedAt: new Date(nowMs).toISOString(),
  };
}

export function formatIntervalLabel(intervalDays: number, rating?: Sm2Rating): string {
  if (rating === "again" || intervalDays <= 0) return "בעוד 10 דק׳";
  if (intervalDays < 1) return "בעוד 12 שע׳";
  if (intervalDays === 1) return "מחר";
  if (intervalDays === 2) return "בעוד יומיים";
  if (intervalDays < 30) return `בעוד ${intervalDays} ימים`;
  const months = Math.round((intervalDays / 30) * 10) / 10;
  return months === 1 ? "בעוד חודש" : `בעוד ${months} חודשים`;
}

export function isDueNow(state: Sm2State | undefined, nowMs = Date.now()): boolean {
  if (!state) return true; // unseen cards are ready to review
  const dueMs = new Date(state.dueAt).getTime();
  return Number.isNaN(dueMs) || dueMs <= nowMs;
}
