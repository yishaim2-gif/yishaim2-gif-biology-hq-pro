"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Calculator, Table2, X } from "lucide-react";
import { EIGHT_BAGRUT_TABLES } from "@/lib/comparison-tables-data";
import { ALL_BAGRUT_TRAPS } from "@/lib/bagrut-traps";

const CALM_FORMULAS = [
  { title: "נשימה תאית אווירנית", eq: "C₆H₁₂O₆ + 6 O₂ → 6 CO₂ + 6 H₂O + ~30 ATP" },
  { title: "פוטוסינתזה", eq: "6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂" },
  { title: "חוק שרגף (DNA)", eq: "%A = %T  |  %C = %G  |  A+T+C+G = 100%" },
  { title: "שטח פנים לנפח (קובייה)", eq: "SA / V = 6 / L" },
  { title: "שקלול בגרות 043381", eq: "A: 32 | B: 35 | C: 18 | D: 15 (Total: 100)" },
];

interface CalmCramModalProps {
  open: boolean;
  player: string;
  onClose: () => void;
}

/** "24 שעות לפני בגרות" Calm Cram Mode: formulas, 8 comparison tables, and personal traps only. */
export default function CalmCramModal({ open, player, onClose }: CalmCramModalProps) {
  const [tab, setTab] = useState<"formulas" | "tables" | "traps">("formulas");
  const [personalTraps, setPersonalTraps] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(`biohq_personal_traps_${player}`);
      const arr = raw ? JSON.parse(raw) : [];
      setPersonalTraps(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
    } catch {
      setPersonalTraps([]);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, player, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מצב 24 שעות לפני בגרות"
      className="fixed inset-0 z-50 flex flex-col bg-[#f4f7f6] text-slate-900 dark:bg-[#0b1322] dark:text-slate-100"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-5 py-3.5 backdrop-blur dark:border-slate-800 dark:bg-[#111b2e]/90">
        <div>
          <h1 className="text-base font-black text-teal-800 dark:text-teal-300">
            מצב רגוע — 24 שעות לפני בגרות
          </h1>
          <p className="text-[11px] text-slate-500">ללא טיימרים וללא לחץ: נוסחאות, 8 טבלאות השוואה ומוקשים אישיים בלבד. זכור: לחץ מוגזם גורם לדנטורציה למצב הרוח — אתה יודע את החומר!</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setTab("formulas")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                tab === "formulas" ? "bg-teal-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Calculator className="h-3.5 w-3.5" /> נוסחאות
            </button>
            <button
              type="button"
              onClick={() => setTab("tables")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                tab === "tables" ? "bg-teal-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> 8 טבלאות
            </button>
            <button
              type="button"
              onClick={() => setTab("traps")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                tab === "traps" ? "bg-amber-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" /> מוקשים ({personalTraps.length || ALL_BAGRUT_TRAPS.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" /> יציאה
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 overflow-y-auto p-5">
        {tab === "formulas" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {CALM_FORMULAS.map((f) => (
              <div key={f.title} className="rounded-2xl border border-teal-200/80 bg-white p-4 shadow-2xs dark:border-teal-900/50 dark:bg-[#111b2e]">
                <div className="text-xs font-extrabold text-teal-700 dark:text-teal-300">{f.title}</div>
                <div dir="ltr" className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-center text-sm font-black tabular-nums dark:bg-slate-900">
                  {f.eq}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "tables" && (
          <div className="space-y-4">
            {EIGHT_BAGRUT_TABLES.map((t) => (
              <div key={t.id} className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-[#111b2e]">
                <h2 className="mb-2 text-sm font-black text-teal-800 dark:text-teal-300">{t.title}</h2>
                <table className="w-full min-w-[460px] border-collapse text-right text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800">
                      <th className="border border-slate-200 px-3 py-2 font-black dark:border-slate-700">קריטריון</th>
                      <th className="border border-slate-200 px-3 py-2 font-black dark:border-slate-700">{t.colA}</th>
                      <th className="border border-slate-200 px-3 py-2 font-black dark:border-slate-700">{t.colB}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.rows.map(([c, a, b]) => (
                      <tr key={c}>
                        <td className="border border-slate-200 px-3 py-1.5 font-bold dark:border-slate-700">{c}</td>
                        <td className="border border-slate-200 px-3 py-1.5 dark:border-slate-700">{a}</td>
                        <td className="border border-slate-200 px-3 py-1.5 dark:border-slate-700">{b}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        {tab === "traps" && (
          <div className="space-y-3">
            {personalTraps.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
                <h2 className="text-xs font-black text-amber-900 dark:text-amber-200">המוקשים האישיים ששמרת ({personalTraps.length})</h2>
                <ul className="list-disc space-y-1.5 pr-5 text-xs leading-relaxed">
                  {personalTraps.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ALL_BAGRUT_TRAPS.slice(0, 18).map((tr) => (
                <div key={tr.id} className="rounded-2xl border border-amber-200/80 bg-white p-3.5 text-xs dark:border-amber-900/40 dark:bg-[#111b2e]">
                  <div className="font-black text-amber-800 dark:text-amber-300">יחידה {tr.unitId}</div>
                  <p className="mt-1 font-bold text-slate-800 dark:text-slate-100">{tr.accurateRubric}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
