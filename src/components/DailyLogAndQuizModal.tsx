"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  History,
  Loader2,
  MessageSquareShare,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { BootstrapData, CourseId, DailyStudyLog, QuizQuestion } from "@/types/app";
import { aiFetch, getAiEngine, isPuterSignedIn } from "@/lib/ai-client";
import { getTrapEnabled, setTrapEnabled } from "@/lib/trap-words";
import { useUiFeedback } from "./UiFeedback";
import BioText from "./BioText";
import TrapText from "./TrapText";
import PuterConnectBanner from "./PuterConnectBanner";

interface DailyLogAndQuizModalProps {
  open: boolean;
  onClose: () => void;
  data: BootstrapData;
  player: string;
  defaultMinutes?: number;
  initialLog?: DailyStudyLog | null;
  onDataChanged: () => Promise<void>;
}

interface GeneratedOpenQ {
  prompt: string;
  rubricHints: string[];
  unitId: number;
}

const CONFIDENCE_LABELS: Array<{ val: 1 | 2 | 3 | 4 | 5; label: string }> = [
  { val: 1, label: "1 — חלש מאוד" },
  { val: 2, label: "2 — עוד לא סגור" },
  { val: 3, label: "3 — סביר" },
  { val: 4, label: "4 — טוב" },
  { val: 5, label: "5 — שליטה מלאה" },
];

