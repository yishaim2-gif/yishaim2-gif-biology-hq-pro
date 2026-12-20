"use client";

import React, { useEffect, useState } from "react";
import { formatGregorianDate, formatHebrewDate } from "@/lib/hebrew-date";
import {
  DEFAULT_UI_PREFS,
  UI_PREFS_EVENT,
  fetchUiPrefs,
  readCachedUiPrefs,
  type UiPrefs,
} from "@/lib/ui-prefs";

/** Elegant header strip: subtle בס״ד badge + live Hebrew date beside the Gregorian date. */
export default function HeaderDateBadge({ player }: { player: string }) {
  const [prefs, setPrefs] = useState<UiPrefs>(DEFAULT_UI_PREFS);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setPrefs(readCachedUiPrefs(player));
    let alive = true;
    fetchUiPrefs(player)
      .then((p) => alive && setPrefs(p))
      .catch(() => undefined);
    const onChange = (e: Event) => {
      const d = (e as CustomEvent<{ player: string; prefs: UiPrefs }>).detail;
      if (d && d.player === player) setPrefs(d.prefs);
    };
    window.addEventListener(UI_PREFS_EVENT, onChange);
    return () => {
      alive = false;
      window.removeEventListener(UI_PREFS_EVENT, onChange);
    };
  }, [player]);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  if (!now || (!prefs.showBasad && !prefs.showHebrewDate)) return null;

  return (
    <div className="flex flex-col leading-tight">
      {prefs.showBasad && (
        <span className="basad-badge text-[10px] font-bold tracking-wide sm:text-[11px]" aria-label="בסייעתא דשמיא">
          בס״ד
        </span>
      )}
      {prefs.showHebrewDate && (
        <span className="hidden text-[10px] font-semibold text-slate-500 sm:block dark:text-slate-400">
          <span className="text-slate-700 dark:text-slate-200">{formatHebrewDate(now, false)}</span>
          <span className="mx-1 opacity-50">•</span>
          <span>{formatGregorianDate(now)}</span>
        </span>
      )}
    </div>
  );
}
