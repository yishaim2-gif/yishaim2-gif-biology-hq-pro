"use client";

import React from "react";
import { Loader2, LogIn, ShieldCheck, Sparkles, X } from "lucide-react";

interface PuterExplanationModalProps {
  open: boolean;
  connecting: boolean;
  errorMsg?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Short Hebrew explanation shown before opening the Puter free-AI sign-in popup. */
export default function PuterExplanationModal({
  open,
  connecting,
  errorMsg,
  onConfirm,
  onCancel,
}: PuterExplanationModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="חיבור למורה ה-AI החינמי"
      onClick={(e) => {
        if (!connecting && e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                חיבור מהיר וחינמי למורה ה-AI
              </h2>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                ללא צורך במפתח API או כרטיס אשראי
              </p>
            </div>
          </div>
          {!connecting && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="סגור"
              className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200">
          <p>
            כיוון שלא הוגדר כרגע מפתח Gemini בשרת, המערכת מתחברת לשירות החינמי של <strong>Puter.js</strong> ישירות מהדפדפן שלך.
          </p>
          <p className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              בלחיצה על &ldquo;המשך להתחברות&rdquo; ייפתח חלון קצר של Puter לאישור חד-פעמי. אם תסגור את החלון או תבטל — תוכל לחזור למסך מיד בלי להיתקע.
            </span>
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-amber-300 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-200">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
          >
            ביטול
          </button>
          <button
            type="button"
            disabled={connecting}
            onClick={onConfirm}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black disabled:opacity-60 cursor-pointer"
          >
            {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            <span>{connecting ? "ממתין לאישור בחלון..." : "המשך להתחברות Puter"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
