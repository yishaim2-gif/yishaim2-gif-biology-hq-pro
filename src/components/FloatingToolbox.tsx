"use client";

import React, { useEffect, useState } from "react";
import { BookOpenCheck, Calculator, Copy, NotebookPen, Trash2, Wrench, X } from "lucide-react";
import { BAGRUT_COMMAND_VERBS } from "@/lib/command-verbs";
import { useUiFeedback } from "./UiFeedback";

const QUICK_FORMULAS = [
  { title: "נשימה תאית אווירנית", eq: "C₆H₁₂O₆ + 6 O₂ → 6 CO₂ + 6 H₂O + ~30 ATP" },
  { title: "פוטוסינתזה", eq: "6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂" },
  { title: "חוק שרגף (DNA דו-גדילי)", eq: "%A = %T   |   %C = %G   |   A+T+C+G = 100%" },
  { title: "יחס שטח פנים לנפח (קובייה)", eq: "SA / V = 6L² / L³ = 6 / L" },
  { title: "אוסמוזה (מפל מים)", eq: "Low solute → High solute (passive, no ATP)" },
  { title: "שקלול בגרות 043381", eq: "A: 32 | B: 35 | C: 18 | D: 15 (Total: 100)" },
];

/** Ultra-lightweight standalone floating toolbox (no heavy glossary/flashcard/trap data imports). */
export default function FloatingToolbox({ player }: { player: string }) {
  const { toast } = useUiFeedback();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<null | "notes" | "formulas" | "verbs">(null);
  const [notes, setNotes] = useState("");
  const storageKey = `biohq_scratchpad_${player}`;

  useEffect(() => {
    try {
      setNotes(localStorage.getItem(storageKey) || "");
    } catch {
      // ignore
    }
  }, [storageKey]);

  useEffect(() => {
    if (!menuOpen && !activeTool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setActiveTool(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen, activeTool]);

  const handleChange = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(storageKey, val);
    } catch {
      // ignore
    }
  };

  const openTool = (tool: "notes" | "formulas" | "verbs") => {
    setActiveTool((cur) => (cur === tool ? null : tool));
    setMenuOpen(false);
  };

  return (
    <>
      <div className="no-print fixed top-[42%] left-0 z-30 -translate-y-1/2">
        <button
          type="button"
          onClick={() => {
            if (activeTool) setActiveTool(null);
            else setMenuOpen((v) => !v);
          }}
          title="ארגז כלים מהיר (פנקס, נוסחאות, פעלי הוראה)"
          aria-label="פתח ארגז כלים"
          className="flex flex-col items-center gap-1 rounded-r-2xl border border-l-0 border-brand/40 bg-white/95 px-2 py-3 text-[10px] font-extrabold text-brand shadow-md backdrop-blur-xs transition hover:bg-brand-soft hover:pl-3 dark:bg-[#111b2e]/95 cursor-pointer"
        >
          {activeTool || menuOpen ? <X className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
          <span className="hidden sm:inline [writing-mode:vertical-rl]">ארגז כלים</span>
        </button>

        {menuOpen && (
          <div className="absolute top-1/2 left-full ml-2 w-48 -translate-y-1/2 space-y-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
            <button
              type="button"
              onClick={() => openTool("notes")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-xs font-extrabold text-slate-800 hover:bg-brand-soft hover:text-brand dark:text-slate-100 cursor-pointer"
            >
              <NotebookPen className="h-4 w-4 text-brand" />
              <span>פנקס טיוטה</span>
            </button>
            <button
              type="button"
              onClick={() => openTool("formulas")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-xs font-extrabold text-slate-800 hover:bg-brand-soft hover:text-brand dark:text-slate-100 cursor-pointer"
            >
              <Calculator className="h-4 w-4 text-teal-600" />
              <span>דף נוסחאות</span>
            </button>
            <button
              type="button"
              onClick={() => openTool("verbs")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-xs font-extrabold text-slate-800 hover:bg-brand-soft hover:text-brand dark:text-slate-100 cursor-pointer"
            >
              <BookOpenCheck className="h-4 w-4 text-indigo-600" />
              <span>מילון פעלי הוראה</span>
            </button>
          </div>
        )}
      </div>

      {activeTool && (
        <div
          data-overlay-open="true"
          className="no-print fixed top-1/2 left-3 z-50 flex max-h-[82vh] w-84 max-w-[92vw] -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-brand-soft px-4 py-2.5 dark:border-slate-700">
            <span className="flex items-center gap-1.5 text-xs font-black text-brand">
              {activeTool === "notes" && <NotebookPen className="h-4 w-4" />}
              {activeTool === "formulas" && <Calculator className="h-4 w-4" />}
              {activeTool === "verbs" && <BookOpenCheck className="h-4 w-4" />}
              <span>
                {activeTool === "notes"
                  ? `פנקס טיוטה (${player})`
                  : activeTool === "formulas"
                    ? "דף נוסחאות בגרות 043381"
                    : "מילון פעלי הוראה בבגרות"}
              </span>
            </span>
            <button type="button" onClick={() => setActiveTool(null)} aria-label="סגור כלי" className="rounded-lg p-1 hover:bg-white/60 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex gap-1 border-b border-slate-100 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-900/50">
            {(
              [
                { id: "notes", label: "טיוטה" },
                { id: "formulas", label: "נוסחאות" },
                { id: "verbs", label: "פעלי הוראה" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTool(t.id)}
                className={`flex-1 rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                  activeTool === t.id ? "btn-brand" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto p-3">
            {activeTool === "notes" && (
              <>
                <textarea
                  rows={7}
                  value={notes}
                  onChange={(e) => handleChange(e.target.value)}
                  placeholder="רשום נוסחאות, מושגים לשאול את החברים, או נקודות מפתח..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(notes).catch(() => undefined);
                      toast("הטיוטה הועתקה ללוח!", "success");
                    }}
                    className="inline-flex items-center gap-1 font-bold text-brand hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" /> העתק
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!notes.trim()) return;
                      const prev = notes;
                      handleChange("");
                      toast("הפנקס נוקה", "warning", {
                        undoLabel: "בטל",
                        onUndo: () => handleChange(prev),
                      });
                    }}
                    className="inline-flex items-center gap-1 font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> נקה
                  </button>
                </div>
              </>
            )}

            {activeTool === "formulas" && (
              <div className="space-y-2">
                {QUICK_FORMULAS.map((f) => (
                  <div key={f.title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="text-[11px] font-black text-slate-800 dark:text-slate-100">{f.title}</div>
                    <div dir="ltr" className="mt-1 rounded-lg bg-white px-2 py-1 font-mono text-[11px] font-bold text-teal-800 dark:bg-slate-950 dark:text-teal-300">
                      {f.eq}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTool === "verbs" && (
              <div className="space-y-2">
                {BAGRUT_COMMAND_VERBS.map((v) => (
                  <div key={v.verb} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="font-black text-indigo-700 dark:text-indigo-300">{v.verb}</div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-200">{v.meaning}</p>
                    <p className="mt-0.5 text-emerald-700 dark:text-emerald-300"><strong>חובה:</strong> {v.mustInclude}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
