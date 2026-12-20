import { CELL_SUBCHAPTERS_MAP } from "./cell-course-data";
import { formatHebrewDate, normalizeHebrewDateString } from "./hebrew-date";

export type StudyItemKind = "lesson" | "exam" | "unseen" | "final_exam";

export interface CampusQuestionSpec {
  subchapterId: string;
  unitId: number;
  questions: number;
  kind: StudyItemKind;
  title: string;
}

/**
 * Exact official Campus IL question counts for Units 3–12 of "התא — מבנה ופעילות".
 * Matches the syllabus breakdown verbatim:
 * Unit 3: 3.1(7), 3.2(2), 3.3(15), 3.4(17), 3.5(7), 3.6(11), 3.7(1), 3.8(מבחן 8)
 * Unit 4: 4.1(5), 4.2(18), 4.3(14), 4.4(19), 4.5(14), 4.6(1), 4.7(מבחן 8)
 * Unit 5: 5.1(12), 5.2(14), 5.3(25), 5.4(9), 5.5(13), 5.6(10), 5.7(1), 5.8(מבחן 8)
 * Unit 6: 6.1(9), 6.2(9), 6.3(6), 6.4(12), 6.5(3), 6.6(2), 6.7(מבחן 8)
 * Unit 7: 7.1(2), 7.2(5), 7.3(4), 7.4(1), 7.5(1), 7.6(מבחן 8)
 * Unit 8: 8.1(3), 8.2(9), 8.3(16), 8.4(13), 8.5(13), 8.6(1), 8.7(מבחן 8)
 * Unit 9: 9.1(11), 9.2(6), 9.3(12), 9.4(2), 9.5(1), 9.6(מבחן 8)
 * Unit 10: 10.1(30), 10.2(9), 10.3(7), 10.4(19), 10.5(1), 10.6(מבחן 8)
 * Unit 11: 11.1(4), 11.2(18), 11.3(4), 11.4(7), 11.5(1), 11.6(מבחן 8)
 * Unit 12: 12.1(6), 12.2(אנסין 10), 12.3(מבחן סיום 12)
 */
const RAW_SPECS: Array<[subchapterId: string, questions: number, kind?: StudyItemKind]> = [
  // Unit 3 (68)
  ["3.1", 7], ["3.2", 2], ["3.3", 15], ["3.4", 17], ["3.5", 7], ["3.6", 11], ["3.7", 1], ["3.8", 8, "exam"],
  // Unit 4 (79)
  ["4.1", 5], ["4.2", 18], ["4.3", 14], ["4.4", 19], ["4.5", 14], ["4.6", 1], ["4.7", 8, "exam"],
  // Unit 5 (92)
  ["5.1", 12], ["5.2", 14], ["5.3", 25], ["5.4", 9], ["5.5", 13], ["5.6", 10], ["5.7", 1], ["5.8", 8, "exam"],
  // Unit 6 (49)
  ["6.1", 9], ["6.2", 9], ["6.3", 6], ["6.4", 12], ["6.5", 3], ["6.6", 2], ["6.7", 8, "exam"],
  // Unit 7 (21)
  ["7.1", 2], ["7.2", 5], ["7.3", 4], ["7.4", 1], ["7.5", 1], ["7.6", 8, "exam"],
  // Unit 8 (63)
  ["8.1", 3], ["8.2", 9], ["8.3", 16], ["8.4", 13], ["8.5", 13], ["8.6", 1], ["8.7", 8, "exam"],
  // Unit 9 (40)
  ["9.1", 11], ["9.2", 6], ["9.3", 12], ["9.4", 2], ["9.5", 1], ["9.6", 8, "exam"],
  // Unit 10 (74)
  ["10.1", 30], ["10.2", 9], ["10.3", 7], ["10.4", 19], ["10.5", 1], ["10.6", 8, "exam"],
  // Unit 11 (42)
  ["11.1", 4], ["11.2", 18], ["11.3", 4], ["11.4", 7], ["11.5", 1], ["11.6", 8, "exam"],
  // Unit 12 (28)
  ["12.1", 6], ["12.2", 10, "unseen"], ["12.3", 12, "final_exam"],
];

export const CAMPUS_STUDY_SPECS: CampusQuestionSpec[] = RAW_SPECS.map(([subchapterId, questions, kind]) => {
  const unitId = Number(subchapterId.split(".")[0]);
  const sc = CELL_SUBCHAPTERS_MAP[subchapterId];
  return {
    subchapterId,
    unitId,
    questions,
    kind: kind || "lesson",
    title: sc?.title || `תת-פרק ${subchapterId}`,
  };
});

export interface StudyPathConfig {
  targetDateIso: string; // default ר״ח אדר א תשפ״ז: 2027-02-08
  lastStudyDateIso: string; // default 2027-02-04
  tueHours: number; // default 2 (50%)
  wedHours: number; // default 1 (25%)
  thuHours: number; // default 1 (25%)
  startSubchapterId: string; // derived from playerStage
}

