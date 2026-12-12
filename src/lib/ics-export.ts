import type { WeeklyStudySlot } from "@/lib/curriculum";
import type { DailyStudyLog } from "@/types/app";

export interface IcsEventInput {
  uid: string;
  summary: string;
  description: string;
  dateStr?: string; // YYYYMMDD
  rrule?: string;
  startHour?: number;
  durationMinutes?: number;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

const ICS_BYDAY: Record<number, string> = {
  0: "SU",
  1: "MO",
  2: "TU",
  3: "WE",
  4: "TH",
  5: "FR",
  6: "SA",
};

function nextOccurrenceDate(targetDayOfWeek: number): Date {
  const now = new Date();
  const diff = (targetDayOfWeek - now.getDay() + 7) % 7;
  const d = new Date(now);
  d.setDate(now.getDate() + diff);
  return d;
}

export function buildWeeklySlotIcsEvents(slots: WeeklyStudySlot[]): IcsEventInput[] {
  return slots.map((slot) => {
    const d = nextOccurrenceDate(slot.dayOfWeek);
    const dateStr = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;
    const byDay = ICS_BYDAY[slot.dayOfWeek] || "TU";
    return {
      uid: `weekly-${slot.id}-${dateStr}`,
      summary: `🧬 מפקדת הביולוגיה: ${slot.dayLabel} (${slot.durationMinutes} דק׳)`,
      description: `${slot.focusTitle}\n${slot.blocks.map((b) => `• ${b.title} (${b.minutes} דק׳)`).join("\n")}`,
      dateStr,
      rrule: `RRULE:FREQ=WEEKLY;BYDAY=${byDay};COUNT=24`,
      startHour: 17,
      durationMinutes: slot.durationMinutes,
    };
  });
}

export function downloadScheduleIcs(events: IcsEventInput[], filename = "biology-hq-schedule-v3.2.ics") {
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}00Z`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Biology HQ PRO v3.2//Yeshivat Nehora//HE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  events.forEach((ev, idx) => {
    const start = new Date(now);
    start.setDate(now.getDate() + idx * 7);
    const y = start.getFullYear();
    const m = pad2(start.getMonth() + 1);
    const d = pad2(start.getDate());
    const dateStr = ev.dateStr || `${y}${m}${d}`;
    const startHour = ev.startHour ?? 17;
    const durMin = ev.durationMinutes ?? 60;
    const endTotalMinutes = startHour * 60 + durMin;
    const endHour = Math.floor(endTotalMinutes / 60);
    const endMin = endTotalMinutes % 60;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${ev.uid}@biology-hq-pro`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;TZID=Asia/Jerusalem:${dateStr}T${pad2(startHour)}0000`);
    lines.push(`DTEND;TZID=Asia/Jerusalem:${dateStr}T${pad2(endHour)}${pad2(endMin)}00`);
    if (ev.rrule) {
      lines.push(ev.rrule);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR");

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function printScheduleHtml(
  title: string,
  rows: Array<{ month: string; goal: string; status: string }>,
  recentLogs: DailyStudyLog[] = []
) {
  const w = window.open("", "_blank", "width=850,height=680");
  if (!w) return;
  const rowsHtml = rows
    .map(
      (r) =>
        `<tr><td style="font-weight:700">${r.month}</td><td>${r.goal}</td><td style="text-align:center">${r.status}</td></tr>`
    )
    .join("");

  const logsSection =
    recentLogs.length > 0
      ? `<h2 style="margin-top:24px;color:#0f172a;font-size:17px;">יומן "מה למדתי" — 14 הימים האחרונים</h2>
      <table>
        <thead><tr><th>תאריך</th><th>תלמיד</th><th>דקות</th><th>נושאים שנלמדו</th><th>ציון בוחן</th></tr></thead>
        <tbody>
          ${recentLogs
            .slice(0, 14)
            .map(
              (l) =>
                `<tr>
                  <td>${l.dateIso}</td>
                  <td>${l.playerName}</td>
                  <td>${l.minutesStudied} דק׳</td>
                  <td>${l.summaryText || `יחידות ${l.unitIds.join(", ")}`}</td>
                  <td style="text-align:center">${l.quizScore ? `${l.quizScore.correct}/${l.quizScore.total}` : "—"}</td>
                </tr>`
            )
            .join("")}
        </tbody>
      </table>`
      : "";

  w.document.write(`<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; padding: 28px; color: #0f172a; }
    h1 { color: #0f766e; margin-bottom: 4px; }
    p.sub { color: #475569; margin-top: 0; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 9px 11px; text-align: right; font-size: 13px; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p class="sub">מפקדת הביולוגיה PRO v3.2 • בגרות 5 יח״ל (שאלונים 043381 / 043386) • ישיבת נהורא</p>
  <table>
    <thead><tr><th>חודש עברי / מועד</th><th>יעד הלמידה והיחידות</th><th>סטטוס</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${logsSection}
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  w.document.close();
}
