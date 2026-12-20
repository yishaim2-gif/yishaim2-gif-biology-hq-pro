/** Per-student header preferences (בס״ד badge + Hebrew date). Persisted server-side in biohq_state (db.settings). */

export interface UiPrefs {
  showBasad: boolean;
  showHebrewDate: boolean;
}

export const DEFAULT_UI_PREFS: UiPrefs = { showBasad: true, showHebrewDate: true };
export const UI_PREFS_EVENT = "biohq-ui-prefs";

export function normalizeUiPrefs(raw: unknown): UiPrefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    showBasad: typeof r.showBasad === "boolean" ? r.showBasad : DEFAULT_UI_PREFS.showBasad,
    showHebrewDate: typeof r.showHebrewDate === "boolean" ? r.showHebrewDate : DEFAULT_UI_PREFS.showHebrewDate,
  };
}

const cacheKey = (player: string) => `biohq_ui_prefs_${player}`;

export function readCachedUiPrefs(player: string): UiPrefs {
  if (typeof window === "undefined") return DEFAULT_UI_PREFS;
  try {
    const raw = localStorage.getItem(cacheKey(player));
    return raw ? normalizeUiPrefs(JSON.parse(raw)) : DEFAULT_UI_PREFS;
  } catch {
    return DEFAULT_UI_PREFS;
  }
}

export async function fetchUiPrefs(player: string): Promise<UiPrefs> {
  const res = await fetch(`/api/settings?player=${encodeURIComponent(player)}`, { cache: "no-store" });
  const json = await res.json();
  const prefs = normalizeUiPrefs(json?.uiPrefs);
  try {
    localStorage.setItem(cacheKey(player), JSON.stringify(prefs));
  } catch {
    // ignore
  }
  return prefs;
}

export async function saveUiPrefs(player: string, prefs: UiPrefs): Promise<boolean> {
  try {
    localStorage.setItem(cacheKey(player), JSON.stringify(prefs));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(UI_PREFS_EVENT, { detail: { player, prefs } }));
  const res = await fetch("/api/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "set_ui_prefs", playerName: player, uiPrefs: prefs }),
  });
  return res.ok;
}
