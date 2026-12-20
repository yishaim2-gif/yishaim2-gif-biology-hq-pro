"use client";

import React, { useMemo } from "react";
import { Lightbulb, Play } from "lucide-react";
import { getDailyBagrutTip } from "@/lib/daily-tip";

interface Props {
  percent: number;
  stageLabel: string;
  doneCount: number;
  totalCount: number;
  streakDays: number;
  continueLabel: string;
  onContinue: () => void;
}

/** Opening card extras: progress ring (by playerStage, of 80 cell subchapters), continue CTA, streak badge, daily Bagrut tip. */
export default function HeroProgressAndTip({
  percent,
  stageLabel,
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
    <div className="mt-4 grid gap-3 md:grid-cols-[auto_1fr] lg:grid-cols-[auto_1.1fr_1fr]">
      <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-xs">
        <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={`התקדמות בקורס התא: ${pct}%`}>
          <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle cx="42" cy="42" r={R} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="7" />
            <circle
              cx="42"
              cy="42"
              r={R}
              fill="none"
              stroke="var(--gold-400)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct / 100)}
              className="progress-ring-arc"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-black tabular-nums leading-none">{pct}%</span>
            <span className="mt-0.5 text-[9px] font-bold text-white/75">מהקורס</span>
          </div>
        </div>
        <div className="space-y-1 text-xs">
          <div className="font-extrabold text-white">קורס התא</div>
          <div className="text-white/80">
            {stageLabel ? `בשלב ${stageLabel}` : "בחר/י שלב"} • {doneCount}/{totalCount} תתי-פרקים
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--gold-400)]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-100 tabular-nums">
            🔥 רצף {streakDays} {streakDays === 1 ? "יום" : "ימי לימוד"}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="btn-gold flex min-h-16 items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-base font-black cursor-pointer"
      >
        <Play className="h-5 w-5 fill-current" />
        <span className="flex flex-col items-start leading-tight">
          <span>המשך מאיפה שעצרת</span>
          <span className="text-[11px] font-bold opacity-80">{continueLabel}</span>
        </span>
      </button>

      {tip && (
        <aside className="rounded-2xl border border-[color:var(--gold-400)]/40 bg-black/15 p-3 text-xs leading-relaxed backdrop-blur-xs md:col-span-2 lg:col-span-1">
          <div className="mb-1 flex items-center gap-1.5 font-extrabold text-amber-200">
            <Lightbulb className="h-4 w-4" />
            <span>טיפ בגרות יומי • יחידה {tip.unitId}: {tip.unitTitle}</span>
          </div>
          <p className="text-white/95">{tip.text}</p>
        </aside>
      )}
    </div>
  );
}
