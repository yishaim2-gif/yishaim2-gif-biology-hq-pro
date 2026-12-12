"use client";

import React, { useMemo, useState } from "react";
import { Calculator, CheckCircle2, Sparkles } from "lucide-react";
import { BAGRUT_5_UNIT_COMPONENTS, simulateBagrutScore } from "@/lib/bagrut-knowledge";

export default function BagrutScoreSimulator() {
  const [part1Correct, setPart1Correct] = useState(16);
  const [part2Points, setPart2Points] = useState(30);
  const [part3Points, setPart3Points] = useState(15);
  const [part4Points, setPart4Points] = useState(13);
  const [labScore, setLabScore] = useState(90);
  const [bioHekerScore, setBioHekerScore] = useState(95);

  const result = useMemo(
    () =>
      simulateBagrutScore({
        part1Correct,
        part2Points,
        part3Points,
        part4Points,
        labScore,
        bioHekerScore,
      }),
    [part1Correct, part2Points, part3Points, part4Points, labScore, bioHekerScore]
  );

  return (
    <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
            <Calculator className="h-5 w-5 text-brand" />
            <span>סימולטור ציון בגרות 5 יח״ל (כלל 15/20 = 32 נק׳!)</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            55% עיוני (043381) • 15% מעבדה (043386) • 30% ביוחקר
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-2xl border border-teal-200 bg-brand-soft px-4 py-2 text-center dark:border-teal-800/70">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-300">ציון 043381</div>
            <div className="text-xl font-black text-brand tabular-nums">{result.writtenExamScore}</div>
          </div>
          <div className="rounded-2xl bg-emerald-600 px-4 py-2 text-center text-white shadow-sm">
            <div className="text-[10px] font-bold text-emerald-100">סופי 5 יח״ל</div>
            <div className="text-xl font-black tabular-nums">{result.finalFiveUnitGrade}</div>
          </div>
        </div>
      </div>

      {/* Sliders Grid */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5 dark:border-teal-900/60 dark:bg-teal-950/20">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span>פרק א׳ (20 שאלות אמריקאיות): {part1Correct}/20</span>
            <span className="text-brand tabular-nums">{result.part1Points} / 32 נק׳</span>
          </div>
          <input
            type="range"
            min={0}
            max={20}
            value={part1Correct}
            onChange={(e) => setPart1Correct(Number(e.target.value))}
            className="mt-2 w-full accent-teal-600 cursor-pointer"
          />
          <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-teal-800 dark:text-teal-300">
            <Sparkles className="h-3.5 w-3.5" />
            {part1Correct >= 15
              ? "מעולה! מ-15 תשובות נכונות ומעלה מקבלים את מלוא 32 הנקודות!"
              : `עוד ${15 - part1Correct} תשובות נכונות ותגיעו ל-32/32 מלאות בפרק א׳!`}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
            <div className="text-[11px] font-bold">פרק ב׳ (פתוחות)</div>
            <div className="text-xs font-black text-brand tabular-nums">{part2Points} / 35</div>
            <input
              type="range"
              min={0}
              max={35}
              value={part2Points}
              onChange={(e) => setPart2Points(Number(e.target.value))}
              className="mt-1.5 w-full accent-teal-600 cursor-pointer"
            />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
            <div className="text-[11px] font-bold">פרק ג׳ (אנסין)</div>
            <div className="text-xs font-black text-brand tabular-nums">{part3Points} / 18</div>
            <input
              type="range"
              min={0}
              max={18}
              value={part3Points}
              onChange={(e) => setPart3Points(Number(e.target.value))}
              className="mt-1.5 w-full accent-teal-600 cursor-pointer"
            />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
            <div className="text-[11px] font-bold">פרק ד׳ (העמקה)</div>
            <div className="text-xs font-black text-brand tabular-nums">{part4Points} / 15</div>
            <input
              type="range"
              min={0}
              max={15}
              value={part4Points}
              onChange={(e) => setPart4Points(Number(e.target.value))}
              className="mt-1.5 w-full accent-teal-600 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Lab + BioHeker Sliders */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
          <div className="flex justify-between text-xs font-bold">
            <span>בחינת מעבדה (043386 • 15%)</span>
            <span className="text-brand tabular-nums">{labScore}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={labScore}
            onChange={(e) => setLabScore(Number(e.target.value))}
            className="mt-1.5 w-full accent-teal-600 cursor-pointer"
          />
        </div>
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
          <div className="flex justify-between text-xs font-bold">
            <span>ביוחקר (ציון פנימי • 30%)</span>
            <span className="text-brand tabular-nums">{bioHekerScore}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={bioHekerScore}
            onChange={(e) => setBioHekerScore(Number(e.target.value))}
            className="mt-1.5 w-full accent-teal-600 cursor-pointer"
          />
        </div>
      </div>

      {/* Breakdown mini cards */}
      <div className="grid gap-2 md:grid-cols-3">
        {BAGRUT_5_UNIT_COMPONENTS.map((comp) => (
          <div
            key={comp.id}
            className="rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3 text-[11px] dark:border-slate-800 dark:bg-slate-900/40"
          >
            <div className="flex items-center justify-between font-extrabold text-slate-900 dark:text-white">
              <span>{comp.title}</span>
              <span className="text-brand">{comp.weightPct}%</span>
            </div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">{comp.keyRule}</p>
          </div>
        ))}
      </div>

      {result.bonusEligible && (
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>ציון מעל 60 ב-5 יח״ל ביולוגיה מזכה בבונוס אוניברסיטאי מלא (20–25 נקודות)!</span>
        </div>
      )}
    </div>
  );
}
