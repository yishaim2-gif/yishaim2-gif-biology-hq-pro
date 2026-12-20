"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookMarked,
  Copy,
  HelpCircle,
  Keyboard,
  LineChart,
  NotebookPen,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { SEED_FLASHCARDS } from "@/lib/seed-flashcards";
import { useUiFeedback } from "./UiFeedback";
import GraphDecoderCard from "./GraphDecoderCard";

export function FloatingScratchpad({ player }: { player: string }) {
  const { toast } = useUiFeedback();
  const [open, setOpen] = useState(false);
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
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleChange = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(storageKey, val);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="פנקס טיוטה מהיר (נשמר מקומית)"
        className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-lg transition hover:border-brand dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-100 cursor-pointer"
      >
        <NotebookPen className="h-4 w-4 text-brand" />
        <span className="hidden sm:inline">פנקס טיוטה</span>
      </button>

      {open && (
        <div className="fixed bottom-16 left-4 z-50 w-80 max-w-[92vw] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
          <div className="flex items-center justify-between border-b border-slate-200 bg-brand-soft px-4 py-2.5 dark:border-slate-700">
            <span className="flex items-center gap-1.5 text-xs font-black text-brand">
              <NotebookPen className="h-4 w-4" />
              <span>פנקס טיוטה מהיר ({player})</span>
            </span>
            <button type="button" onClick={() => setOpen(false)} aria-label="סגור פנקס" className="rounded-lg p-1 hover:bg-white/60 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-3">
            <textarea
              rows={6}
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
                onClick={() => handleChange("")}
                className="inline-flex items-center gap-1 font-bold text-rose-500 hover:underline cursor-pointer"
              >
                <Trash2 className="h-3 w-3" /> נקה
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function GlossaryDrawerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<"terms" | "graphs">("terms");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? SEED_FLASHCARDS
      : SEED_FLASHCARDS.filter(
          (fc) =>
            fc.term.toLowerCase().includes(q) ||
            fc.definition.toLowerCase().includes(q) ||
            (fc.tip || "").toLowerCase().includes(q)
        );
    return list.slice(0, 40);
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl dark:bg-[#111b2e]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
            <BookMarked className="h-5 w-5 text-brand" />
            <span>מילון מושגים ומפענח גרפים (043381)</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור מילון"
            className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Sub-Tabs: Terms Glossary | Quick Graph Decoder */}
        <div className="flex gap-2 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setTab("terms")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
              tab === "terms"
                ? "btn-brand shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            <span>מילון מושגים</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("graphs")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
              tab === "graphs"
                ? "btn-brand shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
            }`}
          >
            <LineChart className="h-3.5 w-3.5" />
            <span>מפענח גרפים מהיר</span>
          </button>
        </div>

        {tab === "terms" ? (
          <>
            <div className="border-b border-slate-100 p-3 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="חפש מושג (אוסמוזה, אופרון, ADH, דחיקה...)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {filtered.map((fc) => (
                <div key={fc.id} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#172338]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-brand">{fc.term}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-900">
                      יחידה {fc.unitId}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">{fc.definition}</p>
                  {fc.tip && <p className="mt-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">💡 {fc.tip}</p>}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-4">
            <GraphDecoderCard compact />
          </div>
        )}
      </div>
    </div>
  );
}

export function ChangelogAndHelpModal({
  open,
  onClose,
  onOpenGuide,
}: {
  open: boolean;
  onClose: () => void;
  onOpenGuide?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <Sparkles className="h-5 w-5 text-brand" />
            <span>מה חדש ב-v3.4.6 + מדריך מהיר</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="סגור חלון" className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          {onOpenGuide && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand bg-brand-soft p-4">
              <div>
                <div className="text-sm font-black text-brand">מדריך התחלה אינטראקטיבי (התמצאות, AI והשלב האישי)</div>
                <p className="mt-0.5 text-[11px] text-slate-700 dark:text-slate-200">
                  הסבר מלא איך מתמצאים באפליקציה, מה זה ה-AI, איך מתחברים אליו בקליק ובחירת השלב האישי שלך.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGuide();
                }}
                className="btn-brand rounded-xl px-4 py-2 text-xs font-extrabold shadow-xs cursor-pointer"
              >
                פתח מדריך התחלה ו-AI
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-teal-200 bg-brand-soft/60 p-4 dark:border-teal-800/70">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-brand">
              <HelpCircle className="h-4 w-4" />
              <span>חידושי גרסה 3.4.6</span>
            </h3>
            <ul className="mt-2 list-disc space-y-1.5 pr-5">
              <li><strong>מחולל מסלול עבודה אישי עד ר״ח אדר א תשפ״ז:</strong> חלוקה פרופורציונלית (50/25/25%) ליחידות 3–12 עם פיצול לחלק א׳/ב׳, מד קצב, הדפסה ל-PDF והמטלה שלי להיום.</li>
              <li><strong>זיכרון שיחות AI בענן + מבנה בגרות 043381 וייבוא 2025–2026:</strong> שיחות שמורות ב-biohq_state, שקלול 32/35/18/15 רשמי, וייבוא שאלוני 2025–2026 לכל הקבוצה.</li>
              <li><strong>אווירה ישיבתית-מדעית וכותרת חכמה:</strong> תגית בס״ד ותאריך עברי חי, פלטת כחול-עמוק/אזמרגד/זהב, חיווי סנכרון Supabase חי, מצב סדר לימוד (F) וטבעת התקדמות + טיפ בגרות יומי.</li>
              <li><strong>חברותא חיה והתקדמות קבוצתית:</strong> חדרי פומודורו מסונכרנים (25/5 או 45/10), תגי סטטוס, יעד קבוצתי שבועי, פרגון &ldquo;יישר כוח&rdquo; ושיתוף שאלות לצ׳אט.</li>
              <li><strong>סימולטור בגרות 043381 + 59 מוקשים:</strong> 3 מצבים (25/90/15 דק׳), פוסל מסיחים, דגל בדיקה, תחקיר עם מגמת ציונים ב-Supabase, מרכז 59 מוקשי בגרות + בזק 5.</li>
              <li><strong>X-Ray Grader, SM-2, מעבדת 6 אנסינים ו-8 טבלאות השוואה:</strong> סרגל גורם←מנגנון←תוצאה חי, מנוע חזרה אקטיבית SM-2, מכ״ם נקודות תורפה, חיפוש Ctrl+K עם סימניות, גרפי SVG עם רנטגן גרף ו-8 טבלאות השוואה.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#172338]">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
              <Keyboard className="h-4 w-4 text-brand" />
              <span>קיצורי מקלדת שימושיים</span>
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">Ctrl+K</kbd> — חיפוש גלובלי ב-80 תתי-פרקים, כרטיסיות ומוקשים</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">F</kbd> — הפעלה/כיבוי של מצב סדר לימוד (מיקוד)</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">1–4</kbd> — בחירת תשובה בשאלות אמריקאיות וסימולטור</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">Space</kbd> — היפוך כרטיסיית מושגים</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">Alt+1..5</kbd> — מעבר מהיר בין הלשוניות</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">?</kbd> — פתיחת חלון קיצורים ועזרה זה</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">Esc</kbd> — סגירת חלונות קופצים</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800">Ctrl+M</kbd> — מצב ניהול ומערכת (Super-Admin)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
