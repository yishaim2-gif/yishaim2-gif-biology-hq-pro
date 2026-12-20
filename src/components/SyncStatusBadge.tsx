"use client";

import React, { useEffect, useState } from "react";
import { Cloud, CloudOff, Loader2 } from "lucide-react";

export type SyncState = "synced" | "saving" | "offline" | "local";

interface SyncStatusBadgeProps {
  isOffline: boolean;
  storageMode: "supabase" | "local";
  onReconnectSync?: () => void;
}

/** Subtle Supabase cloud sync indicator in the header. Auto-syncs when returning online. */
export default function SyncStatusBadge({ isOffline, storageMode, onReconnectSync }: SyncStatusBadgeProps) {
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onOnline = () => {
      setSaving(true);
      Promise.resolve(onReconnectSync?.()).finally(() => {
        window.setTimeout(() => setSaving(false), 600);
      });
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [onReconnectSync]);

  // Observe global save/sync hints emitted by fetch calls (optional lightweight hook)
  useEffect(() => {
    const onSyncEvt = (e: Event) => {
      const detail = (e as CustomEvent<{ state?: "saving" | "synced" }>).detail;
      if (detail?.state === "saving") setSaving(true);
      else if (detail?.state === "synced") setSaving(false);
    };
    window.addEventListener("biohq-sync", onSyncEvt);
    return () => window.removeEventListener("biohq-sync", onSyncEvt);
  }, []);

  const state: SyncState = isOffline
    ? "offline"
    : saving
      ? "saving"
      : storageMode === "supabase"
        ? "synced"
        : "local";

  const meta: Record<SyncState, { label: string; cls: string; title: string }> = {
    synced: {
      label: "מסונכרן לענן",
      cls: "border-emerald-200/80 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300",
      title: "הנתונים שלך מסונכרנים ב-Supabase (biohq_state)",
    },
    saving: {
      label: "שומר...",
      cls: "border-amber-200/80 bg-amber-50/70 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200",
      title: "מסנכרן שינויים עם השרת...",
    },
    offline: {
      label: "מצב לא מקוון",
      cls: "border-rose-200/80 bg-rose-50/70 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300",
      title: "אין חיבור לאינטרנט — הנתונים יסתנכרנו אוטומטית בחזרת החיבור",
    },
    local: {
      label: "שמירה מקומית",
      cls: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
      title: "פועל במצב מקומי (Supabase לא מוגדר בסביבה זו)",
    },
  };

  const m = meta[state];

  return (
    <span
      title={m.title}
      aria-live="polite"
      className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold sm:inline-flex ${m.cls}`}
    >
      {state === "saving" ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : state === "offline" ? (
        <CloudOff className="h-3 w-3" />
      ) : (
        <Cloud className="h-3 w-3" />
      )}
      <span className="hidden xl:inline">{m.label}</span>
    </span>
  );
}
