"use client";
import { aiFetch } from "@/lib/ai-client";
import { downloadAsWordDoc, getGuyAiExamUrl } from "@/lib/guyai-links";

import React, { useCallback, useEffect, useState } from "react";
import {
  GraduationCap,
  Upload,
  Sparkles,
  Eye,
  EyeOff,
  Send,
  Loader2,
  Trash2,
  ExternalLink,
  FileText,
  Lightbulb,
  ListChecks,
  Download,
  Search,
  RefreshCw,
  CheckCircle2,
  PenLine,
} from "lucide-react";
import MiniMarkdown from "./MiniMarkdown";
import { useUiFeedback } from "./UiFeedback";
import PuterConnectBanner from "./PuterConnectBanner";
import { EXAM_043381_PARTS } from "@/lib/bagrut-knowledge";
import { dedupFetchJson, invalidateCache, readCache } from "@/lib/client-cache";

interface ExamItem {
  id: string;
  title: string;
  year: string;
  hebrewYear?: string;
  moed: string;
  moedLabel?: string;
  mimeType: string;
  hasRubric: boolean;
  analysis: string;
  hasSolution: boolean;
  officialUrl: string;
  teachersCenterUrl?: string;
  extraLinks?: Array<{ label: string; url: string }>;
  partsBreakdown?: string;
  questionCount?: number;
  isBundled?: boolean;
  isTextOnlyPractice?: boolean;
  uploaderName: string;
  fileUrl: string;
  rubricUrl: string;
}

interface SearchHit {
  examId: string;
  title: string;
  year: string;
  moed: string;
  questionNumber: string;
  snippet: string;
}

type Tab = "view" | "hint" | "solution" | "analysis" | "solver";
interface ChatMsg {
  role: "user" | "assistant";
  text: string;
}

async function postJson(url: string, payload: Record<string, unknown>) {
  const res = await aiFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "שגיאה");
  return json;
}

const PART_A_CHIPS = Array.from({ length: 20 }, (_, i) => String(i + 1));
const PART_BC_CHIPS = Array.from({ length: 9 }, (_, i) => String(i + 21));

