"use client";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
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
  Table2,
  X,
} from "lucide-react";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import { ALL_BAGRUT_TRAPS } from "@/lib/bagrut-traps";
import { SEED_FLASHCARDS } from "@/lib/seed-flashcards";
import { COMMAND_WORDS } from "@/lib/bagrut-guide";
import { EIGHT_BAGRUT_TABLES } from "@/lib/comparison-tables-data";
import { getHighlightParts, HebrewMiniSearch, type SearchDocument } from "@/lib/search-index";
import { matchSecretSearchCards } from "@/lib/easter-eggs";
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
  category:
    | "תת-פרק"
    | "כרטיסייה"
    | "מוקש בגרות"
    | "טבלת השוואה"
    | "יחידה"
    | "שאלה"
    | "סיכום"
    | "בגרות"
    | "מעבדה"
    | "מדריך בגרות";
  title: string;
  subtitle: string;
  tab: NavTab;
  unitId?: number;
  subchapterId?: string;
  isDone?: boolean;
  isWeak?: boolean;
  matchedTerms?: string[];
}

const LAB_ENTRIES: Array<{ title: string; keywords: string }> = [
  { title: "מעבדת אנזימים: טמפרטורה, pH ודנטורציה", keywords: "אנזים דנטורציה טמפרטורה pH קטלאז אתר פעיל גורם מגביל" },
  { title: "מעבדת אוסמוזה, פלזמוליזה, טורגור והמוליזה", keywords: "אוסמוזה פלזמוליזה טורגור המוליזה היפוטוני היפרטוני קרום" },
  { title: "אטלס איורים: קרום התא, פוספוליפידים ואנזימים", keywords: "קרום פוספוליפיד מודל פסיפס נוזלי תא דם אדום תא צמח" },
];

