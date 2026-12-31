"use client";

import React from "react";
import { CheckCircle2, Sparkles, X } from "lucide-react";

interface WhatsNewModal349Props {
  open: boolean;
  onClose: () => void;
  onOpenGuide?: () => void;
}

const HIGHLIGHTS_390 = [
  {
    title: "חדש ב-v4.0.0: טיימר מיקוד קבוע (25/45/5) בסרגל העליון + תיקון התקנה אוטומטית",
    desc: "נוסף טיימר פומודורו קומפקטי בבר העליון שנשאר חי בכל לשונית (כולל קמפוס IL) עם התראת צליל עדינה. בנוסף תוקנה הסתרת חלונות/תפריט מנהל מאחורי הדפדפן החי ושופרה ההתקנה האוטומטית ב-Windows.",
  },
  {
    title: "שמירת שיחות AI מלאה גם בקורא AI + בידוד בענן (ai_chats:<player>)",
    desc: "כל שיחה בקמפוס IL / קורא AI נשמרת אוטומטית בשורה נפרדת בענן ובמכשיר (כולל תשובות אופליין וזיהוי תמונה כפולה), נפתחת בדיוק מאיפה שעצרת, וכוללת כפתור היסטוריה נוח גם בחלונית הצרה (340px).",
  },
  {
    title: "עדכון אוטומטי שקט לגמרי (אפס לחיצות!)",
    desc: "באפליקציית המחשב: בדיקה כל 10 דקות ובפוקוס על החלון, והתקנה אוטומטית שקטה אחרי ספירה לאחור של 4 שניות. באתר: בדיקה כל 5 דקות ושמירת טיוטות אוטומטית לפני רענון (לא באמצע הקלדה!).",
  },
  {
    title: "נעילה מסונכרנת בין טאבים + אזהרת 2 דקות + קפיצת +0.5 אוטומטית",
    desc: "נעילה/התנתקות בטאב אחד נועלת מיד את כל שאר הטאבים הפתוחים (BroadcastChannel), באנר עדין 2 דקות לפני נעילה עם ״המשך למידה״, וסקריפט bump-version.mjs לקפיצת +0.5 עקבית בכל שחרור.",
  },
  {
    title: "שליטה מוחלטת למנהל + עדכון אוטומטי אמיתי",
    desc: "בפאנל המנהל אפשר כעת לקבוע, לעדכן, לשחרר נעילה או לאפס PIN לכל משתמש ישירות, לכוון את זמן הנעילה, לנתק את כולם ולנהל מפתחות OpenRouter/SambaNova. אפליקציית המחשב בודקת ומורידה עדכונים כל 20 דקות עם כפתור ״התקן והפעל מחדש עכשיו״.",
  },
  {
    title: "AI קצר וטבעי (בלי 3 נקודות מאולצות) + אנגלית מלאה לדוד לאלו + מדריך 8 שלבים",
    desc: "תשובות קצרות וטבעיות ב-1–3 משפטים כברירת מחדל (אלא אם מבקשים הרחבה). פרופיל דוד לאלו עובר אוטומטית לאנגלית מלאה (LTR, ממשק, מדריך, AI ואיסטרגים), והמדריך הורחב ל-8 שלבים מפורטים.",
  },
];

/** One-time "What's New in v4.0.0" modal (controlled by localStorage key biohq_seen_4_0_0). */
export default function WhatsNewModal349({ open, onClose, onOpenGuide }: WhatsNewModal349Props) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מה חדש בגרסה 4.0.0"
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
              <span>מהדורת אבטחה v4.0.0</span>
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
          {HIGHLIGHTS_390.map((item) => (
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
              פתח את המדריך המלא (8 שלבים)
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
