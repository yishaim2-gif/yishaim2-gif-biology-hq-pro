"use client";

import React from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";

interface WhatsNewModal349Props {
  open: boolean;
  onClose: () => void;
  onOpenGuide?: () => void;
}

const HIGHLIGHTS_361 = [
  {
    title: "רינדור Markdown ונוסחאות נקיות ב-Unicode במורה AI ובמחולל הסיכומים",
    desc: "כותרות, טבלאות, הדגשות ורשימות ב-RTL ללא LaTeX שבור וללא מזהי קוד פנימיים באנגלית, עם שדה קלט צומח אוטומטית, הצגת שם המודל הפעיל, כפתור הדפסה נקי במחולל וציטוטי RAG מדויקים יותר.",
  },
  {
    title: "עמדת בגרויות 2018–2026 מתוקנת ונקייה",
    desc: "החלפת ה-iframe החסום של משרד החינוך בתצוגת שאלות מובנית ישירות מהמאגר המאוגד + כפתור ברור לפתיחת PDF רשמי בחלון חדש, סנכרון מספר השאלות ותיקון שורת הקלט.",
  },
  {
    title: "תיקוני פריסה, גלילה ומסך מפוצל",
    desc: "סרגל עליון מאוורר ללא גלישה אופקית ברוחב 1280px, גלילה אוטומטית לראש העמוד בכל מעבר לשונית, והסתרת סרגל השיחות כברירת מחדל בחלונית מפוצלת.",
  },
  {
    title: "תאריך עברי, ציון חזוי דטרמיניסטי וניתוב חכם",
    desc: "שנה עברית מדויקת באזור הזמן Asia/Jerusalem (תשפ״ז), ציון חזוי יציב ללא תנודות ברינדור, ופתיחה ישירה של מאמן ניתוח הניסויים מכרטיס פרק ג׳.",
  },
  {
    title: "ליטוש BiDi, מעבדות, X-Ray וכרטיסיות FSRS",
    desc: "קומפוננטת LtrSpan למספרים ונוסחאות, תוויות עבריות לתרגולים אחרונים בקבוצה, הסרת האיור הכפול בגרמנית ממעבדת האוסמוזה, גרף אלודאה מוגדל, מניעת שכפול ציטוטים ב-X-Ray ויישור טקסטים ל-FSRS ו-PBKDF2 + Salt.",
  },
];

/** One-time "What's New in v3.6.1" modal (controlled by localStorage key biohq_seen_3_6_1). */
export default function WhatsNewModal349({ open, onClose, onOpenGuide }: WhatsNewModal349Props) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מה חדש בגרסה 3.6.1"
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
              <span>עדכון ייצוב v3.6.1</span>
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
          {HIGHLIGHTS_361.map((item) => (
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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {onOpenGuide && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGuide();
              }}
              className="rounded-2xl border border-brand/40 bg-brand-soft px-4 py-2.5 text-xs font-extrabold text-brand hover:opacity-90 cursor-pointer"
            >
              פתח את מדריך המפקדה (6 שלבים)
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-gold mr-auto rounded-2xl px-6 py-2.5 text-sm font-black cursor-pointer"
          >
            מעולה, בואו נתחיל!
          </button>
        </div>
      </div>
    </div>
  );
}
