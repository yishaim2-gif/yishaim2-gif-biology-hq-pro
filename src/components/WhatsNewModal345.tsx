"use client";

import React from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";

interface WhatsNewModal345Props {
  open: boolean;
  onClose: () => void;
}

const HIGHLIGHTS = [
  {
    title: "אווירה ישיבתית-מדעית נקייה + כותרת אלגנטית",
    desc: "תגית בס״ד עדינה ותאריך עברי חי לצד הלועזי (עם מתג בהגדרות), פלטת כחול-עמוק/אזמרגד/זהב, וטבעת התקדמות + טיפ בגרות יומי בכרטיס הפתיחה.",
  },
  {
    title: "חברותא חיה, התקדמות קבוצתית ופרגון",
    desc: "חדרי לימוד מסביב ל-80 תתי-הפרקים עם טיימר פומודורו מסונכרן (25/5 או 45/10), סטטוס משתתפים, יעד שבועי משותף, פרגון 'יישר כוח' ושיתוף שאלות לצ׳אט.",
  },
  {
    title: "סימולטור בגרות 043381 + 59 מוקשי בגרות",
    desc: "3 מצבים (25/90/15 דק׳), טיימר אזהרה, דגל בדיקה, פוסל מסיחים, תחקיר עם מגמת ציונים ב-Supabase, ומרכז 59 מוקשי בגרות + בזק 5.",
  },
  {
    title: "X-Ray Grader משודרג, SM-2 ומכ״ם נקודות תורפה",
    desc: "סרגל גורם←מנגנון←תוצאה חי, מונה מושגים, רמז הדרגתי, מילון פועלי בגרות, מנוע חזרה אקטיבית SM-2 ל-220 כרטיסיות ומפת חום ל-12 היחידות.",
  },
  {
    title: "חיפוש Ctrl+K, מעבדת 6 אנסינים ו-8 טבלאות השוואה",
    desc: "חיפוש גלובלי עם סימניות, גרפי SVG אינטראקטיביים עם שכבת רנטגן גרף, ו-8 טבלאות השוואה עם מצב 'בחן את עצמך'.",
  },
  {
    title: "נגישות, מצב סדר לימוד (F) וקיצורי מקלדת",
    desc: "חיווי סנכרון ענן חי, מצב מיקוד נקי (F), קיצורים 1–4 לשאלות אמריקאיות, Space להיפוך כרטיסייה, ? לקיצורים, ובורר גודל גופן.",
  },
];

/** One-time "What's New in v3.4.5" modal (controlled by localStorage key biohq_seen_3_4_5). */
export default function WhatsNewModal345({ open, onClose }: WhatsNewModal345Props) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מה חדש בגרסה 3.4.5"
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
              <span>גרסה 3.4.5</span>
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
          {HIGHLIGHTS.map((item) => (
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
            מעולה, בואו נלמד!
          </button>
        </div>
      </div>
    </div>
  );
}
