"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  BookMarked,
  BookOpenText,
  BrainCircuit,
  FlaskConical,
  GraduationCap,
  Layers,
  Search,
  X,
} from "lucide-react";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import { ALL_BAGRUT_TRAPS } from "@/lib/bagrut-traps";
import { SEED_FLASHCARDS } from "@/lib/seed-flashcards";
import { COMMAND_WORDS } from "@/lib/bagrut-guide";
import { NavTab, QuizQuestion, SummaryItem, UnitStatus } from "@/types/app";

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  onJump: (tab: NavTab, unitId?: number, subchapterId?: string) => void;
  player?: string;
  units?: UnitStatus[];
  subchapterDoneBy?: Record<string, string[]>;
}

type SearchFilter = "all" | "done" | "weak" | "bookmarks";

interface SearchHit {
  id: string;
  category: "תת-פרק" | "כרטיסייה" | "מוקש בגרות" | "יחידה" | "שאלה" | "סיכום" | "בגרות" | "מעבדה" | "מדריך בגרות";
  title: string;
  subtitle: string;
  tab: NavTab;
  unitId?: number;
  subchapterId?: string;
  isDone?: boolean;
  isWeak?: boolean;
}

const LAB_ENTRIES: Array<{ title: string; keywords: string }> = [
  { title: "מעבדת אנזימים: טמפרטורה, pH ודנטורציה", keywords: "אנזים דנטורציה טמפרטורה pH קטלאז אתר פעיל גורם מגביל" },
  { title: "מעבדת אוסמוזה, פלזמוליזה, טורגור והמוליזה", keywords: "אוסמוזה פלזמוליזה טורגור המוליזה היפוטוני היפרטוני קרום" },
  { title: "אטלס איורים: קרום התא, פוספוליפידים ואנזימים", keywords: "קרום פוספוליפיד מודל פסיפס נוזלי תא דם אדום תא צמח" },
];

