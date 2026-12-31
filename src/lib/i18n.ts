import { isDavidLalu } from "./easter-eggs";

export type AppLocale = "he" | "en";

const LANG_PREF_PREFIX = "biohq_lang_pref_";

export function getSavedLocaleOverride(playerName?: string | null): AppLocale | null {
  if (typeof window === "undefined" || !playerName) return null;
  try {
    const val = localStorage.getItem(`${LANG_PREF_PREFIX}${playerName}`);
    if (val === "en" || val === "he") return val;
  } catch {
    // ignore
  }
  return null;
}

export function setSavedLocaleOverride(playerName: string, locale: AppLocale | null): void {
  if (typeof window === "undefined" || !playerName) return;
  try {
    if (locale) localStorage.setItem(`${LANG_PREF_PREFIX}${playerName}`, locale);
    else localStorage.removeItem(`${LANG_PREF_PREFIX}${playerName}`);
    window.dispatchEvent(new CustomEvent("biohq-locale-changed", { detail: { player: playerName, locale } }));
  } catch {
    // ignore
  }
}

export function isEnglishPlayer(playerName?: string | null): boolean {
  if (!playerName) return false;
  const override = getSavedLocaleOverride(playerName);
  if (override) return override === "en";
  return isDavidLalu(playerName);
}

/**
 * Simplified, distraction-free UI mode specifically tailored for:
 * דוד לאלו, דוד מזרחי, יהודה קפלן.
 * ישי מנצר always keeps the full power-user layout unchanged!
 */
export function isSimpleModePlayer(playerName?: string | null): boolean {
  if (!playerName) return false;
  const clean = playerName.trim();
  if (clean.includes("ישי") || clean.includes("מנצר")) return false;
  return (
    clean.includes("דוד לאלו") ||
    clean.includes("לאלו") ||
    clean.includes("דוד מזרחי") ||
    clean.includes("מזרחי") ||
    clean.includes("יהודה קפלן") ||
    clean.includes("קפלן")
  );
}

export function getLocale(playerName?: string | null): AppLocale {
  return isEnglishPlayer(playerName) ? "en" : "he";
}

export function getDir(playerName?: string | null): "ltr" | "rtl" {
  return isEnglishPlayer(playerName) ? "ltr" : "rtl";
}

/** Pick localized label cleanly based on active player (David Lalu => English default). */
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
      practice: { label: "Practice & Bagrut", short: "Practice" },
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
