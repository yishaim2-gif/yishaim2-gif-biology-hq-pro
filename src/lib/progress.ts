import { CELL_COURSE_UNIT_LIST } from "./cell-course-data";
import type { PlayerStageEntry, UnitStatus } from "@/types/app";

export const ALL_CELL_SUBCHAPTER_IDS: string[] = CELL_COURSE_UNIT_LIST.flatMap((u) =>
  Object.keys(u.subchapters)
);

export const TOTAL_CELL_SUBCHAPTERS = ALL_CELL_SUBCHAPTER_IDS.length || 80;
export const PROGRESS_CHANGED_EVENT = "biohq-progress-changed";

export interface GlobalStudentProgress {
  player: string;
  stageText: string;
  unitId: number;
  subchapterId?: string;
  totalCellSubchapters: number;
  doneSubchapterIds: string[];
  completedCount: number;
  percent: number;
}

/**
 * Single Source of Truth for a student's Cell course progress (out of 80 official subchapters).
 * Shared across Top Header, Hero Card, Study Path, Summaries, Flashcards, Simulator, and Group Leaderboard.
 */
export function computeStudentProgress(params: {
  player: string;
  playerStage?: PlayerStageEntry | null;
  subchapterDoneBy?: Record<string, string[]>;
  doneSubchapterList?: string[];
  units?: UnitStatus[];
}): GlobalStudentProgress {
  const { player, playerStage, subchapterDoneBy, doneSubchapterList } = params;

  const doneSet = new Set<string>();
  if (doneSubchapterList) {
    for (const id of doneSubchapterList) {
      if (ALL_CELL_SUBCHAPTER_IDS.includes(id)) doneSet.add(id);
    }
  } else if (subchapterDoneBy && player) {
    for (const id of ALL_CELL_SUBCHAPTER_IDS) {
      if ((subchapterDoneBy[id] || []).includes(player)) doneSet.add(id);
    }
  }

  const stageSub = playerStage?.subchapterId;
  const stageIdx = stageSub ? ALL_CELL_SUBCHAPTER_IDS.indexOf(stageSub) : -1;
  // Stage position reflects reached subchapters (e.g. being at 3.4 means subchapters before 3.4 are completed)
  const reachedByStage = stageIdx >= 0 ? stageIdx : 0;
  const completedCount = Math.min(
    TOTAL_CELL_SUBCHAPTERS,
    Math.max(doneSet.size, reachedByStage)
  );
  const percent = TOTAL_CELL_SUBCHAPTERS > 0 ? Math.round((completedCount / TOTAL_CELL_SUBCHAPTERS) * 100) : 0;

  return {
    player,
    stageText: playerStage?.stageText || "",
    unitId: playerStage?.unitId || 1,
    subchapterId: stageSub,
    totalCellSubchapters: TOTAL_CELL_SUBCHAPTERS,
    doneSubchapterIds: Array.from(doneSet),
    completedCount,
    percent,
  };
}

/** Notify every mounted screen that player progress, stage, study-plan or admin config changed. */
export function emitProgressChanged(detail?: { player?: string; reason?: string }): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PROGRESS_CHANGED_EVENT, { detail }));
}