export const DEFAULT_STUDY_PATH_CONFIG: StudyPathConfig = {
  targetDateIso: "2027-02-08",
  lastStudyDateIso: "2027-02-04",
  tueHours: 2,
  wedHours: 1,
  thuHours: 1,
  startSubchapterId: "3.1",
};

export interface StudySessionItem {
  id: string;
  subchapterId: string;
  unitId: number;
  title: string;
  kind: StudyItemKind;
  partLabel?: "חלק א׳" | "חלק ב׳";
  questionCount: number;
}

export interface StudyPathSession {
  id: string;
  dateIso: string;
  hebrewDate: string;
  weekdayLabel: string;
  hours: number;
  sharePct: number;
  totalQuestions: number;
  items: StudySessionItem[];
}

export interface SavedStudyPlan {
  config: StudyPathConfig;
  sessions: StudyPathSession[];
  doneIds: string[]; // StudySessionItem.id values checked off in biohq_state
  updatedAt: string;
}

export function resolveStartSubchapter(stageSubId?: string): string {
  if (stageSubId && CAMPUS_STUDY_SPECS.some((s) => s.subchapterId === stageSubId)) {
    return stageSubId;
  }
  return "3.1";
}

function toIsoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

const WEEKDAY_LABEL: Record<number, string> = {
  2: "יום ג׳",
  3: "יום ד׳",
  4: "יום ה׳",
};

