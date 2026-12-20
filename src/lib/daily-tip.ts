import { CELL_COURSE_UNIT_LIST } from "./cell-course-data";
import { dayIndex } from "./hebrew-date";

export interface DailyBagrutTip {
  unitId: number;
  unitTitle: string;
  text: string;
}

/** Deterministic "daily Bagrut trap" from cell-course-data.ts, rotating by calendar date. */
export function getDailyBagrutTip(date: Date = new Date()): DailyBagrutTip | null {
  const all = CELL_COURSE_UNIT_LIST.flatMap((u) =>
    u.bagrutTraps.map((text) => ({ unitId: u.unitId, unitTitle: u.title, text }))
  );
  if (all.length === 0) return null;
  return all[dayIndex(date) % all.length];
}
