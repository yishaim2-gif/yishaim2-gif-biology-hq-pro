"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  FlaskConical,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import { OPEN_QUESTION_BANK, OpenQ, UNSEEN_PARKINSON_12_2 } from "@/lib/open-bank";
import type { PlayerStageEntry, QuizQuestion } from "@/types/app";
import type { SimHistoryEntry, SimUnitBreakdown, SimWeakSubchapter } from "@/lib/bagrut-traps";
import { clearSession, loadSession, saveSession } from "@/lib/session-store";
import { playTimerChime } from "@/lib/timer-sound";
import BioText from "./BioText";
import MiniGuideBanner from "./MiniGuideBanner";
import TrapText from "./TrapText";

interface BagrutSimulatorProps {
  player: string;
  playerStage: PlayerStageEntry | null;
  onDataChanged: () => Promise<void>;
  onJumpToSubchapter?: (unitId: number, subchapterId?: string) => void;
  autoStartAdaptive?: boolean;
  onClearAutoStartAdaptive?: () => void;
}

type SimMode = "mini" | "full" | "unit" | "adaptive";
type SimPart = "A" | "B" | "C" | "D";

interface SavedSimPayload {
  mode: SimMode;
  examLabel: string;
  durationTotalSec: number;
  secondsLeft: number;
  activePart: SimPart;
  mcqs: QuizQuestion[];
  mcqIdx: number;
  chosenMap: Record<string, number>;
  eliminatedMap: Record<string, number[]>;
  flaggedSet: Record<string, boolean>;
  openItems: SimOpenItem[];
  openDrafts: Record<string, string>;
  checkedConcepts: Record<string, boolean>;
}

interface SimOpenItem {
  key: string;
  part: "B" | "C" | "D";
  title: string;
  unitId: number;
  subchapterId?: string;
  question: string;
  expectedConcepts: string[];
}

function formatClock(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function pickFullOpenQuestions(): SimOpenItem[] {
  const candidates: Array<{ unitId: number; q: OpenQ }> = [];
  for (const uid of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const list = OPEN_QUESTION_BANK[uid] || [];
    for (const q of list) candidates.push({ unitId: uid, q });
  }
  const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, 7);
  return shuffled.map((item, idx) => ({
    key: `partB-${idx}`,
    part: "B",
    title: `חלק ב׳ • שאלה ${idx + 1}/7 (בחר 5): ${item.q.title}`,
    unitId: item.unitId,
    subchapterId: item.q.subchapterId,
    question: item.q.question,
    expectedConcepts: item.q.expectedConcepts,
  }));
}

function buildUnseenPartC(): SimOpenItem[] {
  return UNSEEN_PARKINSON_12_2.questions.slice(0, 3).map((q) => ({
    key: `partC-${q.number}`,
    part: "C",
    title: `חלק ג׳ • סעיף חובה ${q.number}/3: ${q.title}`,
    unitId: 12,
    subchapterId: "12.2",
    question: q.question,
    expectedConcepts: q.expectedConcepts,
  }));
}

function buildDeepeningPartD(): SimOpenItem[] {
  return [
    {
      key: "partD-1",
      part: "D",
      title: "חלק ד׳ • העמקה (15 נק׳): בקרה על ביטוי גנים / חיידקים ונגיפים / פיזיולוגיה השוואתית",
      unitId: 8,
      subchapterId: "8.4",
      question:
        "בחר את נושא ההעמקה שלך (בקרה על ביטוי גנים / חיידקים ונגיפים / פיזיולוגיה השוואתית): הסבר מנגנון בקרה או התאמה מרכזי אחד מהנושא, והראה כיצד שינוי בסביבה משפיע על המנגנון והתוצאה התאית או הפיזיולוגית.",
      expectedConcepts: [
        "זיהוי ברור של הגורם הסביבתי / המשפיע",
        "מנגנון מולקולרי או פיזיולוגי מדויק",
        "קשר סיבתי לתוצאה הנצפית",
        "שמירה על הומאוסטזיס או חיסכון באנרגיה",
      ],
    },
  ];
}

