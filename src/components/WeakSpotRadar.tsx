"use client";

import React, { useMemo, useState } from "react";
import { Flame, Radar, Target } from "lucide-react";
import type { CourseId, UnitStatus } from "@/types/app";

interface WeakSpotRadarProps {
  units: UnitStatus[];
  onStartTargetedDrill: (weakUnitIds: number[]) => void;
  onSelectUnit?: (unitId: number) => void;
}

const COURSE_FILTERS: Array<{ id: "all" | CourseId; label: string }> = [
  { id: "cell", label: "התא (12)" },
  { id: "human", label: "גוף האדם" },
  { id: "ecology", label: "אקולוגיה" },
  { id: "deepening", label: "העמקה" },
  { id: "all", label: "כל 29 היחידות" },
];

/** Personal Weak-Spot Radar: supports all 4 courses (29 units) + 10-question focused reinforcement launcher. */
export default function WeakSpotRadar({ units, onStartTargetedDrill, onSelectUnit }: WeakSpotRadarProps) {
  const [courseFilter, setCourseFilter] = useState<"all" | CourseId>("cell");

  const filteredUnits = useMemo(() => {
    const list =
      courseFilter === "all"
        ? units
        : units.filter((u) => u.courseId === courseFilter);
    return [...list].sort((a, b) => a.id - b.id);
  }, [units, courseFilter]);

  const weakestUnitIds = useMemo(() => {
    const base = filteredUnits.length > 0 ? filteredUnits : units;
    const scored = [...base].sort((a, b) => {
      const aWeak = a.answeredCount > 0 ? a.mastery : 55;
      const bWeak = b.answeredCount > 0 ? b.mastery : 55;
      return aWeak - bWeak || b.answeredCount - a.answeredCount;
    });
    return scored.slice(0, 3).map((u) => u.id);
  }, [filteredUnits, units]);

  const tileTone = (u: UnitStatus) => {
    if (u.answeredCount === 0) {
      return "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300";
    }
    if (u.mastery >= 80) {
      return "border-emerald-300 bg-emerald-500/15 text-emerald-900 dark:border-emerald-800 dark:text-emerald-200";
    }
    if (u.mastery >= 55) {
      return "border-amber-300 bg-amber-500/15 text-amber-900 dark:border-amber-800 dark:text-amber-200";
    }
    return "border-rose-300 bg-rose-500/15 text-rose-900 dark:border-rose-800 dark:text-rose-200";
  };

  const weakCount = filteredUnits.filter((u) => u.answeredCount > 0 && u.mastery < 65).length;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
            <Radar className="h-5 w-5 text-brand" />
            <span>מכ״ם נקודות תורפה אישי (כל 4 הקורסים • {units.length} יחידות)</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            מפת חום חיה לפי אחוזי השליטה שלך • יחידות לחיזוק בסינון זה: {weakCount > 0 ? weakCount : "טרם זוהו חולשות בולטות"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onStartTargetedDrill(weakestUnitIds.length > 0 ? weakestUnitIds : [1, 2, 3])}
          className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
        >
          <Target className="h-4 w-4" />
          <span>אימון חיזוק ממוקד (10 שאלות)</span>
        </button>
      </div>

      {/* 4-Course Filter Strip */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {COURSE_FILTERS.map((cf) => (
          <button
            key={cf.id}
            type="button"
            onClick={() => setCourseFilter(cf.id)}
            className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
              courseFilter === cf.id
                ? "btn-brand"
                : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            {cf.label}
          </button>
        ))}
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {filteredUnits.map((u) => {
          const isHotWeak = weakestUnitIds.includes(u.id) && u.answeredCount > 0 && u.mastery < 75;
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => onSelectUnit?.(u.id)}
              className={`rounded-2xl border p-2.5 text-right transition hover:-translate-y-0.5 cursor-pointer ${tileTone(u)}`}
            >
              <div className="flex items-center justify-between text-[11px] font-black">
                <span>יחידה {u.id}</span>
                {isHotWeak && <Flame className="h-3.5 w-3.5 text-rose-600" aria-label="מוקד חיזוק" />}
              </div>
              <div className="mt-0.5 truncate text-[10px] font-semibold opacity-85">{u.shortTitle}</div>
              <div className="mt-1.5 flex items-baseline justify-between text-xs font-black tabular-nums">
                <span>{u.answeredCount > 0 ? `${u.mastery}%` : "חדש"}</span>
                <span className="text-[10px] font-semibold opacity-70">
                  {u.correctCount}/{u.answeredCount}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500">
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> שליטה טובה (80%+)</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> חזרה מומלצת (55%–79%)</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> מוקד חיזוק (מתחת ל-55%)</span>
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /> טרם תורגל</span>
      </div>
    </section>
  );
}
