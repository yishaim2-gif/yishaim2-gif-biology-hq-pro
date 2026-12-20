"use client";

import React from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";

interface WhatsNewModal346Props {
  open: boolean;
  onClose: () => void;
}

const HIGHLIGHTS_346 = [
  {
    title: "מחולל מסלול עבודה אישי חכם עד ר״ח אדר א תשפ״ז",
    desc: "כמות השאלות המדויקת מקמפוס IL ליחידות 3–12, התחלה אוטומטית מהשלב שלך, חלוקה פרופורציונלית (יום ג׳ 50% / ד׳ 25% / ה׳ 25%) עם פיצול לחלק א׳ ו-ב׳, תאריך עברי ולועזי, צ׳קבוקס בוצע ב-Supabase, מד קצב, חשב מחדש מהיום, הדפסה ל-PDF ב-RTL וכרטיס המטלה שלי להיום בדף הבית.",
  },
  {
    title: "זיכרון שיחות AI מלא בענן (biohq_state)",
    desc: "סרגל שיחות קודמות לכל תלמיד במורה ה-AI עם כותרת אוטומטית ותגית תת-פרק, חיפוש, המשך שיחה מכל מכשיר, ומחיקה מסונכרנת בענן.",
  },
  {
    title: "עדכון מבנה בגרות 043381 וייבוא שאלוני 2025–2026",
    desc: "שקלול רשמי עדכני בסימולטור: חלק א׳ 20 ברירה (32 נק׳), חלק ב׳ 5 מ-7 פתוחות (35 נק׳), חלק ג׳ אנסין 3 חובה (18 נק׳), חלק ד׳ העמקה (15 נק׳) — לצד כפתור ייבוא שאלון בגרות חדש (הדבקת טקסט או קובץ טקסט/PDF) הזמין מיד לכל הקבוצה.",
  },
];

/** One-time "What's New in v3.4.6" modal (controlled by localStorage key biohq_seen_3_4_6). */
export default function WhatsNewModal346({ open, onClose }: WhatsNewModal346Props) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מה חדש בגרסה 3.4.6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-black text-brand">
              <Sparkles className="h-3.5 w-3.5" />
              <span>גרסה 3.4.6</span>
            </span>
            <h2 className="mt-1.5 text-xl font-black text-slate-900 dark:text-white">
              מה חדש במפקדת הביולוגיה PRO?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלונית מה חדש"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="mt-4 space-y-2.5">
          {HIGHLIGHTS_346.map((item) => (
            <li
              key={item.title}
              className="flex items-start gap-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="font-black text-slate-900 dark:text-white">{item.title}</div>
                <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-slate-300">{item.desc}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-gold rounded-2xl px-6 py-2.5 text-sm font-black cursor-pointer"
          >
            מעולה, יוצאים לדרך!
          </button>
        </div>
      </div>
    </div>
  );
}
