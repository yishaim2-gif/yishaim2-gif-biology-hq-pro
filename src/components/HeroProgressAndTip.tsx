"use client";

import React, { useMemo } from "react";
import { Lightbulb, Play } from "lucide-react";
import { getDailyBagrutTip } from "@/lib/daily-tip";

interface Props {
  percent: number;
  stageLabel?: string;
  doneCount: number;
  totalCount: number;
  streakDays: number;
  continueLabel: string;
  onContinue: () => void;
}

/** Opening card extras: high-contrast in BOTH light and dark modes (sits on card surface below collapsible header). */
export default function HeroProgressAndTip({
  percent,
  doneCount,
  totalCount,
  streakDays,
  continueLabel,
  onContinue,
}: Props) {
  const tip = useMemo(() => getDailyBagrutTip(new Date()), []);
  const R = 34;
  const C = 2 * Math.PI * R;
  const pct = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div className="grid gap-3 md:grid-cols-[auto_1fr] lg:grid-cols-[auto_1.1fr_1fr]">
      <div className="flex items-center gap-3 rounded-2xl border border-teal-200/80 bg-white p-3.5 shadow-2xs dark:border-white/15 dark:bg-[#111b2e]">
        <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={`התקדמות בקורס התא: ${pct}%`}>
          <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="42" cy="42" r={R} fill="none" stroke="currentColor" className="text-slate-200 dark:text-white/15" strokeWidth="7" />
            <circle
              cx="42"
              cy="42"
              r={R}
              fill="none"
              stroke="var(--brand-600)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct / 100)}
              className="progress-ring-arc"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-black leading-none text-slate-900 tabular-nums dark:text-white">{pct}%</span>
            <span className="mt-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-300">מהקורס</span>
          </div>
        </div>
        <div className="space-y-1 text-xs">
          <div className="font-black text-slate-900 dark:text-white">קורס התא</div>
          <div className="font-medium text-slate-700 tabular-nums dark:text-slate-300">
            {doneCount}/{totalCount} תתי-פרקים הושלמו
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900 tabular-nums dark:bg-amber-500/20 dark:text-amber-200">
            🔥 רצף {streakDays} {streakDays === 1 ? "יום" : "ימי לימוד"}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="btn-gold flex min-h-16 items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-base font-black shadow-xs cursor-pointer"
      >
        <Play className="h-5 w-5 fill-current" />
        <span className="flex flex-col items-start leading-tight">
          <span>המשך מאיפה שעצרת</span>
          <span className="text-[11px] font-bold opacity-85">{continueLabel}</span>
        </span>
      </button>

      {tip && (
        <aside className="rounded-2xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs leading-relaxed shadow-2xs md:col-span-2 lg:col-span-1 dark:border-amber-700/60 dark:bg-amber-950/30">
          <div className="mb-1 flex items-center gap-1.5 font-black text-amber-900 dark:text-amber-300">
            <Lightbulb className="h-4 w-4 shrink-0" />
            <span>טיפ בגרות יומי • יחידה {tip.unitId}: {tip.unitTitle}</span>
          </div>
          <p className="font-medium text-slate-800 dark:text-amber-50">{tip.text}</p>
        </aside>
      )}
    </div>
  );
}
