import { isDavidLalu } from "./easter-eggs";

export type AppLocale = "he" | "en";

export function isEnglishPlayer(playerName?: string | null): boolean {
  if (!playerName) return false;
  return isDavidLalu(playerName);
}

export function getLocale(playerName?: string | null): AppLocale {
  return isEnglishPlayer(playerName) ? "en" : "he";
}

export function getDir(playerName?: string | null): "ltr" | "rtl" {
  return isEnglishPlayer(playerName) ? "ltr" : "rtl";
}

/** Pick localized label cleanly based on active player (David Lalu => English). */
export function tr(playerName: string | null | undefined, heText: string, enText: string): string {
  return isEnglishPlayer(playerName) ? enText : heText;
}

export interface NavLabels {
  home: { label: string; short: string };
  browser: { label: string; short: string; badge: string };
  practice: { label: string; short: string };
  summaries: { label: string; short: string };
  tutor: { label: string; labelNoLabs: string; short: string };
  chat: { label: string; short: string };
}

export function getNavLabels(playerName?: string | null): NavLabels {
  if (isEnglishPlayer(playerName)) {
    return {
      home: { label: "Home & Study Path", short: "Home" },
      browser: { label: "Campus IL Browser + AI", short: "Browser AI", badge: "Live" },
      practice: { label: "Practice, Bagrut & Mocks", short: "Practice" },
      summaries: { label: "Summaries Library", short: "Summaries" },
      tutor: { label: "AI Tutor & Labs", labelNoLabs: "AI Tutor", short: "AI Tutor" },
      chat: { label: "Group Chat & Leaders", short: "Chat" },
    };
  }
  return {
    home: { label: "ראשי ומסלול לימוד", short: "ראשי" },
    browser: { label: "דפדפן קמפוס IL + AI", short: "דפדפן AI", badge: "חי" },
    practice: { label: "תרגול, בגרויות ומתכונות", short: "תרגול" },
    summaries: { label: "ספריית סיכומים", short: "סיכומים" },
    tutor: { label: "מורה AI ומעבדות", labelNoLabs: "מורה AI", short: "מורה AI" },
    chat: { label: "צ׳אט המגמה ומובילים", short: "צ׳אט" },
  };
}
