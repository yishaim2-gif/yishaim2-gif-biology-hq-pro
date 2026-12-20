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
        aria-label="פתח פנקס טיוטה"
        className="no-print fixed top-[42%] left-0 z-30 flex -translate-y-1/2 flex-col items-center gap-1 rounded-r-2xl border border-l-0 border-slate-300 bg-white/95 px-2 py-3 text-[10px] font-extrabold text-slate-800 shadow-md backdrop-blur-xs transition hover:border-brand hover:pl-3 dark:border-slate-700 dark:bg-[#111b2e]/95 dark:text-slate-100 cursor-pointer"
      >
        <NotebookPen className="h-4 w-4 text-brand" />
        <span className="hidden sm:inline [writing-mode:vertical-rl]">טיוטה</span>
      </button>

      {open && (
        <div className="no-print fixed top-1/2 left-3 z-50 w-80 max-w-[90vw] -translate-y-1/2 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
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
            <span>קיצורי מקלדת, מדריך ומה חדש ב-v3.4.9</span>
          </h2>
          <button type="button" onClick={onClose} aria-label="סגור חלון" className="rounded-xl p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
          {onOpenGuide && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand bg-brand-soft p-4">
              <div>
                <div className="text-sm font-black text-brand">מדריך המפקדה האינטראקטיבי (6 שלבים)</div>
                <p className="mt-0.5 text-[11px] text-slate-700 dark:text-slate-200">
                  התמצאות מלאה: פרופיל ו-PIN אישי, מסלול העבודה, מעבדה וטבלאות, חברותא חיה, סימולטור בגרות, מורה AI ו-SM-2.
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
                פתח מדריך המפקדה
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#172338]">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
              <Keyboard className="h-4 w-4 text-brand" />
              <span>קיצורי מקלדת שימושיים</span>
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">Ctrl+K</kbd> — חיפוש גלובלי ב-80 תתי-פרקים, כרטיסיות ומוקשים</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">F</kbd> — הפעלה/כיבוי של מצב סדר לימוד (מיקוד)</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">1–4</kbd> — בחירת תשובה בשאלות אמריקאיות וסימולטור</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">Space</kbd> — היפוך כרטיסיית מושגים</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">Alt+1..5</kbd> — מעבר מהיר בין הלשוניות</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">?</kbd> — פתיחת חלון קיצורים ועזרה זה</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">Esc</kbd> — סגירת חלונות קופצים</div>
              <div><kbd className="rounded bg-white px-1.5 py-0.5 font-mono font-bold dark:bg-slate-800" dir="ltr">Ctrl+M</kbd> — מצב ניהול ומערכת (מנהל)</div>
            </div>
          </div>

          <div className="rounded-2xl border border-teal-200 bg-brand-soft/60 p-4 dark:border-teal-800/70">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-brand">
              <HelpCircle className="h-4 w-4" />
              <span>חידושי גרסה 3.4.9</span>
            </h3>
            <ul className="mt-2 list-disc space-y-1.5 pr-5">
              <li><strong>קוד PIN אישי לכל משתמש + פאנל מנהל משודרג:</strong> גיבוב SHA-256 בענן, איפוס PIN, ניהול חברים דינמי, הכרזה מוצמדת לדף הבית, עריכת יעד שבועי וגיבוי JSON מלא.</li>
              <li><strong>סנכרון גלובלי אחיד (Single Source of Truth):</strong> חישוב משותף של השלב, כמות תתי-הפרקים מתוך 80 ואחוז ההשלמה בכל המסכים.</li>
              <li><strong>מדריך המפקדה (6 שלבים) ומדריכונים בטאבים:</strong> כפתור מדריך קבוע בכותרת, טיפים מתקפלים בסימולטור, כרטיסיות SM-2, מסלול העבודה וחברותא חיה.</li>
              <li><strong>ליטוש דיטיילס, כותרות ו-RTL:</strong> סרגל עליון קומפקטי בשורה אחת, תאריך עברי בגימטריה תקנית, פנקס טיוטה בצד שמאל אמצעי, טיימר חברותא מאוחד, קיפול סרגל מורה AI ומשוואות כימיות ב-<span dir="ltr">LTR</span>.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
