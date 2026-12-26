"use client";

import React, { useEffect, useState } from "react";
import { Clock, Pause, Play, X } from "lucide-react";
import {
  clearSession,
  formatRemainingClock,
  listSavedSessions,
  saveSession,
  SESSION_CHANGED_EVENT,
  type SavedSessionKind,
  type SavedSessionMeta,
} from "@/lib/session-store";
import { useUiFeedback } from "./UiFeedback";

interface ResumeSessionBannerProps {
  player: string;
  onlyKinds?: SavedSessionKind[];
  onResume: (kind: SavedSessionKind) => void;
  compact?: boolean;
}

const KIND_LABELS: Record<SavedSessionKind, string> = {
  simulator: "סימולטור בגרות",
  practice: "תרגול / ספרינט",
  xray: "X-Ray פתוחות",
  flashcards: "כרטיסיות FSRS",
};

export default function ResumeSessionBanner({
  player,
  onlyKinds,
  onResume,
  compact = false,
}: ResumeSessionBannerProps) {
  const { toast } = useUiFeedback();
  const [sessions, setSessions] = useState<SavedSessionMeta[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const refresh = () => {
      const all = listSavedSessions(player);
      setSessions(onlyKinds ? all.filter((s) => onlyKinds.includes(s.kind)) : all);
    };
    refresh();
    window.addEventListener(SESSION_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(SESSION_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [player, onlyKinds]);

  if (sessions.length === 0) return null;

  const visibleSessions = showAll ? sessions : sessions.slice(0, 2);
  const hiddenCount = Math.max(0, sessions.length - 2);

  return (
    <section
      className={`rounded-2xl border border-amber-300/80 bg-gradient-to-l from-amber-50/90 via-white to-teal-50/70 shadow-xs dark:border-amber-700/60 dark:from-amber-950/35 dark:via-[#111b2e] dark:to-teal-950/25 ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200">
          <Pause className="h-3.5 w-3.5" />
          <span>המשך תרגול שמור ({sessions.length})</span>
        </div>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-[11px] font-extrabold text-amber-800 hover:underline dark:text-amber-300 cursor-pointer"
          >
            {showAll ? "הצג פחות" : `עוד שמורים (${hiddenCount})`}
          </button>
        )}
      </div>

      <div className={`grid gap-2 ${visibleSessions.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
        {visibleSessions.map((s) => {
          const clock = formatRemainingClock(s.secondsLeft);
          return (
            <div
              key={`${s.player}-${s.kind}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2.5 dark:border-amber-800/50 dark:bg-[#0f172a]/90"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-200">
                    {KIND_LABELS[s.kind]}
                  </span>
                  {s.paused && (
                    <span className="rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      מושהה
                    </span>
                  )}
                  {clock && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-600 tabular-nums dark:text-slate-300">
                      <Clock className="h-3 w-3" />
                      {clock}
                    </span>
                  )}
                </div>
                <div className="mt-1 truncate text-xs font-extrabold text-slate-900 dark:text-white">{s.label}</div>
                {s.subtitle && (
                  <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{s.subtitle}</div>
                )}
                {typeof s.progressPct === "number" && (
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{ width: `${Math.max(4, Math.min(100, s.progressPct))}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onResume(s.kind)}
                  className="btn-brand inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>המשך</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const snapshot = { ...s };
                    clearSession(player, s.kind);
                    toast(`התרגול "${s.label}" נמחק`, "warning", {
                      undoLabel: "בטל",
                      onUndo: () => saveSession(snapshot),
                    });
                  }}
                  title="מחק סשן שמור"
                  aria-label="מחק סשן שמור"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
