"use client";
import { aiFetch } from "@/lib/ai-client";
import MiniMarkdown from "./MiniMarkdown";
import { downloadAsWordDoc } from "@/lib/guyai-links";

import React, { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import {
  FileText,
  Upload,
  Eye,
  Download,
  Sparkles,
  Trash2,
  X,
  Loader2,
  BookMarked,
  CheckCircle2,
  FlaskConical,
  Layers,
  LineChart,
  BookOpen,
  AlertTriangle,
  MapPin,
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Play,
  Lightbulb,
  Table2,
  Microscope,
} from "lucide-react";
import { CAMPUS_IL_UNITS, getUnitById } from "@/lib/curriculum";
import {
  CELL_COURSE_UNITS,
  CELL_COURSE_UNIT_LIST,
  CELL_SUBCHAPTERS_MAP,
} from "@/lib/cell-course-data";
import { COMMAND_WORDS } from "@/lib/bagrut-guide";
import { BAGRUT_PHRASING_BANK } from "@/lib/phrasing-bank";
import { emitProgressChanged } from "@/lib/progress";
import { PlayerStageEntry, SummaryItem } from "@/types/app";
import BioText from "./BioText";
import { useUiFeedback } from "./UiFeedback";
import { TabLoadingSkeleton } from "./TabSkeleton";

const ComparisonTablesLibrary = dynamic(() => import("./ComparisonTablesLibrary"), {
  loading: () => <TabLoadingSkeleton label="טוען 8 טבלאות השוואה בגרותיות..." />,
});

interface SummariesModuleProps {
  player: string;
  playerStage?: PlayerStageEntry | null;
  onQuestionsGenerated: () => Promise<void>;
  onJumpToPractice?: (unitId: number, subchapterId?: string) => void;
}

function resolveInitialCellPosition(stage?: PlayerStageEntry | null): { unitId: number; subId: string } {
  if (stage?.subchapterId && CELL_SUBCHAPTERS_MAP[stage.subchapterId]) {
    const sc = CELL_SUBCHAPTERS_MAP[stage.subchapterId];
    return { unitId: sc.unitId, subId: sc.id };
  }
  if (stage?.unitId && CELL_COURSE_UNITS[stage.unitId]) {
    const firstSub = Object.keys(CELL_COURSE_UNITS[stage.unitId].subchapters)[0] || `${stage.unitId}.1`;
    return { unitId: stage.unitId, subId: firstSub };
  }
  return { unitId: 1, subId: "1.1" };
}

export default function SummariesModule({
  player,
  playerStage = null,
  onQuestionsGenerated,
  onJumpToPractice,
}: SummariesModuleProps) {
  const { toast, confirm } = useUiFeedback();
  const [, startSubTabTransition] = useTransition();
  const initialPos = resolveInitialCellPosition(playerStage);
  const [subTab, setSubTabRaw] = useState<"campus_cell" | "comparisons" | "library" | "cheatsheet" | "generator" | "phrasing">("campus_cell");
  const setSubTab = (next: "campus_cell" | "comparisons" | "library" | "cheatsheet" | "generator" | "phrasing") => {
    startSubTabTransition(() => setSubTabRaw(next));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [tablesSubMode, setTablesSubMode] = useState<"eight" | "cheatsheet">("eight");
  const [calmReading, setCalmReading] = useState(false);
  const [clozeOn, setClozeOn] = useState(false);
  const [revealedCloze, setRevealedCloze] = useState<Record<string, boolean>>({});
  const [highlights, setHighlights] = useState<Array<{ key: string; subId: string; text: string }>>([]);
  const [showHighlightsBox, setShowHighlightsBox] = useState(false);
  const [cellUnitId, setCellUnitId] = useState<number>(initialPos.unitId);
  const [cellSubId, setCellSubId] = useState<string>(initialPos.subId);
  const [cellSearch, setCellSearch] = useState<string>("");
  const deferredCellSearch = useDeferredValue(cellSearch);
  const [navExpanded, setNavExpanded] = useState<boolean>(false);
  const [markingDone, setMarkingDone] = useState<boolean>(false);
  const [markedDoneMap, setMarkedDoneMap] = useState<Record<string, boolean>>({});
  const [readTodayIds, setReadTodayIds] = useState<Set<string>>(() => new Set());
  const [quickAnswerOpen, setQuickAnswerOpen] = useState<Record<string, boolean>>({});
  const lastStageKeyRef = useRef<string>("");
  const [phrasingTopic, setPhrasingTopic] = useState<string>("הכל");
  const [quizBlankMode, setQuizBlankMode] = useState(false);
  const [revealedBlanks, setRevealedBlanks] = useState<Record<string, boolean>>({});
  const [genUnits, setGenUnits] = useState<number[]>([playerStage?.unitId || 4]);
  const [genSubchapterId, setGenSubchapterId] = useState<string>(playerStage?.subchapterId || "");
  const [genTopic, setGenTopic] = useState(playerStage && !playerStage.unitId ? playerStage.stageText : "");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`biohq_highlights_${player}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setHighlights(parsed);
      } else {
        setHighlights([]);
      }
    } catch {
      setHighlights([]);
    }
  }, [player]);

  const toggleHighlight = (subId: string, idx: number, text: string) => {
    const key = `${subId}:${idx}`;
    setHighlights((prev) => {
      const exists = prev.some((h) => h.key === key);
      const next = exists ? prev.filter((h) => h.key !== key) : [{ key, subId, text }, ...prev].slice(0, 60);
      try {
        localStorage.setItem(`biohq_highlights_${player}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const [genStyle, setGenStyle] = useState<"full" | "cheatsheet" | "compare" | "qa">("full");
  const [genMarkdown, setGenMarkdown] = useState("");
  const [genBusy, setGenBusy] = useState(false);
  const [savingGen, setSavingGen] = useState(false);

  const handleGenerateSummary = async () => {
    setGenBusy(true);
    setStatusBanner(null);
    try {
      const res = await aiFetch("/api/ai/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_summary",
          playerName: player,
          unitIds: genUnits.length > 0 ? genUnits : [playerStage?.unitId || 4],
          subchapterId: genSubchapterId || undefined,
          topic: genTopic,
          style: genStyle,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה ביצירת הסיכום.");
      setGenMarkdown(json.markdown || "");
    } catch (err) {
      setStatusBanner({ type: "err", text: err instanceof Error ? err.message : "שגיאה ביצירת סיכום." });
    } finally {
      setGenBusy(false);
    }
  };

  const handleSaveGeneratedToLibrary = async () => {
    if (!genMarkdown.trim()) return;
    setSavingGen(true);
    try {
      const unitLabel = genUnits.length === 1 ? `יחידה ${genUnits[0]}` : `יחידות ${genUnits.join(",")}`;
      const title = genTopic.trim() ? `${genTopic.trim()} (${unitLabel})` : `סיכום AI – ${unitLabel}`;
      const file = new File([genMarkdown], `summary-ai-${Date.now()}.md`, { type: "text/markdown" });
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title);
      fd.append("unitId", String(genUnits.length === 1 ? genUnits[0] : 0));
      if (genSubchapterId) fd.append("subchapterId", genSubchapterId);
      fd.append("uploaderName", player);
      const res = await fetch("/api/summaries", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שמירת הסיכום נכשלה.");
      setStatusBanner({ type: "ok", text: `הסיכום "${title}" נשמר בספרייה! כעת ניתן ללחוץ "נתח והוסף שאלות לחידונים".` });
      await loadSummaries();
      setSubTab("library");
    } catch (err) {
      setStatusBanner({ type: "err", text: err instanceof Error ? err.message : "שגיאה בשמירה." });
    } finally {
      setSavingGen(false);
    }
  };
  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterUnit, setFilterUnit] = useState<number>(0);

  // Upload state (defaults to the student's permanently saved stage unit/subchapter)
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadUnitId, setUploadUnitId] = useState<number>(playerStage?.unitId || 0);
  const [uploadSubchapterId, setUploadSubchapterId] = useState<string>(playerStage?.subchapterId || "");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const stageKey = `${player}|${playerStage?.unitId || ""}|${playerStage?.subchapterId || ""}|${playerStage?.updatedAt || ""}`;
    if (lastStageKeyRef.current === stageKey) return;
    lastStageKeyRef.current = stageKey;

    if (playerStage?.unitId) {
      setGenUnits([playerStage.unitId]);
      setGenSubchapterId(playerStage.subchapterId || "");
      setUploadUnitId(playerStage.unitId);
      setUploadSubchapterId(playerStage.subchapterId || "");
    }
    const pos = resolveInitialCellPosition(playerStage);
    setCellUnitId(pos.unitId);
    setCellSubId(pos.subId);
  }, [player, playerStage]);

  useEffect(() => {
    if (subTab !== "campus_cell" || !cellSubId) return;
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const key = `biohq_read_today_${player}_${todayIso}`;
      const raw = localStorage.getItem(key);
      const prev: string[] = raw ? JSON.parse(raw) : [];
      const nextSet = new Set<string>(Array.isArray(prev) ? prev : []);
      nextSet.add(cellSubId);
      localStorage.setItem(key, JSON.stringify(Array.from(nextSet)));
      setReadTodayIds(nextSet);
    } catch {
      // ignore
    }
  }, [player, subTab, cellSubId]);

  const allCellSubchapters = useMemo(
    () => CELL_COURSE_UNIT_LIST.flatMap((u) => Object.values(u.subchapters)),
    []
  );

  const cellSearchResults = useMemo(() => {
    const q = deferredCellSearch.trim().toLowerCase();
    if (!q) return [];
    return allCellSubchapters
      .filter((sc) => {
        const unit = CELL_COURSE_UNITS[sc.unitId];
        return (
          sc.id.toLowerCase().includes(q) ||
          sc.title.toLowerCase().includes(q) ||
          sc.keyPoints.some((kp) => kp.toLowerCase().includes(q)) ||
          sc.examTip.toLowerCase().includes(q) ||
          Boolean(unit?.title.toLowerCase().includes(q))
        );
      })
      .slice(0, 12);
  }, [allCellSubchapters, deferredCellSearch]);

  const activeCellUnit = CELL_COURSE_UNITS[cellUnitId] || CELL_COURSE_UNIT_LIST[0];
  const activeUnitSubList = useMemo(
    () => Object.values(activeCellUnit.subchapters),
    [activeCellUnit]
  );
  const activeCellSub =
    activeCellUnit.subchapters[cellSubId] || activeUnitSubList[0];
  const activeGlobalSubIdx = allCellSubchapters.findIndex((s) => s.id === activeCellSub.id);
  const savedCellPos = useMemo(
    () => (playerStage?.unitId && CELL_COURSE_UNITS[playerStage.unitId] ? resolveInitialCellPosition(playerStage) : null),
    [playerStage]
  );

  const selectCellUnit = (uid: number) => {
    const unit = CELL_COURSE_UNITS[uid];
    if (!unit) return;
    setCellUnitId(uid);
    const firstSub = Object.values(unit.subchapters)[0];
    if (firstSub) setCellSubId(firstSub.id);
  };

  const selectCellSub = (subId: string) => {
    const sc = CELL_SUBCHAPTERS_MAP[subId];
    if (!sc) return;
    setCellUnitId(sc.unitId);
    setCellSubId(sc.id);
    setCellSearch("");
  };

  // Viewer modal state
  const [viewingSummary, setViewingSummary] = useState<SummaryItem | null>(null);
  const [textPreview, setTextPreview] = useState<string>("");

  // AI generation from file state
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadSummaries = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/summaries");
      const json = await res.json();
      if (res.ok) setSummaries(json.summaries || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSummaries();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setStatusBanner({ type: "err", text: "יש לבחור קובץ (PDF, TXT, MD או תמונה)." });
      return;
    }

    setUploading(true);
    setStatusBanner(null);
    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("unitId", String(uploadUnitId));
      if (uploadSubchapterId) formData.append("subchapterId", uploadSubchapterId);
      formData.append("title", uploadTitle.trim());
      formData.append("uploaderName", player);

      const res = await fetch("/api/summaries", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בהעלאת הקובץ.");

      setUploadTitle("");
      setUploadSubchapterId("");
      setUploadFile(null);
      setStatusBanner({ type: "ok", text: `הסיכום "${json.summary.title}" הועלה. ה-AI מנתח אותו...` });
      await loadSummaries();
      await ingestSummary(json.summary);
    } catch (err) {
      setStatusBanner({
        type: "err",
        text: err instanceof Error ? err.message : "שגיאה בהעלאה.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleOpenViewer = async (item: SummaryItem) => {
    setViewingSummary(item);
    setTextPreview("");
    if (
      item.mimeType.startsWith("text/") ||
      item.originalFilename.endsWith(".txt") ||
      item.originalFilename.endsWith(".md")
    ) {
      try {
        const res = await fetch(item.fileUrl);
        setTextPreview(await res.text());
      } catch {
        setTextPreview("שגיאה בטעינת תוכן הטקסט.");
      }
    }
  };

  const ingestSummary = async (item: Pick<SummaryItem, "id" | "title">) => {
    setGeneratingId(item.id);
    try {
      const res = await aiFetch("/api/ai/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summaryId: item.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "ניתוח הסיכום נכשל.");
      setStatusBanner({
        type: "ok",
        text: `ה-AI ניתח את \"${item.title}\": נוספו ${json.addedQuestions} שאלות לחידונים ו-${json.addedCards} כרטיסיות מושגים.`,
      });
      await loadSummaries();
      await onQuestionsGenerated();
    } catch (err) {
      setStatusBanner({ type: "err", text: err instanceof Error ? err.message : "שגיאה בניתוח הסיכום." });
    } finally {
      setGeneratingId(null);
    }
  };

  const handleGenerateQuestionsFromSummary = (item: SummaryItem) => ingestSummary(item);

  const handleDeleteSummary = async (id: string) => {
    const ok = await confirm({
      title: "מחיקת סיכום",
      message: "האם למחוק סיכום זה מהספרייה המשותפת?",
      confirmLabel: "מחק",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/summaries/${id}`, { method: "DELETE" });
      if (res.ok) {
        setSummaries((prev) => prev.filter((s) => s.id !== id));
        await onQuestionsGenerated();
        toast("הסיכום הוסר מהספרייה", "info");
      }
    } catch {
      // ignore
    }
  };

  const filteredSummaries =
    filterUnit === 0 ? summaries : summaries.filter((s) => s.unitId === filterUnit);

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:flex-row lg:items-center lg:justify-between dark:border-white/10 dark:bg-[#111b2e]">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            ספריית סיכומים, קורס התא (קמפוס IL) וניסוחים לבגרות
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            סיכומי קמפוס IL לכל 12 היחידות ו-80 תתי-הפרקים, סיכומי קבוצה משותפים, מחולל AI ובנק 25 תבניות ניסוח מנצחות.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-[#172338]">
          <button
            id="tab-campus-cell"
            type="button"
            onClick={() => setSubTab("campus_cell")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              subTab === "campus_cell"
                ? "btn-brand shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>סיכומי קמפוס IL (80)</span>
          </button>
          <button
            id="tab-summaries-library"
            type="button"
            onClick={() => setSubTab("library")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              subTab === "library" || subTab === "generator"
                ? "btn-brand shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>סיכומים אישיים ({summaries.length})</span>
          </button>
          <button
            id="tab-phrasing-bank"
            type="button"
            onClick={() => setSubTab("phrasing")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              subTab === "phrasing"
                ? "btn-brand shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <BookMarked className="h-4 w-4" />
            <span>בנק הניסוחים (25)</span>
          </button>
          <button
            id="tab-bagrut-cheatsheet"
            type="button"
            onClick={() => setSubTab("cheatsheet")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              subTab === "cheatsheet" || subTab === "comparisons"
                ? "btn-brand shadow-xs"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>טבלאות השוואה וגרפים</span>
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            statusBanner.type === "ok"
              ? "border-emerald-300 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
              : "border-rose-300 bg-rose-500/15 text-rose-800 dark:text-rose-200"
          }`}
        >
          {statusBanner.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{statusBanner.text}</span>
        </div>
      )}


      {/* ================================================================= */}
      {/* TAB 0 (DEFAULT): CAMPUS IL CELL COURSE — 12 UNITS, 80 SUBCHAPTERS */}
      {/* ================================================================= */}
      {subTab === "campus_cell" && (
        <div className="space-y-5" dir="rtl">
          {/* Course Navigator Header */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-extrabold text-brand">
                    <BookOpen className="h-3.5 w-3.5" />
                    12 יחידות • {allCellSubchapters.length} תתי-פרקים
                  </span>
                  {playerStage?.stageText && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                      <MapPin className="h-3 w-3" />
                      השלב השמור שלך: {playerStage.stageText}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-xl font-black text-slate-900 dark:text-white">
                  סיכומי קמפוס IL — קורס התא (80 תתי-הפרקים)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  נקודות מפתח לכל תת-פרק, זרקורי בגרות 043381, טבלאות השוואה וניסויי מפתח.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {savedCellPos && (savedCellPos.unitId !== activeCellUnit.unitId || savedCellPos.subId !== activeCellSub.id) && (
                  <button
                    type="button"
                    onClick={() => selectCellSub(savedCellPos.subId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand bg-brand-soft px-3 py-2 text-xs font-extrabold text-brand transition hover:opacity-90 cursor-pointer"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>חזור לשלב שלי ({savedCellPos.subId})</span>
                  </button>
                )}

                <div className="relative min-w-[230px] flex-1 sm:flex-none">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cellSearch}
                    onChange={(e) => setCellSearch(e.target.value)}
                    placeholder="חפש תת-פרק, מושג או מספר (למשל 3.4)..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pr-8 pl-7 text-xs text-slate-800 focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {cellSearch && (
                    <button
                      type="button"
                      onClick={() => setCellSearch("")}
                      aria-label="נקה חיפוש"
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {cellSearch.trim() && (
                    <div className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-[#0f172a]">
                      {cellSearchResults.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">לא נמצאו תתי-פרקים תואמים.</div>
                      ) : (
                        cellSearchResults.map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => selectCellSub(sc.id)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs transition hover:bg-brand-soft cursor-pointer"
                          >
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              <span className="ml-1.5 inline-block rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[11px] font-black text-brand">
                                {sc.id}
                              </span>
                              {sc.title}
                            </span>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              יחידה {sc.unitId}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Compact Collapsible Unit/Subchapter Toolbar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNavExpanded((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {navExpanded ? <ChevronUp className="h-3.5 w-3.5 text-brand" /> : <ChevronDown className="h-3.5 w-3.5 text-brand" />}
                  <span>{navExpanded ? "הסתר בורר יחידות ותתי-פרקים" : `החלף יחידה / תת-פרק (יח׳ ${activeCellUnit.unitId} • ${activeCellSub.id})`}</span>
                </button>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeGlobalSubIdx <= 0}
                  onClick={() => {
                    if (activeGlobalSubIdx > 0) selectCellSub(allCellSubchapters[activeGlobalSubIdx - 1].id);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span>הקודם</span>
                </button>
                <span className="px-1 font-mono text-[11px] font-bold text-slate-400">
                  {activeGlobalSubIdx + 1} / {allCellSubchapters.length}
                </span>
                <button
                  type="button"
                  disabled={activeGlobalSubIdx < 0 || activeGlobalSubIdx >= allCellSubchapters.length - 1}
                  onClick={() => {
                    if (activeGlobalSubIdx >= 0 && activeGlobalSubIdx < allCellSubchapters.length - 1) {
                      selectCellSub(allCellSubchapters[activeGlobalSubIdx + 1].id);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  <span>הבא</span>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {navExpanded && (
              <>
                {/* 12 Units Quick Selector */}
                <div className="mt-3">
                  <div className="mb-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    בחר יחידה (1–12):
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                    {CELL_COURSE_UNIT_LIST.map((u) => {
                      const isActive = u.unitId === activeCellUnit.unitId;
                      const isSavedUnit = savedCellPos?.unitId === u.unitId;
                      return (
                        <button
                          key={u.unitId}
                          type="button"
                          onClick={() => selectCellUnit(u.unitId)}
                          className={`cv-auto relative flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-right text-xs font-bold transition cursor-pointer ${
                            isActive
                              ? "btn-brand border-transparent shadow-xs"
                              : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
                          }`}
                        >
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-black ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {u.unitId}
                          </span>
                          <span className="truncate">{u.title}</span>
                          {isSavedUnit && (
                            <span
                              title="השלב השמור שלך"
                              className={`mr-auto h-2 w-2 shrink-0 rounded-full ${
                                isActive ? "bg-amber-300" : "bg-emerald-500"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Subchapters Selector for Selected Unit */}
                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="mb-2 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    יחידה {activeCellUnit.unitId}: {activeCellUnit.title} ({activeUnitSubList.length} תתי-פרקים)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeUnitSubList.map((sc) => {
                      const isSubActive = sc.id === activeCellSub.id;
                      const isSavedSub = savedCellPos?.subId === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            setCellSubId(sc.id);
                            setNavExpanded(false);
                          }}
                          className={`cv-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            isSubActive
                              ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          }`}
                        >
                          <span className="font-mono text-[11px] font-black opacity-90">{sc.id}</span>
                          <span>{sc.title}</span>
                          {isSavedSub && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                                isSubActive
                                  ? "bg-white/20 text-white"
                                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200"
                              }`}
                            >
                              השלב שלי
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Focused Subchapter Summary Card */}
          <section className={`relative overflow-hidden rounded-2xl border-2 border-teal-500/30 bg-white shadow-xs transition-all dark:border-teal-500/30 dark:bg-[#111b2e] ${calmReading ? "mx-auto max-w-2xl p-8" : "p-6"}`}>
            {calmReading && (
              <div className="absolute top-0 right-0 left-0 h-1 bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full bg-teal-500 transition-all"
                  style={{ width: `${Math.min(100, Math.round((activeCellUnit.unitId / 12) * 100))}%` }}
                />
              </div>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-teal-600 px-2.5 py-1 font-mono text-xs font-black text-white">
                    תת-פרק {activeCellSub.id}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    יחידה {activeCellUnit.unitId}: {activeCellUnit.title}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Clock className="h-3 w-3" />
                    <span>
                      ~{Math.max(1, Math.ceil((activeCellSub.keyPoints.join(" ").split(/\s+/).length + activeCellSub.examTip.split(/\s+/).length) / 55))} דק׳ קריאה
                    </span>
                  </span>
                  {readTodayIds.has(activeCellSub.id) && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                      נקרא היום ✓
                    </span>
                  )}
                </div>
                <h3 className="mt-2 text-xl font-black text-slate-900 dark:text-white">
                  {activeCellSub.title}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={markingDone}
                  onClick={async () => {
                    setMarkingDone(true);
                    try {
                      const nextDone = !markedDoneMap[activeCellSub.id];
                      const res = await fetch("/api/subchapters/toggle", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          playerName: player,
                          subchapterId: activeCellSub.id,
                          completed: nextDone,
                        }),
                      });
                      if (res.ok) {
                        setMarkedDoneMap((prev) => ({ ...prev, [activeCellSub.id]: nextDone }));
                        emitProgressChanged({ player, reason: "summary_subchapter_toggle" });
                        toast(
                          nextDone ? `תת-פרק ${activeCellSub.id} סומן כהושלם!` : `בוטל סימון ההשלמה לתת-פרק ${activeCellSub.id}`,
                          "success"
                        );
                        await onQuestionsGenerated();
                      }
                    } finally {
                      setMarkingDone(false);
                    }
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                    markedDoneMap[activeCellSub.id]
                      ? "border-emerald-500 bg-emerald-600 text-white"
                      : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{markedDoneMap[activeCellSub.id] ? "הושלם ✓" : "סמן פרק כהושלם"}</span>
                </button>
                {onJumpToPractice && (
                  <button
                    type="button"
                    onClick={() => onJumpToPractice(activeCellUnit.unitId, activeCellSub.id)}
                    className="btn-brand inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>קפוץ לתרגול על הפרק</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setGenUnits([activeCellUnit.unitId]);
                    setGenSubchapterId(activeCellSub.id);
                    setGenTopic(`${activeCellSub.id} — ${activeCellSub.title}`);
                    setSubTab("generator");
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-extrabold text-teal-800 transition hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>הרחב עם AI</span>
                </button>
              </div>
            </div>

            {/* Active Reading Toolbar */}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-y border-slate-100 py-2.5 text-[11px] dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCalmReading((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 font-extrabold transition cursor-pointer ${
                  calmReading ? "border-teal-500 bg-teal-600 text-white" : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {calmReading ? "קריאה רגועה: פעיל" : "קריאה רגועה"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setClozeOn((v) => !v);
                  setRevealedCloze({});
                }}
                className={`rounded-lg border px-2.5 py-1 font-extrabold transition cursor-pointer ${
                  clozeOn ? "border-indigo-500 bg-indigo-600 text-white" : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                {clozeOn ? "הצג מילות מפתח" : "הסתר מילות מפתח (Cloze)"}
              </button>
              <button
                type="button"
                onClick={() => setShowHighlightsBox((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 font-extrabold transition cursor-pointer ${
                  showHighlightsBox ? "border-amber-400 bg-amber-500 text-white" : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200"
                }`}
              >
                ★ הדגשים שלי לפני המבחן ({highlights.length})
              </button>
            </div>

            {showHighlightsBox && (
              <div className="mt-3 rounded-xl border border-amber-300/80 bg-amber-50/70 p-3.5 text-xs dark:border-amber-800/60 dark:bg-amber-950/25">
                <div className="mb-1.5 font-black text-amber-900 dark:text-amber-200">הדגשים שלי לפני המבחן:</div>
                {highlights.length === 0 ? (
                  <p className="text-slate-600 dark:text-slate-300">עדיין לא סימנת משפטים. לחץ על ★ ליד כל נקודה חשובה בסיכום!</p>
                ) : (
                  <ul className="space-y-1.5">
                    {highlights.map((h) => (
                      <li key={h.key} className="flex items-start justify-between gap-2 rounded-lg bg-white/85 px-2.5 py-1.5 dark:bg-slate-900/70">
                        <span>
                          <strong className="ml-1 text-teal-700 dark:text-teal-300">[{h.subId}]</strong>
                          {h.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleHighlight(h.subId, Number(h.key.split(":")[1] || 0), h.text)}
                          className="shrink-0 text-amber-500 hover:text-rose-500 cursor-pointer"
                          title="הסר הדגשה"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <ul className="mt-4 space-y-2.5">
              {activeCellSub.keyPoints.map((kp, idx) => {
                const hKey = `${activeCellSub.id}:${idx}`;
                const isStarred = highlights.some((h) => h.key === hKey);
                const isRevealed = Boolean(revealedCloze[hKey]);
                const words = kp.split(" ");
                const splitAt = kp.indexOf(":");
                return (
                  <li
                    key={idx}
                    className={`flex items-start justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed transition ${
                      isStarred
                        ? "border border-amber-300 bg-amber-100/70 text-slate-900 dark:border-amber-700 dark:bg-amber-950/35 dark:text-amber-50"
                        : "bg-slate-50/90 text-slate-800 dark:bg-slate-900/60 dark:text-slate-100"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                      <span className="min-w-0 flex-1">
                        {clozeOn && !isRevealed ? (
                          <button
                            type="button"
                            onClick={() => setRevealedCloze((prev) => ({ ...prev, [hKey]: true }))}
                            className="text-right cursor-pointer"
                          >
                            {splitAt > 0 && splitAt < 38 ? (
                              <>
                                <strong className="font-black text-teal-800 dark:text-teal-300">{kp.slice(0, splitAt + 1)}</strong>{" "}
                                <span className="inline-block rounded bg-indigo-200/80 px-2 py-0.5 text-xs font-bold text-indigo-900 dark:bg-indigo-900/70 dark:text-indigo-200">
                                  לחץ לחשיפת ההסבר...
                                </span>
                              </>
                            ) : (
                              <>
                                <span>{words.slice(0, Math.max(2, Math.floor(words.length / 2))).join(" ")} </span>
                                <span className="inline-block rounded bg-indigo-200/80 px-2 py-0.5 text-xs font-bold text-indigo-900 dark:bg-indigo-900/70 dark:text-indigo-200">
                                  לחץ לחשיפת ההמשך...
                                </span>
                              </>
                            )}
                          </button>
                        ) : (
                          <BioText text={kp} />
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleHighlight(activeCellSub.id, idx, kp)}
                      title={isStarred ? "הסר הדגשה צהובה" : "סמן בכוכב להדגשה לפני המבחן"}
                      className={`shrink-0 rounded-lg px-1.5 py-0.5 text-sm leading-none transition cursor-pointer ${
                        isStarred ? "text-amber-500 scale-110" : "text-slate-300 hover:text-amber-400 dark:text-slate-600"
                      }`}
                    >
                      {isStarred ? "★" : "☆"}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs leading-relaxed text-indigo-950 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:text-indigo-100">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
              <div>
                <span className="ml-1 font-extrabold">טיפ לבגרות (043381):</span>
                <BioText text={activeCellSub.examTip} />
              </div>
            </div>

            {/* Quick 1-Question Self-Check at End of Subchapter */}
            <div className="mt-4 rounded-xl border border-teal-200/80 bg-teal-50/40 p-4 text-xs dark:border-teal-800/60 dark:bg-teal-950/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-teal-900 dark:text-teal-200">
                  ⚡ שאלת סיכום מהירה ({activeCellSub.id}):
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuickAnswerOpen((prev) => ({ ...prev, [activeCellSub.id]: !prev[activeCellSub.id] }))
                  }
                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-teal-800 shadow-2xs hover:bg-teal-100 dark:bg-slate-900 dark:text-teal-200 cursor-pointer"
                >
                  {quickAnswerOpen[activeCellSub.id] ? "הסתר תשובת מופת" : "בדוק את עצמך ← חשוף תשובה"}
                </button>
              </div>
              <p className="mt-2 font-bold text-slate-800 dark:text-slate-100">
                נסח במשפט בגרות אחד (גורם ← מנגנון ← תוצאה) את העיקרון המרכזי של &ldquo;{activeCellSub.title}&rdquo; והסבר ממה להיזהר בו.
              </p>
              {quickAnswerOpen[activeCellSub.id] && (
                <div className="mt-2.5 rounded-lg border border-emerald-300/70 bg-white/90 p-3 leading-relaxed text-slate-700 dark:border-emerald-800 dark:bg-[#111b2e] dark:text-slate-200">
                  <div>
                    <strong>עיקר התשובה:</strong> <BioText text={activeCellSub.keyPoints[0] || ""} />
                  </div>
                  <div className="mt-1 text-teal-800 dark:text-teal-300">
                    <strong>דגש מחוון:</strong> <BioText text={activeCellSub.examTip} />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Unit Official Summary & Bagrut Traps Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Unit Official Summary */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <BookMarked className="h-4 w-4 text-teal-600" />
                <span>סיכום מרכזי — יחידה {activeCellUnit.unitId}: {activeCellUnit.title}</span>
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                {activeCellUnit.officialSummary.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                    <span>
                      <BioText text={line} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Bagrut Traps / Spotlights */}
            <section className="rounded-2xl border border-amber-200/90 bg-amber-50/50 p-5 shadow-xs dark:border-amber-800/60 dark:bg-amber-950/20">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-amber-950 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>זרקורי בגרות ומוקשים קלאסיים (יחידה {activeCellUnit.unitId})</span>
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-amber-950/90 dark:text-amber-100">
                {activeCellUnit.bagrutTraps.map((trap, i) => (
                  <li
                    key={i}
                    className="rounded-xl border border-amber-200/80 bg-white/85 px-3 py-2.5 dark:border-amber-800/50 dark:bg-[#111b2e]/80"
                  >
                    <BioText text={trap} />
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Comparison Tables */}
          {activeCellUnit.comparisonTables.length > 0 && (
            <div className="space-y-4">
              {activeCellUnit.comparisonTables.map((tbl) => (
                <section
                  key={tbl.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]"
                >
                  <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                    <Table2 className="h-4 w-4 text-teal-600" />
                    <span>{tbl.title}</span>
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-right text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 font-extrabold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                          {tbl.columns.map((col, ci) => (
                            <th key={ci} className="p-3 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {tbl.rows.map((row, ri) => (
                          <tr
                            key={ri}
                            className={ri % 2 === 1 ? "bg-slate-50/40 dark:bg-slate-900/30" : ""}
                          >
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                className={`p-3 leading-relaxed ${
                                  ci === 0
                                    ? "font-bold text-slate-900 dark:text-white"
                                    : "text-slate-700 dark:text-slate-200"
                                }`}
                              >
                                <BioText text={cell} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {tbl.note && (
                    <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                      <BioText text={tbl.note} />
                    </p>
                  )}
                </section>
              ))}
            </div>
          )}

          {/* Key Experiments */}
          {activeCellUnit.keyExperiments.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <Microscope className="h-4 w-4 text-teal-600" />
                <span>ניסויי מפתח ביחידה {activeCellUnit.unitId}</span>
              </h3>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {activeCellUnit.keyExperiments.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex flex-col gap-2 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-700/80 dark:bg-slate-900/50"
                  >
                    <div className="flex items-center gap-2 text-sm font-black text-teal-800 dark:text-teal-300">
                      <FlaskConical className="h-4 w-4 shrink-0" />
                      <span>{exp.title}</span>
                    </div>
                    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                      <p>
                        <strong className="text-slate-900 dark:text-white">מערך הניסוי: </strong>
                        <BioText text={exp.setup} />
                      </p>
                      <p>
                        <strong className="text-slate-900 dark:text-white">תוצאות וממצאים: </strong>
                        <BioText text={exp.findings} />
                      </p>
                      <p>
                        <strong className="text-teal-800 dark:text-teal-300">מסקנה ביולוגית: </strong>
                        <BioText text={exp.conclusion} />
                      </p>
                      {exp.controlNote && (
                        <p className="mt-1 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                          <strong>בקרה וגורמים קבועים: </strong>
                          <BioText text={exp.controlNote} />
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === "phrasing" && (() => {
        const topics = ["הכל", ...Array.from(new Set(BAGRUT_PHRASING_BANK.map((p) => p.topic)))];
        const items =
          phrasingTopic === "הכל"
            ? BAGRUT_PHRASING_BANK
            : BAGRUT_PHRASING_BANK.filter((p) => p.topic === phrasingTopic);

        const renderTemplateText = (itemId: string, tpl: string, blanks: string[]) => {
          if (!quizBlankMode || blanks.length === 0) {
            return <BioText text={tpl} />;
          }
          const rx = new RegExp(`(${blanks.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
          const parts = tpl.split(rx);
          return (
            <span>
              {parts.map((part, idx) => {
                if (!blanks.includes(part)) {
                  return <BioText key={idx} text={part} enableGlossary={false} />;
                }
                const key = `${itemId}-${idx}`;
                const shown = Boolean(revealedBlanks[key]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setRevealedBlanks((p) => ({ ...p, [key]: !p[key] }))}
                    className={`mx-1 inline-block rounded-lg border px-2 py-0.5 text-xs font-extrabold transition cursor-pointer ${
                      shown
                        ? "border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                        : "border-dashed border-brand bg-brand-soft text-brand hover:opacity-80"
                    }`}
                  >
                    {shown ? part : "לחץ לגילוי מונח..."}
                  </button>
                );
              })}
            </span>
          );
        };

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              <div className="flex flex-wrap gap-1.5">
                {topics.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPhrasingTopic(t)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                      phrasingTopic === t
                        ? "btn-brand"
                        : "border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(phrasingTopic !== "הכל" || quizBlankMode) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhrasingTopic("הכל");
                      setQuizBlankMode(false);
                      setRevealedBlanks({});
                    }}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200 cursor-pointer"
                  >
                    נקה סינון
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setQuizBlankMode((v) => !v);
                    setRevealedBlanks({});
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                    quizBlankMode
                      ? "bg-amber-600 text-white"
                      : "border border-brand bg-brand-soft text-brand"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{quizBlankMode ? "מצב בחן אותי פעיל (חזור לתצוגה רגילה)" : "בחן אותי (השלם את החסר)"}</span>
                </button>
              </div>
            </div>

            {/* Command-Verb Decoder ("מפענח מילות הוראה לבגרות") */}
            <div className="rounded-2xl border border-teal-200/80 bg-brand-soft p-4 dark:border-teal-800/60">
              <div className="text-xs font-black text-brand">🔍 מפענח מילות הוראה בבגרות — מה בודק המעריך?</div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {COMMAND_WORDS.map((cw) => (
                  <div key={cw.word} className="rounded-xl bg-white/90 p-2.5 text-[11px] dark:bg-slate-900/90">
                    <div className="font-black text-brand">{cw.word}</div>
                    <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-200">{cw.meaning}</p>
                    <p className="mt-0.5 text-[10px] text-teal-700 dark:text-teal-300">📌 {cw.example}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-brand">
                        {item.topic} • יחידה {item.unitId}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(item.template);
                          toast("תבנית הניסוח הועתקה!", "success");
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-brand hover:text-brand dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        העתק תבנית
                      </button>
                    </div>
                    <h3 className="mt-2.5 text-sm font-black text-slate-900 dark:text-white">{item.title}</h3>
                    <div className="mt-2 max-w-[72ch] text-sm leading-7 text-slate-700 dark:text-slate-300">
                      {renderTemplateText(item.id, item.template, item.blanks)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {subTab === "generator" && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <Sparkles className="h-4 w-4 text-teal-600" />
            <span>מחולל סיכומים חכם לבגרות (בסגנון GuyAI)</span>
          </h2>
          <p className="text-xs text-slate-500">
            בחר יחידות קמפוס IL, סגנון ונושא ממוקד – ה-AI יבנה סיכום מסודר (כולל שילוב הדגשים מהסיכומים שהעלית) שניתן לשמור ישר לספרייה או לייצא ל-Word.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {CAMPUS_IL_UNITS.map((u) => {
              const active = genUnits.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() =>
                    setGenUnits((prev) => {
                      const next = prev.includes(u.id)
                        ? prev.filter((x) => x !== u.id)
                        : [...prev, u.id].sort((a, b) => a - b);
                      if (next.length !== 1) setGenSubchapterId("");
                      return next;
                    })
                  }
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-teal-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {u.id}. {u.shortTitle}
                </button>
              );
            })}
          </div>

          {genUnits.length === 1 && (() => {
            const singleUnit = getUnitById(genUnits[0]);
            if (!singleUnit || singleUnit.subchapters.length === 0) return null;
            return (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  תת-פרק ממוקד (אופציונלי — מזריק את חומר קמפוס IL):
                </label>
                <select
                  value={genSubchapterId}
                  onChange={(e) => setGenSubchapterId(e.target.value)}
                  className="max-w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">כל תתי-הפרקים ביחידה {singleUnit.id}</option>
                  {singleUnit.subchapters.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.id} – {sc.title}
                    </option>
                  ))}
                </select>
              </div>
            );
          })()}

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              placeholder="מיקוד אופציונלי (למשל: דנטורציה וגורם מגביל)"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
            />
            <select
              aria-label="סגנון סיכום"
              value={genStyle}
              onChange={(e) => setGenStyle(e.target.value as "full" | "cheatsheet" | "compare" | "qa")}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="full">סיכום מלא לבגרות</option>
              <option value="cheatsheet">דף מושגים מרוכז בעמוד אחד</option>
              <option value="compare">טבלת השוואה מסודרת</option>
              <option value="qa">שאלות ותשובות לחזרה פעילה</option>
            </select>
          </div>

          <button
            type="button"
            disabled={genBusy}
            onClick={handleGenerateSummary}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
          >
            {genBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>{genBusy ? "יוצר סיכום..." : "צור סיכום עם AI"}</span>
          </button>

          {genMarkdown && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const win = window.open("", "_blank", "width=860,height=700");
                    if (!win) {
                      window.print();
                      return;
                    }
                    const escaped = genMarkdown
                      .replace(/&/g, "&amp;")
                      .replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;")
                      .replace(/^### (.*)$/gm, "<h3>$1</h3>")
                      .replace(/^## (.*)$/gm, "<h2>$1</h2>")
                      .replace(/^# (.*)$/gm, "<h1>$1</h1>")
                      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
                      .replace(/^[-*•] (.*)$/gm, "<li>$1</li>")
                      .replace(/\n/g, "<br/>");
                    win.document.write(
                      `<!doctype html><html dir="rtl" lang="he"><head><meta charset="utf-8"><title>${(genTopic || "סיכום ביולוגיה").replace(/</g, "")}</title><style>body{font-family:system-ui,-apple-system,sans-serif;line-height:1.8;padding:32px;color:#0f172a;max-width:780px;margin:0 auto}h1,h2,h3{color:#0f766e;margin-top:20px}li{margin-right:20px}@media print{button{display:none}}</style></head><body><h1>${(genTopic || "סיכום ביולוגיה").replace(/</g, "")}</h1><div>${escaped}</div></body></html>`
                    );
                    win.document.close();
                    win.focus();
                    setTimeout(() => win.print(), 250);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                >
                  🖨️ הדפס
                </button>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(genMarkdown)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                >
                  העתק טקסט
                </button>
                <button
                  type="button"
                  onClick={() => downloadAsWordDoc(`summary-u${genUnits.join("-")}.doc`, genTopic || "סיכום ביולוגיה", genMarkdown)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> הורד Word (<span dir="ltr" className="inline-block">.doc</span>)
                </button>
                <button
                  type="button"
                  disabled={savingGen}
                  onClick={handleSaveGeneratedToLibrary}
                  className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                >
                  {savingGen ? "שומר..." : "שמור לספריית הסיכומים"}
                </button>
              </div>
              <div className="rounded-xl bg-white p-4 text-sm leading-relaxed dark:bg-slate-950">
                <MiniMarkdown text={genMarkdown} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: SUMMARIES LIBRARY                                          */}
      {/* ================================================================= */}
      {subTab === "library" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 px-5 py-3.5 dark:border-sky-900/50 dark:bg-sky-950/25">
            <div className="text-xs">
              <div className="font-black text-sky-900 dark:text-sky-200">סיכומים אישיים ויצירה עם AI</div>
              <div className="text-sky-700/85 dark:text-sky-300/85">העלה סיכום מהמחשב או הפק סיכום חדש בעברית מבוסס קמפוס IL.</div>
            </div>
            <button
              type="button"
              onClick={() => setSubTab("generator")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-black text-white shadow-xs transition hover:bg-sky-700 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>+ צור סיכום AI</span>
            </button>
          </div>

          {/* Upload Box */}
          <form
            onSubmit={handleUpload}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Upload className="h-4 w-4 text-teal-600" />
              <span>העלאת סיכום חדש (PDF, TXT, MD או תמונה)</span>
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  כותרת הסיכום
                </label>
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="למשל: סיכום אנזימים – שיעור 4"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  יחידת לימוד
                </label>
                <select
                  value={uploadUnitId}
                  onChange={(e) => { setUploadUnitId(Number(e.target.value)); setUploadSubchapterId(""); }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value={0}>כל היחידות – זיהוי אוטומטי (מומלץ לסיכום כולל)</option>
                  {["cell", "human", "ecology", "deepening"].map((cid) => {
                    const cUnits = CAMPUS_IL_UNITS.filter((u) => u.courseId === cid);
                    const cTitle = cid === "cell" ? "התא (1–12)" : cid === "human" ? "גוף האדם (101–108)" : cid === "ecology" ? "אקולוגיה (201–206)" : "נושאי העמקה (301–323)";
                    return (
                      <optgroup key={cid} label={cTitle}>
                        {cUnits.map((u) => (
                          <option key={u.id} value={u.id}>
                            יחידה {u.id}: {u.shortTitle}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  קובץ (עד 15MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs file:ml-2 file:rounded-lg file:border-0 file:bg-teal-700 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white dark:border-slate-700 dark:bg-slate-900"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={uploading || !uploadFile}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span>{uploading ? "מעלה..." : `העלה כ-${player}`}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">סינון לפי יחידה:</span>
            <button
              type="button"
              onClick={() => setFilterUnit(0)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                filterUnit === 0
                  ? "bg-slate-900 text-white dark:bg-teal-600"
                  : "bg-white text-slate-600 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
              }`}
            >
              הכול ({summaries.length})
            </button>
            {CAMPUS_IL_UNITS.map((u) => {
              const cnt = summaries.filter((s) => s.unitId === u.id).length;
              if (cnt === 0) return null;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setFilterUnit(u.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    filterUnit === u.id
                      ? "bg-teal-700 text-white"
                      : "bg-white text-slate-600 border border-slate-200 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  יח׳ {u.id} ({cnt})
                </button>
              );
            })}
          </div>

          {/* Summaries Grid */}
          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-[#111b2e]" />
              ))}
            </div>
          ) : filteredSummaries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-[#111c2e]/50">
              <FileText className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-slate-200">
                אין עדיין סיכומים בספרייה
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                העלה סיכום PDF, תמונה או טקסט למעלה — וה-AI ינתח אותו וייצור שאלות וכרטיסיות מותאמות לכל יחידות הלימוד.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredSummaries.map((item) => {
                const unit = getUnitById(item.unitId);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                          {item.unitId === 0 ? "כל היחידות (זיהוי אוטומטי)" : `יחידה ${item.unitId}: ${unit?.shortTitle}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSummary(item.id)}
                          title="מחק סיכום"
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        הועלה ע״י <strong>{item.uploaderName}</strong> •{" "}
                        {(item.sizeBytes / 1024).toFixed(0)} KB
                      </p>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={generatingId === item.id}
                        onClick={() => handleGenerateQuestionsFromSummary(item)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                      >
                        {generatingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {generatingId === item.id
                            ? "מפיק שאלות מהקובץ..."
                            : item.ingested ? "נתח שוב והוסף שאלות" : "נתח והוסף שאלות לחידונים"}
                        </span>
                      </button>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenViewer(item)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>צפייה</span>
                        </button>
                        <a
                          href={`${item.fileUrl}?download=1`}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>הורדה</span>
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: BUILT-IN BAGRUT CHEAT SHEETS                               */}
      {/* ================================================================= */}
      {(subTab === "cheatsheet" || subTab === "comparisons") && (
        <div className="space-y-5">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-700 dark:bg-[#111b2e]">
            <button
              type="button"
              onClick={() => setTablesSubMode("eight")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                tablesSubMode === "eight" ? "btn-brand" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              8 טבלאות השוואה בגרותיות
            </button>
            <button
              type="button"
              onClick={() => setTablesSubMode("cheatsheet")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                tablesSubMode === "cheatsheet" ? "btn-brand" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              אינדיקטורים, מעבר חומרים וגרפים
            </button>
          </div>

          {tablesSubMode === "eight" ? (
            <ComparisonTablesLibrary />
          ) : (
            <div className="space-y-6">
          {/* Table 1: Lab Indicators */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <FlaskConical className="h-5 w-5 text-teal-600" />
              <span>1. טבלת אינדיקטורים במעבדה (יחידה 2)</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <th className="p-3">אינדיקטור</th>
                    <th className="p-3">חומר מזוהה</th>
                    <th className="p-3">צבע שלילי (התחלתי)</th>
                    <th className="p-3">תוצאה חיובית</th>
                    <th className="p-3">תנאי מעבדה / הערת בגרות</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  <tr>
                    <td className="p-3 font-bold">תמיסת יוד (לוגול)</td>
                    <td className="p-3">עמילן (רב-סוכר)</td>
                    <td className="p-3">חום-צהוב / כתום</td>
                    <td className="p-3 font-bold text-indigo-700 dark:text-indigo-300">כחול-שחור כהה</td>
                    <td className="p-3">ללא צורך בחימום. לא מזהה גלוקוז או סוכרוז!</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">תמיסת בנדיקט</td>
                    <td className="p-3">חד-סוכרים (כגון גלוקוז) וסוכרים מחזרים</td>
                    <td className="p-3">תכלת / כחול צלול</td>
                    <td className="p-3 font-bold text-orange-600 dark:text-orange-400">ירוק ← צהוב ← כתום-אדום לבנים</td>
                    <td className="p-3">חובה לחמם באמבט מים רותחים (~80–100°C)! סוכרוז אינו מגיב.</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">תמיסת ביורט</td>
                    <td className="p-3">חלבונים (קשרים פפטידיים)</td>
                    <td className="p-3">תכלת בהיר</td>
                    <td className="p-3 font-bold text-fuchsia-700 dark:text-fuchsia-300">סגול</td>
                    <td className="p-3">ללא חימום. מזהה גם אנזימים חלבוניים (גם אחרי דנטורציה!).</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">פנול אדום / מי סיד צלולים</td>
                    <td className="p-3">פחמן דו-חמצני (CO₂) / סביבה חומצית</td>
                    <td className="p-3">פנול: אדום-ורוד | מי סיד: צלול</td>
                    <td className="p-3 font-bold text-amber-600 dark:text-amber-400">פנול: צהוב | מי סיד: עכור לבן</td>
                    <td className="p-3">CO₂ מתמוסס במים לחומצה פחמתית ומוריד את ה-pH.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Table 2: Membrane Transport */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <Layers className="h-5 w-5 text-teal-600" />
              <span>2. השוואת מנגנוני מעבר דרך קרום התא (יחידה 3)</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <th className="p-3">מנגנון מעבר</th>
                    <th className="p-3">כיוון ביחס למפל הריכוזים</th>
                    <th className="p-3">צריכת ATP</th>
                    <th className="p-3">תיווך חלבוני קרום</th>
                    <th className="p-3">דוגמאות אופייניות</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  <tr>
                    <td className="p-3 font-bold">דיפוזיה פשוטה</td>
                    <td className="p-3">במורד המפל (מגבוה לנמוך)</td>
                    <td className="p-3 text-emerald-700 dark:text-emerald-400 font-semibold">לא (סביל)</td>
                    <td className="p-3">לא (ישירות דרך שכבת הפוספוליפידים)</td>
                    <td className="p-3">O₂, CO₂, מולקולות קטנות ולא-טעונות / מסיסות בשומן</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">דיפוזיה מזורזת (תעלות ונשאים)</td>
                    <td className="p-3">במורד המפל (מגבוה לנמוך)</td>
                    <td className="p-3 text-emerald-700 dark:text-emerald-400 font-semibold">לא (סביל)</td>
                    <td className="p-3">כן – תעלות / נשאים ספציפיים (יש רוויה!)</td>
                    <td className="p-3">גלוקוז, חומצות אמינו, יונים (דרך תעלות), מים (אקוופורינים)</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">העברה פעילה (משאבות)</td>
                    <td className="p-3 font-semibold text-amber-700 dark:text-amber-400">נגד המפל (מנמוך לגבוה)</td>
                    <td className="p-3 font-bold text-rose-600 dark:text-rose-400">כן (דורש נשימה תאית!)</td>
                    <td className="p-3">כן – משאבות חלבוניות ייחודיות</td>
                    <td className="p-3">משאבת נתרן-אשלגן (Na⁺/K⁺), קליטת מינרלים ביונקות שורש</td>
                  </tr>
                  <tr>
                    <td className="p-3 font-bold">אנדוציטוזה ואקסוציטוזה</td>
                    <td className="p-3">אינו תלוי במפל ריכוזים</td>
                    <td className="p-3 font-bold text-rose-600 dark:text-rose-400">כן</td>
                    <td className="p-3">שלפוחיות קרומיות (איחוי/התקפלות קרום)</td>
                    <td className="p-3">הפרשת אינסולין, אנזימי עיכול, בליעת חיידקים (פגוציטוזה)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Table 3: Graph Reading Rules */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <LineChart className="h-5 w-5 text-teal-600" />
              <span>3. כללי ברזל לקריאת גרפים בבגרות (הבחנה קריטית ביחידה 4)</span>
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 dark:border-teal-900/70 dark:bg-teal-950/20">
                <h3 className="text-sm font-extrabold text-teal-900 dark:text-teal-300">
                  סוג א׳: ציר Y = קצב תגובה | ציר X = ריכוז סובסטרט
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <li>• <strong>חלק עולה:</strong> ריכוז הסובסטרט הוא הגורם המגביל (עדיין יש אתרים פעילים פנויים).</li>
                  <li>• <strong>חלק אופקי (התיישרות):</strong> התגובה <strong>ממשיכה בקצב מרבי קבוע!</strong> היא לא נעצרה!</li>
                  <li>• <strong>הסיבה להתיישרות:</strong> רוויה — כל מולקולות האנזים תפוסות. ריכוז האנזים (או טמפ׳/pH) הפך לגורם המגביל.</li>
                </ul>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/70 dark:bg-amber-950/20">
                <h3 className="text-sm font-extrabold text-amber-900 dark:text-amber-300">
                  סוג ב׳: ציר Y = כמות תוצר מצטברת | ציר X = זמן
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <li>• <strong>שיפוע העקומה:</strong> מייצג את קצב התגובה בכל רגע. בתחילה השיפוע חד (ריכוז סובסטרט גבוה).</li>
                  <li>• <strong>חלק אופקי (התיישרות):</strong> קצב התגובה ירד ל-0 — <strong>התגובה נעצרה לחלוטין!</strong></li>
                  <li>• <strong>הסיבה להתיישרות:</strong> כל הסובסטרט במבחנה אזל והפך לתוצר (מיצוי סובסטרט) — לא בגלל שהאנזים &ldquo;התכלה&rdquo;!</li>
                </ul>
              </div>
            </div>
          </section>
            </div>
          )}
        </div>
      )}

      {/* Inline File Viewer Modal */}
      {viewingSummary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === "Escape") setViewingSummary(null);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingSummary(null);
          }}
        >
          <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#111c2e]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {viewingSummary.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingSummary.originalFilename} • הועלה ע״י {viewingSummary.uploaderName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`${viewingSummary.fileUrl}?download=1`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>הורד</span>
                </a>
                <button
                  type="button"
                  onClick={() => setViewingSummary(null)}
                  aria-label="סגור צפייה"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4 dark:bg-slate-950">
              {viewingSummary.mimeType.startsWith("image/") ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={viewingSummary.fileUrl}
                  alt={viewingSummary.title}
                  className="mx-auto max-h-full rounded-xl object-contain shadow-sm"
                />
              ) : viewingSummary.mimeType.includes("pdf") ? (
                <iframe
                  src={viewingSummary.fileUrl}
                  title={viewingSummary.title}
                  className="h-full w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800"
                />
              ) : textPreview ? (
                <pre className="mx-auto max-w-3xl whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-6 font-sans text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
                  {textPreview}
                </pre>
              ) : (
                <div className="mx-auto max-w-3xl space-y-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
