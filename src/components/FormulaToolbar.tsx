"use client";

import React from "react";

const SYMBOLS = ["C₆H₁₂O₆", "CO₂", "O₂", "H₂O", "ATP", "NAD⁺", "°C", "←"] as const;

interface FormulaToolbarProps {
  onInsert: (symbol: string) => void;
  className?: string;
}

/** Compact one-tap biology formula & symbol insertion bar for open-answer editors. */
export default function FormulaToolbar({ onInsert, className = "" }: FormulaToolbarProps) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label="צרף נוסחה ביולוגית">
      <span className="ml-1 text-[10px] font-extrabold text-slate-500 dark:text-slate-400">צרף נוסחה:</span>
      {SYMBOLS.map((sym) => (
        <button
          key={sym}
          type="button"
          dir="ltr"
          onClick={() => onInsert(sym)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500 dark:hover:bg-teal-950/50 cursor-pointer"
        >
          {sym}
        </button>
      ))}
    </div>
  );
}
