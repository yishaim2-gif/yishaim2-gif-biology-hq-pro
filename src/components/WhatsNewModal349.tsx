"use client";

import React from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";

interface WhatsNewModal349Props {
  open: boolean;
  onClose: () => void;
  onOpenGuide?: () => void;
}

const HIGHLIGHTS_350 = [
  {
    title: "מאגר בגרויות מלא 2018–2026 + מנוע AI היברידי מהיר",
    desc: "כל שאלוני 043381 ארוזים מראש ונטענים באפס זמן גם בענן (כולל קישורים רשמיים ל-2025 תשפ״ה ו-2026 תשפ״ו). בודק X-Ray מקומי מלא ללא צורך במפתח + גיבוי Gemini מעודכן + ביטול כפילויות קריאה ו-Cache מהיר.",
  },
  {
    title: "שמירה אוטומטית והשהיה/המשך בכל תרגול (Auto-Save + Pause)",
    desc: "השאלה, התשובות, הסימונים, המסיחים שנפסלו, הטיוטה והטיימר נשמרים אוטומטית. כפתור השהיה מקפיא את השעון, ובאנר המשך תרגול שמור מופיע בדף הבית ובתרגול.",
  },
  {
    title: "מאמן בגרות אדפטיבי + ציון חזוי חי + דף חזרה להדפסה",
    desc: "ציון בגרות חזוי חי (0–100) לפי משקלי 32/35/18/15, מתכונת תפורה עליי בקליק אחד עם דוח 3 הנושאים הכי משתלמים לחזרה, מפת חום ל-12 שבועות והפקת PDF אישי להדפסה ב-RTL.",
  },
  {
    title: "תיקוני מעבדת 6 האנסינים, קורי הביולוגיה (13 צמתים) ו-59 מוקשים",
    desc: "מפת מושגים ב-Portal עם תוויות קשר וניגודיות מתוקנת; גרפי מעבדה עם צירים ברורים, רנטגן כבוי כברירת מחדל, Tooltip אינטראקטיבי, טבלת נתונים וצ׳קליסט מחוון; וכל 59 כרטיסי הטעות הנפוצה נקיים ומדויקים.",
  },
  {
    title: "ארגז כלים צף מאוחד, סיכומים קומפקטיים וליטוש סופי לשבוע הניסיון",
    desc: "פנקס טיוטה, דף נוסחאות ומילון פעלי הוראה בכפתור אחד; ספריית סיכומים מתקפלת עם זמן קריאה, סימון הושלם ושאלה מהירה; דירוג SM-2 רק אחרי היפוך; מכ״ם 4 קורסים (29 יחידות); ניקוד עצמי ✓/✗ ב-8 הטבלאות; טבלת מובילים מאוחדת; הכתבה קולית וצליל עדין לסיום טיימר.",
  },
];

/** One-time "What's New in v3.5.0" flagship modal (controlled by localStorage key biohq_seen_3_5_0). */
export default function WhatsNewModal349({ open, onClose, onOpenGuide }: WhatsNewModal349Props) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מה חדש בגרסה 3.5.0"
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
              <span>גרסת הדגל v3.5.0</span>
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
          {HIGHLIGHTS_350.map((item) => (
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
            מעולה, בהצלחה בשבוע הניסיון!
          </button>
        </div>
      </div>
    </div>
  );
}
