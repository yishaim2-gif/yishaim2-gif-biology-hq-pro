/** Live Hebrew (standard gematria, e.g. י׳ בטבת תשפ״ז) + Gregorian date helpers (Intl, no extra packages). */

const HEBREW_ONES = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
const HEBREW_TENS = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
const HEBREW_HUNDREDS = ["", "ק", "ר", "ש", "ת", "תק", "תר", "תש", "תת", "תתק"];

/** Converts a positive integer (1–999) into standard Hebrew gematria with geresh/gershayim. */
export function numberToHebrewGematria(raw: number): string {
  const n = Math.floor(Math.abs(raw)) % 1000;
  if (n <= 0) return String(raw);

  const hundreds = Math.floor(n / 100);
  const remainder = n % 100;
  let letters = HEBREW_HUNDREDS[hundreds] || "";

  if (remainder === 15) {
    letters += "טו";
  } else if (remainder === 16) {
    letters += "טז";
  } else {
    letters += (HEBREW_TENS[Math.floor(remainder / 10)] || "") + (HEBREW_ONES[remainder % 10] || "");
  }

  if (letters.length === 1) return `${letters}׳`;
  return `${letters.slice(0, -1)}״${letters.slice(-1)}`;
}

/** Formats a Date as standard Hebrew gematria date, e.g. "יום ראשון, י׳ בטבת תשפ״ז" or "י׳ בטבת תשפ״ז". */
export function formatHebrewDate(date: Date = new Date(), withWeekday = true): string {
  try {
    const parts = new Intl.DateTimeFormat("he-IL-u-ca-hebrew", {
      timeZone: "Asia/Jerusalem",
      ...(withWeekday ? { weekday: "long" as const } : {}),
      day: "numeric",
      month: "long",
      year: "numeric",
    }).formatToParts(date);

    const weekday = parts.find((p) => p.type === "weekday")?.value;
    const dayStr = parts.find((p) => p.type === "day")?.value;
    const monthStr = parts.find((p) => p.type === "month")?.value;
    const yearStr = parts.find((p) => p.type === "year")?.value;

    const dayNum = dayStr ? Number(dayStr.replace(/\D/g, "")) : NaN;
    const yearNum = yearStr ? Number(yearStr.replace(/\D/g, "")) : NaN;

    const dayHeb = Number.isFinite(dayNum) && dayNum > 0 ? numberToHebrewGematria(dayNum) : dayStr || "";
    const yearHeb = Number.isFinite(yearNum) && yearNum > 0 ? numberToHebrewGematria(yearNum % 1000) : yearStr || "";

    const monthWithBet = monthStr
      ? monthStr.startsWith("ב")
        ? monthStr
        : `ב${monthStr}`
      : "";

    const core = [dayHeb, monthWithBet, yearHeb].filter(Boolean).join(" ").trim();
    if (!core) return date.toLocaleDateString("he-IL");
    return withWeekday && weekday ? `${weekday}, ${core}` : core;
  } catch {
    return date.toLocaleDateString("he-IL");
  }
}

export function formatGregorianDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("he-IL-u-ca-gregory", {
      timeZone: "Asia/Jerusalem",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toLocaleDateString("he-IL");
  }
}

/** Local-date based day index (stable for a whole calendar day). */
export function dayIndex(date: Date = new Date()): number {
  return Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 86400000);
}

/**
 * Converts any legacy cached numeric Hebrew date string (e.g. "10 בטבת 5787")
 * into standard Hebrew gematria ("י׳ בטבת תשפ״ז") so old cloud-saved study plans render cleanly.
 */
export function normalizeHebrewDateString(raw: string): string {
  if (!raw) return raw;
  const m = raw.trim().match(/^(\d{1,2})\s+([^\d\s]+)\s+(\d{4})$/);
  if (m) {
    const dayNum = Number(m[1]);
    const month = m[2].startsWith("ב") ? m[2] : `ב${m[2]}`;
    const yearNum = Number(m[3]);
    if (Number.isFinite(dayNum) && Number.isFinite(yearNum) && yearNum >= 5700 && yearNum <= 5900) {
      return `${numberToHebrewGematria(dayNum)} ${month} ${numberToHebrewGematria(yearNum % 1000)}`;
    }
  }
  return raw.replace(/\b(57\d{2}|58\d{2})\b/g, (y) => numberToHebrewGematria(Number(y) % 1000));
}
