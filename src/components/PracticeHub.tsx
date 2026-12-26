"use client";

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import {
  BrainCircuit,
  RotateCcw,
  GraduationCap,
  FileCheck2,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  XCircle,
  MessageCircle,
  Lightbulb,
  Loader2,
  ShieldCheck,
  HelpCircle,
  Sparkles,
  Upload,
  Copy,
  Clock,
  MapPin,
  Pause,
  Play,
} from "lucide-react";
import { BootstrapData, ErrorReasonKey, QuizQuestion } from "@/types/app";
import { QuestionSkill, SKILL_LABELS } from "@/lib/curriculum";
import { SEED_FLASHCARDS } from "@/lib/seed-flashcards";
import { aiFetch } from "@/lib/ai-client";
import { getTrapEnabled, setTrapEnabled } from "@/lib/trap-words";
import { recordStudyActivity } from "@/lib/bagrut-guide";
import { launchSubtleConfetti } from "@/lib/confetti";
import { getQuizPerfectMessage, getThirdWrongMessage } from "@/lib/easter-eggs";
import { clearSession, loadSession, saveSession, type SavedSessionKind } from "@/lib/session-store";
import { playTimerChime } from "@/lib/timer-sound";
import ResumeSessionBanner from "./ResumeSessionBanner";
import TrapText from "./TrapText";
import BioText from "./BioText";
import MiniMarkdown from "./MiniMarkdown";
import OpenQuestionCard from "./OpenQuestionCard";
import WeakSpotRadar from "./WeakSpotRadar";
import GraphDecoderCard from "./GraphDecoderCard";
import PuterConnectBanner from "./PuterConnectBanner";
import { TabLoadingSkeleton } from "./TabSkeleton";

const FlashcardsModule = dynamic(() => import("./FlashcardsModule"), {
  loading: () => <TabLoadingSkeleton label="טוען כרטיסיות מושגים SM-2..." />,
});
const ExamsModule = dynamic(() => import("./ExamsModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מאגר בגרויות 2018–2026..." />,
});
const OpenGraderModule = dynamic(() => import("./OpenGraderModule"), {
  loading: () => <TabLoadingSkeleton label="טוען בודק X-Ray לשאלות פתוחות..." />,
});
const TrainingModule = dynamic(() => import("./TrainingModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מפצח ניסויים ומחקר..." />,
});
const BagrutScoreSimulator = dynamic(() => import("./BagrutScoreSimulator"), {
  loading: () => <TabLoadingSkeleton label="טוען מחשבון שקלול בגרות..." />,
});
const BagrutSimulator = dynamic(() => import("./BagrutSimulator"), {
  loading: () => <TabLoadingSkeleton label="טוען סימולטור בגרות 043381..." />,
});
const BagrutTrapsCenter = dynamic(() => import("./BagrutTrapsCenter"), {
  loading: () => <TabLoadingSkeleton label="טוען מרכז 59 מוקשי הבגרות..." />,
});
const UnseenGraphsLab = dynamic(() => import("./UnseenGraphsLab"), {
  loading: () => <TabLoadingSkeleton label="טוען מעבדת 6 אנסינים וגרפים..." />,
});

export interface PracticeLaunchConfig {
  section?: "hub" | "smart" | "wrong_flash" | "bagrut" | "mocks";
  wrongSub?: "wrong" | "flashcards";
  unitId?: number;
  subchapterId?: string;
  sprint?: boolean;
  catchup?: boolean;
  ministrySim?: boolean;
  adaptiveMock?: boolean;
  resumeSession?: SavedSessionKind;
  liveRoomId?: string;
  liveRoomQuestionIds?: string[];
  liveRoomTitle?: string;
}

interface PracticeHubProps {
  data: BootstrapData;
  player: string;
  launchConfig?: PracticeLaunchConfig | null;
  onClearLaunch: () => void;
  onDataChanged: () => Promise<void>;
  onGoToChat: () => void;
}

