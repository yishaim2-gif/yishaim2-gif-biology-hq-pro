/** Live Hebrew + Gregorian date helpers (Intl, no extra packages). */

export function formatHebrewDate(date: Date = new Date(), withWeekday = true): string {
  try {
    return new Intl.DateTimeFormat("he-IL-u-ca-hebrew", {
      ...(withWeekday ? { weekday: "long" as const } : {}),
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toLocaleDateString("he-IL");
  }
}

export function formatGregorianDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("he-IL-u-ca-gregory", { day: "numeric", month: "long", year: "numeric" }).format(date);
  } catch {
    return date.toLocaleDateString("he-IL");
  }
}

/** Local-date based day index (stable for a whole calendar day). */
export function dayIndex(date: Date = new Date()): number {
  return Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 86400000);
}