export default function DailyLogAndQuizModal({
  open,
  onClose,
  data,
  player,
  defaultMinutes = 90,
  initialLog = null,
  onDataChanged,
}: DailyLogAndQuizModalProps) {
  const { toast } = useUiFeedback();
  const draftKey = `biohq_daily_log_draft_${player}`;

  const [view, setView] = useState<"form" | "quiz" | "history">("form");
  const [courseId, setCourseId] = useState<CourseId>(
    initialLog?.courseId || data.playerStage?.courseId || data.curriculumConfig?.activeCourseId || "cell"
  );
  const [selectedUnits, setSelectedUnits] = useState<number[]>(
    initialLog?.unitIds || (data.playerStage?.unitId ? [data.playerStage.unitId] : [])
  );
  const [selectedSubs, setSelectedSubs] = useState<string[]>(
    initialLog?.subchapterIds || (data.playerStage?.subchapterId ? [data.playerStage.subchapterId] : [])
  );
  const [minutesStudied, setMinutesStudied] = useState<number>(initialLog?.minutesStudied || defaultMinutes);
  const [summaryText, setSummaryText] = useState<string>(initialLog?.summaryText || "");
  const [confidence, setConfidence] = useState<1 | 2 | 3 | 4 | 5>(initialLog?.confidence || 3);
  const [markCompleted, setMarkCompleted] = useState<boolean>(true);
  const [savingOnly, setSavingOnly] = useState(false);
  const [launchingQuiz, setLaunchingQuiz] = useState(false);

  // Instant Quiz State
  const [activeLogId, setActiveLogId] = useState<string | null>(initialLog?.id || null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [openQuestion, setOpenQuestion] = useState<GeneratedOpenQ | null>(null);
  const [usedFallbackBank, setUsedFallbackBank] = useState(false);
  const [lastQuizParams, setLastQuizParams] = useState<{
    unitIds: number[];
    subchapterIds: string[];
    summaryText: string;
  } | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const [certainty, setCertainty] = useState<"low" | "mid" | "high">("mid");
  const [score, setScore] = useState(0);
  const [recordedAnswers, setRecordedAnswers] = useState<
    Array<{ questionId: string; unitId: number; isCorrect: boolean; confidence: "sure" | "guess" }>
  >([]);
  const [trapOn, setTrapOn] = useState(true);
  const [quizDone, setQuizDone] = useState(false);
  const [openAnswer, setOpenAnswer] = useState("");
  const [openHintsVisible, setOpenHintsVisible] = useState(false);
  const [sharingChat, setSharingChat] = useState(false);

  useEffect(() => {
    setTrapOn(getTrapEnabled());
  }, []);

  // Close modal on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Load draft (or fall back to the student's permanently saved stage) when opening fresh
  useEffect(() => {
    if (!open) return;
    if (initialLog) {
      setCourseId(initialLog.courseId);
      setSelectedUnits(initialLog.unitIds || []);
      setSelectedSubs(initialLog.subchapterIds || []);
      setMinutesStudied(initialLog.minutesStudied || defaultMinutes);
      setSummaryText(initialLog.summaryText || "");
      setConfidence(initialLog.confidence || 3);
      setActiveLogId(initialLog.id);
      setView("form");
      return;
    }

    setActiveLogId(null);
    setMinutesStudied(defaultMinutes);
    setView("form");
    let loadedDraft = false;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.courseId) setCourseId(parsed.courseId);
        if (Array.isArray(parsed.unitIds)) setSelectedUnits(parsed.unitIds);
        if (Array.isArray(parsed.subchapterIds)) setSelectedSubs(parsed.subchapterIds);
        if (typeof parsed.summaryText === "string") setSummaryText(parsed.summaryText);
        if (typeof parsed.confidence === "number") setConfidence(parsed.confidence);
        loadedDraft =
          (Array.isArray(parsed.unitIds) && parsed.unitIds.length > 0) ||
          (Array.isArray(parsed.subchapterIds) && parsed.subchapterIds.length > 0) ||
          Boolean(parsed.summaryText && String(parsed.summaryText).trim());
      }
    } catch {
      // ignore draft read
    }

    if (!loadedDraft && data.playerStage) {
      if (data.playerStage.courseId) setCourseId(data.playerStage.courseId);
      if (data.playerStage.unitId) setSelectedUnits([data.playerStage.unitId]);
      if (data.playerStage.subchapterId) setSelectedSubs([data.playerStage.subchapterId]);
      else if (data.playerStage.stageText && !data.playerStage.unitId) {
        setSummaryText((prev) => prev || `למדתי בשלב: ${data.playerStage!.stageText}`);
      }
    }
  }, [open, initialLog, draftKey, defaultMinutes, data.playerStage]);

  // Auto-save form draft to localStorage
  useEffect(() => {
    if (!open || initialLog || view !== "form") return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          courseId,
          unitIds: selectedUnits,
          subchapterIds: selectedSubs,
          summaryText,
          confidence,
        })
      );
    } catch {
      // ignore
    }
  }, [open, initialLog, view, courseId, selectedUnits, selectedSubs, summaryText, confidence, draftKey]);

  const courseUnits = useMemo(
    () => data.units.filter((u) => u.courseId === courseId),
    [data.units, courseId]
  );

  const playerLogs = useMemo(
    () => (data.studyLogs || []).filter((l) => l.playerName === player),
    [data.studyLogs, player]
  );

  if (!open) return null;

  const toggleUnit = (uid: number) => {
    setSelectedUnits((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const toggleSub = (scId: string, uid: number) => {
    setSelectedSubs((prev) => {
      const exists = prev.includes(scId);
      const next = exists ? prev.filter((x) => x !== scId) : [...prev, scId];
      if (!exists && !selectedUnits.includes(uid)) {
        setSelectedUnits((uPrev) => [...uPrev, uid]);
      }
      return next;
    });
  };

  const persistStudyLog = async (): Promise<string | null> => {
    const res = await fetch("/api/study-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: player,
        dateIso: new Date().toISOString().slice(0, 10),
        courseId,
        unitIds: selectedUnits.length > 0 ? selectedUnits : courseUnits.slice(0, 1).map((u) => u.id),
        subchapterIds: selectedSubs,
        minutesStudied,
        summaryText: summaryText.trim(),
        confidence,
        markCompleted,
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "שגיאה בשמירת תיעוד הלמידה.");
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    await onDataChanged();
    return json.log?.id || null;
  };

  const handleSaveOnly = async () => {
    if (selectedUnits.length === 0 && selectedSubs.length === 0 && !summaryText.trim()) {
      toast("סמן לפחות יחידה/תת-פרק או כתוב משפט אחד על מה שלמדת.", "error");
      return;
    }
    setSavingOnly(true);
    try {
      await persistStudyLog();
      toast("תיעוד הלמידה נשמר ביומן! ✅", "success");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "שגיאה בשמירה", "error");
    } finally {
      setSavingOnly(false);
    }
  };

  /** Always-available built-in question bank builder for instant fallback without AI errors */
  const fetchBuiltInQuiz = async (unitsForQuiz: number[], subsForQuiz: string[]): Promise<QuizQuestion[]> => {
    const collected: QuizQuestion[] = [];
    const seen = new Set<string>();
    const addUnique = (arr: QuizQuestion[]) => {
      for (const q of arr) {
        if (!seen.has(q.id)) {
          seen.add(q.id);
          collected.push(q);
        }
      }
    };

    // 1) Exact subchapter matches
    for (const sc of subsForQuiz.slice(0, 3)) {
      const r = await fetch(
        `/api/questions?mode=single&player=${encodeURIComponent(player)}&subchapterId=${encodeURIComponent(sc)}&limit=3`
      ).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (Array.isArray(j?.questions)) addUnique(j.questions);
    }

    // 2) Unit matches
    if (collected.length < 6 && unitsForQuiz.length > 0) {
      const r = await fetch(
        `/api/questions?mode=mixed&player=${encodeURIComponent(player)}&unitIds=${encodeURIComponent(unitsForQuiz.join(","))}&perUnit=4`
      ).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (Array.isArray(j?.questions)) addUnique(j.questions);
    }

    // 3) Top up from sprint pool if needed
    if (collected.length < 5) {
      const r = await fetch(`/api/questions?mode=sprint&player=${encodeURIComponent(player)}&limit=6`).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (Array.isArray(j?.questions)) addUnique(j.questions);
    }

    return collected.slice(0, 6);
  };

  const launchInstantQuiz = async (overrideParams?: {
    logId?: string | null;
    unitIds: number[];
    subchapterIds: string[];
    summaryText: string;
    forceAi?: boolean;
  }) => {
    const unitsForQuiz =
      overrideParams?.unitIds && overrideParams.unitIds.length > 0
        ? overrideParams.unitIds
        : selectedUnits.length > 0
          ? selectedUnits
          : courseUnits.slice(0, 1).map((u) => u.id);

    const subsForQuiz = overrideParams?.subchapterIds ?? selectedSubs;
    const textForQuiz = overrideParams?.summaryText ?? summaryText.trim();

    if (unitsForQuiz.length === 0 && subsForQuiz.length === 0 && !textForQuiz) {
      toast("בחר לפחות יחידה או כתוב מה למדת כדי ליצור בוחן.", "error");
      return;
    }

    setLaunchingQuiz(true);
    setLastQuizParams({ unitIds: unitsForQuiz, subchapterIds: subsForQuiz, summaryText: textForQuiz });

    try {
      const logIdToUse = overrideParams ? overrideParams.logId ?? null : await persistStudyLog();
      setActiveLogId(logIdToUse);

      let qs: QuizQuestion[] = [];
      let openQ: GeneratedOpenQ | null = null;
      let fallbackUsed = false;

      // Avoid blocking popup failures when Puter is not yet connected — immediately fall back to built-in bank
      const engine = getAiEngine();
      const skipAiToBank = !overrideParams?.forceAi && engine === "puter" && !(await isPuterSignedIn());

      if (!skipAiToBank) {
        try {
          const res = await aiFetch("/api/ai", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "quiz_today_log",
              playerName: player,
              unitIds: unitsForQuiz,
              subchapterIds: subsForQuiz,
              summaryText: textForQuiz,
              questionCount: 6,
            }),
          });
          const json = await res.json().catch(() => null);
          if (res.ok && Array.isArray(json?.questions) && json.questions.length > 0) {
            qs = json.questions;
            openQ = json.openQuestion || null;
          } else {
            fallbackUsed = true;
          }
        } catch {
          fallbackUsed = true;
        }
      } else {
        fallbackUsed = true;
      }

      if (qs.length === 0) {
        fallbackUsed = true;
        qs = await fetchBuiltInQuiz(unitsForQuiz, subsForQuiz);
      }

      if (qs.length === 0) {
        throw new Error("לא נמצאו שאלות מתאימות — נסה לסמן יחידה נוספת.");
      }

      setUsedFallbackBank(fallbackUsed);
      setQuizQuestions(qs);
      setOpenQuestion(openQ);
      setQIdx(0);
      setPickedOption(null);
      setScore(0);
      setRecordedAnswers([]);
      setQuizDone(false);
      setOpenAnswer("");
      setOpenHintsVisible(false);
      setView("quiz");
      await onDataChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "שגיאה בפתיחת הבוחן", "error");
    } finally {
      setLaunchingQuiz(false);
    }
  };

  const currentQ = quizQuestions[qIdx];

  const handlePickOption = (idx: number) => {
    if (pickedOption !== null || !currentQ) return;
    setPickedOption(idx);
    const isCorrect = idx === currentQ.correctIndex;
    if (isCorrect) setScore((s) => s + 1);
    setRecordedAnswers((prev) => [
      ...prev,
      {
        questionId: currentQ.id,
        unitId: currentQ.unitId,
        isCorrect,
        confidence: certainty === "low" ? "guess" : "sure",
      },
    ]);
  };

  const handleNextQuestion = async () => {
    if (qIdx + 1 < quizQuestions.length) {
      setQIdx((i) => i + 1);
      setPickedOption(null);
      setCertainty("mid");
    } else {
      setQuizDone(true);
      // Persist answers cleanly via race-free /api/quiz/submit
      if (recordedAnswers.length > 0) {
        await fetch("/api/quiz/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            playerName: player,
            mode: "daily_log",
            unitLabel: selectedUnits.length > 0 ? `בוחן יומי (יחידות ${selectedUnits.join(", ")})` : "בוחן יומי",
            answers: recordedAnswers,
          }),
        }).catch(() => undefined);
      }
      if (activeLogId) {
        await fetch("/api/study-logs", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: activeLogId,
            quizScore: {
              correct: score,
              total: quizQuestions.length,
              completedAt: new Date().toISOString(),
            },
          }),
        }).catch(() => undefined);
      }
      await onDataChanged();
    }
  };

  const handleShareScoreToChat = async () => {
    setSharingChat(true);
    try {
      const unitTxt = selectedUnits.length > 0 ? `יחידות ${selectedUnits.join(", ")}` : courseId;
      await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: player,
          text: `📚 סיימתי סשן לימוד (${minutesStudied} דק׳) על ${unitTxt}${summaryText ? ` — "${summaryText.slice(0, 70)}"` : ""} וקיבלתי ${score}/${quizQuestions.length} בבוחן המיידי! 💪`,
        }),
      });
      await onDataChanged();
      toast("ההישג שותף בצ׳אט החברים!", "success");
    } finally {
      setSharingChat(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-overlay-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-white"
          style={{ backgroundImage: "linear-gradient(to left, var(--brand-700), var(--brand-600))" }}
        >
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black">
              <Sparkles className="h-5 w-5" />
              <span>מה למדתי היום? ← בוחן בגרות מיידי</span>
            </h2>
            <p className="text-xs text-white/90">
              {player} • תעד ב-10 שניות וקבל מיד 5–8 שאלות מותאמות + שאלה פתוחה
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView(view === "history" ? "form" : "history")}
              className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold hover:bg-white/25 cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              <span>{view === "history" ? "הזנה חדשה" : `יומן (${playerLogs.length})`}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור חלון"
              className="rounded-xl bg-white/15 p-1.5 hover:bg-white/25 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {view === "form" && (
            <div className="space-y-4">
              {/* Course Selector Pills */}
              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                  1. באיזה קורס למדת היום?
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {data.courses.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCourseId(c.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                        courseId === c.id
                          ? "btn-brand shadow-xs"
                          : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200"
                      }`}
                    >
                      {c.shortTitle}
                    </button>
                  ))}
                </div>
              </div>

              {/* Units & Subchapter Chips */}
              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                  2. באילו יחידות ותתי-פרקים התמקדת? (בחר אחד או יותר)
                </label>
                <div className="max-h-56 space-y-2 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  {courseUnits.map((u) => {
                    const unitChecked = selectedUnits.includes(u.id);
                    return (
                      <div key={u.id} className="space-y-1.5 border-b border-slate-200/70 pb-2 last:border-none last:pb-0 dark:border-slate-700/60">
                        <button
                          type="button"
                          onClick={() => toggleUnit(u.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold cursor-pointer ${
                            unitChecked
                              ? "btn-brand"
                              : "bg-white text-slate-800 border border-slate-200 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-100"
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>יחידה {u.id}: {u.title}</span>
                        </button>
                        <div className="flex flex-wrap gap-1.5 pr-2">
                          {u.subchapters.map((sc) => {
                            const scPicked = selectedSubs.includes(sc.id);
                            return (
                              <button
                                key={sc.id}
                                type="button"
                                onClick={() => toggleSub(sc.id, u.id)}
                                className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                                  scPicked
                                    ? "bg-emerald-600 text-white"
                                    : "border border-slate-200 bg-white text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                }`}
                              >
                                {sc.id} {sc.title.slice(0, 28)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Free Text Summary + Minutes + Confidence */}
              <div className="grid gap-3 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <label className="mb-1 block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                    3. מה למדתי היום במילים שלי? (הטיוטה נשמרת אוטומטית)
                  </label>
                  <textarea
                    rows={3}
                    value={summaryText}
                    onChange={(e) => setSummaryText(e.target.value)}
                    placeholder="למשל: צפיתי בשיעור על משאבת נתרן-אשלגן, פלזמוליזה ואוסמוזה בתאי צמח..."
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-2.5 sm:col-span-5">
                  <div>
                    <label className="mb-1 block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                      זמן למידה (דקות)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={minutesStudied}
                      onChange={(e) => setMinutesStudied(Math.max(5, Number(e.target.value) || 30))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-extrabold text-slate-600 dark:text-slate-300">
                      תחושת שליטה בחומר
                    </label>
                    <select
                      value={confidence}
                      onChange={(e) => setConfidence(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                    >
                      {CONFIDENCE_LABELS.map((c) => (
                        <option key={c.val} value={c.val}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markCompleted}
                  onChange={(e) => setMarkCompleted(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                <span>סמן אוטומטית את תתי-הפרקים שבחרתי כהושלמו במסלול קמפוס IL</span>
              </label>

              {/* CTA Footer */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={savingOnly || launchingQuiz}
                  onClick={() => void handleSaveOnly()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-extrabold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {savingOnly ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ClipboardCheck className="h-3.5 w-3.5" />}
                  <span>שמור תיעוד בלבד</span>
                </button>
                <button
                  type="button"
                  disabled={launchingQuiz || savingOnly}
                  onClick={() => void launchInstantQuiz()}
                  className="btn-brand inline-flex min-h-10 items-center gap-2 rounded-xl px-5 py-2 text-xs font-black shadow-md disabled:opacity-60 cursor-pointer"
                >
                  {launchingQuiz ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>{launchingQuiz ? "מייצר בוחן מותאם להיום..." : "שמור ובחן אותי על מה שלמדתי היום!"}</span>
                </button>
              </div>
            </div>
          )}

          {view === "quiz" && !quizDone && currentQ && (
            <div className="space-y-4">
              {usedFallbackBank && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
                  <span className="font-bold">
                    📚 הבוחן הורכב מהמאגר המובנה. לחיבור AI חינמי לשאלות מותאמות אישית לחץ כאן:
                  </span>
                  <PuterConnectBanner
                    compact
                    forceShow
                    onConnected={() => {
                      if (lastQuizParams) {
                        void launchInstantQuiz({
                          logId: activeLogId,
                          unitIds: lastQuizParams.unitIds,
                          subchapterIds: lastQuizParams.subchapterIds,
                          summaryText: lastQuizParams.summaryText,
                          forceAi: true,
                        });
                      }
                    }}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
                <span>שאלה {qIdx + 1} מתוך {quizQuestions.length} • יחידה {currentQ.unitId}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !trapOn;
                      setTrapOn(next);
                      setTrapEnabled(next);
                    }}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                      trapOn
                        ? "border-rose-300 bg-rose-500/15 text-rose-800 dark:border-rose-800 dark:text-rose-200"
                        : "border-slate-200 text-slate-500 dark:border-slate-700"
                    }`}
                  >
                    הדגשת מוקשים: {trapOn ? "פעיל" : "כבוי"}
                  </button>
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-extrabold text-brand tabular-nums">
                    ניקוד ביניים: {score}
                  </span>
                </div>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="progress-brand h-full transition-all"
                  style={{ width: `${Math.round(((qIdx + 1) / quizQuestions.length) * 100)}%` }}
                />
              </div>

              {/* Certainty calibration before answering */}
              {pickedOption === null && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-500">כמה אתה בטוח לפני המענה?</span>
                  {(
                    [
                      { k: "low", label: "ניחוש" },
                      { k: "mid", label: "די בטוח" },
                      { k: "high", label: "בטוח ב-100%" },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.k}
                      type="button"
                      onClick={() => setCertainty(lvl.k)}
                      className={`rounded-lg px-2 py-0.5 font-bold cursor-pointer ${
                        certainty === lvl.k
                          ? "bg-brand-soft text-brand ring-1 ring-teal-500/40"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-sm font-bold leading-relaxed dark:border-slate-700 dark:bg-[#172338]">
                <TrapText text={currentQ.question} enabled={trapOn} />
              </div>

              <div className="space-y-2">
                {currentQ.options.map((opt, idx) => {
                  const chosen = pickedOption === idx;
                  const isCorrectOpt = idx === currentQ.correctIndex;
                  let cls =
                    "border-slate-200 bg-white hover:border-brand dark:border-slate-700 dark:bg-[#111b2e]";
                  if (pickedOption !== null) {
                    if (isCorrectOpt) {
                      cls = "border-emerald-500 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100";
                    } else if (chosen) {
                      cls = "border-rose-500 bg-rose-50 text-rose-950 dark:bg-rose-950/50 dark:text-rose-100";
                    }
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={pickedOption !== null}
                      onClick={() => handlePickOption(idx)}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border p-3 text-right text-xs font-semibold transition cursor-pointer ${cls}`}
                    >
                      <span className="flex-1 leading-relaxed">
                        <TrapText text={opt} enabled={trapOn} />
                      </span>
                      {pickedOption !== null && isCorrectOpt && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                      {pickedOption !== null && chosen && !isCorrectOpt && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                    </button>
                  );
                })}
              </div>

              {pickedOption !== null && (
                <div className="space-y-2 rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs leading-relaxed text-slate-800 dark:border-teal-800 dark:bg-teal-950/30 dark:text-slate-100">
                  <p className="font-extrabold text-teal-800 dark:text-teal-300">
                    {pickedOption === currentQ.correctIndex
                      ? certainty === "high"
                        ? "🎯 מדויק! שליטה מלאה ובטוחה."
                        : "✓ תשובה נכונה!"
                      : "✗ שים לב להסבר הבגרות:"}
                  </p>
                  <BioText text={currentQ.explanation} />
                  <div className="pt-1 text-left">
                    <button
                      type="button"
                      onClick={() => void handleNextQuestion()}
                      className="btn-brand rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      {qIdx + 1 < quizQuestions.length ? "לשאלה הבאה ←" : "סיום וסיכום הבוחן"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {view === "quiz" && quizDone && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-center dark:border-emerald-800 dark:bg-emerald-950/30">
                <div className="text-3xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {score} / {quizQuestions.length} ({Math.round((score / Math.max(1, quizQuestions.length)) * 100)}%)
                </div>
                <p className="mt-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                  הציון נשמר אוטומטית ביומן הלמידה של {player}!
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    disabled={sharingChat}
                    onClick={() => void handleShareScoreToChat()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <MessageSquareShare className="h-3.5 w-3.5" />
                    <span>{sharingChat ? "משתף..." : "שתף בצ׳אט החברים"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("history")}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                  >
                    צפה ביומן שלי
                  </button>
                </div>
              </div>

              {/* Optional Bagrut Open Question at the end of Today Quiz */}
              {openQuestion && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-[#172338]">
                  <h3 className="text-xs font-black text-brand">✍️ שאלת אתגר פתוחה לבגרות (אופציונלית לסיכום היום)</h3>
                  <p className="text-xs font-bold leading-relaxed">
                    <BioText text={openQuestion.prompt} />
                  </p>
                  <textarea
                    rows={3}
                    value={openAnswer}
                    onChange={(e) => setOpenAnswer(e.target.value)}
                    placeholder="נסח תשובה קצרה במבנה: גורם ← מנגנון ← תוצאה..."
                    className="w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenHintsVisible((v) => !v)}
                      className="rounded-lg border border-brand px-3 py-1 text-[11px] font-extrabold text-brand cursor-pointer"
                    >
                      {openHintsVisible ? "הסתר נקודות מחוון" : "השווה למחוון משרד החינוך"}
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="btn-brand rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      סיים וחזור לדף הבית
                    </button>
                  </div>
                  {openHintsVisible && (
                    <ul className="list-disc space-y-1 pr-5 text-xs text-slate-700 dark:text-slate-200">
                      {openQuestion.rubricHints.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {view === "history" && (
            <div className="space-y-2.5">
              {playerLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  עדיין אין רישומי למידה ביומן. הזן עכשיו מה למדת היום!
                </p>
              ) : (
                playerLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-[#172338]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                        <span className="text-brand tabular-nums">{log.dateIso}</span>
                        <span>• {log.minutesStudied} דק׳</span>
                        <span>• יחידות {log.unitIds.join(", ") || log.courseId}</span>
                        {log.quizScore && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            ציון בוחן: {log.quizScore.correct}/{log.quizScore.total}
                          </span>
                        )}
                      </div>
                      {log.summaryText && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{log.summaryText}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={launchingQuiz}
                      onClick={() =>
                        void launchInstantQuiz({
                          logId: log.id,
                          unitIds: log.unitIds,
                          subchapterIds: log.subchapterIds,
                          summaryText: log.summaryText,
                        })
                      }
                      className="btn-brand inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>היבחן שוב על יום זה</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