interface ActiveQ extends QuizQuestion {
  shuffled: Array<{ text: string; origIdx: number }>;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function PracticeHub({
  data,
  player,
  launchConfig,
  onClearLaunch,
  onDataChanged,
  onGoToChat,
}: PracticeHubProps) {
  const [, startNavTransition] = useTransition();
  const [section, setSectionRaw] = useState<"hub" | "smart" | "wrong_flash" | "bagrut" | "mocks">("hub");
  const [bagrutSub, setBagrutSubRaw] = useState<"simulator" | "traps" | "unseen_lab" | "exams" | "open" | "research">("simulator");
  const [wrongSub, setWrongSubRaw] = useState<"wrong" | "flashcards">("wrong");

  const setSection = useCallback(
    (next: "hub" | "smart" | "wrong_flash" | "bagrut" | "mocks") => {
      startNavTransition(() => setSectionRaw(next));
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );
  const setBagrutSub = useCallback(
    (next: "simulator" | "traps" | "unseen_lab" | "exams" | "open" | "research") => {
      startNavTransition(() => setBagrutSubRaw(next));
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );
  const setWrongSub = useCallback((next: "wrong" | "flashcards") => {
    startNavTransition(() => setWrongSubRaw(next));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // Smart Practice filters (initialized from the student's permanently saved stage)
  const [filterUnit, setFilterUnit] = useState<number>(data.playerStage?.unitId || 4);
  const [filterSub, setFilterSub] = useState<string>(data.playerStage?.subchapterId || "");
  const [filterSkill, setFilterSkill] = useState<string>("");
  const [summaryOnly, setSummaryOnly] = useState(false);
  const lastStageSyncRef = useRef<string>("");

  useEffect(() => {
    const key = `${player}|${data.playerStage?.stageText || ""}|${data.playerStage?.updatedAt || ""}`;
    if (lastStageSyncRef.current === key) return;
    lastStageSyncRef.current = key;
    try {
      const saved = sessionStorage.getItem(`biohq_practice_filter_${player}`);
      if (saved) {
        const parsed = JSON.parse(saved) as { unitId?: number; sub?: string; skill?: string };
        if (parsed.unitId) {
          setFilterUnit(parsed.unitId);
          setFilterSub(parsed.sub || "");
          setFilterSkill(parsed.skill || "");
          return;
        }
      }
    } catch {
      // ignore
    }
    if (data.playerStage?.unitId) {
      setFilterUnit(data.playerStage.unitId);
      setFilterSub(data.playerStage.subchapterId || "");
    }
  }, [player, data.playerStage]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        `biohq_practice_filter_${player}`,
        JSON.stringify({ unitId: filterUnit, sub: filterSub, skill: filterSkill })
      );
    } catch {
      // ignore
    }
  }, [player, filterUnit, filterSub, filterSkill]);

  // Quiz runner state
  const [running, setRunning] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [quizTitle, setQuizTitle] = useState("");
  const [quizMode, setQuizMode] = useState<string>("single");
  const [sprintSecondsLeft, setSprintSecondsLeft] = useState<number>(300);
  const [liveRoomId, setLiveRoomId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<ActiveQ[]>([]);
  const [idx, setIdx] = useState(0);
  const [selectedOrig, setSelectedOrig] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<"sure" | "guess">("sure");
  const [shakeWrong, setShakeWrong] = useState(false);
  const [taggedReason, setTaggedReason] = useState<Record<string, ErrorReasonKey>>({});
  const [answers, setAnswers] = useState<
    Array<{ q: ActiveQ; chosenOrig: number; isCorrect: boolean; confidence: "sure" | "guess" }>
  >([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [loadingQuizMode, setLoadingQuizMode] = useState<string>("");
  const [trapOn, setTrapOn] = useState(true);
  const [hintOpen, setHintOpen] = useState(false);
  const [simpleExplainOpen, setSimpleExplainOpen] = useState(false);
  const [aiHint, setAiHint] = useState("");
  const [hintBusy, setHintBusy] = useState(false);
  const [shareToast, setShareToast] = useState("");
  const [quizPaused, setQuizPaused] = useState(false);
  const [autoStartAdaptive, setAutoStartAdaptive] = useState(false);

  // Mock Exam Upload
  const [mockFile, setMockFile] = useState<File | null>(null);
  const [mockTitle, setMockTitle] = useState("");
  const [mockUploading, setMockUploading] = useState(false);
  const [mockMsg, setMockMsg] = useState("");

  useEffect(() => {
    setTrapOn(getTrapEnabled());
  }, []);

  // Gentle 5-minute break sprint timer (freezes when paused, never locks out the student)
  useEffect(() => {
    if (!running || reviewing || quizMode !== "sprint" || quizPaused) return;
    const interval = window.setInterval(() => {
      setSprintSecondsLeft((s) => {
        if (s === 1) playTimerChime();
        return s > 0 ? s - 1 : 0;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, reviewing, quizMode, quizPaused]);

  // Auto-save active quiz/sprint session to localStorage per player
  useEffect(() => {
    if (!running || reviewing || questions.length === 0) return;
    saveSession({
      kind: "practice",
      player,
      label: quizTitle || "תרגול",
      subtitle: `שאלה ${idx + 1}/${questions.length} • נענו ${answers.length}`,
      paused: quizPaused,
      secondsLeft: quizMode === "sprint" ? sprintSecondsLeft : undefined,
      progressPct: Math.round(((idx + (selectedOrig !== null ? 1 : 0)) / Math.max(1, questions.length)) * 100),
      payload: {
        questions,
        idx,
        selectedOrig,
        confidence,
        answers,
        quizTitle,
        quizMode,
        sprintSecondsLeft,
        liveRoomId,
      },
    });
  }, [running, reviewing, questions, idx, selectedOrig, confidence, answers, quizTitle, quizMode, sprintSecondsLeft, liveRoomId, quizPaused, player]);

  const handleResumeSavedSession = useCallback(
    (kind: SavedSessionKind) => {
      if (kind === "simulator") {
        setSection("bagrut");
        setBagrutSub("simulator");
        return;
      }
      if (kind === "xray") {
        setSection("bagrut");
        setBagrutSub("open");
        return;
      }
      if (kind === "flashcards") {
        setSection("wrong_flash");
        setWrongSub("flashcards");
        return;
      }
      const saved = loadSession<{
        questions: ActiveQ[];
        idx: number;
        selectedOrig: number | null;
        confidence: "sure" | "guess";
        answers: Array<{ q: ActiveQ; chosenOrig: number; isCorrect: boolean; confidence: "sure" | "guess" }>;
        quizTitle: string;
        quizMode: string;
        sprintSecondsLeft: number;
        liveRoomId: string | null;
      }>(player, "practice");
      if (saved?.payload && Array.isArray(saved.payload.questions) && saved.payload.questions.length > 0) {
        const p = saved.payload;
        setQuestions(p.questions);
        setIdx(Math.min(p.idx || 0, p.questions.length - 1));
        setSelectedOrig(p.selectedOrig ?? null);
        setConfidence(p.confidence || "sure");
        setAnswers(p.answers || []);
        setQuizTitle(p.quizTitle || "תרגול שמור");
        setQuizMode(p.quizMode || "single");
        setSprintSecondsLeft(typeof p.sprintSecondsLeft === "number" ? p.sprintSecondsLeft : 300);
        setLiveRoomId(p.liveRoomId || null);
        setQuizPaused(false);
        setHintOpen(false);
        setAiHint("");
        setReviewing(false);
        setRunning(true);
        setSection("smart");
      }
    },
    [player, setBagrutSub, setSection, setWrongSub]
  );

  const startQuizRun = useCallback(
    async (opts: {
      mode: string;
      title: string;
      unitId?: number;
      subchapterId?: string;
      skill?: string;
      ids?: string[];
      roomId?: string;
    }) => {
      setLoadingQuiz(true);
      setLoadingQuizMode(opts.mode);
      setShareToast("");
      try {
        const sp = new URLSearchParams();
        sp.set("player", player);
        if (opts.ids && opts.ids.length > 0) {
          sp.set("ids", opts.ids.join(","));
        } else {
          sp.set("mode", opts.mode);
          if (opts.unitId) sp.set("unitId", String(opts.unitId));
          if (opts.subchapterId) sp.set("subchapterId", opts.subchapterId);
          if (opts.skill) sp.set("skill", opts.skill);
          if (summaryOnly) sp.set("summaryOnly", "1");
          if (opts.mode === "sprint") sp.set("limit", "5");
          if (opts.mode === "mixed") {
            const allIds = data.units.map((u) => u.id).join(",");
            const cellIds = data.units.filter((u) => u.courseId === "cell").map((u) => u.id).join(",");
            sp.set("unitIds", opts.title.includes("2.6") ? "2,3,4" : opts.title.includes("מלא") ? allIds : cellIds || allIds);
            sp.set("perUnit", opts.title.includes("2.6") ? "4" : "2");
          }
        }
        const res = await fetch(`/api/questions?${sp.toString()}`);
        const json = await res.json();
        const raw: QuizQuestion[] = Array.isArray(json.questions) ? json.questions : [];
        if (raw.length === 0) {
          setShareToast("לא נמצאו שאלות בסינון זה. נסה לבחור יחידה אחרת או לבטל סינון.");
          return;
        }
        const prepared: ActiveQ[] = raw.map((q) => ({
          ...q,
          shuffled: shuffle(q.options.map((text, origIdx) => ({ text, origIdx }))),
        }));
        setQuestions(prepared);
        setIdx(0);
        setSelectedOrig(null);
        setConfidence("sure");
        setAnswers([]);
        setHintOpen(false);
        setAiHint("");
        setQuizTitle(opts.title);
        setQuizMode(opts.mode);
        setSprintSecondsLeft(300);
        setLiveRoomId(opts.roomId || null);
        setReviewing(false);
        setQuizPaused(false);
        setRunning(true);
        setSection("smart");
      } finally {
        setLoadingQuiz(false);
        setLoadingQuizMode("");
      }
    },
    [player, summaryOnly, data.units, setSection]
  );

  useEffect(() => {
    if (!launchConfig) return;
    if (launchConfig.adaptiveMock) {
      setSection("bagrut");
      setBagrutSub("simulator");
      setAutoStartAdaptive(true);
    } else if (launchConfig.resumeSession) {
      handleResumeSavedSession(launchConfig.resumeSession);
    } else if (launchConfig.liveRoomId && launchConfig.liveRoomQuestionIds?.length) {
      void startQuizRun({
        mode: "live_room",
        title: launchConfig.liveRoomTitle || "חדר תרגול חי",
        ids: launchConfig.liveRoomQuestionIds,
        roomId: launchConfig.liveRoomId,
      });
    } else if (launchConfig.catchup) {
      void startQuizRun({ mode: "mixed", title: "🤝 השלמה מהירה (פער 2.6–4.3: יחידות 2–4)" });
    } else if (launchConfig.ministrySim) {
      void startQuizRun({ mode: "mixed", title: "🏫 סימולציית בוחן רשמי משרד החינוך (י״א עיוני)" });
    } else if (launchConfig.sprint) {
      void startQuizRun({ mode: "sprint", title: "⚡ ספרינט הפסקה (5 דקות • 5 שאלות)" });
    } else if (launchConfig.unitId) {
      setFilterUnit(launchConfig.unitId);
      setFilterSub(launchConfig.subchapterId || "");
      void startQuizRun({
        mode: "single",
        unitId: launchConfig.unitId,
        subchapterId: launchConfig.subchapterId,
        title: launchConfig.subchapterId ? `תרגול תת-פרק ${launchConfig.subchapterId}` : `תרגול יחידה ${launchConfig.unitId}`,
      });
    } else if (launchConfig.section) {
      setSection(launchConfig.section);
      if (launchConfig.section === "wrong_flash" && launchConfig.wrongSub) {
        setWrongSub(launchConfig.wrongSub);
      }
    }
    onClearLaunch();
  }, [launchConfig, onClearLaunch, startQuizRun, handleResumeSavedSession, setBagrutSub, setSection, setWrongSub]);

  const currentQ = running ? questions[idx] : undefined;

  const handleChoose = useCallback(
    (origIdx: number) => {
      if (!currentQ || selectedOrig !== null) return;
      setSelectedOrig(origIdx);
      const isCorrect = origIdx === currentQ.correctIndex;
      if (!isCorrect) {
        setShakeWrong(true);
        window.setTimeout(() => setShakeWrong(false), 260);
      }
      setAnswers((prev) => [...prev, { q: currentQ, chosenOrig: origIdx, isCorrect, confidence }]);
      recordStudyActivity(player, 1);
    },
    [confidence, currentQ, player, selectedOrig]
  );

  const handleTagErrorReason = async (qId: string, reason: ErrorReasonKey) => {
    if (taggedReason[qId]) return;
    setTaggedReason((p) => ({ ...p, [qId]: reason }));
    await fetch("/api/error-reason", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName: player, reason }),
    }).catch(() => undefined);
  };

  const handleNext = useCallback(async () => {
    if (!currentQ) return;
    if (idx + 1 < questions.length) {
      setIdx((i) => i + 1);
      setSelectedOrig(null);
      setConfidence("sure");
      setHintOpen(false);
      setSimpleExplainOpen(false);
      setAiHint("");
      return;
    }

    // Finish quiz
    clearSession(player, "practice");
    setQuizPaused(false);
    setRunning(false);
    setReviewing(true);

    const scorePct = Math.round((answers.filter((a) => a.isCorrect).length / Math.max(1, answers.length)) * 100);
    if (scorePct === 100 && answers.length >= 3) {
      launchSubtleConfetti();
    }

    const payloadAnswers = answers.map((a) => ({
      questionId: a.q.id,
      unitId: a.q.unitId,
      isCorrect: a.isCorrect,
      confidence: a.confidence,
    }));

    await fetch("/api/quiz/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: player,
        mode: quizMode,
        unitLabel: quizTitle,
        answers: payloadAnswers,
      }),
    }).catch(() => undefined);

    if (liveRoomId) {
      const score = Math.round((answers.filter((a) => a.isCorrect).length / Math.max(1, answers.length)) * 100);
      const weakUnits = Array.from(new Set(answers.filter((a) => !a.isCorrect).map((a) => a.q.unitId)));
      await fetch("/api/live-rooms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: liveRoomId,
          playerName: player,
          score,
          answered: answers.length,
          weakUnits,
          finished: true,
        }),
      }).catch(() => undefined);
    }

    await onDataChanged();
  }, [answers, currentQ, idx, liveRoomId, onDataChanged, player, questions.length, quizMode, quizTitle]);

