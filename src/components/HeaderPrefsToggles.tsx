"use client";

import React, { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { DEFAULT_UI_PREFS, fetchUiPrefs, readCachedUiPrefs, saveUiPrefs, type UiPrefs } from "@/lib/ui-prefs";

/** Settings switches: show/hide בס״ד badge and Hebrew date. Saved per student in biohq_state. */
export default function HeaderPrefsToggles({ player, open }: { player: string; open: boolean }) {
  const [prefs, setPrefs] = useState<UiPrefs>(DEFAULT_UI_PREFS);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!open || !player) return;
    setPrefs(readCachedUiPrefs(player));
    fetchUiPrefs(player).then(setPrefs).catch(() => undefined);
  }, [open, player]);

  const update = async (patch: Partial<UiPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    const ok = await saveUiPrefs(player, next);
    setStatus(ok ? "נשמר" : "השמירה בענן נכשלה — נשמר במכשיר");
    window.setTimeout(() => setStatus(""), 2000);
  };

  const rows: Array<{ key: keyof UiPrefs; label: string }> = [
    { key: "showBasad", label: "הצג תגית בס״ד בכותרת העליונה" },
    { key: "showHebrewDate", label: "הצג תאריך עברי לצד התאריך הלועזי" },
  ];

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
          <CalendarDays className="h-4 w-4 text-brand" />
          <span>כותרת עליונה</span>
        </h3>
        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300" aria-live="polite">
          {status}
        </span>
      </div>
      {rows.map((r) => (
        <label key={r.key} className="flex cursor-pointer items-center justify-between gap-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <span>{r.label}</span>
          <input
            type="checkbox"
            role="switch"
            checked={prefs[r.key]}
            onChange={(e) => void update({ [r.key]: e.target.checked } as Partial<UiPrefs>)}
            className="h-5 w-5 accent-emerald-600"
          />
        </label>
      ))}
    </div>
  );
}
