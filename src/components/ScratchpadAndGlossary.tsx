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

import { BAGRUT_COMMAND_VERBS } from "@/lib/bagrut-traps";
import { BookOpenCheck, Calculator, Wrench } from "lucide-react";

const QUICK_FORMULAS = [
  { title: "נשימה תאית אווירנית", eq: "C₆H₁₂O₆ + 6 O₂ → 6 CO₂ + 6 H₂O + ~30 ATP" },
  { title: "פוטוסינתזה", eq: "6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂" },
  { title: "חוק שרגף (DNA דו-גדילי)", eq: "%A = %T   |   %C = %G   |   A+T+C+G = 100%" },
  { title: "יחס שטח פנים לנפח (קובייה)", eq: "SA / V = 6L² / L³ = 6 / L" },
  { title: "אוסמוזה (מפל מים)", eq: "Low solute → High solute (passive, no ATP)" },
  { title: "שקלול בגרות 043381", eq: "A: 32 | B: 35 | C: 18 | D: 15 (Total: 100)" },
];

export function FloatingScratchpad({ player }: { player: string }) {
  const { toast } = useUiFeedback();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<null | "notes" | "formulas" | "verbs">(null);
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
    if (!menuOpen && !activeTool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setActiveTool(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen, activeTool]);

  const handleChange = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(storageKey, val);
    } catch {
      // ignore
    }
  };

  const openTool = (tool: "notes" | "formulas" | "verbs") => {
    setActiveTool((cur) => (cur === tool ? null : tool));
    setMenuOpen(false);
  };

  return (
    <>
      {/* Unified Single Floating Toolbox Button (positioned cleanly on far left middle) */}
      <div className="no-print fixed top-[42%] left-0 z-30 -translate-y-1/2">
        <button
          type="button"
          onClick={() => {
            if (activeTool) setActiveTool(null);
            else setMenuOpen((v) => !v);
          }}
          title="ארגז כלים מהיר (פנקס, נוסחאות, פעלי הוראה)"
          aria-label="פתח ארגז כלים"
          className="flex flex-col items-center gap-1 rounded-r-2xl border border-l-0 border-brand/40 bg-white/95 px-2 py-3 text-[10px] font-extrabold text-brand shadow-md backdrop-blur-xs transition hover:bg-brand-soft hover:pl-3 dark:bg-[#111b2e]/95 cursor-pointer"
        >
          {activeTool || menuOpen ? <X className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}
          <span className="hidden sm:inline [writing-mode:vertical-rl]">ארגז כלים</span>
        </button>

        {menuOpen && (
          <div className="absolute top-1/2 left-full ml-2 w-48 -translate-y-1/2 space-y-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
            <button
              type="button"
              onClick={() => openTool("notes")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-xs font-extrabold text-slate-800 hover:bg-brand-soft hover:text-brand dark:text-slate-100 cursor-pointer"
            >
              <NotebookPen className="h-4 w-4 text-brand" />
              <span>פנקס טיוטה</span>
            </button>
            <button
              type="button"
              onClick={() => openTool("formulas")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-xs font-extrabold text-slate-800 hover:bg-brand-soft hover:text-brand dark:text-slate-100 cursor-pointer"
            >
              <Calculator className="h-4 w-4 text-teal-600" />
              <span>דף נוסחאות</span>
            </button>
            <button
              type="button"
              onClick={() => openTool("verbs")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-right text-xs font-extrabold text-slate-800 hover:bg-brand-soft hover:text-brand dark:text-slate-100 cursor-pointer"
            >
              <BookOpenCheck className="h-4 w-4 text-indigo-600" />
              <span>מילון פעלי הוראה</span>
            </button>
          </div>
        )}
      </div>

      {activeTool && (
        <div className="no-print fixed top-1/2 left-3 z-50 flex max-h-[82vh] w-84 max-w-[92vw] -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
          <div className="flex items-center justify-between border-b border-slate-200 bg-brand-soft px-4 py-2.5 dark:border-slate-700">
            <span className="flex items-center gap-1.5 text-xs font-black text-brand">
              {activeTool === "notes" && <NotebookPen className="h-4 w-4" />}
              {activeTool === "formulas" && <Calculator className="h-4 w-4" />}
              {activeTool === "verbs" && <BookOpenCheck className="h-4 w-4" />}
              <span>
                {activeTool === "notes"
                  ? `פנקס טיוטה (${player})`
                  : activeTool === "formulas"
                    ? "דף נוסחאות בגרות 043381"
                    : "מילון פעלי הוראה בבגרות"}
              </span>
            </span>
            <button type="button" onClick={() => setActiveTool(null)} aria-label="סגור כלי" className="rounded-lg p-1 hover:bg-white/60 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex gap-1 border-b border-slate-100 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-900/50">
            {(
              [
                { id: "notes", label: "טיוטה" },
                { id: "formulas", label: "נוסחאות" },
                { id: "verbs", label: "פעלי הוראה" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTool(t.id)}
                className={`flex-1 rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                  activeTool === t.id ? "btn-brand" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto p-3">
            {activeTool === "notes" && (
              <>
                <textarea
                  rows={7}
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
                    onClick={() => {
                      if (!notes.trim()) return;
                      const prev = notes;
                      handleChange("");
                      toast("הפנקס נוקה", "warning", {
                        undoLabel: "בטל",
                        onUndo: () => handleChange(prev),
                      });
                    }}
                    className="inline-flex items-center gap-1 font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> נקה
                  </button>
                </div>
              </>
            )}

            {activeTool === "formulas" && (
              <div className="space-y-2">
                {QUICK_FORMULAS.map((f) => (
                  <div key={f.title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="text-[11px] font-black text-slate-800 dark:text-slate-100">{f.title}</div>
                    <div dir="ltr" className="mt-1 rounded-lg bg-white px-2 py-1 font-mono text-[11px] font-bold text-teal-800 dark:bg-slate-950 dark:text-teal-300">
                      {f.eq}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTool === "verbs" && (
              <div className="space-y-2">
                {BAGRUT_COMMAND_VERBS.map((v) => (
                  <div key={v.verb} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/60">
                    <div className="font-black text-indigo-700 dark:text-indigo-300">{v.verb}</div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-200">{v.meaning}</p>
                    <p className="mt-0.5 text-emerald-700 dark:text-emerald-300"><strong>חובה:</strong> {v.mustInclude}</p>
                  </div>
                ))}
              </div>
            )}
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
      role="dialog"
      aria-modal="true"
      data-overlay-open="true"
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
              {(() => {
                const qTrim = query.trim();
                const highlight = (text: string) => {
                  if (!qTrim) return text;
                  const escaped = qTrim.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
                  if (parts.length <= 1) return text;
                  return parts.map((part, i) =>
                    part.toLowerCase() === qTrim.toLowerCase() ? (
                      <mark key={i} className="rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-400/30 dark:text-amber-100">
                        {part}
                      </mark>
                    ) : (
                      <React.Fragment key={i}>{part}</React.Fragment>
                    )
                  );
                };
                return filtered.map((fc) => (
                  <div key={fc.id} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#172338]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-brand">{highlight(fc.term)}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-900">
                        יחידה {fc.unitId}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">{highlight(fc.definition)}</p>
                    {fc.tip && <p className="mt-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">💡 {highlight(fc.tip)}</p>}
                  </div>
                ));
              })()}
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
      role="dialog"
      aria-modal="true"
      data-overlay-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <Sparkles className="h-5 w-5 text-brand" />
            <span>קיצורי מקלדת, מדריך ומה חדש ב-v4.0.0</span>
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
                  התמצאות מלאה: פרופיל וקוד כניסה אישי, מסלול העבודה, מעבדה וטבלאות, חברותא חיה, סימולטור בגרות, מורה AI וכרטיסיות חזרה חכמות.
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
              <span>חידושי גרסה 4.0.0</span>
            </h3>
            <ul className="mt-2 list-disc space-y-1.5 pr-5">
              <li><strong>חדש ב-v4.0.0:</strong> טיימר מיקוד קבוע (25/45/5 דק׳) בסרגל העליון שנשמר בין לשוניות עם צליל סיום עדין, תיקון מלא להסתרת תפריט מנהלים/הגדרות/באנרים מאחורי הדפדפן החי (<code>WebContentsView</code>), ושדרוג אמינות ההתקנה האוטומטית ב-Windows (<code>quitAndInstall</code> עם סגירה נקייה של כל התהליכים).</li>
              <li><strong>ב-v3.9.5:</strong> נעילת אבטחה אוטומטית כל 30 דקות (גם באותו מכשיר) עם עוגיות HttpOnly חתומות, אחסון חיצוני (Supabase) מבודד ואמין לסיסמאות (<code>auth_pins_v1</code>) ותיקון זיהוי סיסמאות PBKDF2, שליטה מוחלטת למנהל בכל ה-PIN ובניתוק מכשירים, עדכון אוטומטי שקט כל 20 דקות באפליקציה, AI קצר וטבעי בלי 3 נקודות מאולצות, אנגלית מלאה לדוד לאלו ומדריך מפורט ב-8 שלבים.</li>
              <li><strong>ב-v3.8.1:</strong> דפדפן קמפוס IL מובנה ללא חסימת דומיינים (תומך בכל כתובת חופשית), מסך מלא F11 + חלונית Alt+A צפה, תאימות אינטרנט רימון, מצב אופליין מלא ונתב Failover AI חינמי.</li>
              <li><strong>נשמר במלואו מ-v3.6.6:</strong> פתיחה אוטומטית על ״ראשי״, תצוגת שאלות מובנית בחלונית בגרות במסך המפוצל, כפתור ״הצג גרף עקומה מהטבלה״ במאמן 043386, ניגודיות משופרת במצב בהיר, ״העתק תשובה״ בבועות AI, ״הסבר בפשטות ב-2 משפטים״ בטעות, ספירת מילים חיה, תגית ״נקרא היום ✓״, הדגשת חיפוש במילון, כפתור ״נקה סינון״ אוטומטי ו-Tooltip חי לנקודת הסנכרון.</li>
              <li><strong>הפשטת ממשק (50% פחות עומס):</strong> סרגל עליון בן 4 פריטים, מסך בית לפי כלל 3 הכרטיסים, 4 לשוניות מאוחדות בסיכומים, חשיפה הדרגתית בהגדרות ומעבר כניסת מנהל לתחתית ההגדרות.</li>
              <li><strong>מצב הפסקה בישיבה (3 דק׳), זוגות מבלבלים (30 שנ׳) ו-24 שע׳ לפני בגרות:</strong> חזרה ממוקדת ורגועה על כרטיסיות FSRS, נוסחאות, 8 טבלאות השוואה ומוקשים אישיים.</li>
              <li><strong>סגירת לולאת AI לתרגול + קריאה אקטיבית:</strong> כפתורי ״+ כרטיסיית FSRS״, ״שמור למוקשים שלי״ ו״בחן אותי עכשיו״ במורה AI; קריאה רגועה, Cloze והדגשים בכוכב צהוב בסיכומי קמפוס IL.</li>
              <li><strong>מאמן 043386 + מיקרו-UX של מוצר דגל:</strong> גרף SVG אוטומטי מהטבלה, סרגלון נוסחאות, 4 צ׳יפים לטעיתי כי..., טשטוש בהשהיה ו-Toast עם ״בטל״ ל-5 שניות.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