  // Keyboard shortcuts (1-4, Enter, H)
  useEffect(() => {
    if (!running || !currentQ) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key >= "1" && e.key <= "4" && selectedOrig === null) {
        const opt = currentQ.shuffled[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          handleChoose(opt.origIdx);
        }
      } else if (e.key === "Enter" && selectedOrig !== null) {
        e.preventDefault();
        void handleNext();
      } else if ((e.key === "h" || e.key === "H" || e.key === "י") && selectedOrig === null) {
        e.preventDefault();
        setHintOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentQ, handleChoose, handleNext, running, selectedOrig]);

  const handleShareToChat = async (q: QuizQuestion) => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: player,
        text: `שיתפתי שאלה מיחידה ${q.unitId} — מה דעתכם עליה?`,
        sharedQuestion: {
          id: q.id,
          unitId: q.unitId,
          question: q.question,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        },
      }),
    });
    if (res.ok) {
      setShareToast("השאלה שותפה בצ׳אט המגמה!");
      setTimeout(() => setShareToast(""), 3500);
    }
  };

  const handleAiHint = async () => {
    if (!currentQ || hintBusy) return;
    setHintBusy(true);
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        body: JSON.stringify({
          action: "tutor_chat",
          mode: "socratic",
          message: `תן רמז סוקרטי קצר בלי לגלות את התשובה:\n${currentQ.question}\nאפשרויות: ${currentQ.options.join(" | ")}`,
          history: [],
        }),
      });
      const json = await res.json();
      setAiHint(res.ok ? json.reply || "שים לב למושג הביולוגי המרכזי." : json.error || "שגיאה בקבלת רמז.");
    } finally {
      setHintBusy(false);
    }
  };

  const handleUploadMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mockFile) return;
    setMockUploading(true);
    setMockMsg("");
    try {
      const fd = new FormData();
      fd.append("file", mockFile);
      fd.append("title", mockTitle.trim() || mockFile.name.replace(/\.pdf$/i, ""));
      fd.append("uploaderName", player);
      const res = await fetch("/api/exams", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "ההעלאה נכשלה.");
      setMockFile(null);
      setMockTitle("");
      setMockMsg("המתכונת הועלתה וזמינה כעת לכל המגמה!");
    } catch (err) {
      setMockMsg(err instanceof Error ? err.message : "שגיאה בהעלאה.");
    } finally {
      setMockUploading(false);
    }
  };

  const selectedUnitObj = data.units.find((u) => u.id === filterUnit);

  // =========================================================================
  // HUB LANDING (4 LARGE CLEAR CARDS)
  // =========================================================================
  if (section === "hub" && !running && !reviewing) {
    const cards = [
      {
        id: "smart" as const,
        title: "תרגול חכם (יחידה / תת-פרק / מיומנות)",
        desc: "בחר יחידה, תת-פרק או מיומנות בגרות (גרפים, ניסויים, הומאוסטזיס) עם מד ביטחון, הדגשת מוקשים ושיתוף לצ׳אט.",
        badge: `${data.stats.totalQuestions} שאלות`,
        icon: BrainCircuit,
        tone: "from-teal-600 to-emerald-600",
      },
      {
        id: "wrong_flash" as const,
        title: "בנק הטעויות וכרטיסיות מושגים",
        desc: `חזרה מרווחת על שאלות שטעית או ניחשת (2 הצלחות לשחרור) + ${SEED_FLASHCARDS.length} כרטיסיות מושגים לכל 12 היחידות.`,
        badge: `${data.stats.wrongBankCount} בטעויות`,
        icon: RotateCcw,
        tone: "from-rose-500 to-orange-500",
      },
      {
        id: "bagrut" as const,
        title: "בגרות 043381 — סימולטור, 59 מוקשים, פתוחות ומבחנים",
        desc: "סימולטור 043381 (25/90/15 דק׳) עם תחקיר ומגמת ציונים, מרכז 59 מוקשי בגרות + בזק 5, בוחן X-Ray מקומי+AI ומאגר בגרויות 2018–2026.",
        badge: "סימולטור + 59 מוקשים",
        icon: GraduationCap,
        tone: "from-indigo-600 to-sky-600",
      },
      ...(data.siteConfig.featureFlags.guyAiMocks
        ? [
            {
              id: "mocks" as const,
              title: "מתכונות (GuyAI + מתכונות המגמה)",
              desc: "גישה ישירה למתכונות ופתרונות מלאים של GuyAI + העלאת מתכונות PDF משותפות לכל החברים.",
              badge: `${data.guyAiLinks.length} מקורות`,
              icon: FileCheck2,
              tone: "from-violet-600 to-purple-600",
            },
          ]
        : []),
    ];

    const matchedStageUnit = data.playerStage?.unitId
      ? data.units.find((u) => u.id === data.playerStage?.unitId)
      : undefined;
    const matchedStageSub =
      matchedStageUnit && data.playerStage?.subchapterId
        ? (matchedStageUnit.subchapters || []).find((s) => s.id === data.playerStage?.subchapterId)
        : undefined;

    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">תרגול, בגרויות ומתכונות</h1>
          <p className="mt-1 text-sm text-slate-500">בחר את סוג התרגול שמתאים לך עכשיו — הכול במקום אחד פשוט ונקי.</p>
        </div>

        <ResumeSessionBanner player={player} onResume={handleResumeSavedSession} />

        {data.playerStage && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/40 bg-brand-soft px-4 py-3.5 shadow-2xs">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl btn-brand">
                <MapPin className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-black text-brand">
                  השלב האישי השמור שלך: {data.playerStage.stageText}
                </div>
                <div className="mt-0.5 text-xs text-slate-700 dark:text-slate-200">
                  {matchedStageSub
                    ? `תת-פרק ${matchedStageSub.id} — ${matchedStageSub.title} (${matchedStageUnit?.shortTitle || ""})`
                    : matchedStageUnit
                      ? `יחידה ${matchedStageUnit.id} — ${matchedStageUnit.title}`
                      : "התרגול והכרטיסיות שלך מוכנים להמשך מהנקודה שבחרת."}
                </div>
              </div>
            </div>
            {matchedStageUnit && (
              <button
                type="button"
                disabled={loadingQuiz}
                onClick={() => {
                  setFilterUnit(matchedStageUnit.id);
                  setFilterSub(matchedStageSub?.id || "");
                  void startQuizRun({
                    mode: "single",
                    unitId: matchedStageUnit.id,
                    subchapterId: matchedStageSub?.id,
                    title: matchedStageSub
                      ? `תרגול השלב שלי: ${matchedStageSub.id}`
                      : `תרגול יחידה ${matchedStageUnit.id}`,
                  });
                }}
                className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {loadingQuiz ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BrainCircuit className="h-3.5 w-3.5" />}
                <span>תרגל עכשיו את {matchedStageSub ? matchedStageSub.id : `יחידה ${matchedStageUnit.id}`}</span>
              </button>
            )}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSection(c.id)}
                className="group flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 text-right shadow-xs transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-slate-800 dark:bg-[#0f172a] cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-sm ${c.tone}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {c.badge}
                    </span>
                  </div>
                  <h2 className="mt-4 text-lg font-extrabold text-slate-900 group-hover:text-teal-700 dark:text-white dark:group-hover:text-teal-300">
                    {c.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{c.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-extrabold text-teal-700 dark:text-teal-400">
                  <span>פתח עכשיו</span>
                  <ArrowRight className="h-3.5 w-3.5 rotate-180" />
                </span>
              </button>
            );
          })}
        </div>

        {/* Visual Bagrut 043381 Graph Decoder Card */}
        <GraphDecoderCard defaultOpen={false} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Back to Practice Hub bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setReviewing(false);
            setSection("hub");
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
        >
          <ArrowRight className="h-4 w-4" />
          <span>חזרה למרכז התרגול</span>
        </button>

        {shareToast && (
          <div className="flex items-center gap-2 rounded-xl bg-teal-50 px-3.5 py-1.5 text-xs font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
            <span>{shareToast}</span>
            {shareToast.includes("צ׳אט") && (
              <button type="button" onClick={onGoToChat} className="underline cursor-pointer">
                לצ׳אט
              </button>
            )}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* SECTION 1: SMART PRACTICE (FILTER + RUNNER + REVIEW)                */}
      {/* =================================================================== */}
      {section === "smart" && !running && !reviewing && (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
          <h2 className="text-lg font-extrabold">תרגול חכם – סנן לפי יחידה, תת-פרק או מיומנות בגרות</h2>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-bold">
              יחידת לימוד
              <select
                value={filterUnit}
                onChange={(e) => {
                  setFilterUnit(Number(e.target.value));
                  setFilterSub("");
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {data.courses.map((course) => {
                  const cUnits = data.units.filter((u) => u.courseId === course.id);
                  if (cUnits.length === 0) return null;
                  return (
                    <optgroup key={course.id} label={course.title}>
                      {cUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          יחידה {u.id}: {u.shortTitle} ({u.questionCount})
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </label>

            <label className="block text-xs font-bold">
              תת-פרק (אופציונלי)
              <select
                value={filterSub}
                onChange={(e) => setFilterSub(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">כל תתי-הפרקים ביחידה</option>
                {(selectedUnitObj?.subchapters || []).map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.id} – {sc.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-bold">
              מיומנות בגרות (אופציונלי)
              <select
                value={filterSkill}
                onChange={(e) => setFilterSkill(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">כל המיומנויות</option>
                {(Object.keys(SKILL_LABELS) as QuestionSkill[]).map((sk) => (
                  <option key={sk} value={sk}>
                    {SKILL_LABELS[sk]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={summaryOnly}
              onChange={(e) => setSummaryOnly(e.target.checked)}
              className="h-4 w-4 accent-teal-600"
            />
            <span>רק שאלות שנוצרו מהסיכומים שהועלו</span>
          </label>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              disabled={loadingQuiz}
              onClick={() =>
                void startQuizRun({
                  mode: "single",
                  unitId: filterUnit,
                  subchapterId: filterSub || undefined,
                  skill: filterSkill || undefined,
                  title: filterSub ? `תת-פרק ${filterSub}` : `יחידה ${filterUnit}: ${selectedUnitObj?.shortTitle || ""}`,
                })
              }
              className="inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
            >
              {loadingQuizMode === "single" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BrainCircuit className="h-4 w-4" />}
              <span>התחל תרגול (10 שאלות)</span>
            </button>

            <button
              type="button"
              disabled={loadingQuiz}
              onClick={() => void startQuizRun({ mode: "sprint", title: "⚡ בוחן הפסקה (5 שאלות)" })}
              className="inline-flex items-center gap-2 rounded-2xl border border-teal-300 bg-teal-50 px-5 py-3 text-sm font-extrabold text-teal-800 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200 cursor-pointer"
            >
              {loadingQuizMode === "sprint" && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>⚡ בוחן הפסקה (5 שאלות)</span>
            </button>

            <button
              type="button"
              disabled={loadingQuiz}
              onClick={() => void startQuizRun({ mode: "survival", title: "🔥 אתגר הישרדות" })}
              className="inline-flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-extrabold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 cursor-pointer"
            >
              {loadingQuizMode === "survival" && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>🔥 אתגר הישרדות</span>
            </button>

            <button
              type="button"
              disabled={loadingQuiz}
              onClick={() => void startQuizRun({ mode: "mixed", title: "🏫 סימולציית בוחן משרד החינוך (מלא)" })}
              className="inline-flex items-center gap-2 rounded-2xl border border-indigo-300 bg-indigo-50 px-5 py-3 text-sm font-extrabold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 cursor-pointer"
            >
              {loadingQuizMode === "mixed" && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>🏫 סימולציית בוחן משרד החינוך</span>
            </button>
          </div>
        </div>
      )}

      {/* RUNNING QUIZ VIEW */}
      {running && currentQ && (
        <div className={`mx-auto max-w-3xl space-y-4 ${shakeWrong ? "animate-bio-shake" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-[#111b2e]">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
              <span className="rounded-lg bg-brand-soft px-2.5 py-1 text-brand">{quizTitle}</span>
              <span className="text-slate-500 tabular-nums dark:text-slate-400">
                {String(idx + 1).padStart(2, "0")} / {String(questions.length).padStart(2, "0")}
              </span>
              {quizMode === "sprint" && (
                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold tabular-nums ${
                    sprintSecondsLeft <= 60
                      ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  <span>
                    {String(Math.floor(sprintSecondsLeft / 60)).padStart(2, "0")}:
                    {String(sprintSecondsLeft % 60).padStart(2, "0")}
                  </span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuizPaused((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  quizPaused
                    ? "border-amber-400 bg-amber-500/20 text-amber-900 dark:text-amber-200"
                    : "border-slate-200 text-slate-600 hover:border-brand dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {quizPaused ? <Play className="h-3 w-3 fill-current" /> : <Pause className="h-3 w-3" />}
                <span>{quizPaused ? "המשך" : "השהה תרגול"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !trapOn;
                  setTrapOn(next);
                  setTrapEnabled(next);
                }}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                  trapOn
                    ? "border-rose-300 bg-rose-500/15 text-rose-800 dark:border-rose-800 dark:text-rose-200"
                    : "border-slate-200 text-slate-500 dark:border-slate-700"
                }`}
              >
                מוקשים: {trapOn ? "פעיל" : "כבוי"}
              </button>
              <button
                type="button"
                onClick={() => void handleShareToChat(currentQ)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-500/20 dark:border-indigo-700 dark:text-indigo-200 cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5" /> שתף בצ׳אט המגמה
              </button>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            {quizPaused && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-white/75 backdrop-blur-md dark:bg-[#0b1322]/75">
                <div className="text-base font-black text-slate-900 dark:text-white">התרגול מושהה — השאלה מוסתרת</div>
                <button
                  type="button"
                  onClick={() => setQuizPaused(false)}
                  className="btn-brand rounded-xl px-5 py-2 text-xs font-extrabold shadow-sm cursor-pointer"
                >
                  המשך תרגול עכשיו
                </button>
              </div>
            )}
            {/* Flush Animated Top Progress Bar (h-1.5) */}
            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800">
              <div
                className="progress-brand h-full transition-all duration-300"
                style={{ width: `${Math.round(((idx + 1) / Math.max(1, questions.length)) * 100)}%` }}
              />
            </div>

            <div className={`p-6 transition ${quizPaused ? "select-none blur-sm" : ""}`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-800">יחידה {currentQ.unitId}</span>
                  {currentQ.subchapterId && (
                    <span className="rounded-md bg-brand-soft px-2 py-0.5 text-brand">תת-פרק {currentQ.subchapterId}</span>
                  )}
                  {currentQ.skill && (
                    <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-800 dark:text-sky-200">
                      {SKILL_LABELS[currentQ.skill]}
                    </span>
                  )}
                </div>

                {/* Confidence Meter */}
                {selectedOrig === null && (
                  <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-[#172338]">
                    <button
                      type="button"
                      onClick={() => setConfidence("sure")}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                        confidence === "sure" ? "btn-brand" : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" /> בטוח
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfidence("guess")}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                        confidence === "guess" ? "bg-amber-500 text-white" : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <HelpCircle className="h-3.5 w-3.5" /> מנחש
                    </button>
                  </div>
                )}
              </div>

              <h3 className="text-lg font-bold leading-relaxed">
                <TrapText text={currentQ.question} enabled={trapOn && selectedOrig !== null} />
              </h3>

              {hintOpen && selectedOrig === null && (
                <div className="mt-3 space-y-2 rounded-xl border border-amber-300/60 bg-amber-500/10 p-3 text-xs">
                  <div className="rounded-lg bg-white/90 p-2.5 leading-relaxed text-slate-800 dark:bg-[#172338] dark:text-slate-100">
                    <div className="mb-1 flex items-center gap-1 font-extrabold text-amber-800 dark:text-amber-300">
                      <Lightbulb className="h-3.5 w-3.5" />
                      <span>רמז מהיר מובנה (ללא צורך בחיבור AI):</span>
                    </div>
                    <p>
                      השאלה בודקת את{" "}
                      <strong>{currentQ.skill ? SKILL_LABELS[currentQ.skill] : `מושגי יחידה ${currentQ.unitId}`}</strong>
                      {currentQ.subchapterId ? ` (תת-פרק ${currentQ.subchapterId})` : ""}.{" "}
                      {(() => {
                        const clean = currentQ.explanation.replace(/\s+/g, " ").trim();
                        const firstClause = clean.split(/[.:!—]/)[0] || "";
                        const words = firstClause.split(" ").slice(0, 7).join(" ");
                        return words.length > 8
                          ? `כיוון לחשיבה: בדוק את העיקרון הקשור ל-״${words}…״ ופסול מסיחים שמקשרים גורם לתוצאה בלי מנגנון.`
                          : "כיוון לחשיבה: חפש את ההבדל בין גורם, מנגנון ותוצאה, ושים לב למילות שלילה או השוואה בשאלה.";
                      })()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={hintBusy}
                      onClick={handleAiHint}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-white/80 px-3 py-1 font-bold text-amber-900 hover:bg-amber-50 dark:bg-slate-900 dark:text-amber-200 cursor-pointer"
                    >
                      {hintBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      <span>רוצה רמז עומק נוסף מ-AI?</span>
                    </button>
                    <PuterConnectBanner compact onConnected={() => void handleAiHint()} />
                  </div>
                  {aiHint && (
                    <div className="rounded-lg bg-white p-2.5 dark:bg-[#172338]">
                      <MiniMarkdown text={aiHint} />
                    </div>
                  )}
                </div>
              )}

              <div className="mt-4 space-y-2.5">
                {currentQ.shuffled.map((opt, i) => {
                  const chosen = selectedOrig === opt.origIdx;
                  const right = opt.origIdx === currentQ.correctIndex;
                  let cls =
                    "border-slate-200 bg-white hover:border-brand hover:bg-brand-soft/40 dark:border-slate-700 dark:bg-[#172338]";
                  if (selectedOrig !== null) {
                    if (right) {
                      cls =
                        "border-emerald-500 bg-emerald-500/15 text-emerald-950 shadow-sm shadow-emerald-500/20 dark:text-emerald-100";
                    } else if (chosen) {
                      cls = "border-rose-500 bg-rose-500/15 text-rose-950 dark:text-rose-100";
                    } else {
                      cls = "border-slate-200/60 opacity-50 dark:border-slate-800";
                    }
                  }
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={selectedOrig !== null}
                      onClick={() => handleChoose(opt.origIdx)}
                      className={`flex min-h-12 w-full items-start gap-3 rounded-2xl border p-4 text-right text-sm font-medium transition cursor-pointer ${cls}`}
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-extrabold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                        {i + 1}
                      </span>
                      <span className="flex-1 leading-relaxed">
                        <TrapText text={opt.text} enabled={trapOn && selectedOrig !== null} />
                      </span>
                      {selectedOrig !== null && right && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />}
                      {selectedOrig !== null && chosen && !right && <XCircle className="h-5 w-5 shrink-0 text-rose-600" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <span>קיצורים: 1–4 בחירה • Enter ↵ הבא • H רמז</span>
                {selectedOrig === null && (
                  <button
                    type="button"
                    onClick={() => setHintOpen((v) => !v)}
                    className="font-bold text-amber-600 hover:underline cursor-pointer"
                  >
                    💡 רמז (H)
                  </button>
                )}
              </div>

              {selectedOrig !== null && (
                <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-white/10 dark:bg-[#172338]">
                  <p className="flex flex-wrap items-center gap-2 font-extrabold">
                    <span>
                      {selectedOrig === currentQ.correctIndex
                        ? confidence === "guess"
                          ? "✅ צדקת בניחוש! השאלה נשמרה לחזרה כדי לוודא שליטה מלאה."
                          : "✅ תשובה נכונה!"
                        : confidence === "sure"
                          ? "❌ טעות בביטחון גבוה — השאלה הוקפצה לראש בנק הטעויות שלך!"
                          : "❌ טעות — השאלה נוספה לבנק הטעויות לחזרה."}
                    </span>
                    {selectedOrig === currentQ.correctIndex && confidence === "sure" && quizMode === "wrong_bank" && (
                      <span className="animate-bounce rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                        🎉 צעד לשחרור מבנק הטעויות!
                      </span>
                    )}
                  </p>
                  <div className="max-w-[72ch] text-xs leading-7 text-slate-700 dark:text-slate-300">
                    <BioText text={currentQ.explanation} />
                  </div>

                  {/* Quick local 2-sentence simplified explanation on wrong answers */}
                  {selectedOrig !== currentQ.correctIndex && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setSimpleExplainOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300/80 bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        <span>{simpleExplainOpen ? "הסתר הסבר פשוט" : "הסבר בפשטות ב-2 משפטים"}</span>
                      </button>
                      {simpleExplainOpen && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs leading-6 text-slate-800 dark:border-sky-800/60 dark:bg-sky-950/30 dark:text-slate-200">
                          {(() => {
                            const correctTxt = currentQ.options[currentQ.correctIndex] || "";
                            const sentences = currentQ.explanation
                              .replace(/\s+/g, " ")
                              .trim()
                              .split(/(?<=[.!?])\s+/)
                              .filter(Boolean);
                            const s1 = sentences[0] || `התשובה הנכונה היא: ${correctTxt}.`;
                            const s2 =
                              sentences[1] ||
                              `כדאי לזכור: ${correctTxt.replace(/\.+$/, "")}.`;
                            return (
                              <>
                                <p className="font-bold">{s1}</p>
                                <p className="mt-1">{s2}</p>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 4 Quick Error-Tagging Chips ("טעיתי כי...") */}
                  {selectedOrig !== currentQ.correctIndex && (
                    <div className="rounded-xl border border-amber-300/60 bg-amber-500/10 p-3 text-xs">
                      <div className="mb-1.5 font-extrabold text-amber-900 dark:text-amber-200">
                        טעיתי כי... (תובנה שבועית אוטומטית):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: "rushed", label: "⏱️ לא קראתי עד הסוף" },
                            { id: "trap", label: "⚠️ מוקש מילולי" },
                            { id: "concept", label: "🧠 שכחתי מושג" },
                            { id: "graph", label: "📊 בלבול בהבנה / גרף" },
                          ] as const
                        ).map((chip) => {
                          const pickedTag = taggedReason[currentQ.id] === chip.id;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              disabled={Boolean(taggedReason[currentQ.id])}
                              onClick={() => void handleTagErrorReason(currentQ.id, chip.id)}
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                                pickedTag
                                  ? "btn-brand border-transparent"
                                  : "border-slate-300 bg-white text-slate-700 hover:border-brand disabled:opacity-50 dark:border-slate-600 dark:bg-[#111b2e] dark:text-slate-200"
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {selectedOrig !== currentQ.correctIndex &&
                    answers.filter((a) => !a.isCorrect && a.q.unitId === currentQ.unitId).length >= 3 && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11.5px] font-bold text-indigo-900 dark:border-indigo-800/60 dark:bg-indigo-950/35 dark:text-indigo-200">
                        💡 {getThirdWrongMessage(player)}
                      </div>
                    )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleNext()}
                      className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-extrabold cursor-pointer"
                    >
                      <span>{idx + 1 < questions.length ? "לשאלה הבאה (Enter ↵)" : "סיים וצפה בסיכום"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* REVIEW VIEW */}
      {reviewing && (() => {
        const correctCnt = answers.filter((a) => a.isCorrect).length;
        const pct = Math.round((correctCnt / Math.max(1, answers.length)) * 100);
        const missesByUnit = new Map<number, number>();
        for (const a of answers) {
          if (!a.isCorrect) missesByUnit.set(a.q.unitId, (missesByUnit.get(a.q.unitId) || 0) + 1);
        }
        const weakestUnitId = Array.from(missesByUnit.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

        return (
          <div className="mx-auto max-w-3xl space-y-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
              <h2 className="text-2xl font-black">ציון: {pct}%</h2>
              <p className="mt-1 text-sm text-slate-500">
                ענית נכון על {correctCnt} מתוך {answers.length} שאלות ({quizTitle})
              </p>
              {pct === 100 && answers.length >= 2 && (
                <p className="mt-2 inline-flex rounded-full bg-emerald-500/15 px-3.5 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  {getQuizPerfectMessage(player)}
                </p>
              )}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReviewing(false);
                    setSection("hub");
                  }}
                  className="rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700 cursor-pointer"
                >
                  חזרה למרכז התרגול
                </button>
                {weakestUnitId && (
                  <button
                    type="button"
                    onClick={() =>
                      void startQuizRun({
                        mode: "single",
                        unitId: weakestUnitId,
                        title: `חיזוק יחידה ${weakestUnitId}`,
                      })
                    }
                    className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    תרגל שוב את יחידה {weakestUnitId} (החלשה בחידון)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const msg = `🧬 תוצאת תרגול במפקדת הביולוגיה PRO (${player}): ${correctCnt}/${answers.length} (${pct}%) ב-${quizTitle}!`;
                    navigator.clipboard?.writeText(msg).catch(() => undefined);
                    setShareToast("הסיכום הועתק — אפשר להדביק ישירות בוואטסאפ!");
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>העתק תוצאה לוואטסאפ</span>
                </button>
                {liveRoomId && (
                  <button
                    type="button"
                    onClick={onGoToChat}
                    className="rounded-xl border border-indigo-300 bg-indigo-50 px-5 py-2.5 text-xs font-extrabold text-indigo-800 cursor-pointer"
                  >
                    צפה בתוצאות החברים בחדר החי
                  </button>
                )}
              </div>
            </div>

            <OpenQuestionCard unitId={answers[0]?.q.unitId || 4} />
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* SECTION 2: WRONG BANK & FLASHCARDS                                  */}
      {/* =================================================================== */}
      {section === "wrong_flash" && (
        <div className="space-y-4">
          <WeakSpotRadar
            units={data.units}
            onStartTargetedDrill={async (weakUnitIds) => {
              try {
                const res = await fetch(
                  `/api/questions?mode=exam&unitIds=${weakUnitIds.join(",")}&limit=10&player=${encodeURIComponent(player)}`,
                  { cache: "no-store" }
                );
                const json = await res.json();
                const ids: string[] = Array.isArray(json.questions)
                  ? json.questions.map((q: { id: string }) => q.id)
                  : [];
                if (ids.length > 0) {
                  void startQuizRun({
                    mode: "exam",
                    ids,
                    title: `אימון חיזוק ממוקד (יחידות ${weakUnitIds.join(", ")})`,
                  });
                }
              } catch {
                // ignore
              }
            }}
            onSelectUnit={(unitId) => {
              setFilterUnit(unitId);
              setFilterSub("");
              setSection("smart");
            }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setWrongSub("wrong")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                wrongSub === "wrong" ? "bg-rose-600 text-white" : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              }`}
            >
              בנק הטעויות שלי ({data.stats.wrongBankCount})
            </button>
            <button
              type="button"
              onClick={() => setWrongSub("flashcards")}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                wrongSub === "flashcards" ? "bg-teal-600 text-white" : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              }`}
            >
              כרטיסיות מושגים (כל 4 הקורסים)
            </button>
          </div>

          {wrongSub === "wrong" ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-[#0f172a]">
              <h3 className="text-lg font-extrabold">בנק הטעויות והניחושים ({data.stats.wrongBankCount} שאלות)</h3>
              <p className="mt-1 text-xs text-slate-500">
                טעויות בביטחון גבוה מופיעות ראשונות. כל שאלה משתחררת רק לאחר 2 תשובות נכונות רצופות בביטחון!
              </p>
              {data.stats.wrongBankCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void startQuizRun({ mode: "wrong_bank", title: "בנק הטעויות שלי" })}
                  className="mt-4 rounded-2xl bg-rose-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-rose-700 cursor-pointer"
                >
                  התחל ניקוי בנק הטעויות ({data.stats.wrongBankCount})
                </button>
              ) : (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      void startQuizRun({
                        mode: "single",
                        unitId: data.playerStage?.unitId || 1,
                        subchapterId: data.playerStage?.subchapterId,
                        title: data.playerStage?.stageText
                          ? `תרגול השלב שלי: ${data.playerStage.stageText}`
                          : "תרגול שאלות חדשות",
                      })
                    }
                    className="btn-brand rounded-2xl px-5 py-2.5 text-sm font-extrabold cursor-pointer"
                  >
                    אפס טעויות! תרגל שאלות חדשות עכשיו 🎉
                  </button>
                  <button
                    type="button"
                    onClick={() => setWrongSub("flashcards")}
                    className="rounded-2xl border border-teal-300 bg-teal-50 px-5 py-2.5 text-sm font-extrabold text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/40 dark:text-teal-200 cursor-pointer"
                  >
                    חזור על כרטיסיות SM-2
                  </button>
                </div>
              )}
            </div>
          ) : (
            <FlashcardsModule
              player={player}
              courses={data.courses}
              units={data.units}
              defaultCourseId={data.playerStage?.courseId}
              defaultUnitId={data.playerStage?.unitId}
              defaultSubchapterId={data.playerStage?.subchapterId}
              stageLabel={data.playerStage?.stageText}
            />
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 3: REAL BAGRUT EXAMS + OPEN GRADER + RESEARCH CRACKER       */}
      {/* =================================================================== */}
      {section === "bagrut" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { id: "simulator" as const, label: "סימולטור 043381 (25/90/15 דק׳)" },
              { id: "traps" as const, label: "מוקשי בגרות (59) + בזק 5" },
              { id: "unseen_lab" as const, label: "מעבדת 6 אנסינים וגרפים" },
              { id: "open" as const, label: "X-Ray Grader (פתוחות)" },
              { id: "exams" as const, label: "בגרויות (2018–2024 + ייבוא 2025–2026)" },
              { id: "research" as const, label: "מפצח ניסויים ומחקר (פרק ג׳)" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBagrutSub(t.id)}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                  bagrutSub === t.id
                    ? "bg-teal-600 text-white"
                    : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {bagrutSub === "simulator" && (
            <div className="space-y-5">
              <BagrutSimulator
                player={player}
                playerStage={data.playerStage}
                autoStartAdaptive={autoStartAdaptive}
                onClearAutoStartAdaptive={() => setAutoStartAdaptive(false)}
                onDataChanged={async () => {
                  await onDataChanged();
                }}
                onJumpToSubchapter={(unitId, subchapterId) => {
                  setFilterUnit(unitId);
                  setFilterSub(subchapterId || "");
                  setSection("smart");
                }}
              />
              <BagrutScoreSimulator />
            </div>
          )}
          {bagrutSub === "traps" && <BagrutTrapsCenter player={player} />}
          {bagrutSub === "unseen_lab" && <UnseenGraphsLab />}
          {bagrutSub === "exams" && <ExamsModule player={player} aiConfigured={data.aiConfigured} />}
          {bagrutSub === "open" && (
            <OpenGraderModule
              player={player}
              aiConfigured={data.aiConfigured}
              defaultUnitId={data.playerStage?.unitId}
              defaultSubchapterId={data.playerStage?.subchapterId}
              stageLabel={data.playerStage?.stageText}
            />
          )}
          {bagrutSub === "research" && (
            <TrainingModule data={data} player={player} initialSubTab="experiment" onDataChanged={() => void onDataChanged()} />
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* SECTION 4: MOCK EXAMS (GUYAI + GROUP SHARED MOCKS)                  */}
      {/* =================================================================== */}
      {section === "mocks" && (
        <div className="space-y-5">
          <BagrutScoreSimulator />
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
            <h2 className="flex items-center gap-2 text-lg font-extrabold">
              <Sparkles className="h-5 w-5 text-violet-600" />
              <span>מתכונות ופתרונות מלאים – GuyAI</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              קישורים נבחרים למתכונות, בגרויות פתורות ודפי חזרה ב-GuyAI (ניתן לעריכה והוספה בפאנל המנהל).
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {data.guyAiLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-violet-400 hover:bg-violet-50/40 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">{link.title}</div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{link.description}</p>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-violet-600" />
                </a>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleUploadMock}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0f172a]"
          >
            <h3 className="flex items-center gap-2 text-base font-extrabold">
              <Upload className="h-4 w-4 text-teal-600" />
              <span>העלאת מתכונת PDF משותפת למגמה</span>
            </h3>
            <p className="text-xs text-slate-500">כל מתכונת שתעלו כאן תישמר בעמדת הבגרויות והמתכונות עבור כל החברים.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={mockTitle}
                onChange={(e) => setMockTitle(e.target.value)}
                placeholder="שם המתכונת (למשל: מתכונת תשפ״ז – ביה״ס)"
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <label className="inline-flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                <span className="truncate">{mockFile ? mockFile.name : "בחר קובץ (PDF / תמונה)"}</span>
                <span className="shrink-0 rounded-lg bg-teal-600/15 px-2 py-0.5 text-[11px] font-extrabold text-teal-700 dark:text-teal-300">
                  בחר קובץ
                </span>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={(e) => setMockFile(e.target.files?.[0] || null)}
                />
              </label>
              <button
                type="submit"
                disabled={!mockFile || mockUploading}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
              >
                {mockUploading ? "מעלה..." : "העלה ושתף עם כולם"}
              </button>
            </div>
            {mockMsg && <p className="text-xs font-bold text-teal-700 dark:text-teal-300">{mockMsg}</p>}
          </form>
        </div>
      )}
    </div>
  );
}