export default function QuickSearchModal({
  open,
  onClose,
  onJump,
  player = "",
  units = [],
  subchapterDoneBy = {},
}: QuickSearchModalProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [cards, setCards] = useState<
    Array<{ id: string; unitId: number; subchapterId?: string; term: string; definition: string; known?: boolean }>
  >([]);
  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [exams, setExams] = useState<Array<{ id: string; title: string; year: string }>>([]);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const unitMasteryMap = useMemo(() => {
    const map = new Map<number, UnitStatus>();
    for (const u of units) map.set(u.id, u);
    return map;
  }, [units]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIdx(0);
    setTimeout(() => inputRef.current?.focus(), 20);

    const pParam = player ? `?player=${encodeURIComponent(player)}` : "";
    void Promise.all([
      fetch("/api/questions").then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/flashcards${pParam}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/summaries").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/exams").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([qJ, fJ, sJ, eJ]) => {
        if (qJ?.questions) setQuestions(qJ.questions);
        if (fJ?.cards) setCards(fJ.cards);
        if (Array.isArray(fJ?.bookmarks)) setBookmarks(new Set(fJ.bookmarks));
        if (sJ?.summaries) setSummaries(sJ.summaries);
        if (eJ?.exams) setExams(eJ.exams);
      })
      .catch(() => undefined);
  }, [open, player]);

  const toggleBookmark = async (e: React.MouseEvent, itemId: string) => {
    e.stopPropagation();
    const nextOn = !bookmarks.has(itemId);
    setBookmarks((prev) => {
      const copy = new Set(prev);
      if (nextOn) copy.add(itemId);
      else copy.delete(itemId);
      return copy;
    });
    if (!player) return;
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_bookmark", playerName: player, itemId, bookmarked: nextOn }),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.bookmarks)) setBookmarks(new Set(json.bookmarks));
      }
    } catch {
      // ignore
    }
  };

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    // 1) All 80 official Cell Course subchapters
    for (const u of CELL_COURSE_UNIT_LIST) {
      const uStat = unitMasteryMap.get(u.unitId);
      const isWeakUnit = Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
      for (const sc of Object.values(u.subchapters)) {
        const isDone = player ? (subchapterDoneBy[sc.id] || []).includes(player) : false;
        const hay = `${sc.id} ${sc.title} ${u.title} ${sc.keyPoints.join(" ")} ${sc.examTip}`.toLowerCase();
        if (!q || hay.includes(q)) {
          hits.push({
            id: `sub-${sc.id}`,
            category: "תת-פרק",
            title: `${sc.id} — ${sc.title}`,
            subtitle: `יחידה ${u.unitId}: ${u.title}`,
            tab: "summaries",
            unitId: u.unitId,
            subchapterId: sc.id,
            isDone,
            isWeak: isWeakUnit,
          });
        }
      }
    }

    // 2) All 59 Bagrut traps
    for (const t of ALL_BAGRUT_TRAPS) {
      const uStat = unitMasteryMap.get(t.unitId);
      const isWeakUnit = Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
      const hay = `${t.unitId} ${t.unitTitle} ${t.raw}`.toLowerCase();
      if (!q || hay.includes(q)) {
        hits.push({
          id: t.id,
          category: "מוקש בגרות",
          title: t.accurateRubric.slice(0, 90),
          subtitle: `מוקש בגרות • יחידה ${t.unitId}: ${t.unitTitle}`,
          tab: "practice",
          unitId: t.unitId,
          isWeak: isWeakUnit || true,
        });
      }
    }

    // 3) All 220 flashcards
    for (const c of cards) {
      const uStat = unitMasteryMap.get(c.unitId);
      const isWeakCard = c.known === false || Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
      if (!q || `${c.term} ${c.definition} ${c.subchapterId || ""}`.toLowerCase().includes(q)) {
        hits.push({
          id: `fc-${c.id}`,
          category: "כרטיסייה",
          title: c.term,
          subtitle: `יחידה ${c.unitId}${c.subchapterId ? ` • תת-פרק ${c.subchapterId}` : ""} • ${c.definition.slice(0, 65)}`,
          tab: "practice",
          unitId: c.unitId,
          subchapterId: c.subchapterId,
          isDone: Boolean(c.known),
          isWeak: isWeakCard,
        });
      }
    }

    if (q) {
      for (const u of CAMPUS_IL_UNITS) {
        const hay = `${u.id} ${u.title} ${u.shortTitle} ${u.focusTopics.join(" ")}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `u-${u.id}`,
            category: "יחידה",
            title: `יחידה ${u.id}: ${u.title}`,
            subtitle: u.focusTopics.slice(0, 3).join(" • "),
            tab: "practice",
            unitId: u.id,
          });
        }
      }
      for (const l of LAB_ENTRIES) {
        if (`${l.title} ${l.keywords}`.toLowerCase().includes(q)) {
          hits.push({ id: `lab-${l.title}`, category: "מעבדה", title: l.title, subtitle: "מעבדה וירטואלית ואיורים", tab: "tutor" });
        }
      }
      for (const c of COMMAND_WORDS) {
        if (`${c.word} ${c.meaning} ${c.example}`.toLowerCase().includes(q)) {
          hits.push({ id: `cmd-${c.word}`, category: "מדריך בגרות", title: `מילת הוראה: ${c.word}`, subtitle: c.meaning, tab: "practice" });
        }
      }
      for (const s of summaries) {
        if (`${s.title} ${s.originalFilename}`.toLowerCase().includes(q)) {
          hits.push({ id: `sum-${s.id}`, category: "סיכום", title: s.title, subtitle: s.originalFilename, tab: "summaries" });
        }
      }
      for (const e of exams) {
        if (`${e.title} ${e.year}`.toLowerCase().includes(q)) {
          hits.push({ id: `ex-${e.id}`, category: "בגרות", title: e.title, subtitle: `בחינת בגרות ${e.year}`, tab: "practice" });
        }
      }
      for (const item of questions) {
        if (`${item.question} ${item.explanation}`.toLowerCase().includes(q)) {
          hits.push({
            id: `q-${item.id}`,
            category: "שאלה",
            title: item.question.slice(0, 95),
            subtitle: `יחידה ${item.unitId} • ${item.explanation.slice(0, 70)}`,
            tab: "practice",
            unitId: item.unitId,
            subchapterId: item.subchapterId,
          });
        }
      }
    }

    const filtered = hits.filter((h) => {
      if (filter === "bookmarks") return bookmarks.has(h.id);
      if (filter === "done") return Boolean(h.isDone);
      if (filter === "weak") return Boolean(h.isWeak);
      return true;
    });

    return filtered.slice(0, 30);
  }, [query, filter, cards, summaries, exams, questions, bookmarks, player, subchapterDoneBy, unitMasteryMap]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, filter]);

  if (!open) return null;

  const iconFor = (cat: SearchHit["category"]) => {
    switch (cat) {
      case "שאלה":
        return BrainCircuit;
      case "כרטיסייה":
        return Layers;
      case "סיכום":
      case "תת-פרק":
        return BookOpenText;
      case "מוקש בגרות":
        return AlertTriangle;
      case "בגרות":
        return GraduationCap;
      case "מעבדה":
        return FlaskConical;
      default:
        return BookMarked;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && results[selectedIdx]) {
      e.preventDefault();
      const hit = results[selectedIdx];
      onJump(hit.tab, hit.unitId, hit.subchapterId);
      onClose();
    }
  };

  const chips: Array<{ id: SearchFilter; label: string }> = [
    { id: "all", label: "הכל" },
    { id: "done", label: "הושלמו" },
    { id: "weak", label: "לחיזוק" },
    { id: "bookmarks", label: `סימניות (${bookmarks.size})` },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="חיפוש מהיר גלובלי"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-[8vh] backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0f172a]"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-5 w-5 text-brand" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`חפש ב-80 תתי-פרקים, ${SEED_FLASHCARDS.length} כרטיסיות ו-59 מוקשי בגרות (Ctrl+K)...`}
            className="flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 sm:inline dark:border-slate-700 dark:bg-slate-800">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חיפוש"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/50">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                filter === c.id
                  ? "btn-brand"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              {filter === "bookmarks"
                ? "אין סימניות שמורות עדיין — לחץ על אייקון הסימנייה ליד כל תת-פרק, כרטיסייה או מוקש."
                : `לא נמצאו תוצאות עבור ״${query}״.`}
            </p>
          ) : (
            results.map((hit, idx) => {
              const Icon = iconFor(hit.category);
              const active = idx === selectedIdx;
              const isBookmarked = bookmarks.has(hit.id);
              return (
                <div
                  key={hit.id}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    onJump(hit.tab, hit.unitId, hit.subchapterId);
                    onClose();
                  }}
                  className={`flex w-full cursor-pointer items-start gap-3 rounded-xl px-3.5 py-2.5 text-right transition ${
                    active ? "bg-brand-soft" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">{hit.title}</span>
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {hit.category}
                      </span>
                      {hit.isDone && (
                        <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          הושלם
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{hit.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => void toggleBookmark(e, hit.id)}
                    aria-label={isBookmarked ? "הסר סימנייה" : "שמור בסימניות"}
                    title={isBookmarked ? "הסר סימנייה" : "שמור בסימניות"}
                    className={`rounded-lg p-1.5 transition cursor-pointer ${
                      isBookmarked
                        ? "text-amber-500 hover:bg-amber-500/15"
                        : "text-slate-400 hover:bg-slate-200/60 hover:text-amber-500 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${isBookmarked ? "fill-amber-400" : ""}`} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
