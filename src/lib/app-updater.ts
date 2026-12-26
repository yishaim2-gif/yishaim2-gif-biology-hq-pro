"use client";

export interface UpdateActionResult {
  mode: "electron-auto" | "electron-fallback" | "web-reload";
  ok: boolean;
  messageHe: string;
  fallbackUrl?: string;
}

export const LATEST_RELEASE_PAGE =
  "https://github.com/yishaim2-gif/yishaim2-gif-biology-hq-pro/releases/latest";

/**
 * Clears Service Worker caches and reloads fresh app assets from Vercel
 * without touching user progress, PIN, local drafts, or saved practice sessions.
 */
export async function refreshWebAppSafely(hardRepair = false): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // ignore cache deletion failures
  }
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          try {
            if (hardRepair) await reg.unregister();
            else await reg.update();
          } catch {
            // ignore
          }
        })
      );
    }
  } catch {
    // ignore SW failures
  }
  try {
    sessionStorage.removeItem("biohq_sw_ver");
  } catch {
    // ignore
  }
  const url = new URL(window.location.href);
  url.searchParams.set("v", String(Date.now()));
  window.location.replace(url.toString());
}

/**
 * Unified one-click update button:
 * - In Windows Desktop (Electron): checks/downloads via electron-updater first; falls back safely to direct EXE download.
 * - Everywhere (Web + PWA + Desktop): refreshes live web content from Vercel.
 */
export async function checkAndRunAppUpdate(): Promise<UpdateActionResult> {
  const desktop = typeof window !== "undefined" ? window.bioDesktop : undefined;
  if (desktop?.checkForUpdate) {
    try {
      const res = await desktop.checkForUpdate();
      if (res?.ok && res.hasUpdate) {
        return {
          mode: "electron-auto",
          ok: true,
          messageHe: res.version
            ? `נמצאה גרסה חדשה (v${res.version})! מוריד ומכין התקנה...`
            : "נמצאה גרסה חדשה! מוריד ומכין התקנה...",
        };
      }
      if (!res?.ok && res?.fallbackUrl) {
        return {
          mode: "electron-fallback",
          ok: false,
          messageHe:
            res.reasonHe ||
            "העדכון האוטומטי לא היה זמין (ייתכן בגלל חוסר חתימת קוד). אפשר להוריד ישירות את קובץ ההתקנה המעודכן.",
          fallbackUrl: res.fallbackUrl,
        };
      }
    } catch {
      return {
        mode: "electron-fallback",
        ok: false,
        messageHe: "לא הצלחנו להפעיל עדכון אוטומטי כרגע. אפשר להוריד ישירות את קובץ ההתקנה המעודכן.",
        fallbackUrl: LATEST_RELEASE_PAGE,
      };
    }
  }

  return {
    mode: "web-reload",
    ok: true,
    messageHe: "מרענן לגרסה האחרונה מהענן (ההתקדמות והקוד האישי נשמרים)...",
  };
}
