"use client";

import React, { useState } from "react";
import { ArrowLeft, ArrowRight, BookOpenCheck, BrainCircuit, CheckCircle2, Sparkles, X } from "lucide-react";

const SLIDES = [
  {
    title: "1. המסלול ולוח הזמנים הדינמי שלכם",
    body: "בלשונית הראשית רואים תמיד מה תת-הפרק הבא שלך בקמפוס IL, באיזה קצב הקבוצה מתקדמת השבוע, ואפשר לבחור שגרת הפסקות קצרות (15–20 דק׳) או סשנים מרוכזים.",
    icon: BookOpenCheck,
    tip: "טיפ: לחץ על '?' למעלה בכל רגע כדי לפתוח שוב את הסיור המהיר.",
  },
  {
    title: "2. תרגול ממוקד + שולחן עבודה לבגרויות",
    body: "בתרגול תמצא מדגיש אוטומטי למילות מוקש ('רק', 'אינו', 'תמיד'), מאבחן טעויות חכם ('פספסתי מילת מוקש'), ובבגרויות — מסך מפוצל עם השאלון מצד אחד ו-AI המזהה לבד כל שאלה ('שאלה 11').",
    icon: BrainCircuit,
    tip: "בשאלות פתוחות, 'בודק הרנטגן' מפרק את תשובתך ל: גורם ➔ מנגנון ➔ תוצאה.",
  },
  {
    title: "3. מורה AI חינמי + מעבדות וצ׳אט המגמה",
    body: "אפשר להדביק צילומי מסך ישירות עם Ctrl+V במורה ה-AI ובצ׳אט המגמה, להריץ סימולטור מעבדות (אוסמוזה, אנזימים ופוטוסינתזה), ולפתוח סשן למידה שקט של 20 דקות עם החברים.",
    icon: Sparkles,
    tip: "ברירת המחדל היא מנוע AI חינמי ללא צורך בהזנת מפתחות API.",
  },
];

interface WelcomeTourModalProps {
  open: boolean;
  onClose: () => void;
}

export default function WelcomeTourModal({ open, onClose }: WelcomeTourModalProps) {
  const [step, setStep] = useState(0);
  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-brand-soft px-3 py-1 text-[11px] font-extrabold text-brand tabular-nums">
            סיור היכרות מהיר • {step + 1} / {SLIDES.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="דלג על הסיור"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <Icon className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{slide.title}</h3>
          <p className="mt-2 max-w-md text-sm leading-7 text-slate-600 dark:text-slate-300">{slide.body}</p>
          <div className="mt-4 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-[#172338] dark:text-slate-300">
            {slide.tip}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>הקודם</span>
          </button>

          <div className="flex gap-1.5">
            {SLIDES.map((_, i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all ${
                  i === step ? "w-6 progress-brand" : "w-2 bg-slate-300 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>

          {step < SLIDES.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="btn-brand inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              <span>הבא</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>בואו נתחיל!</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
