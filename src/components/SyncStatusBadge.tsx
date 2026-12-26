"use client";

import React, { useEffect, useState } from "react";
import { Cloud, CloudOff, Loader2 } from "lucide-react";

export type SyncState = "synced" | "saving" | "offline" | "local";

interface SyncStatusBadgeProps {
  isOffline: boolean;
  storageMode: "supabase" | "local";
  onReconnectSync?: () => void;
}

/** Subtle Supabase cloud sync indicator in the header. Auto-flushes IndexedDB queue on reconnect. */
export default function SyncStatusBadge({ isOffline, storageMode, onReconnectSync }: SyncStatusBadgeProps) {
  const [saving, setSaving] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    void import("@/lib/offline-db")
      .then((m) => m.getPendingQueueCount())
      .then((c) => setPendingCount(c))
      .catch(() => undefined);

    const onOfflineEvt = (e: Event) => {
      const detail = (e as CustomEvent<{ pending?: number }>).detail;
      if (typeof detail?.pending === "number") setPendingCount(detail.pending);
    };

    const onOnline = () => {
      setSaving(true);
      void import("@/lib/offline-db")
        .then((m) => m.flushOfflineQueue())
        .then(() => onReconnectSync?.())
        .finally(() => {
          void import("@/lib/offline-db")
            .then((m) => m.getPendingQueueCount())
            .then((c) => setPendingCount(c))
            .catch(() => undefined);
          window.setTimeout(() => setSaving(false), 600);
        });
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("biohq-offline-status", onOfflineEvt);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("biohq-offline-status", onOfflineEvt);
    };
  }, [onReconnectSync]);

  // Observe global save/sync hints emitted by fetch calls
  useEffect(() => {
    const onSyncEvt = (e: Event) => {
      const detail = (e as CustomEvent<{ state?: "saving" | "synced" }>).detail;
      if (detail?.state === "saving") setSaving(true);
      else if (detail?.state === "synced") setSaving(false);
    };
    window.addEventListener("biohq-sync", onSyncEvt);
    return () => window.removeEventListener("biohq-sync", onSyncEvt);
  }, []);

  const state: SyncState = isOffline || pendingCount > 0
    ? "offline"
    : saving
      ? "saving"
      : storageMode === "supabase"
        ? "synced"
        : "local";

  const meta: Record<SyncState, { label: string; cls: string; title: string }> = {
    synced: {
      label: "מסונכרן לענן",
      cls: "border-emerald-400/70 bg-emerald-50 text-emerald-900 dark:border-emerald-500/60 dark:bg-emerald-950/60 dark:text-emerald-200",
      title: "הנתונים שלך מסונכרנים בענן",
    },
    saving: {
      label: "שומר...",
      cls: "border-amber-400/80 bg-amber-50 text-amber-950 dark:border-amber-500/60 dark:bg-amber-950/60 dark:text-amber-200",
      title: "מסנכרן שינויים עם השרת...",
    },
    offline: {
      label:
        pendingCount > 0
          ? `עובד אופליין — ממתינים לסנכרון (${pendingCount})`
          : "עובד אופליין — ממתינים לסנכרון",
      cls: "border-rose-400/80 bg-rose-50 text-rose-900 dark:border-rose-500/60 dark:bg-rose-950/60 dark:text-rose-200",
      title: "אין חיבור לאינטרנט — כל הלמידה והתשובות נשמרות ב-IndexedDB ויסתנכרנו אוטומטית בחזרת החיבור",
    },
    local: {
      label: "שמירה מקומית",
      cls: "border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100",
      title: "פועל במצב מקומי במכשיר זה",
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
      <span className={state === "offline" ? "inline" : "hidden xl:inline"}>{m.label}</span>
    </span>
  );
}