function HighlightedText({ text, terms }: { text: string; terms?: string[] }) {
  if (!terms || terms.length === 0) return <>{text}</>;
  const parts = getHighlightParts(text, terms);
  return (
    <>
      {parts.map((p, i) =>
        p.hit ? (
          <mark
            key={i}
            className="rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-500/30 dark:text-amber-100"
          >
            {p.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{p.text}</React.Fragment>
        )
      )}
    </>
  );
}

export default function QuickSearchModal({
  open,
  onClose,
  onJump,
  player = "",
  units = [],
  subchapterDoneBy = {},
}: QuickSearchModalProps) {
  const [, startFilterTransition] = useTransition();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [cards, setCards] = useState<
    Array<{ id: string; unitId: number; subchapterId?: string; term: string; definition: string; known?: boolean }>
  >([]);
  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [exams, setExams] = useState<Array<{ id: string; title: string; year: string; partsBreakdown?: string }>>([]);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchEngineRef = useRef<{ version: string; engine: HebrewMiniSearch } | null>(null);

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

  // Build browse list when query is empty (instant, no index build required)
  const defaultBrowseHits = useMemo<SearchHit[]>(() => {
    const hits: SearchHit[] = [];
    for (const u of CELL_COURSE_UNIT_LIST) {
      const uStat = unitMasteryMap.get(u.unitId);
      const isWeakUnit = Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
      for (const sc of Object.values(u.subchapters)) {
        const isDone = player ? (subchapterDoneBy[sc.id] || []).includes(player) : false;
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
    for (const tb of EIGHT_BAGRUT_TABLES) {
      hits.push({
        id: `tbl-${tb.id}`,
        category: "טבלת השוואה",
        title: tb.title,
        subtitle: `טבלת השוואה בגרותית • ${tb.rows.length} קריטריונים`,
        tab: "summaries",
      });
    }
    for (const t of ALL_BAGRUT_TRAPS) {
      hits.push({
        id: t.id,
        category: "מוקש בגרות",
        title: t.accurateRubric.slice(0, 90),
        subtitle: `מוקש בגרות • יחידה ${t.unitId}: ${t.unitTitle}`,
        tab: "practice",
        unitId: t.unitId,
        isWeak: true,
      });
    }
    const cardList = cards.length > 0 ? cards : SEED_FLASHCARDS.map((c) => ({ ...c, known: false }));
    for (const c of cardList) {
      const uStat = unitMasteryMap.get(c.unitId);
      const isWeakCard = c.known === false || Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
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
    return hits;
  }, [cards, player, subchapterDoneBy, unitMasteryMap]);

  // Lazy-initialized HebrewMiniSearch index built ONLY on first non-empty search query
  const results = useMemo<SearchHit[]>(() => {
    const q = deferredQuery.trim();
    if (!q) {
      return defaultBrowseHits
        .filter((h) => {
          if (filter === "bookmarks") return bookmarks.has(h.id);
          if (filter === "done") return Boolean(h.isDone);
          if (filter === "weak") return Boolean(h.isWeak);
          return true;
        })
        .slice(0, 30);
    }

    const version = `${cards.length}|${questions.length}|${summaries.length}|${exams.length}|${player}`;
    if (!searchEngineRef.current || searchEngineRef.current.version !== version) {
      const engine = new HebrewMiniSearch();
      const docs: SearchDocument[] = [];

      // 1) All 80 official Cell Course subchapters
      for (const u of CELL_COURSE_UNIT_LIST) {
        const uStat = unitMasteryMap.get(u.unitId);
        const isWeakUnit = Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
        for (const sc of Object.values(u.subchapters)) {
          const isDone = player ? (subchapterDoneBy[sc.id] || []).includes(player) : false;
          docs.push({
            id: `sub-${sc.id}`,
            title: `${sc.id} — ${sc.title}`,
            tags: `תת-פרק יחידה ${u.unitId} ${u.title}`,
            body: `${sc.keyPoints.join(" • ")} ${sc.examTip}`,
            meta: {
              category: "תת-פרק",
              tab: "summaries",
              unitId: u.unitId,
              subchapterId: sc.id,
              isDone,
              isWeak: isWeakUnit,
            } satisfies Partial<SearchHit>,
          });
        }
      }

      // 2) All 59 Bagrut traps
      for (const t of ALL_BAGRUT_TRAPS) {
        docs.push({
          id: t.id,
          title: t.accurateRubric.slice(0, 95),
          tags: `מוקש בגרות יחידה ${t.unitId} ${t.unitTitle}`,
          body: `טעות נפוצה: ${t.commonMistake}. ניסוח מדויק: ${t.accurateRubric}`,
          meta: {
            category: "מוקש בגרות",
            tab: "practice",
            unitId: t.unitId,
            isWeak: true,
          } satisfies Partial<SearchHit>,
        });
      }

      // 3) All 8 Bagrut comparison tables
      for (const tb of EIGHT_BAGRUT_TABLES) {
        const rowText = tb.rows.map(([criterion, a, b]) => `${criterion}: ${a} מול ${b}`).join(" • ");
        docs.push({
          id: `tbl-${tb.id}`,
          title: tb.title,
          tags: `טבלת השוואה ${tb.colA} ${tb.colB}`,
          body: rowText,
          meta: {
            category: "טבלת השוואה",
            tab: "summaries",
          } satisfies Partial<SearchHit>,
        });
      }

      // 4) All flashcards (fetched or seed fallback)
      const cardList = cards.length > 0 ? cards : SEED_FLASHCARDS.map((c) => ({ ...c, known: false }));
      for (const c of cardList) {
        const uStat = unitMasteryMap.get(c.unitId);
        const isWeakCard = c.known === false || Boolean(uStat && uStat.answeredCount > 0 && uStat.mastery < 70);
        docs.push({
          id: `fc-${c.id}`,
          title: c.term,
          tags: `כרטיסייה יחידה ${c.unitId} ${c.subchapterId || ""}`,
          body: c.definition,
          meta: {
            category: "כרטיסייה",
            tab: "practice",
            unitId: c.unitId,
            subchapterId: c.subchapterId,
            isDone: Boolean(c.known),
            isWeak: isWeakCard,
          } satisfies Partial<SearchHit>,
        });
      }

      // 5) Curriculum units
      for (const u of CAMPUS_IL_UNITS) {
        docs.push({
          id: `u-${u.id}`,
          title: `יחידה ${u.id}: ${u.title}`,
          tags: `יחידה ${u.shortTitle}`,
          body: u.focusTopics.join(" • "),
          meta: { category: "יחידה", tab: "practice", unitId: u.id } satisfies Partial<SearchHit>,
        });
      }

      // 6) Virtual Labs
      for (const l of LAB_ENTRIES) {
        docs.push({
          id: `lab-${l.title}`,
          title: l.title,
          tags: "מעבדה וירטואלית ואיורים",
          body: l.keywords,
          meta: { category: "מעבדה", tab: "tutor" } satisfies Partial<SearchHit>,
        });
      }

      // 7) Bagrut command words
      for (const c of COMMAND_WORDS) {
        docs.push({
          id: `cmd-${c.word}`,
          title: `מילת הוראה: ${c.word}`,
          tags: "מדריך בגרות פעלי הוראה",
          body: `${c.meaning} • דוגמה: ${c.example}`,
          meta: { category: "מדריך בגרות", tab: "practice" } satisfies Partial<SearchHit>,
        });
      }

      // 8) Uploaded summaries
      for (const s of summaries) {
        docs.push({
          id: `sum-${s.id}`,
          title: s.title,
          tags: "סיכום קובץ",
          body: s.originalFilename,
          meta: { category: "סיכום", tab: "summaries" } satisfies Partial<SearchHit>,
        });
      }

      // 9) All 11+ bundled & imported Bagrut exams
      for (const e of exams) {
        docs.push({
          id: `ex-${e.id}`,
          title: e.title,
          tags: `בגרות שאלון 043381 ${e.year}`,
          body: `בחינת בגרות ${e.year} ${e.partsBreakdown || ""}`,
          meta: { category: "בגרות", tab: "practice" } satisfies Partial<SearchHit>,
        });
      }

      // 10) Quiz questions
      for (const item of questions) {
        docs.push({
          id: `q-${item.id}`,
          title: item.question.slice(0, 95),
          tags: `שאלה יחידה ${item.unitId} ${item.subchapterId || ""}`,
          body: `${item.question} ${item.explanation}`,
          meta: {
            category: "שאלה",
            tab: "practice",
            unitId: item.unitId,
            subchapterId: item.subchapterId,
          } satisfies Partial<SearchHit>,
        });
      }

      engine.addAll(docs);
      searchEngineRef.current = { version, engine };
    }

    const rawResults = searchEngineRef.current.engine.search(q, 80);
    const hits: SearchHit[] = [];
    for (const r of rawResults) {
      const m = (r.doc.meta || {}) as Partial<SearchHit>;
      const hit: SearchHit = {
        id: r.doc.id,
        category: m.category || "תת-פרק",
        title: r.doc.title,
        subtitle: r.snippet || r.doc.tags || "",
        tab: m.tab || "summaries",
        unitId: m.unitId,
        subchapterId: m.subchapterId,
        isDone: m.isDone,
        isWeak: m.isWeak,
        matchedTerms: r.matchedTerms,
      };
      if (filter === "bookmarks" && !bookmarks.has(hit.id)) continue;
      if (filter === "done" && !hit.isDone) continue;
      if (filter === "weak" && !hit.isWeak) continue;
      hits.push(hit);
      if (hits.length >= 30) break;
    }
    return hits;
  }, [deferredQuery, filter, defaultBrowseHits, cards, questions, summaries, exams, bookmarks, player, subchapterDoneBy, unitMasteryMap]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [deferredQuery, filter]);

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
      case "טבלת השוואה":
        return Table2;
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
            placeholder={`חפש בכל 4 הקורסים (29 יחידות), 80 סיכומי התא, 59 מוקשים, בגרויות, 8 טבלאות ו-${SEED_FLASHCARDS.length} כרטיסיות...`}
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => startFilterTransition(() => setFilter(c.id))}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  filter === c.id
                    ? "btn-brand"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {c.label}
              </button>
            ))}
            {(filter !== "all" || query.trim().length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  startFilterTransition(() => setFilter("all"));
                }}
                className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200 cursor-pointer"
              >
                נקה סינון
              </button>
            )}
          </div>
          <span className="text-[10px] font-bold text-slate-400">
            אינדקס חכם (MiniSearch) • סובלנות לטעויות הקלדה
          </span>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {(() => {
            const secretCards = matchSecretSearchCards(deferredQuery);
            if (secretCards.length === 0) return null;
            return (
              <div className="mb-2 space-y-1.5">
                {secretCards.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-amber-300/80 bg-amber-50/90 px-3.5 py-2.5 text-right dark:border-amber-700/60 dark:bg-amber-950/35"
                  >
                    <div className="text-xs font-black text-amber-900 dark:text-amber-200">{sc.title}</div>
                    <p className="mt-0.5 text-[11.5px] font-medium text-amber-800 dark:text-amber-100">{sc.subtitle}</p>
                  </div>
                ))}
              </div>
            );
          })()}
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
                  className={`cv-auto flex w-full cursor-pointer items-start gap-3 rounded-xl px-3.5 py-2.5 text-right transition ${
                    active ? "bg-brand-soft" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        <HighlightedText text={hit.title} terms={hit.matchedTerms} />
                      </span>
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {hit.category}
                      </span>
                      {hit.isDone && (
                        <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          הושלם
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      <HighlightedText text={hit.subtitle} terms={hit.matchedTerms} />
                    </p>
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