export default function ExamsModule({ player, aiConfigured }: { player: string; aiConfigured: boolean }) {
  const { confirm, toast } = useUiFeedback();
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<Tab>("hint");
  const [splitScreen, setSplitScreen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Cross-exam topic search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Upload
  const [showUpload, setShowUpload] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [rubric, setRubric] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);

  // Import 2025–2026 text/file exam straight to biohq_state
  const [showImportText, setShowImportText] = useState(false);
  const [importYear, setImportYear] = useState("2025");
  const [importMoed, setImportMoed] = useState("קיץ");
  const [importTitle, setImportTitle] = useState("");
  const [importText, setImportText] = useState("");
  const [importingText, setImportingText] = useState(false);

  // Specific Question quick-work bar ("שאלה 11")
  const [qRef, setQRef] = useState("11");
  const [quickResult, setQuickResult] = useState<{ title: string; markdown: string } | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [studentTry, setStudentTry] = useState("");

  // Hint chat
  const [chatByExam, setChatByExam] = useState<Record<string, ChatMsg[]>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // Solution / analysis
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [solutions, setSolutions] = useState<Record<string, string>>({});
  const [analyzingId, setAnalyzingId] = useState("");

  // GuyAI-style full exam question extractor & per-question solver
  const [extractedQs, setExtractedQs] = useState<Array<{ number: string; text: string; type: "mc" | "open"; options?: string[] }>>([]);
  const [perQSolutions, setPerQSolutions] = useState<Record<string, string>>({});
  const [extractBusy, setExtractBusy] = useState(false);
  const [solvingNum, setSolvingNum] = useState<string | null>(null);
  const [solvingAll, setSolvingAll] = useState(false);
  const [adhocFileUrl, setAdhocFileUrl] = useState<string | null>(null);
  const [adhocFileName, setAdhocFileName] = useState<string>("");
  const [examDetail, setExamDetail] = useState<{
    id: string;
    questions: Array<{ number: string; text: string }>;
    part3Passage?: string;
    fullText?: string;
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const load = useCallback(async (forceFresh = false) => {
    const cached = !forceFresh ? readCache<{ exams?: ExamItem[] }>("exams_list_v1") : null;
    if (cached?.exams && cached.exams.length > 0) {
      setExams(cached.exams);
      setSelectedId((cur) => (cur && cached.exams!.some((e) => e.id === cur) ? cur : cached.exams![0]?.id || ""));
      setLoading(false);
    }
    try {
      if (forceFresh) invalidateCache("exams_list_v1");
      const json = await dedupFetchJson<{ exams?: ExamItem[] }>("/api/exams", {
        cacheKey: "exams_list_v1",
        forceFresh,
      });
      const list: ExamItem[] = json.exams || [];
      setExams(list);
      setSelectedId((cur) => (cur && list.some((e) => e.id === cur) ? cur : list[0]?.id || ""));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedId) {
      setExamDetail(null);
      return;
    }
    let alive = true;
    setLoadingDetail(true);
    fetch(`/api/exams/${encodeURIComponent(selectedId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive) return;
        if (j && Array.isArray(j.questions)) {
          setExamDetail({
            id: selectedId,
            questions: j.questions,
            part3Passage: j.part3Passage || "",
            fullText: j.fullText || "",
          });
        } else {
          setExamDetail(null);
        }
      })
      .catch(() => {
        if (alive) setExamDetail(null);
      })
      .finally(() => {
        if (alive) setLoadingDetail(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedId]);

  const selected = exams.find((e) => e.id === selectedId);
  const chat = chatByExam[selectedId] || [];

  const handleCrossExamSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/exams/search?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      setSearchHits(json.hits || []);
    } finally {
      setSearching(false);
    }
  };

  const analyze = async (exam: ExamItem) => {
    setAnalyzingId(exam.id);
    setBanner(null);
    try {
      await postJson("/api/ai/exam", { action: "analyze", examId: exam.id });
      await load();
      setBanner({ type: "ok", text: `ה-AI ניתח את "${exam.title}" ושמר את הניתוח.` });
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "הניתוח נכשל." });
    } finally {
      setAnalyzingId("");
    }
  };

  const clearCacheAndReanalyze = async () => {
    if (!selected) return;
    setAnalyzingId(selected.id);
    setBanner(null);
    try {
      await postJson("/api/ai/exam", { action: "clear_cache", examId: selected.id });
      setSolutions((p) => {
        const copy = { ...p };
        delete copy[selected.id];
        return copy;
      });
      await analyze(selected);
      setTab("analysis");
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "שגיאה בניקוי מטמון." });
      setAnalyzingId("");
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setBanner({ type: "err", text: "בחרו קובץ בגרות (PDF או תמונה)." });
      return;
    }
    setUploading(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (rubric) fd.append("rubric", rubric);
      fd.append("title", title.trim());
      fd.append("uploaderName", player);
      const res = await fetch("/api/exams", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "ההעלאה נכשלה.");
      setFile(null);
      setRubric(null);
      setTitle("");
      setShowUpload(false);
      await load();
      setSelectedId(json.exam.id);
      setBanner({ type: "ok", text: "הבגרות הועלתה, הטקסט אונדקס, וה-AI מנתח אותה..." });
      await analyze(json.exam);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "שגיאה בהעלאה." });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (exam: ExamItem) => {
    const ok = await confirm({
      title: "מחיקת בגרות",
      message: `למחוק את "${exam.title}" מהמאגר?`,
      confirmLabel: "מחק",
      danger: true,
    });
    if (!ok) return;
    await fetch(`/api/exams/${exam.id}`, { method: "DELETE" });
    toast("הבגרות הוסרה", "info");
    await load();
  };

  const sendHint = async (text?: string, overrideQ?: string) => {
    if (!selected) return;
    const targetQ = (overrideQ ?? qRef).trim();
    if (!targetQ) {
      setBanner({ type: "err", text: 'בחרו או הקלידו מספר שאלה (למשל: "11" או "23 ב").' });
      return;
    }
    const userText = (text ?? msg).trim() || `תן לי רמז ממוקד לשאלה ${targetQ}.`;
    const history = chat;
    setChatByExam((p) => ({ ...p, [selected.id]: [...history, { role: "user", text: `[שאלה ${targetQ}] ${userText}` }] }));
    setMsg("");
    setBusy(true);
    setBanner(null);
    try {
      const json = await postJson("/api/ai/exam", {
        action: "hint",
        examId: selected.id,
        question: targetQ,
        message: userText,
        history,
      });
      setChatByExam((p) => ({
        ...p,
        [selected.id]: [...(p[selected.id] || []), { role: "assistant", text: json.reply }],
      }));
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "שגיאת AI." });
    } finally {
      setBusy(false);
    }
  };

  const handleQuickSolveQuestion = async () => {
    if (!selected || !qRef.trim()) return;
    setQuickBusy(true);
    setBanner(null);
    try {
      const json = await postJson("/api/ai/exam", {
        action: "solution",
        examId: selected.id,
        question: qRef.trim(),
      });
      setQuickResult({ title: `פתרון מלא – שאלה ${qRef.trim()}`, markdown: json.solution });
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "שגיאה בפתרון השאלה." });
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickCheckAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !qRef.trim() || !studentTry.trim()) return;
    setQuickBusy(true);
    setBanner(null);
    try {
      const json = await postJson("/api/ai/exam", {
        action: "check_answer",
        examId: selected.id,
        question: qRef.trim(),
        studentAnswer: studentTry.trim(),
      });
      setQuickResult({ title: `בדיקת התשובה שלך – שאלה ${qRef.trim()}`, markdown: json.feedback });
    } catch (e2) {
      setBanner({ type: "err", text: e2 instanceof Error ? e2.message : "שגיאה בבדיקה." });
    } finally {
      setQuickBusy(false);
    }
  };

  const revealSolution = async (refresh = false) => {
    if (!selected) return;
    setRevealed((p) => ({ ...p, [selected.id]: true }));
    if (selected.hasRubric && !refresh) return;
    if (solutions[selected.id] && !refresh) return;
    setBusy(true);
    setBanner(null);
    try {
      const json = await postJson("/api/ai/exam", { action: "solution", examId: selected.id, refresh });
      setSolutions((p) => ({ ...p, [selected.id]: json.solution }));
      await load();
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "שגיאת AI." });
    } finally {
      setBusy(false);
    }
  };

  const handleExtractQuestions = async (refresh = false) => {
    if (!selected && !adhocFileUrl) return;
    setExtractBusy(true);
    setBanner(null);
    try {
      const payload = adhocFileUrl
        ? { action: "extract_exam_questions", fileDataUrl: adhocFileUrl }
        : { action: "extract_exam_questions", examId: selected!.id, refresh };
      const json = await postJson("/api/ai/solve", payload);
      setExtractedQs(json.questions || []);
      if (json.perQuestion) setPerQSolutions(json.perQuestion);
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "שגיאה בחילוץ השאלות." });
    } finally {
      setExtractBusy(false);
    }
  };

  const handleSolveOne = async (q: { number: string; text: string; type: "mc" | "open"; options?: string[] }) => {
    setSolvingNum(q.number);
    setBanner(null);
    try {
      const json = await postJson("/api/ai/solve", {
        action: "solve_single_question",
        examId: adhocFileUrl ? undefined : selectedId || undefined,
        number: q.number,
        text: q.text,
        type: q.type,
        options: q.options,
      });
      setPerQSolutions((prev) => ({ ...prev, [q.number]: json.solution }));
    } catch (e) {
      setBanner({ type: "err", text: e instanceof Error ? e.message : "שגיאה בפתרון השאלה." });
    } finally {
      setSolvingNum(null);
    }
  };

  const handleSolveAll = async () => {
    setSolvingAll(true);
    for (const q of extractedQs) {
      if (perQSolutions[q.number]) continue;
      await handleSolveOne(q);
    }
    setSolvingAll(false);
  };

  const handleAdhocUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) {
      setBanner({ type: "err", text: "הקובץ גדול מ-15MB." });
      return;
    }
    setAdhocFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => {
      setAdhocFileUrl(String(reader.result || ""));
      setExtractedQs([]);
      setPerQSolutions({});
    };
    reader.readAsDataURL(f);
    e.target.value = "";
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "view", label: "צפייה בשאלון", icon: FileText },
    { id: "hint", label: "רמז סוקרטי", icon: Lightbulb },
    { id: "solution", label: "פתרון מלא", icon: Eye },
    { id: "solver", label: "שאלה-שאלה (GuyAI)", icon: Sparkles },
    { id: "analysis", label: "ניתוח AI", icon: ListChecks },
  ];

  return (
    <div className="space-y-5">
      <header className="rounded-3xl border border-white/70 bg-white/85 p-5 shadow-xs backdrop-blur dark:border-slate-800 dark:bg-[#111c2e]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">עמדת בגרויות חכמה (043381)</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                מאגר בגרויות 2018–2024 מאונדקס בטקסט מלא • שקלול רשמי: חלק א׳ 32 • חלק ב׳ 35 • חלק ג׳ 18 • חלק ד׳ 15 נק׳
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowImportText((v) => !v);
                setShowUpload(false);
              }}
              className="btn-gold inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
            >
              <Sparkles className="h-4 w-4" /> ייבוא שאלון 2025 / 2026
            </button>
            <button
              type="button"
              onClick={() => {
                setShowUpload((v) => !v);
                setShowImportText(false);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
            >
              <Upload className="h-4 w-4" /> העלאת PDF / תמונה
            </button>
            <a
              href="https://meyda.education.gov.il/bagmgr/default.html"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ExternalLink className="h-4 w-4" /> משרד החינוך
            </a>
          </div>
        </div>

        {/* 180-Minute Exam Time-Budget Bar */}
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          {EXAM_043381_PARTS.map((p) => (
            <div
              key={p.partNumber}
              title={p.strategyTip}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] dark:border-slate-700 dark:bg-[#172338]"
            >
              <div className="flex items-center justify-between font-extrabold text-slate-900 dark:text-white">
                <span>פרק {p.partNumber} ({p.maxPoints} נק׳)</span>
                <span className="text-brand tabular-nums">⏱ {p.recommendedMinutes} דק׳</span>
              </div>
              <p className="mt-0.5 truncate text-slate-500 dark:text-slate-400">{p.strategyTip}</p>
            </div>
          ))}
        </div>

        {/* Cross-Exam Keyword Search */}
        <form onSubmit={handleCrossExamSearch} className="mt-3 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="חפש מושג בכל הבגרויות (למשל: אנזים, אוסמוזה, ADH, פירמידה, ATP)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-teal-700 cursor-pointer"
          >
            {searching ? "מחפש..." : "חפש בכל השנים"}
          </button>
          {searchHits.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchHits([]);
                setSearchQuery("");
              }}
              className="text-xs font-bold text-slate-500 underline cursor-pointer"
            >
              נקה
            </button>
          )}
        </form>

        {searchHits.length > 0 && (
          <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-teal-200 bg-teal-50/40 p-3 dark:border-teal-900 dark:bg-teal-950/20">
            <p className="text-[11px] font-extrabold text-teal-800 dark:text-teal-300">
              נמצאו {searchHits.length} שאלות מתאימות (לחץ כדי לקפוץ מיד לשאלה):
            </p>
            {searchHits.map((h, i) => (
              <button
                key={`${h.examId}-${h.questionNumber}-${i}`}
                type="button"
                onClick={() => {
                  setSelectedId(h.examId);
                  setQRef(h.questionNumber);
                  setQuickResult(null);
                  setTab("view");
                  setSearchHits([]);
                }}
                className="block w-full rounded-xl border border-white bg-white/90 px-3 py-2 text-right text-xs transition hover:border-teal-400 dark:border-slate-800 dark:bg-slate-900 cursor-pointer"
              >
                <span className="font-extrabold text-teal-700 dark:text-teal-300">
                  {h.year} (מועד {h.moed}) • שאלה {h.questionNumber}:
                </span>{" "}
                <span className="text-slate-600 dark:text-slate-300">{h.snippet}</span>
              </button>
            ))}
          </div>
        )}

        {!aiConfigured && (
          <p className="mt-3 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            ניתן להפעיל מנוע AI חינמי (בלי מפתח) דרך חלון הגדרות המנוע.
          </p>
        )}

        {showImportText && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (importText.trim().length < 20) {
                setBanner({ type: "err", text: "נא להדביק נוסח שאלון (לפחות 20 תווים) או לבחור קובץ טקסט." });
                return;
              }
              setImportingText(true);
              setBanner(null);
              try {
                const res = await fetch("/api/exams", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "import_text",
                    year: importYear,
                    moed: importMoed,
                    title: importTitle.trim(),
                    textContent: importText,
                    uploaderName: player,
                  }),
                });
                const json = await res.json();
                if (!res.ok) throw new Error(json.error || "שגיאה בייבוא השאלון.");
                setShowImportText(false);
                setImportText("");
                setImportTitle("");
                setBanner({ type: "ok", text: `השאלון "${json.exam?.title || ""}" יובא ונשמר בענן לכל הקבוצה!` });
                await load();
              } catch (err) {
                setBanner({ type: "err", text: err instanceof Error ? err.message : "שגיאה בייבוא." });
              } finally {
                setImportingText(false);
              }
            }}
            className="mt-4 space-y-3 rounded-2xl border border-amber-300/80 bg-amber-50/50 p-4 dark:border-amber-800/60 dark:bg-amber-950/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-amber-900 dark:text-amber-200">
                ייבוא שאלון בגרות חדש (2025 / 2026) — נשמר בענן וזמין מיד לכל הקבוצה
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200">
                <Upload className="h-3.5 w-3.5" />
                <span>טען קובץ טקסט (.txt/.md)</span>
                <input
                  type="file"
                  accept=".txt,.md"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const txt = await f.text();
                      setImportText(txt);
                      if (!importTitle) setImportTitle(f.name.replace(/\.(txt|md)$/i, ""));
                    }
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold">
                שנה
                <select
                  value={importYear}
                  onChange={(e) => setImportYear(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#111b2e]"
                >
                  <option value="2025">2025 (תשפ״ה)</option>
                  <option value="2026">2026 (תשפ״ו)</option>
                  <option value="2027">2027 (תשפ״ז)</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                מועד
                <select
                  value={importMoed}
                  onChange={(e) => setImportMoed(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#111b2e]"
                >
                  <option value="קיץ">קיץ</option>
                  <option value="חורף">חורף</option>
                  <option value="ב">מועד ב׳</option>
                  <option value="מתכונת">מתכונת</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                כותרת (לא חובה)
                <input
                  value={importTitle}
                  onChange={(e) => setImportTitle(e.target.value)}
                  placeholder="למשל: בגרות 043381 קיץ 2025"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#111b2e]"
                />
              </label>
            </div>
            <textarea
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="הדבק כאן את טקסט שאלון הבגרות (למשל: 1. ... 2. ... או העלה PDF דרך הכפתור שליד)..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed dark:border-slate-700 dark:bg-[#111b2e]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportText(false)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="submit"
                disabled={importingText}
                className="btn-gold inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-black disabled:opacity-50 cursor-pointer"
              >
                {importingText ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>ייבא ושמור בענן לכל הקבוצה</span>
              </button>
            </div>
          </form>
        )}

        {showUpload && (
          <form onSubmit={handleUpload} className="mt-4 grid gap-3 rounded-2xl border border-brand bg-brand-soft p-4 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              כותרת (לא חובה)
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="למשל: בגרות קיץ תשפ״ה"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-[#111b2e]"
              />
            </label>
            <div className="text-xs font-semibold">
              <div className="mb-1">קובץ השאלון (PDF / תמונה)</div>
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-200">
                <span className="truncate">{file ? file.name : "לא נבחר קובץ"}</span>
                <span className="shrink-0 rounded-lg bg-brand-soft px-2.5 py-1 text-[11px] font-extrabold text-brand">
                  בחר קובץ
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <div className="text-xs font-semibold sm:col-span-2">
              <div className="mb-1">מחוון רשמי (לא חובה)</div>
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-200">
                <span className="truncate">{rubric ? rubric.name : "לא נבחר קובץ"}</span>
                <span className="shrink-0 rounded-lg bg-brand-soft px-2.5 py-1 text-[11px] font-extrabold text-brand">
                  בחר קובץ
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => setRubric(e.target.files?.[0] || null)}
                />
              </label>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={uploading}
                className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                העלה, אנדקס ונתח אוטומטית
              </button>
            </div>
          </form>
        )}
      </header>

      {banner && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm font-medium ${
            banner.type === "ok"
              ? "border-emerald-300 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
              : "border-rose-300 bg-rose-500/15 text-rose-800 dark:text-rose-200"
          }`}
        >
          <span>{banner.text}</span>
          {banner.type === "err" && (
            <PuterConnectBanner
              compact
              forceShow
              onConnected={() => setBanner({ type: "ok", text: "ה-AI החינמי הופעל! אפשר ללחוץ שוב על הפעולה." })}
            />
          )}
        </div>
      )}

      <PuterConnectBanner message="רוצה רמזים, פתרונות לפי מחוון ובדיקת תשובות על שאלות הבגרות בחינם?" />

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-[17rem_1fr]">
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-2xl bg-white/80 dark:bg-[#111b2e]" />
            ))}
          </div>
          <div className="h-[60vh] animate-pulse rounded-3xl bg-white/80 dark:bg-[#111b2e]" />
        </div>
      ) : exams.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/70 p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111b2e]/70">
          אין בגרויות זמינות.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[16rem_1fr]">
          {/* Exam list */}
          <aside className="space-y-2 lg:max-h-[82vh] lg:overflow-y-auto lg:pl-1">
            {exams.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setSelectedId(ex.id);
                  setQuickResult(null);
                  if (!splitScreen) setTab("view");
                }}
                className={`cv-auto w-full rounded-2xl border p-3.5 text-right transition cursor-pointer ${
                  ex.id === selectedId
                    ? "border-brand bg-white shadow-md dark:bg-[#111b2e]"
                    : "border-white/70 bg-white/60 hover:border-brand hover:bg-white dark:border-white/10 dark:bg-[#111b2e]/70"
                }`}
              >
                <p className="text-sm font-bold text-slate-900 dark:text-white">{ex.title}</p>
                <p className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                  {ex.hebrewYear && (
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-brand">{ex.hebrewYear}</span>
                  )}
                  {typeof ex.questionCount === "number" && ex.questionCount > 0 && (
                    <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-teal-800 dark:text-teal-200 tabular-nums">
                      {ex.questionCount} שאלות
                    </span>
                  )}
                  {ex.analysis && <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-sky-800 dark:text-sky-200">נותח</span>}
                  {ex.hasRubric && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-800 dark:text-emerald-200">מחוון</span>}
                  {ex.hasSolution && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-800 dark:text-amber-200">פתרון שמור</span>}
                </p>
              </button>
            ))}
          </aside>

          {/* Split-Screen Bagrut Workspace */}
          {selected && (
            <section className="min-w-0 space-y-4 rounded-3xl border border-white/70 bg-white/90 p-4 shadow-xs backdrop-blur sm:p-5 dark:border-white/10 dark:bg-[#111b2e]">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{selected.title}</h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selected.officialUrl && (
                      <a
                        href={selected.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-500/20 dark:border-emerald-800 dark:text-emerald-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> טופס משרד החינוך
                      </a>
                    )}
                    {selected.teachersCenterUrl && (
                      <a
                        href={selected.teachersCenterUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-500/10 px-2.5 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-500/20 dark:border-sky-800 dark:text-sky-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> מרכז מורי הביולוגיה
                      </a>
                    )}
                    {selected.extraLinks?.map((lnk) => (
                      <a
                        key={lnk.url}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <ExternalLink className="h-3 w-3" /> {lnk.label}
                      </a>
                    ))}
                  </div>
                </div>
                {selected.partsBreakdown && (
                  <div className="rounded-xl border border-brand/20 bg-brand-soft/60 px-3 py-1.5 text-[11px] font-bold text-brand">
                    {selected.partsBreakdown}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSplitScreen((v) => !v)}
                    className={`hidden lg:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                      splitScreen
                        ? "btn-brand border-transparent"
                        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200"
                    }`}
                  >
                    <span>{splitScreen ? "שולחן מפוצל פעיל ✓" : "הפעל שולחן מפוצל"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={analyzingId === selected.id}
                    onClick={() => void clearCacheAndReanalyze()}
                    title="נתח מחדש עם AI"
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-500/25 dark:border-amber-800 dark:text-amber-200 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${analyzingId === selected.id ? "animate-spin" : ""}`} />
                    <span>נתח מחדש</span>
                  </button>
                  <a
                    href={getGuyAiExamUrl(selected.year, selected.moed).url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-500/20 dark:border-indigo-800 dark:text-indigo-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> GuyAI ↗
                  </a>
                  <a
                    href={`${selected.fileUrl}?download=1`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-brand dark:border-slate-700 dark:text-slate-300"
                  >
                    <Download className="h-3.5 w-3.5" /> הורדה
                  </a>
                  <a
                    href={selected.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-brand dark:border-slate-700 dark:text-slate-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> בחלון חדש
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(selected)}
                    title="מחיקה"
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Main Split Grid: 55% Built-in Questions / Viewer Pane (Right in RTL) + 45% AI & Question Bar Pane (Left) */}
              <div className={splitScreen ? "grid min-w-0 gap-4 lg:grid-cols-12" : "space-y-4"}>
                {splitScreen && (
                  <div className="hidden min-w-0 lg:block lg:col-span-7">
                    {selected.mimeType.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selected.fileUrl} alt={selected.title} className="max-h-[76vh] w-full rounded-2xl object-contain" />
                    ) : !selected.isBundled && !selected.isTextOnlyPractice && selected.fileUrl.startsWith("/api/") ? (
                      <iframe
                        src={selected.fileUrl}
                        title={selected.title}
                        className="h-[76vh] w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-700"
                      />
                    ) : (
                      <div className="flex h-[76vh] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#0b1322]">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                            תצוגת שאלות מובנית ({examDetail?.questions.length ?? selected.questionCount ?? 0} שאלות)
                          </span>
                          {selected.officialUrl && (
                            <a
                              href={selected.officialUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> פתח PDF רשמי בחלון חדש
                            </a>
                          )}
                        </div>
                        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs leading-relaxed">
                          {loadingDetail ? (
                            <p className="py-8 text-center text-slate-400">טוען שאלות השאלון...</p>
                          ) : examDetail && examDetail.questions.length > 0 ? (
                            <>
                              {examDetail.part3Passage && (
                                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-slate-800 dark:border-indigo-900 dark:bg-indigo-950/30 dark:text-slate-100">
                                  <div className="mb-1 text-[11px] font-black text-indigo-800 dark:text-indigo-200">קטע אנסין (פרק ג׳)</div>
                                  <p>{examDetail.part3Passage}</p>
                                </div>
                              )}
                              {examDetail.questions.map((q) => (
                                <div
                                  key={q.number}
                                  className={`rounded-xl border p-3 transition ${
                                    qRef.trim() === q.number
                                      ? "border-brand bg-brand-soft"
                                      : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50"
                                  }`}
                                >
                                  <div className="mb-1 flex items-center justify-between gap-2">
                                    <span className="font-black text-brand">שאלה {q.number}</span>
                                    <button
                                      type="button"
                                      onClick={() => setQRef(q.number)}
                                      className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold hover:border-brand dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                                    >
                                      בחר לתרגול
                                    </button>
                                  </div>
                                  <div className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">{q.text}</div>
                                </div>
                              ))}
                            </>
                          ) : (
                            <div className="py-10 text-center text-slate-500">
                              <p>לא נמצא טקסט שאלות מוטמע — ניתן לפתוח את קובץ ה-PDF הרשמי למעלה בחלון חדש.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className={splitScreen ? "min-w-0 space-y-3 lg:col-span-5" : "min-w-0 space-y-4"}>
                  {/* SPECIFIC QUESTION SELECTOR BAR ("שאלה 11") */}
                  <div className="space-y-2.5 rounded-2xl border border-brand bg-brand-soft p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-brand">
                        🎯 בחר שאלה ({examDetail?.questions.length ?? selected.questionCount ?? 0} שאלות זמינות בשאלון)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">שאלה:</span>
                        <input
                          type="text"
                          value={qRef}
                          onChange={(e) => setQRef(e.target.value)}
                          placeholder="11 או 23ב"
                          className="w-20 rounded-lg border border-brand bg-white px-2 py-1 text-center text-xs font-extrabold tabular-nums dark:bg-[#111b2e]"
                        />
                      </div>
                    </div>

                    {/* Clickable Chips: Part A (1-20) & Part B/C (21-29) */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="ml-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">פרק א׳:</span>
                        {PART_A_CHIPS.map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              setQRef(num);
                              setQuickResult(null);
                            }}
                            className={`h-6 min-w-6 rounded-md px-1.5 text-[11px] font-bold tabular-nums transition cursor-pointer ${
                              qRef.trim() === num
                                ? "btn-brand"
                                : "bg-white text-slate-700 hover:bg-brand-soft dark:bg-[#111b2e] dark:text-slate-300"
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="ml-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">פרק ב׳/ג׳:</span>
                        {PART_BC_CHIPS.map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => {
                              setQRef(num);
                              setQuickResult(null);
                            }}
                            className={`h-6 min-w-6 rounded-md px-1.5 text-[11px] font-bold tabular-nums transition cursor-pointer ${
                              qRef.trim() === num
                                ? "bg-indigo-600 text-white"
                                : "bg-white text-slate-700 hover:bg-indigo-500/15 dark:bg-[#111b2e] dark:text-slate-300"
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 3 Quick Action Buttons */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy || !qRef.trim()}
                        onClick={() => {
                          setTab("hint");
                          void sendHint(`תן לי רמז ממוקד לשאלה ${qRef.trim()} בלי לגלות את התשובה.`, qRef.trim());
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-white hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                      >
                        <Lightbulb className="h-3.5 w-3.5" /> רמז לשאלה {qRef || "..."}
                      </button>
                      <button
                        type="button"
                        disabled={quickBusy || !qRef.trim()}
                        onClick={() => void handleQuickSolveQuestion()}
                        className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> פתרון לפי מחוון
                      </button>
                      <button
                        type="button"
                        onClick={() => setCheckOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-extrabold text-indigo-800 hover:bg-indigo-50 dark:border-indigo-700 dark:bg-[#111b2e] dark:text-indigo-200 cursor-pointer"
                      >
                        <PenLine className="h-3.5 w-3.5" /> בדוק תשובה שלי
                      </button>
                    </div>

                    {checkOpen && (
                      <form onSubmit={handleQuickCheckAnswer} className="space-y-2 rounded-xl bg-white p-3 dark:bg-[#111b2e]">
                        <textarea
                          rows={3}
                          value={studentTry}
                          onChange={(e) => setStudentTry(e.target.value)}
                          placeholder={`כתוב כאן את התשובה שלך לשאלה ${qRef}...`}
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-700 dark:bg-[#172338]"
                        />
                        <button
                          type="submit"
                          disabled={quickBusy || !studentTry.trim()}
                          className="btn-brand rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {quickBusy ? "בודק לפי מחוון..." : "בדוק תשובה"}
                        </button>
                      </form>
                    )}

                    {quickBusy && (
                      <p className="flex items-center gap-1.5 text-xs font-bold text-brand">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> מעבד את שאלה {qRef}...
                      </p>
                    )}

                    {quickResult && (
                      <div className="max-h-72 overflow-y-auto rounded-2xl border border-brand bg-white p-4 text-xs dark:bg-[#111b2e]">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="font-extrabold text-brand">{quickResult.title}</span>
                          <button type="button" onClick={() => setQuickResult(null)} className="text-slate-400 hover:underline cursor-pointer">
                            סגור
                          </button>
                        </div>
                        <MiniMarkdown text={quickResult.markdown} />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1 rounded-2xl bg-slate-100/80 p-1 dark:bg-[#172338]">
                    {tabs.map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setTab(t.id)}
                          className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold transition cursor-pointer ${
                            t.id === "view" && splitScreen ? "lg:hidden" : ""
                          } ${
                            tab === t.id
                              ? "btn-brand shadow-sm"
                              : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" /> {t.label}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    {tab === "view" &&
                      (selected.mimeType.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={selected.fileUrl} alt={selected.title} className="max-h-[72vh] w-full rounded-2xl object-contain" />
                      ) : !selected.isBundled && !selected.isTextOnlyPractice && selected.fileUrl.startsWith("/api/") ? (
                        <iframe
                          src={selected.fileUrl}
                          title={selected.title}
                          className="h-[72vh] w-full rounded-2xl border border-slate-200 bg-white dark:border-slate-700"
                        />
                      ) : (
                        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-[#0b1322]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold">שאלות מובנות ({examDetail?.questions.length ?? selected.questionCount ?? 0})</span>
                            {selected.officialUrl && (
                              <a
                                href={selected.officialUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white"
                              >
                                <ExternalLink className="h-3.5 w-3.5" /> פתח PDF רשמי בחלון חדש
                              </a>
                            )}
                          </div>
                          {examDetail?.questions.map((q) => (
                            <div key={q.number} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                              <div className="mb-1 font-black text-brand">שאלה {q.number}</div>
                              <div className="whitespace-pre-wrap leading-relaxed">{q.text}</div>
                            </div>
                          ))}
                        </div>
                      ))}

                    {tab === "hint" && (
                      <div className="space-y-3">
                        <div className="max-h-[38vh] space-y-2.5 overflow-y-auto rounded-2xl bg-slate-50 p-3 dark:bg-[#172338]">
                          {chat.length === 0 && (
                            <p className="py-6 text-center text-xs text-slate-400">
                              בחר מספר שאלה למעלה (למשל 11) ולחץ &quot;💡 רמז לשאלה&quot;.
                            </p>
                          )}
                          {chat.map((m, i) => (
                            <div
                              key={i}
                              className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-7 ${
                                m.role === "user"
                                  ? "btn-brand mr-auto whitespace-pre-wrap"
                                  : "ml-auto bg-white text-slate-800 shadow-sm dark:bg-[#111b2e] dark:text-slate-100"
                              }`}
                            >
                              {m.role === "assistant" ? <MiniMarkdown text={m.text} /> : m.text}
                            </div>
                          ))}
                          {busy && (
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                              <Loader2 className="h-3.5 w-3.5 animate-spin" /> ה-AI קורא את השאלה וחושב על רמז...
                            </p>
                          )}
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void sendHint();
                          }}
                          className="flex min-w-0 items-center gap-2"
                        >
                          <input
                            value={msg}
                            onChange={(e) => setMsg(e.target.value)}
                            placeholder={`המשך שיחה על שאלה ${qRef}...`}
                            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-[#172338]"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="btn-brand inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50 cursor-pointer"
                          >
                            <Send className="h-4 w-4" /> שלח
                          </button>
                        </form>
                      </div>
                    )}

                {tab === "solution" && (
                  <div className="space-y-3">
                    {!revealed[selected.id] ? (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center dark:border-amber-900 dark:bg-amber-950/20">
                        <EyeOff className="mx-auto h-8 w-8 text-amber-600" />
                        <p className="mt-2 text-sm font-bold text-amber-900 dark:text-amber-200">ניסיתם קודם לבד?</p>
                        <button
                          type="button"
                          onClick={() => revealSolution()}
                          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
                        >
                          <Eye className="h-4 w-4" /> הצג פתרון מלא לבגרות
                        </button>
                      </div>
                    ) : (
                      <>
                        {selected.hasRubric && (
                          <iframe src={selected.rubricUrl} title="מחוון" className="h-[65vh] w-full rounded-2xl border border-slate-200 bg-white" />
                        )}
                        {busy && (
                          <p className="flex items-center gap-2 py-6 text-sm text-slate-500">
                            <Loader2 className="h-4 w-4 animate-spin" /> ה-AI מכין פתרון מלא מהטקסט של השאלון...
                          </p>
                        )}
                        {solutions[selected.id] && (
                          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                            <MiniMarkdown text={solutions[selected.id]} />
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {tab === "solver" && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs dark:border-indigo-900 dark:bg-indigo-950/30">
                      <div>
                        <p className="font-extrabold text-indigo-900 dark:text-indigo-200">
                          פתרון מבחן שלם בסגנון GuyAI – חילוץ שאלות וייצוא ל-Word
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-2 font-bold text-indigo-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200 cursor-pointer">
                          <span>{adhocFileName ? adhocFileName.slice(0, 18) : "העלה מבחן אחר (PDF/תמונה)"}</span>
                          <input type="file" accept=".pdf,image/*" className="hidden" onChange={handleAdhocUpload} />
                        </label>
                        <button
                          type="button"
                          disabled={extractBusy}
                          onClick={() => handleExtractQuestions(false)}
                          className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                        >
                          {extractBusy ? "מחלץ שאלות..." : "חלץ שאלות מהמבחן"}
                        </button>
                      </div>
                    </div>

                    {extractedQs.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold">חולצו {extractedQs.length} שאלות</span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={solvingAll}
                              onClick={handleSolveAll}
                              className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                            >
                              {solvingAll ? "פותר הכל..." : "פתור את כל השאלות"}
                            </button>
                            {Object.keys(perQSolutions).length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const body = extractedQs
                                    .filter((q) => perQSolutions[q.number])
                                    .map((q) => `## שאלה ${q.number}\n${q.text}\n\n${perQSolutions[q.number]}`)
                                    .join("\n\n---\n\n");
                                  downloadAsWordDoc(`solution-${selected.year || "exam"}.doc`, selected.title, body);
                                }}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" /> Word (.doc)
                              </button>
                            )}
                          </div>
                        </div>

                        {extractedQs.map((q) => (
                          <div key={q.number} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold dark:bg-slate-800">
                                  שאלה {q.number} • {q.type === "mc" ? "רב-ברירה" : "פתוחה"}
                                </span>
                                <p className="mt-1.5 whitespace-pre-wrap text-xs font-semibold leading-relaxed">{q.text}</p>
                              </div>
                              <button
                                type="button"
                                disabled={solvingNum === q.number || solvingAll}
                                onClick={() => handleSolveOne(q)}
                                className="shrink-0 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                              >
                                {solvingNum === q.number ? "פותר..." : perQSolutions[q.number] ? "פתור שוב" : "פתור"}
                              </button>
                            </div>
                            {perQSolutions[q.number] && (
                              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
                                <MiniMarkdown text={perQSolutions[q.number]} />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === "analysis" && (
                  <div className="space-y-3">
                    {selected.analysis ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                        <MiniMarkdown text={selected.analysis} />
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                        <p className="text-xs text-slate-500">עדיין לא נוצר ניתוח לבגרות זו.</p>
                        <button
                          type="button"
                          disabled={analyzingId === selected.id}
                          onClick={() => void analyze(selected)}
                          className="mt-3 rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          {analyzingId === selected.id ? "מנתח..." : "נתח בגרות עם AI"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