export function generateStudyPath(
  config: StudyPathConfig,
  opts?: { fromDateIso?: string; excludeSubchapterIds?: Set<string> }
): StudyPathSession[] {
  const startDate = opts?.fromDateIso ? parseIsoLocal(opts.fromDateIso) : new Date();
  startDate.setHours(0, 0, 0, 0);
  const endDate = parseIsoLocal(config.lastStudyDateIso);
  endDate.setHours(0, 0, 0, 0);

  const tueH = Math.max(0, Number(config.tueHours) || 0);
  const wedH = Math.max(0, Number(config.wedHours) || 0);
  const thuH = Math.max(0, Number(config.thuHours) || 0);
  const hoursByDay: Record<number, number> = { 2: tueH, 3: wedH, 4: thuH };
  const totalWeeklyHours = tueH + wedH + thuH;
  if (totalWeeklyHours <= 0) return [];

  // Collect all study dates up to lastStudyDateIso
  const dates: Array<{ date: Date; iso: string; weekday: number; hours: number }> = [];
  const cursor = new Date(startDate);
  let safety = 0;
  while (cursor <= endDate && safety < 500) {
    safety++;
    const wd = cursor.getDay();
    const h = hoursByDay[wd] || 0;
    if (h > 0) {
      dates.push({ date: new Date(cursor), iso: toIsoLocal(cursor), weekday: wd, hours: h });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  if (dates.length === 0) return [];

  // Slice specs starting from startSubchapterId and excluding completed subchapters if recalculating
  const startIdx = Math.max(
    0,
    CAMPUS_STUDY_SPECS.findIndex((s) => s.subchapterId === config.startSubchapterId)
  );
  const queue = CAMPUS_STUDY_SPECS.slice(startIdx)
    .filter((s) => !opts?.excludeSubchapterIds?.has(s.subchapterId))
    .map((s) => ({ ...s, remaining: s.questions, splitIndex: 0 }));

  const totalQuestions = queue.reduce((acc, q) => acc + q.remaining, 0);
  const totalHours = dates.reduce((acc, d) => acc + d.hours, 0);
  if (totalQuestions === 0 || totalHours <= 0) return [];

  const qPerHour = totalQuestions / totalHours;
  const sessions: StudyPathSession[] = [];
  let qPtr = 0;

  for (let dIdx = 0; dIdx < dates.length && qPtr < queue.length; dIdx++) {
    const slot = dates[dIdx];
    const isLastSlot = dIdx === dates.length - 1;
    // Proportional target questions for this day (Tue 50%, Wed 25%, Thu 25% by default)
    let budget = isLastSlot
      ? Number.MAX_SAFE_INTEGER
      : Math.max(1, Math.round(slot.hours * qPerHour));
    const items: StudySessionItem[] = [];

    while (qPtr < queue.length && (budget > 0 || items.length === 0)) {
      const cur = queue[qPtr];

      if (cur.remaining <= budget || isLastSlot || cur.remaining <= 3) {
        // Fits completely in this session
        const partLabel: StudySessionItem["partLabel"] = cur.splitIndex > 0 ? "חלק ב׳" : undefined;
        items.push({
          id: `${cur.subchapterId}-${cur.splitIndex === 0 ? "full" : "b"}`,
          subchapterId: cur.subchapterId,
          unitId: cur.unitId,
          title: cur.title,
          kind: cur.kind,
          partLabel,
          questionCount: cur.remaining,
        });
        budget -= cur.remaining;
        cur.remaining = 0;
        qPtr++;
      } else if (budget >= 4 && cur.splitIndex === 0 && cur.remaining >= 10) {
        // Auto-split large subchapter cleanly into חלק א׳ and חלק ב׳
        const takeA = Math.min(cur.remaining - 3, budget);
        items.push({
          id: `${cur.subchapterId}-a`,
          subchapterId: cur.subchapterId,
          unitId: cur.unitId,
          title: cur.title,
          kind: cur.kind,
          partLabel: "חלק א׳",
          questionCount: takeA,
        });
        cur.remaining -= takeA;
        cur.splitIndex = 1;
        budget = 0;
      } else {
        // Leave for next study day if we already assigned work today
        if (items.length > 0) break;
        // Otherwise take half cleanly as חלק א׳ (or whole if small)
        if (cur.remaining >= 12 && cur.splitIndex === 0) {
          const half = Math.ceil(cur.remaining / 2);
          items.push({
            id: `${cur.subchapterId}-a`,
            subchapterId: cur.subchapterId,
            unitId: cur.unitId,
            title: cur.title,
            kind: cur.kind,
            partLabel: "חלק א׳",
            questionCount: half,
          });
          cur.remaining -= half;
          cur.splitIndex = 1;
          budget = 0;
        } else {
          items.push({
            id: `${cur.subchapterId}-${cur.splitIndex === 0 ? "full" : "b"}`,
            subchapterId: cur.subchapterId,
            unitId: cur.unitId,
            title: cur.title,
            kind: cur.kind,
            partLabel: cur.splitIndex > 0 ? "חלק ב׳" : undefined,
            questionCount: cur.remaining,
          });
          budget -= cur.remaining;
          cur.remaining = 0;
          qPtr++;
        }
      }
    }

    const totalQ = items.reduce((a, b) => a + b.questionCount, 0);
    if (items.length > 0) {
      sessions.push({
        id: `sp-${slot.iso}`,
        dateIso: slot.iso,
        hebrewDate: formatHebrewDate(slot.date, false),
        weekdayLabel: WEEKDAY_LABEL[slot.weekday] || "",
        hours: slot.hours,
        sharePct: Math.round((slot.hours / totalWeeklyHours) * 100),
        totalQuestions: totalQ,
        items,
      });
    }
  }

  return sessions;
}

export function computePaceMetrics(sessions: StudyPathSession[], doneIds: Set<string>) {
  const todayIso = toIsoLocal(new Date());
  const totalQ = sessions.reduce((a, s) => a + s.totalQuestions, 0);
  const doneQ = sessions.reduce(
    (a, s) => a + s.items.filter((it) => doneIds.has(it.id)).reduce((x, y) => x + y.questionCount, 0),
    0
  );
  const expectedQ = sessions
    .filter((s) => s.dateIso <= todayIso)
    .reduce((a, s) => a + s.totalQuestions, 0);
  const diff = doneQ - expectedQ;
  const pct = totalQ > 0 ? Math.round((doneQ / totalQ) * 100) : 0;
  const status: "ahead" | "on_track" | "behind" = diff >= 5 ? "ahead" : diff >= -5 ? "on_track" : "behind";
  return { totalQ, doneQ, expectedQ, diff, pct, status, todayIso };
}

export function printStudyPathHtml(
  playerName: string,
  config: StudyPathConfig,
  sessions: StudyPathSession[],
  doneIds: Set<string>
) {
  const rows = sessions
    .map((s) => {
      const desc = s.items
        .map((it) => {
          const check = doneIds.has(it.id) ? "☑" : "☐";
          const part = it.partLabel ? ` (${it.partLabel})` : "";
          const badge = it.kind === "exam" ? " [מבחן]" : it.kind === "unseen" ? " [אנסין]" : it.kind === "final_exam" ? " [מבחן סיום]" : "";
          return `${check} ${it.subchapterId}${part} ${it.title}${badge} — ${it.questionCount} שאלות`;
        })
        .join("<br/>");
      return `<tr><td>${s.weekdayLabel}<br/><small>${s.dateIso}</small></td><td>${normalizeHebrewDateString(s.hebrewDate)}</td><td>${s.hours} שע׳ (${s.sharePct}%)</td><td>${desc}</td><td><strong>${s.totalQuestions}</strong></td></tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"/><title>מסלול העבודה שלי — ${playerName}</title>
<style>body{font-family:Arial,Heebo,sans-serif;padding:24px;color:#0f172a;direction:rtl}h1{margin:0 0 6px;font-size:20px}p{margin:0 0 14px;color:#475569;font-size:12px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:right;vertical-align:top}th{background:#f1f5f9}@media print{body{padding:0}}</style>
</head><body><h1>מסלול העבודה האישי — ${playerName}</h1>
<p>תאריך יעד: ${config.targetDateIso} (ר״ח אדר א תשפ״ז) | יום לימוד אחרון: ${config.lastStudyDateIso} | שעות: ג׳ ${config.tueHours} • ד׳ ${config.wedHours} • ה׳ ${config.thuHours}</p>
<table><thead><tr><th>יום ותאריך לועזי</th><th>תאריך עברי</th><th>שעות (% מהעומס)</th><th>תתי-פרקים ומשימות</th><th>סה״כ שאלות</th></tr></thead><tbody>${rows}</tbody></table>
<script>window.onload=function(){window.print()}</script></body></html>`;

  const win = window.open("", "_blank", "width=900,height=700");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
