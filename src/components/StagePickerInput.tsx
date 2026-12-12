"use client";

import React, { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, MapPin, Sparkles } from "lucide-react";
import { CurriculumUnit, resolveStageMatch } from "@/lib/curriculum";
import type { PlayerStageEntry } from "@/types/app";

export type StageUnitRef = Pick<CurriculumUnit, "id" | "courseId" | "title" | "shortTitle" | "subchapters">;

interface StagePickerInputProps {
  value: string;
  onChange: (next: string) => void;
  units: StageUnitRef[];
  syncSubchapters: boolean;
  onSyncSubchaptersChange: (next: boolean) => void;
  savedStage?: PlayerStageEntry | null;
  compact?: boolean;
  inputId?: string;
  showSyncOption?: boolean;
}

const QUICK_EXAMPLES = ["1.1", "2.4", "3.4", "4.1", "5.1", "101.1"];

export default function StagePickerInput({
  value,
  onChange,
  units,
  syncSubchapters,
  onSyncSubchaptersChange,
  savedStage,
  compact = false,
  inputId = "student-stage-input",
  showSyncOption = true,
}: StagePickerInputProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const matched = useMemo(() => resolveStageMatch(value, units), [value, units]);

  const flatSubchapters = useMemo(() => {
    const out: Array<{ id: string; title: string; unitId: number; unitTitle: string }> = [];
    for (const u of units) {
      for (const sc of u.subchapters || []) {
        out.push({ id: sc.id, title: sc.title, unitId: u.id, unitTitle: u.shortTitle });
      }
    }
    return out;
  }, [units]);

  const suggestions = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return flatSubchapters.slice(0, 8);
    return flatSubchapters
      .filter(
        (s) =>
          s.id.toLowerCase().includes(q) ||
          s.title.toLowerCase().includes(q) ||
          s.unitTitle.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [flatSubchapters, value]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <MapPin className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand" />
        <input
          id={inputId}
          type="text"
          value={value}
          maxLength={120}
          onFocus={() => setDropdownOpen(true)}
          onBlur={() => setTimeout(() => setDropdownOpen(false), 160)}
          onChange={(e) => {
            onChange(e.target.value);
            setDropdownOpen(true);
          }}
          placeholder="לדוג׳ 3.4, 5.1, 102.1 או כל שלב חופשי אחר..."
          className={`w-full rounded-2xl border border-slate-300 bg-slate-50 pr-9 pl-10 font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white ${
            compact ? "py-2 text-xs" : "py-2.5 text-sm"
          }`}
        />
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault();
            setDropdownOpen((v) => !v);
          }}
          title="בחר מתוך רשימת תתי-הפרקים"
          aria-label="פתח רשימת תתי-פרקים"
          className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${dropdownOpen ? "rotate-180" : ""}`} />
        </button>

        {dropdownOpen && suggestions.length > 0 && (
          <div className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-52 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0f172a]">
            <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400">
              בחר מהרשימה או הקלד כל שלב חופשי:
            </div>
            {suggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(item.id);
                  setDropdownOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-right text-xs transition hover:bg-brand-soft cursor-pointer"
              >
                <span className="truncate font-bold text-slate-800 dark:text-slate-100">
                  <span className="ml-1.5 inline-block rounded-md bg-brand-soft px-1.5 py-0.5 font-mono text-[11px] font-black text-brand">
                    {item.id}
                  </span>
                  {item.title}
                </span>
                <span className="shrink-0 text-[10px] text-slate-400">{item.unitTitle}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick example chips */}
      {!compact && !value.trim() && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-400">דוגמאות מהירות:</span>
          {QUICK_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onChange(ex)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-600 transition hover:border-brand hover:bg-brand-soft hover:text-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {/* Live preview badge */}
      {value.trim() ? (
        matched ? (
          <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-[11px] text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200">
            <div className="flex items-start gap-1.5 font-bold">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                זוהה תת-פרק <strong className="font-mono">{matched.subchapter.id}</strong> — {matched.subchapter.title} ({matched.unit.shortTitle})
              </span>
            </div>
            {showSyncOption && (
              <label className="flex items-center gap-2 pt-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncSubchapters}
                  onChange={(e) => onSyncSubchaptersChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-teal-600"
                />
                <span>סמן אוטומטית את תתי-הפרקים שלפני {matched.subchapter.id} בקורס כהושלמו</span>
              </label>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 rounded-xl border border-teal-200 bg-brand-soft px-3 py-2 text-[11px] font-bold text-brand">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>יישמר לתמיד כשלב האישי שלך: &quot;{value.trim()}&quot;</span>
          </div>
        )
      ) : savedStage ? (
        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          השלב השמור שלך כרגע: <strong className="text-brand">{savedStage.stageText}</strong>
        </div>
      ) : null}
    </div>
  );
}
