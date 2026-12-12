"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, BrainCircuit, Layers, BookOpenText, GraduationCap, FlaskConical, BookMarked } from "lucide-react";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { COMMAND_WORDS } from "@/lib/bagrut-guide";
import { NavTab, QuizQuestion, SummaryItem } from "@/types/app";

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  onJump: (tab: NavTab, unitId?: number) => void;
}

interface SearchHit {
  id: string;
  category: "יחידה" | "שאלה" | "כרטיסייה" | "סיכום" | "בגרות" | "מעבדה" | "מדריך בגרות";
  title: string;
  subtitle: string;
  tab: NavTab;
  unitId?: number;
}

const LAB_ENTRIES: Array<{ title: string; keywords: string }> = [
  { title: "מעבדת אנזימים: טמפרטורה, pH ודנטורציה", keywords: "אנזים דנטורציה טמפרטורה pH קטלאז אתר פעיל גורם מגביל" },
  { title: "מעבדת אוסמוזה, פלזמוליזה, טורגור והמוליזה", keywords: "אוסמוזה פלזמוליזה טורגור המוליזה היפוטוני היפרטוני קרום" },
  { title: "אטלס איורים: קרום התא, פוספוליפידים ואנזימים", keywords: "קרום פוספוליפיד מודל פסיפס נוזלי תא דם אדום תא צמח" },
];

export default function QuickSearchModal({ open, onClose, onJump }: QuickSearchModalProps) {
  const [query, setQuery] = useState("");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [cards, setCards] = useState<Array<{ id: string; unitId: number; term: string; definition: string }>>([]);
  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [exams, setExams] = useState<Array<{ id: string; title: string; year: string }>>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIdx(0);
    setTimeout(() => inputRef.current?.focus(), 20);

    void Promise.all([
      fetch("/api/questions").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/flashcards").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/summaries").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/exams").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([qJ, fJ, sJ, eJ]) => {
        if (qJ?.questions) setQuestions(qJ.questions);
        if (fJ?.cards) setCards(fJ.cards);
        if (sJ?.summaries) setSummaries(sJ.summaries);
        if (eJ?.exams) setExams(eJ.exams);
      })
      .catch(() => undefined);
  }, [open]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    // Units
    for (const u of CAMPUS_IL_UNITS) {
      const hay = `${u.id} ${u.title} ${u.shortTitle} ${u.focusTopics.join(" ")}`.toLowerCase();
      if (!q || hay.includes(q)) {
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

    if (!q) return hits.slice(0, 8);

    // Labs
    for (const l of LAB_ENTRIES) {
      if (`${l.title} ${l.keywords}`.toLowerCase().includes(q)) {
        hits.push({ id: `lab-${l.title}`, category: "מעבדה", title: l.title, subtitle: "מעבדה וירטואלית ואיורים", tab: "tutor" });
      }
    }

    // Command words
    for (const c of COMMAND_WORDS) {
      if (`${c.word} ${c.meaning} ${c.example}`.toLowerCase().includes(q)) {
        hits.push({ id: `cmd-${c.word}`, category: "מדריך בגרות", title: `מילת הוראה: ${c.word}`, subtitle: c.meaning, tab: "practice" });
      }
    }

    // Flashcards
    for (const c of cards) {
      if (`${c.term} ${c.definition}`.toLowerCase().includes(q)) {
        hits.push({
          id: `fc-${c.id}`,
          category: "כרטיסייה",
          title: c.term,
          subtitle: `יחידה ${c.unitId} • ${c.definition.slice(0, 75)}`,
          tab: "practice",
          unitId: c.unitId,
        });
      }
    }

    // Summaries
    for (const s of summaries) {
      if (`${s.title} ${s.originalFilename}`.toLowerCase().includes(q)) {
        hits.push({ id: `sum-${s.id}`, category: "סיכום", title: s.title, subtitle: s.originalFilename, tab: "summaries" });
      }
    }

    // Exams
    for (const e of exams) {
      if (`${e.title} ${e.year}`.toLowerCase().includes(q)) {
        hits.push({ id: `ex-${e.id}`, category: "בגרות", title: e.title, subtitle: `בחינת בגרות ${e.year}`, tab: "practice" });
      }
    }

    // Questions
    for (const item of questions) {
      if (`${item.question} ${item.explanation}`.toLowerCase().includes(q)) {
        hits.push({
          id: `q-${item.id}`,
          category: "שאלה",
          title: item.question.slice(0, 95),
          subtitle: `יחידה ${item.unitId} • ${item.explanation.slice(0, 70)}`,
          tab: "practice",
          unitId: item.unitId,
        });
      }
    }

    return hits.slice(0, 18);
  }, [query, cards, summaries, exams, questions]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!open) return null;

  const iconFor = (cat: SearchHit["category"]) => {
    switch (cat) {
      case "שאלה":
        return BrainCircuit;
      case "כרטיסייה":
        return Layers;
      case "סיכום":
        return BookOpenText;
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
      onJump(hit.tab, hit.unitId);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="חיפוש מהיר גלובלי"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-[10vh] backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0f172a]"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-5 w-5 text-teal-600" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חפש מושג (למשל: דנטורציה, אוסמוזה, אנזים, גורם מגביל, 2024)..."
            className="flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-slate-400"
          />
          <kbd className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500 sm:inline dark:border-slate-700 dark:bg-slate-800">
            ESC
          </kbd>
          <button type="button" onClick={onClose} aria-label="סגור חיפוש" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">לא נמצאו תוצאות עבור ״{query}״.</p>
          ) : (
            results.map((hit, idx) => {
              const Icon = iconFor(hit.category);
              const active = idx === selectedIdx;
              return (
                <button
                  key={hit.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    onJump(hit.tab, hit.unitId);
                    onClose();
                  }}
                  className={`flex w-full items-start gap-3 rounded-xl px-3.5 py-2.5 text-right transition cursor-pointer ${
                    active ? "bg-teal-50 dark:bg-teal-950/50" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">{hit.title}</span>
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {hit.category}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{hit.subtitle}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