function ScoreTrendChart({ history }: { history: SimHistoryEntry[] }) {
  if (history.length === 0) {
    return (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        עוד אין היסטוריית סימולציות — סיום הבחינה הראשונה יצייר כאן את גרף המגמה שלך.
      </p>
    );
  }
  const points = history.slice(-10);
  const w = 420;
  const h = 128;
  const padX = 28;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const coords = points.map((p, i) => ({
    x: points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * innerW,
    y: padY + (1 - Math.max(0, Math.min(100, p.score)) / 100) * innerH,
    p,
  }));
  const poly = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const avg = Math.round(points.reduce((a, b) => a + b.score, 0) / points.length);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-slate-700 dark:text-slate-200">מגמת ציונים ({points.length} סימולציות אחרונות)</span>
        <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-extrabold text-brand tabular-nums">
          ממוצע: {avg}
        </span>
      </div>
      <div className="overflow-x-auto" dir="ltr">
        <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full min-w-[260px]" role="img" aria-label="גרף מגמת ציוני סימולציה">
          {[0, 50, 100].map((v) => {
            const y = padY + (1 - v / 100) * innerH;
            return (
              <g key={v}>
                <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="3 3" />
                <text x={padX - 6} y={y + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity="0.55">
                  {v}
                </text>
              </g>
            );
          })}
          {coords.length > 1 && (
            <polyline fill="none" stroke="var(--brand-500)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={poly} />
          )}
          {coords.map((c, idx) => (
            <g key={c.p.id}>
              <circle cx={c.x} cy={c.y} r="4.5" fill="var(--brand-600)" stroke="#fff" strokeWidth="1.5">
                <title>{`${c.p.label}: ${c.p.score} (${new Date(c.p.createdAt).toLocaleDateString("he-IL")})`}</title>
              </circle>
              <text x={c.x} y={c.y - 8} textAnchor="middle" fontSize="9" fontWeight="bold" fill="currentColor">
                {c.p.score}
              </text>
              <text x={c.x} y={h - 3} textAnchor="middle" fontSize="8" fill="currentColor" opacity="0.55">
                #{idx + 1}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export default function BagrutSimulator({
  player,
  playerStage,
  onDataChanged,
  onJumpToSubchapter,
  autoStartAdaptive,
  onClearAutoStartAdaptive,
}: BagrutSimulatorProps) {
  const [phase, setPhase] = useState<"setup" | "running" | "debrief">("setup");
  const [mode, setMode] = useState<SimMode>("mini");
  const [selectedUnit, setSelectedUnit] = useState<number>(playerStage?.unitId || 1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [paused, setPaused] = useState(false);

  // History from biohq_state
  const [history, setHistory] = useState<SimHistoryEntry[]>([]);

  // Active exam state
  const [examLabel, setExamLabel] = useState("");
  const [durationTotalSec, setDurationTotalSec] = useState(25 * 60);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [activePart, setActivePart] = useState<SimPart>("A");
  const [mcqs, setMcqs] = useState<QuizQuestion[]>([]);
  const [mcqIdx, setMcqIdx] = useState(0);
  const [chosenMap, setChosenMap] = useState<Record<string, number>>({});
  const [eliminatedMap, setEliminatedMap] = useState<Record<string, number[]>>({});
  const [flaggedSet, setFlaggedSet] = useState<Record<string, boolean>>({});
  const [openItems, setOpenItems] = useState<SimOpenItem[]>([]);
  const [openDrafts, setOpenDrafts] = useState<Record<string, string>>({});
  const [checkedConcepts, setCheckedConcepts] = useState<Record<string, boolean>>({});

  // Debrief state
  const [savingResult, setSavingResult] = useState(false);
  const [savedEntry, setSavedEntry] = useState<SimHistoryEntry | null>(null);
  const submittedRef = useRef(false);
  const restoredRef = useRef(false);

  // Restore saved simulator session automatically on mount (only if not auto-starting adaptive)
  useEffect(() => {
    if (restoredRef.current || autoStartAdaptive) return;
    restoredRef.current = true;
    const saved = loadSession<SavedSimPayload>(player, "simulator");
    if (saved?.payload && Array.isArray(saved.payload.mcqs) && saved.payload.mcqs.length > 0) {
      const p = saved.payload;
      setMode(p.mode);
      setExamLabel(p.examLabel);
      setDurationTotalSec(p.durationTotalSec);
      setSecondsLeft(p.secondsLeft);
      setActivePart(p.activePart);
      setMcqs(p.mcqs);
      setMcqIdx(p.mcqIdx);
      setChosenMap(p.chosenMap || {});
      setEliminatedMap(p.eliminatedMap || {});
      setFlaggedSet(p.flaggedSet || {});
      setOpenItems(p.openItems || []);
      setOpenDrafts(p.openDrafts || {});
      setCheckedConcepts(p.checkedConcepts || {});
      setPaused(true); // resume gently paused so student controls clock restart
      setPhase("running");
    }
  }, [player, autoStartAdaptive]);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch(`/api/bagrut?player=${encodeURIComponent(player)}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.simHistory)) setHistory(json.simHistory);
    } catch {
      // ignore
    }
  }, [player]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const allCellSubOrder = useMemo(
    () => CELL_COURSE_UNIT_LIST.flatMap((u) => Object.keys(u.subchapters)),
    []
  );

  const stageMaxSubIdx = useMemo(() => {
    if (!playerStage?.subchapterId) return -1;
    return allCellSubOrder.indexOf(playerStage.subchapterId);
  }, [playerStage?.subchapterId, allCellSubOrder]);

  const stageMaxUnit = useMemo(() => {
    if (playerStage?.unitId && playerStage.unitId >= 1 && playerStage.unitId <= 12) return playerStage.unitId;
    return 4;
  }, [playerStage?.unitId]);

  const startExam = useCallback(
    async (chosenMode: SimMode) => {
      setLoading(true);
      setErrorMsg("");
      submittedRef.current = false;
      setSavedEntry(null);
      setChosenMap({});
      setEliminatedMap({});
      setFlaggedSet({});
      setOpenDrafts({});
      setCheckedConcepts({});
      setMcqIdx(0);
      setActivePart("A");
      setPaused(false);

      try {
        let url = "";
        let totalSec = 25 * 60;
        let label = "";

        if (chosenMode === "mini") {
          const unitIds = Array.from({ length: stageMaxUnit }, (_, i) => i + 1).join(",");
          url = `/api/questions?mode=exam&unitIds=${unitIds}&limit=30&player=${encodeURIComponent(player)}`;
          totalSec = 25 * 60;
          label = `מיני-בגרות עד ${playerStage?.stageText || `יחידה ${stageMaxUnit}`}`;
        } else if (chosenMode === "adaptive") {
          const unitIds = Array.from({ length: stageMaxUnit }, (_, i) => i + 1).join(",");
          url = `/api/questions?mode=exam&unitIds=${unitIds}&limit=40&player=${encodeURIComponent(player)}`;
          totalSec = 20 * 60;
          label = `מתכונת תפורה עליי (עד ${playerStage?.stageText || `יחידה ${stageMaxUnit}`})`;
        } else if (chosenMode === "full") {
          const unitIds = Array.from({ length: 12 }, (_, i) => i + 1).join(",");
          url = `/api/questions?mode=exam&unitIds=${unitIds}&limit=20&player=${encodeURIComponent(player)}`;
          totalSec = 90 * 60;
          label = "בגרות מלאה 043381 (90 דק׳)";
        } else {
          url = `/api/questions?mode=single&unitId=${selectedUnit}&limit=10&player=${encodeURIComponent(player)}`;
          totalSec = 15 * 60;
          label = `מבחן יחידה ${selectedUnit}`;
        }

        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error("לא ניתן לטעון שאלות כרגע.");
        const json = await res.json();
        let pool: QuizQuestion[] = Array.isArray(json.questions) ? json.questions : [];

        if (chosenMode === "adaptive") {
          // Prioritize wrong-bank questions & historical weak subchapters strictly up to playerStage
          let wrongIds = new Set<string>();
          try {
            const wRes = await fetch(`/api/questions?mode=wrong_bank&player=${encodeURIComponent(player)}&limit=20`, { cache: "no-store" });
            if (wRes.ok) {
              const wJson = await wRes.json();
              if (Array.isArray(wJson.questions)) {
                wrongIds = new Set(wJson.questions.map((q: QuizQuestion) => q.id));
                const existingIds = new Set(pool.map((q) => q.id));
                for (const wq of wJson.questions as QuizQuestion[]) {
                  if (wq.unitId <= stageMaxUnit && !existingIds.has(wq.id)) pool.unshift(wq);
                }
              }
            }
          } catch {
            // ignore offline wrong-bank enrichment
          }
          const weakSubs = new Set(history.flatMap((h) => h.weakSubchapters.map((w) => w.subchapterId)));
          if (stageMaxSubIdx >= 0) {
            const allowedSubs = new Set(allCellSubOrder.slice(0, stageMaxSubIdx + 1));
            const strict = pool.filter((q) => !q.subchapterId || allowedSubs.has(q.subchapterId));
            if (strict.length >= 6) pool = strict;
          }
          pool = [...pool]
            .sort((a, b) => {
              const sa = (wrongIds.has(a.id) ? 4 : 0) + (a.subchapterId && weakSubs.has(a.subchapterId) ? 2 : 0) + (a.difficulty === "bagrut" ? 1 : 0);
              const sb = (wrongIds.has(b.id) ? 4 : 0) + (b.subchapterId && weakSubs.has(b.subchapterId) ? 2 : 0) + (b.difficulty === "bagrut" ? 1 : 0);
              return sb - sa;
            })
            .slice(0, 12);
        } else if (chosenMode === "mini" && stageMaxSubIdx >= 0) {
          const allowedSubs = new Set(allCellSubOrder.slice(0, stageMaxSubIdx + 1));
          const strict = pool.filter((q) => !q.subchapterId || allowedSubs.has(q.subchapterId));
          if (strict.length >= 6) pool = strict;
          pool = pool.slice(0, 12);
        } else if (chosenMode === "mini") {
          pool = pool.slice(0, 12);
        }

        if (pool.length === 0) {
          throw new Error("לא נמצאו שאלות מתאימות למצב זה.");
        }

        setMode(chosenMode);
        setMcqs(pool);
        setOpenItems(
          chosenMode === "full" ? [...pickFullOpenQuestions(), ...buildUnseenPartC(), ...buildDeepeningPartD()] : []
        );
        setDurationTotalSec(totalSec);
        setSecondsLeft(totalSec);
        setExamLabel(label);
        setPhase("running");
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "שגיאה בפתיחת הסימולציה.");
      } finally {
        setLoading(false);
      }
    },
    [allCellSubOrder, history, player, playerStage?.stageText, selectedUnit, stageMaxSubIdx, stageMaxUnit]
  );

  // One-click adaptive mock trigger from HomeTab / PredictedScoreCard
  useEffect(() => {
    if (!autoStartAdaptive) return;
    onClearAutoStartAdaptive?.();
    void startExam("adaptive");
  }, [autoStartAdaptive, onClearAutoStartAdaptive, startExam]);

  // Persist running exam state automatically to localStorage
  useEffect(() => {
    if (phase !== "running" || mcqs.length === 0) return;
    const answeredCount = mcqs.filter((q) => typeof chosenMap[q.id] === "number").length;
    saveSession<SavedSimPayload>({
      kind: "simulator",
      player,
      label: examLabel || "סימולטור בגרות",
      subtitle: `שאלה ${mcqIdx + 1}/${mcqs.length} • נענו ${answeredCount}`,
      paused,
      secondsLeft,
      progressPct: Math.round(((answeredCount) / Math.max(1, mcqs.length)) * 100),
      payload: {
        mode,
        examLabel,
        durationTotalSec,
        secondsLeft,
        activePart,
        mcqs,
        mcqIdx,
        chosenMap,
        eliminatedMap,
        flaggedSet,
        openItems,
        openDrafts,
        checkedConcepts,
      },
    });
  }, [
    phase,
    player,
    mode,
    examLabel,
    durationTotalSec,
    secondsLeft,
    activePart,
    mcqs,
    mcqIdx,
    chosenMap,
    eliminatedMap,
    flaggedSet,
    openItems,
    openDrafts,
    checkedConcepts,
    paused,
  ]);

  const finishExam = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    clearSession(player, "simulator");
    setPaused(false);
    setPhase("debrief");
    setSavingResult(true);

    const usedSec = Math.max(1, durationTotalSec - secondsLeft);
    const mcqTotal = mcqs.length;
    const answersPayload = mcqs.map((q) => {
      const chosen = chosenMap[q.id];
      return {
        questionId: q.id,
        unitId: q.unitId,
        subchapterId: q.subchapterId,
        isCorrect: typeof chosen === "number" && chosen === q.correctIndex,
      };
    });
    const mcqCorrect = answersPayload.filter((a) => a.isCorrect).length;
    const mcqPct = mcqTotal > 0 ? Math.round((mcqCorrect / mcqTotal) * 100) : 0;

    // Unit breakdown
    const unitMap = new Map<number, { correct: number; total: number }>();
    for (const a of answersPayload) {
      const cur = unitMap.get(a.unitId) || { correct: 0, total: 0 };
      cur.total += 1;
      if (a.isCorrect) cur.correct += 1;
      unitMap.set(a.unitId, cur);
    }
    const unitBreakdown: SimUnitBreakdown[] = Array.from(unitMap.entries())
      .map(([unitId, v]) => ({ unitId, correct: v.correct, total: v.total, pct: Math.round((v.correct / v.total) * 100) }))
      .sort((a, b) => a.unitId - b.unitId);

    // Weakest 3 subchapters
    const subMap = new Map<string, { unitId: number; missed: number; total: number }>();
    for (const a of answersPayload) {
      const sid = a.subchapterId || `${a.unitId}.0`;
      const cur = subMap.get(sid) || { unitId: a.unitId, missed: 0, total: 0 };
      cur.total += 1;
      if (!a.isCorrect) cur.missed += 1;
      subMap.set(sid, cur);
    }
    const weakSubchapters: SimWeakSubchapter[] = Array.from(subMap.entries())
      .filter(([, v]) => v.missed > 0)
      .map(([subchapterId, v]) => ({ subchapterId, unitId: v.unitId, missed: v.missed, total: v.total }))
      .sort((a, b) => b.missed / b.total - a.missed / a.total || b.missed - a.missed)
      .slice(0, 3);

    // Official Ministry of Education 043381 weighting: A=32 (15+/20=32), B=35 (5 of 7), C=18 (3 compulsory), D=15 (deepening)
    let openSelfPct: number | undefined;
    let finalScore = mcqPct;
    if (mode === "full" && openItems.length > 0) {
      const partRatio = (part: "B" | "C" | "D", bestN?: number) => {
        const list = openItems.filter((it) => it.part === part);
        if (list.length === 0) return 0;
        const ratios = list.map((it) => {
          const denom = Math.max(1, it.expectedConcepts.length);
          const hit = it.expectedConcepts.filter((_, idx) => checkedConcepts[`${it.key}:${idx}`]).length;
          return hit / denom;
        });
        const sorted = bestN ? [...ratios].sort((a, b) => b - a).slice(0, bestN) : ratios;
        return sorted.reduce((a, b) => a + b, 0) / Math.max(1, sorted.length);
      };

      const hasAnyOpenChecked = openItems.some((it) =>
        it.expectedConcepts.some((_, idx) => checkedConcepts[`${it.key}:${idx}`])
      );
      if (hasAnyOpenChecked) {
        const partAPts = mcqCorrect >= 15 ? 32 : (mcqCorrect / 15) * 32;
        const partBPts = partRatio("B", 5) * 35;
        const partCPts = partRatio("C") * 18;
        const partDPts = partRatio("D") * 15;
        openSelfPct = Math.round(((partBPts + partCPts + partDPts) / 68) * 100);
        finalScore = Math.min(100, Math.round(partAPts + partBPts + partCPts + partDPts));
      } else {
        // Fallback when only Part A was answered
        finalScore = mcqCorrect >= 15 ? 100 : Math.round((mcqCorrect / 15) * 100);
      }
    }

    const entryPayload: SimHistoryEntry = {
      id: `sim-local-${Date.now()}`,
      mode,
      label: examLabel,
      score: finalScore,
      mcqCorrect,
      mcqTotal,
      openSelfPct,
      durationSec: usedSec,
      unitBreakdown,
      weakSubchapters,
      savedMistakes: answersPayload.filter((a) => !a.isCorrect).length,
      createdAt: new Date().toISOString(),
    };
    setSavedEntry(entryPayload);

    try {
      const res = await fetch("/api/bagrut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_simulation",
          playerName: player,
          entry: entryPayload,
          answers: answersPayload.map(({ questionId, unitId, isCorrect }) => ({ questionId, unitId, isCorrect })),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.entry) setSavedEntry(json.entry);
        if (Array.isArray(json.simHistory)) setHistory(json.simHistory);
        await onDataChanged();
      }
    } finally {
      setSavingResult(false);
    }
  }, [checkedConcepts, chosenMap, durationTotalSec, examLabel, mcqs, mode, onDataChanged, openItems, player, secondsLeft]);

  // Live countdown timer with pause freeze + auto-submit at 0
  useEffect(() => {
    if (phase !== "running" || paused) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          playTimerChime();
          void finishExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, paused, finishExam]);

  // Keyboard shortcuts: 1-4 select MCQ option during Part A
  useEffect(() => {
    if (phase !== "running" || activePart !== "A" || paused) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
        return;
      }
      if (e.key >= "1" && e.key <= "4") {
        const cur = mcqs[mcqIdx];
        const oIdx = Number(e.key) - 1;
        if (cur && oIdx < cur.options.length) {
          e.preventDefault();
          setChosenMap((prev) => ({ ...prev, [cur.id]: oIdx }));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, activePart, mcqs, mcqIdx, paused]);

  const toggleEliminate = (qId: string, optIdx: number) => {
    setEliminatedMap((prev) => {
      const cur = new Set(prev[qId] || []);
      if (cur.has(optIdx)) cur.delete(optIdx);
      else cur.add(optIdx);
      return { ...prev, [qId]: Array.from(cur) };
    });
  };

  const toggleFlag = (qId: string) => {
    setFlaggedSet((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  // =========================================================================
  // SETUP SCREEN
  // =========================================================================
  if (phase === "setup") {
    return (
      <div className="space-y-5">
        <MiniGuideBanner
          storageKey="biohq_guide_simulator"
          title="סימולטור בגרות 043381 ובודק X-Ray"
          tips={[
            "משקלי שאלון 043381 הרשמיים: חלק א׳ 20 שאלות ברירה (32 נק׳), חלק ב׳ פתוחות (35 נק׳), חלק ג׳ אנסין (18 נק׳), חלק ד׳ העמקה (15 נק׳).",
            "השתמשו בפוסל המסיחים (קו חוצה) ובדגל לבדיקה חוזרת כדי לנהל זמן כמו בבחינה אמיתית.",
            "לאחר ההגשה תחקרו את 3 תתי-הפרקים החלשים — הטעויות נשמרות אוטומטית בענן בבנק הטעויות, ובשאלות הפתוחות בודק ה-X-Ray מנתח לפי גורם ← מנגנון ← תוצאה.",
          ]}
        />
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
                <Target className="h-5 w-5 text-brand" />
                <span>סימולטור בגרות 043381</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                טיימר חי עם אזהרה ב-5 דקות אחרונות, דגל לבדיקה חוזרת, פוסל מסיחים ותחקיר מלא השומר טעויות לחיזוק בענן.
              </p>
            </div>
            {playerStage && (
              <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-extrabold text-brand">
                השלב שלך: {playerStage.stageText}
              </span>
            )}
          </div>

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-rose-300 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-800 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {/* Mode 0: Adaptive Mock 20 min */}
            <div className="flex flex-col justify-between rounded-2xl border border-teal-300/80 bg-gradient-to-br from-teal-50/80 to-emerald-50/40 p-4 dark:border-teal-700/60 dark:from-teal-950/35 dark:to-emerald-950/20">
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[10px] font-black text-white">אדפטיבי • 20 דק׳</span>
                  <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" />
                </div>
                <h3 className="mt-3 text-base font-black text-slate-900 dark:text-white">מתכונת תפורה עליי</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  12 שאלות עד {playerStage?.stageText || `יחידה ${stageMaxUnit}`} בעדיפות לחולשות, שגיאות פתוחות ומוקשים.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void startExam("adaptive")}
                className="btn-brand mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>התחל מתכונת אישית</span>
              </button>
            </div>

            {/* Mode 1: Mini-Bagrut 25 min */}
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/20">
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white">25 דקות</span>
                  <Clock className="h-4 w-4 text-emerald-600" />
                </div>
                <h3 className="mt-3 text-base font-black text-slate-900 dark:text-white">מיני-בגרות</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  עד 12 שאלות אמריקאיות מהחומר שלמדת עד {playerStage?.stageText || `יחידה ${stageMaxUnit}`}.
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void startExam("mini")}
                className="btn-brand mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                <span>התחל מיני-בגרות</span>
              </button>
            </div>

            {/* Mode 2: Full Bagrut 90 min */}
            <div className="flex flex-col justify-between rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-800/50 dark:bg-indigo-950/20">
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-black text-white">90 דקות</span>
                  <Award className="h-4 w-4 text-indigo-600" />
                </div>
                <h3 className="mt-3 text-base font-black text-slate-900 dark:text-white">בגרות מלאה (043381)</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  חלק א׳: 20 אמריקאיות (32 נק׳) • חלק ב׳: 5 מ-7 פתוחות (35 נק׳) • חלק ג׳: אנסין 3 חובה (18 נק׳) • חלק ד׳: העמקה (15 נק׳).
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void startExam("full")}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                <span>התחל בגרות מלאה</span>
              </button>
            </div>

            {/* Mode 3: Unit Exam 15 min */}
            <div className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[10px] font-black text-white">15 דקות</span>
                  <FlaskConical className="h-4 w-4 text-amber-600" />
                </div>
                <h3 className="mt-3 text-base font-black text-slate-900 dark:text-white">מבחן יחידה ממוקד</h3>
                <select
                  value={selectedUnit}
                  onChange={(e) => setSelectedUnit(Number(e.target.value))}
                  aria-label="בחר יחידה למבחן ממוקד"
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {CELL_COURSE_UNIT_LIST.map((u) => (
                    <option key={u.unitId} value={u.unitId}>
                      יחידה {u.unitId}: {u.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void startExam("unit")}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-black text-white hover:bg-amber-700 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                <span>התחל מבחן יחידה</span>
              </button>
            </div>
          </div>
        </div>

        {/* Score Trend Chart */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
            <TrendingUp className="h-4 w-4 text-brand" />
            <span>מגמת הציונים שלי בסימולטור</span>
          </div>
          <ScoreTrendChart history={history} />
        </div>
      </div>
    );
  }

  // =========================================================================
  // RUNNING EXAM SCREEN
  // =========================================================================
  if (phase === "running") {
    const isWarningTime = secondsLeft <= 5 * 60;
    const currentMcq = mcqs[mcqIdx];
    const eliminated = currentMcq ? eliminatedMap[currentMcq.id] || [] : [];
    const answeredCount = mcqs.filter((q) => typeof chosenMap[q.id] === "number").length;
    const flaggedCount = mcqs.filter((q) => flaggedSet[q.id]).length;

    return (
      <div className="space-y-4">
        {/* Sticky Top Exam Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-xs ${
            isWarningTime
              ? "border-rose-400 bg-rose-500/15 text-rose-900 dark:text-rose-100"
              : "border-slate-200 bg-white dark:border-white/10 dark:bg-[#111b2e]"
          }`}
        >
          <div>
            <div className="text-xs font-black">{examLabel}</div>
            <div className="text-[11px] opacity-75">
              נענו: {answeredCount}/{mcqs.length} {flaggedCount > 0 ? `• סומנו לבדיקה חוזרת: ${flaggedCount}` : ""}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-black tabular-nums ${
                paused
                  ? "bg-amber-500 text-white"
                  : isWarningTime
                    ? "animate-pulse bg-rose-600 text-white"
                    : "bg-slate-900 text-white dark:bg-slate-800"
              }`}
            >
              {paused ? <Pause className="h-4 w-4" /> : isWarningTime ? <AlertTriangle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
              <span>{formatClock(secondsLeft)}</span>
              {paused && <span className="text-[10px]">מושהה</span>}
              {!paused && isWarningTime && <span className="text-[10px]">פחות מ-5 דק׳!</span>}
            </div>
            <button
              type="button"
              onClick={() => setPaused((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              {paused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{paused ? "המשך תרגול" : "השהה תרגול"}</span>
            </button>
            <button
              type="button"
              onClick={() => void finishExam()}
              className="btn-gold rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
            >
              סיום והגשה לתחקיר
            </button>
          </div>
        </div>

        {paused && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs font-bold text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-100">
            <span>הטיימר הוקפא וכל התשובות, הסימונים והמסיחים שנפסלו נשמרו אוטומטית בדפדפן. אפשר לצאת ולהמשיך מאותה שנייה בכל רגע!</span>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="btn-brand inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>המשך מאיפה שעצרת</span>
            </button>
          </div>
        )}

        {/* Full-mode Part Switcher (A / B / C) */}
        {mode === "full" && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "A" as const, label: `חלק א׳ — ${mcqs.length} ברירה (32 נק׳)` },
                { id: "B" as const, label: "חלק ב׳ — 5 מ-7 פתוחות (35 נק׳)" },
                { id: "C" as const, label: "חלק ג׳ — אנסין 3 חובה (18 נק׳)" },
                { id: "D" as const, label: "חלק ד׳ — העמקה (15 נק׳)" },
              ]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePart(p.id)}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                  activePart === p.id
                    ? "btn-brand"
                    : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {/* Question Navigation Strip (Part A) */}
        {activePart === "A" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#111b2e]">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>פס ניווט שאלות (לחץ למעבר מהיר)</span>
              <span>דגל כתום = בדיקה חוזרת</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mcqs.map((q, i) => {
                const isAns = typeof chosenMap[q.id] === "number";
                const isFlag = Boolean(flaggedSet[q.id]);
                const isCur = i === mcqIdx;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setMcqIdx(i)}
                    className={`relative flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-extrabold tabular-nums cursor-pointer ${
                      isCur
                        ? "border-brand bg-brand-soft text-brand ring-2 ring-brand/40"
                        : isAns
                          ? "border-emerald-300 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {i + 1}
                    {isFlag && (
                      <Flag className="absolute -left-1 -top-1 h-3 w-3 fill-amber-500 text-amber-600" aria-label="מסומנת לבדיקה חוזרת" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PART A: Active MCQ Card */}
        {activePart === "A" && currentMcq && (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-extrabold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  שאלה {mcqIdx + 1} מתוך {mcqs.length}
                </span>
                <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-bold text-brand">
                  יחידה {currentMcq.unitId}{currentMcq.subchapterId ? ` • תת-פרק ${currentMcq.subchapterId}` : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleFlag(currentMcq.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  flaggedSet[currentMcq.id]
                    ? "border-amber-400 bg-amber-500/15 text-amber-800 dark:text-amber-200"
                    : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                <Flag className={`h-3.5 w-3.5 ${flaggedSet[currentMcq.id] ? "fill-amber-500" : ""}`} />
                <span>{flaggedSet[currentMcq.id] ? "מסומן לבדיקה חוזרת" : "סמן לבדיקה חוזרת"}</span>
              </button>
            </div>

            <div className="text-base font-bold leading-relaxed text-slate-900 dark:text-white">
              <TrapText text={currentMcq.question} />
            </div>

            <div className="mt-4 space-y-2.5">
              {currentMcq.options.map((opt, oIdx) => {
                const isSelected = chosenMap[currentMcq.id] === oIdx;
                const isElim = eliminated.includes(oIdx);
                return (
                  <div key={oIdx} className="flex items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setChosenMap((prev) => ({ ...prev, [currentMcq.id]: oIdx }));
                      }}
                      className={`flex flex-1 items-center gap-3 rounded-2xl border p-3.5 text-right text-sm transition cursor-pointer ${
                        isSelected
                          ? "border-brand bg-brand-soft font-bold text-slate-900 ring-2 ring-brand/30 dark:text-white"
                          : isElim
                            ? "border-slate-200/70 bg-slate-100/70 text-slate-400 line-through opacity-65 dark:border-slate-800 dark:bg-slate-900/40"
                            : "border-slate-200 bg-slate-50/60 text-slate-800 hover:border-brand/60 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/25 text-xs font-black">
                        {["א", "ב", "ג", "ד"][oIdx] || oIdx + 1}
                      </span>
                      <span className="flex-1"><BioText text={opt} /></span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleEliminate(currentMcq.id, oIdx)}
                      title={isElim ? "בטל פסילת מסיח" : "פסול מסיח (קו חוצה)"}
                      aria-label={isElim ? "בטל פסילת מסיח" : "פסול מסיח"}
                      className={`flex shrink-0 items-center justify-center rounded-2xl border px-3 text-xs font-bold transition cursor-pointer ${
                        isElim
                          ? "border-rose-400 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          : "border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                      }`}
                    >
                      <Scissors className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                disabled={mcqIdx === 0}
                onClick={() => setMcqIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold disabled:opacity-40 dark:border-slate-700 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
                <span>קודמת</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (mcqIdx < mcqs.length - 1) setMcqIdx((i) => i + 1);
                  else if (mode === "full") setActivePart("B");
                  else void finishExam();
                }}
                className="btn-brand inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
              >
                <span>
                  {mcqIdx < mcqs.length - 1
                    ? "שאלה הבאה"
                    : mode === "full"
                      ? "המשך לפרק ב׳"
                      : "סיים והגש"}
                </span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* PART B / C / D: Open, Unseen & Deepening Questions */}
        {(activePart === "B" || activePart === "C" || activePart === "D") && (
          <div className="space-y-4">
            {activePart === "C" && (
              <div className="rounded-3xl border border-indigo-200/80 bg-indigo-50/50 p-4 text-xs leading-relaxed dark:border-indigo-800/60 dark:bg-indigo-950/25">
                <h3 className="mb-1 text-sm font-black text-indigo-900 dark:text-indigo-200">
                  {UNSEEN_PARKINSON_12_2.title}
                </h3>
                <p className="text-slate-700 dark:text-slate-200">{UNSEEN_PARKINSON_12_2.background}</p>
                <p className="mt-2 font-semibold text-slate-800 dark:text-slate-100">
                  ניסוי 1: {UNSEEN_PARKINSON_12_2.experiment1.keyTakeaway}
                </p>
                <p className="mt-1 font-semibold text-slate-800 dark:text-slate-100">
                  ניסוי 2: {UNSEEN_PARKINSON_12_2.experiment2.keyTakeaway}
                </p>
              </div>
            )}

            {openItems
              .filter((it) => it.part === activePart)
              .map((it) => (
                <div
                  key={it.key}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]"
                >
                  <div className="text-xs font-extrabold text-brand">{it.title}</div>
                  <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                    {it.question}
                  </p>
                  <textarea
                    rows={4}
                    value={openDrafts[it.key] || ""}
                    onChange={(e) => setOpenDrafts((prev) => ({ ...prev, [it.key]: e.target.value }))}
                    placeholder="כתוב תשובה במבנה: גורם ← מנגנון ← תוצאה..."
                    className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
                  />
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <div className="mb-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      הערכה עצמית לפי מושגי המחוון (סמן מה הכללת בתשובתך):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {it.expectedConcepts.map((c, idx) => {
                        const ck = `${it.key}:${idx}`;
                        const on = Boolean(checkedConcepts[ck]);
                        return (
                          <label
                            key={ck}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                              on
                                ? "border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                                : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={(e) =>
                                setCheckedConcepts((prev) => ({ ...prev, [ck]: e.target.checked }))
                              }
                              className="accent-emerald-600"
                            />
                            <span>{c}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // DEBRIEF SCREEN
  // =========================================================================
  const entry = savedEntry;
  const tone =
    (entry?.score || 0) >= 85
      ? "border-emerald-300 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
      : (entry?.score || 0) >= 65
        ? "border-amber-300 bg-amber-500/15 text-amber-900 dark:text-amber-200"
        : "border-rose-300 bg-rose-500/15 text-rose-900 dark:text-rose-200";

  return (
    <div className="space-y-5">
      <div className={`rounded-3xl border p-6 ${tone}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-extrabold opacity-80">תחקיר בחינה • {entry?.label}</div>
            <h2 className="mt-1 text-2xl font-black">
              {entry && entry.score >= 85
                ? "ביצוע מצוין ברמת בגרות!"
                : entry && entry.score >= 65
                  ? "בסיס טוב — שווה לחדד את תתי-הפרקים החלשים."
                  : "מעולה שתרגלת — עכשיו נחזק בדיוק את מה שנפל."}
            </h2>
            <p className="mt-1.5 text-xs font-bold opacity-90">
              פרק א׳: {entry?.mcqCorrect}/{entry?.mcqTotal} נכונות
              {typeof entry?.openSelfPct === "number" ? ` • פרק ב׳+ג׳ (הערכה עצמית): ${entry.openSelfPct}%` : ""}
              {entry ? ` • זמן: ${formatClock(entry.durationSec)}` : ""}
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[11px] font-extrabold text-slate-800 dark:bg-slate-900/70 dark:text-slate-100">
              {savingResult ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>שומר טעויות לחיזוק בענן...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{entry?.savedMistakes || 0} טעויות נשמרו לחיזוק בענן בבנק הטעויות</span>
                </>
              )}
            </div>
          </div>
          <div className="text-5xl font-black tabular-nums">{entry?.score ?? 0}</div>
        </div>
      </div>

      {/* Unit breakdown + 3 weak subchapters */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
          <h3 className="mb-3 text-sm font-black text-slate-900 dark:text-white">פילוח לפי יחידה</h3>
          <div className="space-y-2.5">
            {(entry?.unitBreakdown || []).map((u) => (
              <div key={u.unitId} className="space-y-1 text-xs">
                <div className="flex justify-between font-bold">
                  <span>יחידה {u.unitId}</span>
                  <span className="tabular-nums">{u.correct}/{u.total} ({u.pct}%)</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      u.pct >= 80 ? "bg-emerald-500" : u.pct >= 55 ? "bg-amber-500" : "bg-rose-500"
                    }`}
                    style={{ width: `${u.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
          <h3 className="mb-3 text-sm font-black text-slate-900 dark:text-white">
            {entry?.mode === "adaptive"
              ? "3 הנושאים שבהם חזרה קצרה תעלה הכי הרבה נקודות"
              : "3 תתי-פרקים חלשים לחיזוק מיידי"}
          </h3>
          {entry && entry.weakSubchapters.length > 0 ? (
            <div className="space-y-2">
              {entry.weakSubchapters.map((ws) => (
                <div
                  key={ws.subchapterId}
                  className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50/60 px-3.5 py-2.5 text-xs dark:border-rose-900/60 dark:bg-rose-950/25"
                >
                  <div>
                    <div className="font-black text-rose-900 dark:text-rose-200">
                      תת-פרק {ws.subchapterId.endsWith(".0") ? `(יחידה ${ws.unitId})` : ws.subchapterId}
                    </div>
                    <div className="text-[11px] text-rose-700 dark:text-rose-300">
                      {ws.missed} טעויות מתוך {ws.total} שאלות
                    </div>
                  </div>
                  {onJumpToSubchapter && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToSubchapter(ws.unitId, ws.subchapterId.endsWith(".0") ? undefined : ws.subchapterId)
                      }
                      className="rounded-xl bg-white px-3 py-1.5 text-[11px] font-extrabold text-rose-800 shadow-2xs hover:bg-rose-100 dark:bg-slate-900 dark:text-rose-200 cursor-pointer"
                    >
                      תרגל עכשיו
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              לא נמצאו תתי-פרקים חלשים בסימולציה זו — עבודה מרשימה!
            </p>
          )}
        </div>
      </div>

      {/* Trend Chart */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <ScoreTrendChart history={history} />
      </div>

      {/* Answer Review */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">סקירת שאלות ותשובות</h3>
          <button
            type="button"
            onClick={() => setPhase("setup")}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>סימולציה חדשה</span>
          </button>
        </div>
        <div className="space-y-3">
          {mcqs.map((q, i) => {
            const chosen = chosenMap[q.id];
            const ok = chosen === q.correctIndex;
            return (
              <div
                key={q.id}
                className={`rounded-2xl border p-3.5 text-xs ${
                  ok
                    ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/15"
                    : "border-rose-200 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/15"
                }`}
              >
                <div className="flex items-start gap-2 font-bold text-slate-900 dark:text-white">
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <span>
                    {i + 1}. {q.question}
                  </span>
                </div>
                <div className="mt-1.5 pr-6 space-y-1 text-[11px]">
                  <div>
                    <span className="font-bold">התשובה הנכונה: </span>
                    <span className="text-emerald-700 dark:text-emerald-300">{q.options[q.correctIndex]}</span>
                  </div>
                  {!ok && typeof chosen === "number" && (
                    <div>
                      <span className="font-bold">בחרת: </span>
                      <span className="text-rose-700 dark:text-rose-300">{q.options[chosen]}</span>
                    </div>
                  )}
                  {!ok && typeof chosen !== "number" && (
                    <div className="text-rose-700 dark:text-rose-300 font-bold">לא סומנה תשובה</div>
                  )}
                  <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    <BioText text={q.explanation} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
