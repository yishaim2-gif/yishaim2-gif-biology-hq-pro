"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  ClipboardCheck,
  Camera,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Award,
  BookOpen,
  ArrowLeft,
  XCircle,
  FlaskConical,
  MapPin,
  Eye,
  EyeOff,
  FileText,
  BarChart3,
  HelpCircle,
  Lightbulb,
  Target,
} from "lucide-react";
import { aiFetch } from "@/lib/ai-client";
import { shareToChavrutaChat } from "@/lib/share-to-chat";
import { compressImageFile } from "@/lib/image-compress";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { BAGRUT_COMMAND_VERBS } from "@/lib/bagrut-traps";
import {
  getOpenQuestionsForUnit,
  OPEN_QUESTION_BANK,
  OpenQ,
  UNSEEN_PARKINSON_12_2,
} from "@/lib/open-bank";
import TrapText from "./TrapText";
import BioText from "./BioText";
import { evaluateAnswerLocally } from "@/lib/local-xray";
import { clearSession, loadSession, saveSession } from "@/lib/session-store";
import VoiceDictationButton from "./VoiceDictationButton";
import FormulaToolbar from "./FormulaToolbar";

interface OpenGraderModuleProps {
  player?: string;
  aiConfigured: boolean;
  defaultUnitId?: number;
  defaultSubchapterId?: string;
  stageLabel?: string;
}

interface XRayStep {
  found: boolean;
  quote: string;
  feedback: string;
}

interface EvaluationResult {
  score: number;
  verdict: string;
  xray?: {
    cause: XRayStep;
    mechanism: XRayStep;
    result: XRayStep;
  };
  hitKeywords: string[];
  missingLinks: string[];
  modelAnswer: string;
  feedback: string;
  modelUsed?: string;
}

interface SavedXRayPayload {
  mode: "bank" | "unseen_12_2";
  unitId: number;
  selectedBankIdx: number;
  unseenQNum: number;
  questionText: string;
  activeExpectedConcepts: string[];
  studentAnswer: string;
}

export default function OpenGraderModule({
  player: playerProp,
  aiConfigured,
  defaultUnitId,
  defaultSubchapterId,
  stageLabel,
}: OpenGraderModuleProps) {
  const activePlayer = useMemo(() => {
    if (playerProp) return playerProp;
    if (typeof window !== "undefined") return localStorage.getItem("biohq_player") || "";
    return "";
  }, [playerProp]);

  const initialUnit = defaultUnitId && OPEN_QUESTION_BANK[defaultUnitId] ? defaultUnitId : defaultUnitId || 4;
  const initialBank = getOpenQuestionsForUnit(initialUnit);
  const startInUnseen = defaultSubchapterId === "12.2";

  const [mode, setMode] = useState<"bank" | "unseen_12_2">(startInUnseen ? "unseen_12_2" : "bank");
  const [unitId, setUnitId] = useState<number>(startInUnseen ? 12 : initialUnit);
  const [selectedBankIdx, setSelectedBankIdx] = useState<number>(0);
  const [unseenQNum, setUnseenQNum] = useState<number>(1);
  const [questionText, setQuestionText] = useState<string>(
    startInUnseen ? UNSEEN_PARKINSON_12_2.questions[0].question : initialBank[0].question
  );
  const [activeExpectedConcepts, setActiveExpectedConcepts] = useState<string[]>(
    startInUnseen ? UNSEEN_PARKINSON_12_2.questions[0].expectedConcepts : initialBank[0].expectedConcepts
  );
  const [showConceptsHint, setShowConceptsHint] = useState<boolean>(false);
  const [revealedHintsCount, setRevealedHintsCount] = useState<number>(0);
  const [verbsOpen, setVerbsOpen] = useState<boolean>(false);
  const [studentAnswer, setStudentAnswer] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const lastStageSyncRef = useRef<string>("");
  const restoredXRayRef = useRef<boolean>(false);

  // Restore auto-saved X-Ray open-answer draft once on mount
  useEffect(() => {
    if (restoredXRayRef.current || !activePlayer) return;
    restoredXRayRef.current = true;
    const saved = loadSession<SavedXRayPayload>(activePlayer, "xray");
    if (saved?.payload?.studentAnswer) {
      setMode(saved.payload.mode);
      setUnitId(saved.payload.unitId);
      setSelectedBankIdx(saved.payload.selectedBankIdx);
      setUnseenQNum(saved.payload.unseenQNum);
      setQuestionText(saved.payload.questionText);
      setActiveExpectedConcepts(saved.payload.activeExpectedConcepts || []);
      setStudentAnswer(saved.payload.studentAnswer);
      lastStageSyncRef.current = `${defaultUnitId || ""}|${defaultSubchapterId || ""}`;
    }
  }, [activePlayer, defaultUnitId, defaultSubchapterId]);

  // Auto-save open answer draft whenever non-empty
  useEffect(() => {
    if (!activePlayer || !restoredXRayRef.current) return;
    if (!studentAnswer.trim()) {
      clearSession(activePlayer, "xray");
      return;
    }
    const t = window.setTimeout(() => {
      saveSession<SavedXRayPayload>({
        kind: "xray",
        player: activePlayer,
        label: mode === "unseen_12_2" ? `אנסין 12.2 • שאלה ${unseenQNum}` : `שאלה פתוחה • יחידה ${unitId}`,
        subtitle: studentAnswer.trim().slice(0, 60) + (studentAnswer.trim().length > 60 ? "…" : ""),
        paused: false,
        payload: {
          mode,
          unitId,
          selectedBankIdx,
          unseenQNum,
          questionText,
          activeExpectedConcepts,
          studentAnswer,
        },
      });
    }, 300);
    return () => window.clearTimeout(t);
  }, [activePlayer, mode, unitId, selectedBankIdx, unseenQNum, questionText, activeExpectedConcepts, studentAnswer]);

  // Live rubric concept matcher (checks word stems/tokens of expectedConcepts in student's draft)
  const liveMatchedConcepts = useMemo(() => {
    const draft = studentAnswer.toLowerCase();
    if (!draft.trim() || activeExpectedConcepts.length === 0) return [] as boolean[];
    return activeExpectedConcepts.map((concept) => {
      const tokens = concept
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      if (tokens.length === 0) return draft.includes(concept.toLowerCase());
      const hits = tokens.filter((tok) => draft.includes(tok) || (tok.length >= 5 && draft.includes(tok.slice(0, 4))));
      return hits.length >= Math.max(1, Math.ceil(tokens.length * 0.45));
    });
  }, [studentAnswer, activeExpectedConcepts]);

  const liveMatchedCount = useMemo(() => liveMatchedConcepts.filter(Boolean).length, [liveMatchedConcepts]);

  // Live guiding heuristic for cause -> mechanism -> result bar
  const liveCausalSteps = useMemo(() => {
    const t = studentAnswer.trim();
    return {
      cause: /כאשר|בעקבות|בגלל|עלייה ב|ירידה ב|שינוי ב|מוטציה|נוכחות|מחסור|חימום|קירור|העלאת|הורדת/.test(t) || t.length >= 25,
      mechanism: /גורם ל|מוביל ל|מביא ל|כתוצאה מ|מעכב|מזרז|דנטורציה|דיפוזיה|אוסמוזה|שכפול|תעתוק|תרגום|ביטוי גנים|אנזים|קרום|אתר פעיל|ATP|דופמין|הורמון/.test(t),
      result: /לכן|ולכן|בהתאם|כתוצאה מכך|קצב|יורד|עולה|נעצר|נפגע|משתפר|מתקבל|נוצר|כמות|ריכוז/.test(t),
    };
  }, [studentAnswer]);

  const unitBankQuestions: OpenQ[] = useMemo(
    () => OPEN_QUESTION_BANK[unitId] || [],
    [unitId]
  );

  const activeUnseenQ = useMemo(
    () => UNSEEN_PARKINSON_12_2.questions.find((q) => q.number === unseenQNum) || UNSEEN_PARKINSON_12_2.questions[0],
    [unseenQNum]
  );

  useEffect(() => {
    const key = `${defaultUnitId || ""}|${defaultSubchapterId || ""}`;
    if (lastStageSyncRef.current === key) return;
    lastStageSyncRef.current = key;

    if (defaultSubchapterId === "12.2") {
      setMode("unseen_12_2");
      setUnitId(12);
      setUnseenQNum(1);
      setQuestionText(UNSEEN_PARKINSON_12_2.questions[0].question);
      setActiveExpectedConcepts(UNSEEN_PARKINSON_12_2.questions[0].expectedConcepts);
      setEvaluation(null);
      setShowConceptsHint(false);
      setRevealedHintsCount(0);
    } else if (defaultUnitId) {
      setUnitId(defaultUnitId);
      const bank = OPEN_QUESTION_BANK[defaultUnitId];
      if (bank && bank.length > 0) {
        setSelectedBankIdx(0);
        setQuestionText(bank[0].question);
        setActiveExpectedConcepts(bank[0].expectedConcepts);
        setEvaluation(null);
        setShowConceptsHint(false);
        setRevealedHintsCount(0);
      }
    }
  }, [defaultUnitId, defaultSubchapterId]);

  const handleSelectUnit = (nextUnitId: number) => {
    setUnitId(nextUnitId);
    setErrorMsg("");
    setEvaluation(null);
    setShowConceptsHint(false);
    setRevealedHintsCount(0);
    const bank = OPEN_QUESTION_BANK[nextUnitId];
    if (bank && bank.length > 0) {
      setSelectedBankIdx(0);
      setQuestionText(bank[0].question);
      setActiveExpectedConcepts(bank[0].expectedConcepts);
      setStudentAnswer("");
    }
  };

  const handleSelectBankQuestion = (idx: number) => {
    const q = unitBankQuestions[idx];
    if (!q) return;
    setSelectedBankIdx(idx);
    setQuestionText(q.question);
    setActiveExpectedConcepts(q.expectedConcepts);
    setStudentAnswer("");
    setEvaluation(null);
    setErrorMsg("");
    setShowConceptsHint(false);
    setRevealedHintsCount(0);
  };

  const handleSwitchMode = (nextMode: "bank" | "unseen_12_2") => {
    setMode(nextMode);
    setErrorMsg("");
    setEvaluation(null);
    setShowConceptsHint(false);
    setRevealedHintsCount(0);
    if (nextMode === "unseen_12_2") {
      setUnitId(12);
      const q = UNSEEN_PARKINSON_12_2.questions.find((x) => x.number === unseenQNum) || UNSEEN_PARKINSON_12_2.questions[0];
      setQuestionText(q.question);
      setActiveExpectedConcepts(q.expectedConcepts);
      setStudentAnswer("");
    } else {
      const targetUnit = OPEN_QUESTION_BANK[unitId] ? unitId : (defaultUnitId && OPEN_QUESTION_BANK[defaultUnitId] ? defaultUnitId : 4);
      setUnitId(targetUnit);
      const bank = getOpenQuestionsForUnit(targetUnit);
      setSelectedBankIdx(0);
      setQuestionText(bank[0].question);
      setActiveExpectedConcepts(bank[0].expectedConcepts);
      setStudentAnswer("");
    }
  };

  const handleSelectUnseenQuestion = (num: number) => {
    const q = UNSEEN_PARKINSON_12_2.questions.find((x) => x.number === num);
    if (!q) return;
    setUnseenQNum(num);
    setQuestionText(q.question);
    setActiveExpectedConcepts(q.expectedConcepts);
    setStudentAnswer("");
    setEvaluation(null);
    setErrorMsg("");
    setShowConceptsHint(false);
    setRevealedHintsCount(0);
  };

  const transcribeHandwriting = async (file: File) => {
    setTranscribing(true);
    setErrorMsg("");
    try {
      const { blob } = await compressImageFile(file);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("קריאת התמונה נכשלה."));
        reader.readAsDataURL(blob);
      });
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "tutor_chat",
          mode: "full",
          message: "תמלל במדויק את התשובה בכתב היד שבתמונה, מילה במילה בעברית, ללא תוספות. החזר רק את התמלול.",
          imageDataUrl: dataUrl,
          history: [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "התמלול נכשל.");
      if (json.reply) setStudentAnswer((prev) => (prev.trim() ? `${prev}\n${json.reply}` : json.reply));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בתמלול כתב היד.");
    } finally {
      setTranscribing(false);
    }
  };

  const handleGenerateQuestion = async () => {
    setGenerating(true);
    setErrorMsg("");
    setEvaluation(null);
    setShowConceptsHint(false);
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_open_question",
          unitId,
          subchapterId: defaultSubchapterId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה ביצירת שאלה פתוחה.");
      setSelectedBankIdx(-1);
      setQuestionText(json.question);
      setActiveExpectedConcepts(Array.isArray(json.expectedConcepts) ? json.expectedConcepts : []);
      setStudentAnswer("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בלתי צפויה.");
    } finally {
      setGenerating(false);
    }
  };

  const runLocalGrade = () => {
    const researchContext =
      mode === "unseen_12_2"
        ? `${UNSEEN_PARKINSON_12_2.title} (${UNSEEN_PARKINSON_12_2.sourceNote})`
        : undefined;
    const localRes = evaluateAnswerLocally({
      question: questionText,
      studentAnswer,
      expectedConcepts: activeExpectedConcepts,
      researchContext,
    });
    setEvaluation(localRes);
    setErrorMsg("");
  };

  const handleGradeAnswer = async (e: React.FormEvent, useAiDeep = false) => {
    e.preventDefault();
    if (!questionText.trim() || !studentAnswer.trim()) {
      setErrorMsg("יש לוודא שנוסח השאלה ותשובת התלמיד מלאים לפני הבדיקה.");
      return;
    }

    // Always provide instant, zero-latency local rubric X-Ray grading first (no Puter required!)
    if (!useAiDeep) {
      runLocalGrade();
      return;
    }

    setGrading(true);
    setErrorMsg("");
    try {
      const researchContext =
        mode === "unseen_12_2"
          ? `${UNSEEN_PARKINSON_12_2.title} (${UNSEEN_PARKINSON_12_2.sourceNote})\nרקע: ${UNSEEN_PARKINSON_12_2.background}\nשיטה: ${UNSEEN_PARKINSON_12_2.method}\nניסוי 1: ${UNSEEN_PARKINSON_12_2.experiment1.keyTakeaway}\nניסוי 2: ${UNSEEN_PARKINSON_12_2.experiment2.hypothesisA} | ${UNSEEN_PARKINSON_12_2.experiment2.hypothesisB} | ${UNSEEN_PARKINSON_12_2.experiment2.keyTakeaway}`
          : undefined;
      const activeSubId =
        mode === "unseen_12_2"
          ? "12.2"
          : (selectedBankIdx >= 0 ? unitBankQuestions[selectedBankIdx]?.subchapterId : undefined) ||
            defaultSubchapterId ||
            undefined;

      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grade_open_answer",
          unitId: mode === "unseen_12_2" ? 12 : unitId,
          subchapterId: activeSubId,
          question: questionText,
          studentAnswer,
          expectedConcepts: activeExpectedConcepts.length > 0 ? activeExpectedConcepts : undefined,
          researchContext,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "בדיקת ה-AI לא זמינה כרגע.");
      setEvaluation(json as EvaluationResult);
    } catch (err) {
      // Seamless fallback to local rubric X-Ray so the student ALWAYS gets full feedback!
      runLocalGrade();
      setErrorMsg(
        `בדיקת AI לא הושלמה (${err instanceof Error ? err.message : "שגיאה"}) — מוצגת בדיקת מחוון X-Ray מקומית מלאה.`
      );
    } finally {
      setGrading(false);
    }
  };

  const getScoreTone = (score: number) => {
    if (score >= 85) return "text-emerald-700 dark:text-emerald-300 border-emerald-300 bg-emerald-500/15";
    if (score >= 65) return "text-amber-700 dark:text-amber-300 border-amber-300 bg-amber-500/15";
    return "text-rose-700 dark:text-rose-300 border-rose-300 bg-rose-500/15";
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header + Mode Switcher */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                בודק רנטגן לתשובה פתוחה (גורם ← מנגנון ← תוצאה)
              </h1>
              {stageLabel && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-extrabold text-brand">
                  <MapPin className="h-3.5 w-3.5" />
                  השלב שלך: {stageLabel}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              24 שאלות פתוחות מובנות לכל 12 יחידות התא, מצב אנסין 12.2 (פרקינסון ותאי גזע — 7 שאלות) ופירוק רנטגן לפי מחוון משרד החינוך.
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-[#172338]">
            <button
              type="button"
              onClick={() => handleSwitchMode("bank")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                mode === "bank" ? "btn-brand shadow-xs" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <FileText className="h-4 w-4" />
              <span>מאגר שאלות פתוחות (1–12)</span>
            </button>
            <button
              id="btn-unseen-12-2"
              type="button"
              onClick={() => handleSwitchMode("unseen_12_2")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                mode === "unseen_12_2"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
              }`}
            >
              <FlaskConical className="h-4 w-4" />
              <span>אנסין 12.2 — פרקינסון ותאי גזע (7 שאלות)</span>
            </button>
          </div>
        </div>

        {/* Unit & Bank Selector (Bank Mode) */}
        {mode === "bank" && (
          <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">יחידה:</label>
                <select
                  value={unitId}
                  onChange={(e) => handleSelectUnit(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100"
                >
                  {CAMPUS_IL_UNITS.map((u) => {
                    const bankCount = OPEN_QUESTION_BANK[u.id]?.length || 0;
                    return (
                      <option key={u.id} value={u.id}>
                        יחידה {u.id}: {u.shortTitle}{bankCount > 0 ? ` (${bankCount} שאלות במאגר)` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <button
                id="btn-generate-open-q"
                type="button"
                disabled={generating}
                onClick={handleGenerateQuestion}
                className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>צור שאלה פתוחה חדשה (AI)</span>
              </button>
            </div>

            {unitBankQuestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  בחר שאלה ממאגר יחידה {unitId}:
                </span>
                {unitBankQuestions.map((q, idx) => (
                  <button
                    key={q.title}
                    type="button"
                    onClick={() => handleSelectBankQuestion(idx)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      selectedBankIdx === idx
                        ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200"
                    }`}
                  >
                    {q.subchapterId && (
                      <span className="font-mono text-[10px] opacity-85">{q.subchapterId}</span>
                    )}
                    <span>{q.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Unseen 12.2 7-Question Selector */}
        {mode === "unseen_12_2" && (
          <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                בחר שאלה מתוך 7 שאלות אנסין 12.2 ({UNSEEN_PARKINSON_12_2.sourceNote}):
              </span>
              <span className="text-[11px] font-bold text-slate-500">
                שאלה {activeUnseenQ.number} מתוך {UNSEEN_PARKINSON_12_2.questions.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {UNSEEN_PARKINSON_12_2.questions.map((q) => (
                <button
                  key={q.number}
                  type="button"
                  onClick={() => handleSelectUnseenQuestion(q.number)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    unseenQNum === q.number
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200"
                  }`}
                >
                  <span className="font-mono text-[11px] font-black">#{q.number}</span>
                  <span>{q.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Unseen 12.2 Full Research Passage & Data Panel */}
      {mode === "unseen_12_2" && (
        <section className="space-y-5 rounded-2xl border-2 border-indigo-200/90 bg-white p-6 shadow-xs dark:border-indigo-800/70 dark:bg-[#111b2e]">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-extrabold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200">
              <FlaskConical className="h-3.5 w-3.5" />
              {UNSEEN_PARKINSON_12_2.sourceNote}
            </span>
            <h2 className="mt-2 text-xl font-black text-slate-900 dark:text-white">
              {UNSEEN_PARKINSON_12_2.title}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
              <h3 className="mb-1.5 text-sm font-extrabold text-slate-900 dark:text-white">רקע מדעי</h3>
              <BioText text={UNSEEN_PARKINSON_12_2.background} />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
              <h3 className="mb-1.5 text-sm font-extrabold text-slate-900 dark:text-white">שיטת המחקר</h3>
              <BioText text={UNSEEN_PARKINSON_12_2.method} />
            </div>
          </div>

          {/* Experiment 1 & Experiment 2 Side by Side */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {/* Experiment 1 */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-900/50">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-teal-800 dark:text-teal-300">
                <BarChart3 className="h-4 w-4" />
                <span>{UNSEEN_PARKINSON_12_2.experiment1.title}</span>
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {UNSEEN_PARKINSON_12_2.experiment1.description}
              </p>

              <div className="mt-3 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-1.5 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                <span>קו ייחוס עכברים בריאים: מדד תפקוד תנועתי = {UNSEEN_PARKINSON_12_2.experiment1.healthyReferenceIndex}</span>
                <span>שיא בניסוי ≈ 60 (ללא ריפוי מלא)</span>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-right text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                      <th className="p-1.5">מספר תאים</th>
                      <th className="p-1.5">מדד תנועתי (מתוך 100)</th>
                      <th className="p-1.5">סטיית תקן</th>
                      <th className="p-1.5">דגש מחקרי</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                    {UNSEEN_PARKINSON_12_2.experiment1.points.map((pt) => (
                      <tr
                        key={pt.cells}
                        className={
                          pt.cells === 6000
                            ? "bg-teal-50/80 font-bold dark:bg-teal-950/30"
                            : pt.cells === 1000
                              ? "bg-amber-50/70 dark:bg-amber-950/20"
                              : ""
                        }
                      >
                        <td className="p-1.5 font-mono font-bold">{pt.cells.toLocaleString()}</td>
                        <td className="p-1.5">
                          <div className="flex items-center gap-2">
                            <span className="w-7 font-mono font-extrabold">{pt.motorIndex}</span>
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                              <div
                                className={`h-full rounded-full ${
                                  pt.cells >= 5000 && pt.cells <= 7000
                                    ? "bg-teal-600"
                                    : pt.cells >= 8000
                                      ? "bg-amber-500"
                                      : "bg-sky-500"
                                }`}
                                style={{ width: `${pt.motorIndex}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="p-1.5 font-mono">±{pt.sd}</td>
                        <td className="p-1.5 text-slate-600 dark:text-slate-300">{pt.highlight || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Experiment 2 */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-900/50">
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-indigo-800 dark:text-indigo-300">
                  <BarChart3 className="h-4 w-4" />
                  <span>{UNSEEN_PARKINSON_12_2.experiment2.title}</span>
                </h3>

                <div className="grid gap-2 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-[#111b2e]">
                    <BioText text={UNSEEN_PARKINSON_12_2.experiment2.hypothesisA} />
                  </div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 dark:border-indigo-800/60 dark:bg-indigo-950/30">
                    <BioText text={UNSEEN_PARKINSON_12_2.experiment2.hypothesisB} />
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {UNSEEN_PARKINSON_12_2.experiment2.description}
                </p>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-right text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300">
                        <th className="p-1.5">מספר תאים מושתלים</th>
                        <th className="p-1.5 text-teal-700 dark:text-teal-300">קבוצת ND (ללא הזרקת דופמין)</th>
                        <th className="p-1.5 text-rose-700 dark:text-rose-300">קבוצת D (עם הזרקת דופמין)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                      {UNSEEN_PARKINSON_12_2.experiment2.points.map((pt) => (
                        <tr key={pt.cells}>
                          <td className="p-1.5 font-mono font-bold">{pt.cells.toLocaleString()}</td>
                          <td className="p-1.5 font-mono font-bold text-teal-800 dark:text-teal-300">{pt.ndMotorIndex}</td>
                          <td className="p-1.5 font-mono font-bold text-rose-700 dark:text-rose-300">{pt.dMotorIndex}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] font-semibold text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
                <strong>מסקנת גרף 2: </strong>
                {UNSEEN_PARKINSON_12_2.experiment2.keyTakeaway}
              </div>
            </div>
          </div>
        </section>
      )}

      {!aiConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-500/15 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200">
          ניתן להפעיל AI חינמי (בלי מפתח) דרך חלון הגדרות המנוע. גם ללא AI, ניתן לתרגל מול מאגר 24 השאלות ואנסין 12.2 ולבדוק את מושגי המחוון.
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Editor Column */}
        <form onSubmit={handleGradeAnswer} className="space-y-4 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setVerbsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50/70 px-3 py-1.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>{verbsOpen ? "סגור מילון פועלי בגרות" : "מילון פועלי בגרות 043381"}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await shareToChavrutaChat({
                  playerName: (typeof window !== "undefined" ? localStorage.getItem("biohq_active_player") : null) || "חבר קבוצה",
                  kind: "שאלה פתוחה",
                  subchapterOrUnit: mode === "unseen_12_2" ? "אנסין 12.2" : `יחידה ${unitId}`,
                  promptText: questionText,
                });
                if (ok) alert("השאלה הפתוחה שותפה בצ׳אט החברותא!");
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              💬 שתף בצ׳אט החברותא
            </button>
          </div>

          {verbsOpen && (
            <div className="rounded-2xl border border-amber-300/80 bg-amber-50/50 p-4 text-xs dark:border-amber-800/60 dark:bg-amber-950/20">
              <div className="mb-2.5 flex items-center justify-between font-black text-amber-900 dark:text-amber-200">
                <span>מילון פועלי בגרות 043381 (תאר / הסבר / נמק / השווה / ציין)</span>
              </div>
              <div className="space-y-2">
                {BAGRUT_COMMAND_VERBS.map((v) => (
                  <div key={v.verb} className="rounded-xl border border-amber-200/70 bg-white/90 p-2.5 dark:border-amber-900/50 dark:bg-[#111b2e]">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-amber-600 px-2 py-0.5 text-[11px] font-black text-white">{v.verb}</span>
                      <span className="font-bold text-slate-800 dark:text-slate-100">{v.meaning}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <strong className="text-emerald-700 dark:text-emerald-400">חובה לכלול: </strong>{v.mustInclude}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <strong className="text-rose-700 dark:text-rose-400">הימנעו מ: </strong>{v.avoid}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <label className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>
                {mode === "unseen_12_2"
                  ? `אנסין 12.2 — שאלה ${activeUnseenQ.number}: ${activeUnseenQ.title}`
                  : "נוסח השאלה הפתוחה"}
              </span>
              <span className="font-normal text-slate-400">
                {mode === "unseen_12_2" ? "תת-פרק 12.2" : `יחידה ${unitId}`}
              </span>
            </label>
            <textarea
              rows={5}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="הדבק כאן שאלה פתוחה מבגרות, בחר מהמאגר או לחץ על 'צור שאלה פתוחה חדשה (AI)'..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100"
            />
            {questionText.trim() && (
              <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-[#172338] dark:text-slate-300">
                <span className="ml-1.5 font-bold text-slate-400">זיהוי מוקשים ומושגים:</span>
                <TrapText text={questionText} />
              </div>
            )}

            {activeExpectedConcepts.length > 0 && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={revealedHintsCount >= activeExpectedConcepts.length}
                    onClick={() => {
                      setRevealedHintsCount((c) => Math.min(activeExpectedConcepts.length, c + 1));
                      setShowConceptsHint(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50/80 px-3 py-1.5 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>
                      {revealedHintsCount >= activeExpectedConcepts.length
                        ? "כל המושגים נחשפו"
                        : `רמז מושג (${revealedHintsCount}/${activeExpectedConcepts.length})`}
                    </span>
                  </button>

                  {revealedHintsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowConceptsHint((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:underline dark:text-slate-400 cursor-pointer"
                    >
                      {showConceptsHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{showConceptsHint ? "הסתר רמזים" : "הצג רמזים"}</span>
                    </button>
                  )}
                </div>

                {showConceptsHint && revealedHintsCount > 0 && (
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3 dark:border-indigo-800/60 dark:bg-indigo-950/30">
                    {activeExpectedConcepts.slice(0, revealedHintsCount).map((c, i) => {
                      const matched = Boolean(liveMatchedConcepts[i]);
                      return (
                        <span
                          key={i}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold shadow-2xs ${
                            matched
                              ? "border border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
                              : "bg-white text-indigo-900 dark:bg-[#111b2e] dark:text-indigo-200"
                          }`}
                        >
                          {matched ? "✓ " : "• "}
                          {c}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            {/* Live Guiding Bar: גורם -> מנגנון -> תוצאה */}
            <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-700 dark:bg-[#172338]">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
                <span className="text-slate-600 dark:text-slate-300">סרגל מנחה לבניית תשובת 100 נק׳:</span>
                {activeExpectedConcepts.length > 0 && (
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-black text-brand tabular-nums">
                    מושגי מחוון חיים: {liveMatchedCount}/{activeExpectedConcepts.length}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-extrabold">
                {(
                  [
                    { label: "1. גורם / שינוי", ok: liveCausalSteps.cause, onCls: "border-sky-400 bg-sky-500/15 text-sky-800 dark:text-sky-200" },
                    { label: "2. מנגנון ביולוגי", ok: liveCausalSteps.mechanism, onCls: "border-purple-400 bg-purple-500/15 text-purple-800 dark:text-purple-200" },
                    { label: "3. תוצאה מדודה", ok: liveCausalSteps.result, onCls: "border-emerald-400 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200" },
                  ] as const
                ).map((step) => (
                  <div
                    key={step.label}
                    className={`rounded-lg border px-2 py-1 transition ${
                      step.ok
                        ? step.onCls
                        : "border-slate-200 bg-white/80 text-slate-400 dark:border-slate-700 dark:bg-slate-900/50"
                    }`}
                  >
                    {step.ok ? "✓ " : ""}
                    {step.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Command-verb quick tooltip bubbles detected in the active question */}
            {(() => {
              const matchedVerbs = BAGRUT_COMMAND_VERBS.filter((v) => questionText.includes(v.verb));
              if (matchedVerbs.length === 0) return null;
              return (
                <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-slate-500 dark:text-slate-400">פעלי הוראה בשאלה:</span>
                  {matchedVerbs.map((v) => (
                    <span
                      key={v.verb}
                      title={`${v.meaning} חובה לכלול: ${v.mustInclude}`}
                      className="cursor-help rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-extrabold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                    >
                      {v.verb} — {v.meaning.split(" — ")[0]}
                    </span>
                  ))}
                </div>
              );
            })()}

            <label className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>התשובה שלך (גורם ← מנגנון ← תוצאה)</span>
              <span className="flex items-center gap-2">
                <VoiceDictationButton
                  label="הכתב"
                  onTranscript={(txt) =>
                    setStudentAnswer((prev) => (prev.trim() ? `${prev.trim()} ${txt}` : txt))
                  }
                />
                <span className="font-normal text-slate-400 tabular-nums">
                  {studentAnswer.trim() ? `${studentAnswer.trim().split(/\s+/).length} מילים` : "0 מילים"}
                </span>
              </span>
            </label>
            <FormulaToolbar
              className="mb-2"
              onInsert={(sym) =>
                setStudentAnswer((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${sym}`)
              }
            />
            <textarea
              rows={7}
              value={studentAnswer}
              onChange={(e) => setStudentAnswer(e.target.value)}
              onPaste={(e) => {
                const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"));
                const f = item?.getAsFile();
                if (f) {
                  e.preventDefault();
                  void transcribeHandwriting(f);
                }
              }}
              placeholder="כתוב תשובה מדויקת (או הדבק Ctrl+V צילום של מחברת לתמלול אוטומטי)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100"
            />
            {(() => {
              const wc = studentAnswer.trim() ? studentAnswer.trim().split(/\s+/).length : 0;
              const tone =
                wc >= 35 && wc <= 95
                  ? "text-emerald-700 dark:text-emerald-300"
                  : wc > 95
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-slate-500 dark:text-slate-400";
              return (
                <div className={`mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold ${tone}`}>
                  <span className="tabular-nums">{wc} מילים</span>
                  <span>טווח אורך מומלץ לבגרות: 35–95 מילים (גורם ← מנגנון ← תוצאה)</span>
                </div>
              );
            })()}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200 cursor-pointer">
                {transcribing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-brand" />}
                <span>{transcribing ? "מתמלל כתב יד..." : "תמלול ממחברת (תמונה)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void transcribeHandwriting(f);
                    e.target.value = "";
                  }}
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="btn-grade-open-answer"
                  type="submit"
                  disabled={grading || !studentAnswer.trim()}
                  className="btn-brand inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>בדוק מיד (מחוון X-Ray)</span>
                </button>
                <button
                  id="btn-grade-open-answer-ai"
                  type="button"
                  disabled={grading || !studentAnswer.trim()}
                  onClick={(e) => void handleGradeAnswer(e, true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2.5 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
                >
                  {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>{grading ? "מעמיק עם AI..." : "העמק עם AI"}</span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* X-Ray Evaluation Card */}
        <div className="xl:col-span-6">
          {evaluation ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              {/* Score Header */}
              <div className={`flex items-center justify-between rounded-xl border p-4 ${getScoreTone(evaluation.score)}`}>
                <div>
                  <p className="text-xs font-semibold opacity-85">ציון מוערך לפי מחוון בגרות</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{evaluation.verdict}</p>
                </div>
                <div className="flex items-baseline gap-0.5 text-4xl font-black tabular-nums">
                  <span>{evaluation.score}</span>
                  <span className="text-sm font-semibold opacity-60">/100</span>
                </div>
              </div>

              {/* 3-Metric Breakdown Bars */}
              {(() => {
                const chainFound = evaluation.xray
                  ? [evaluation.xray.cause.found, evaluation.xray.mechanism.found, evaluation.xray.result.found].filter(Boolean).length
                  : 0;
                const chainPct = evaluation.xray ? Math.round((chainFound / 3) * 100) : evaluation.score;
                const conceptDenom = Math.max(1, evaluation.hitKeywords.length + evaluation.missingLinks.length);
                const rubricPct = Math.round((evaluation.hitKeywords.length / conceptDenom) * 100);
                const precisionPct = Math.max(0, Math.min(100, evaluation.score));
                const metrics = [
                  { label: "שרשרת סיבתית (גורם←מנגנון←תוצאה)", pct: chainPct, bar: "bg-sky-500" },
                  { label: "כיסוי מושגי מחוון", pct: rubricPct, bar: "bg-emerald-500" },
                  { label: "דיוק וניסוח מדעי", pct: precisionPct, bar: "bg-purple-500" },
                ];
                return (
                  <div className="grid gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-3 dark:border-white/10 dark:bg-[#172338]">
                    {metrics.map((m) => (
                      <div key={m.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="truncate text-slate-700 dark:text-slate-200">{m.label}</span>
                          <span className="tabular-nums font-black">{m.pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div className={`h-full rounded-full ${m.bar} transition-all duration-500`} style={{ width: `${m.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Visual 3-Step X-Ray Causal Chain Meter */}
              {evaluation.xray && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-[#172338]">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span>מפת רנטגן לתשובה: שרשרת סיבתית</span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      גורם <ArrowLeft className="h-3 w-3" /> מנגנון <ArrowLeft className="h-3 w-3" /> תוצאה
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          key: "cause",
                          label: "🟦 גורם / שינוי",
                          step: evaluation.xray.cause,
                          foundTone: "border-sky-300 bg-sky-500/15 text-sky-900 dark:text-sky-200",
                        },
                        {
                          key: "mechanism",
                          label: "🟪 מנגנון ביולוגי",
                          step: evaluation.xray.mechanism,
                          foundTone: "border-purple-300 bg-purple-500/15 text-purple-900 dark:text-purple-200",
                        },
                        {
                          key: "result",
                          label: "🟩 תוצאה מדודה",
                          step: evaluation.xray.result,
                          foundTone: "border-emerald-300 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200",
                        },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.key}
                        className={`rounded-xl border p-2.5 text-xs ${
                          item.step.found
                            ? item.foundTone
                            : "border-rose-300 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                        }`}
                      >
                        <div className="flex items-center justify-between font-extrabold">
                          <span>{item.label}</span>
                          {item.step.found ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0" />
                          )}
                        </div>
                        {item.step.quote && item.step.quote !== "לא צוין" && (
                          <p className="mt-1 italic opacity-85">&ldquo;{item.step.quote}&rdquo;</p>
                        )}
                        <p className="mt-1 text-[11px] leading-snug opacity-95">{item.step.feedback}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hit Keywords */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>מושגי מפתח שזוהו</span>
                </h3>
                {evaluation.hitKeywords.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {evaluation.hitKeywords.map((kw, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-emerald-300/60 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">לא זוהו מושגי חובה מדויקים בתשובה.</p>
                )}
              </div>

              {/* Missing Links */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                  <AlertCircle className="h-4 w-4" />
                  <span>חוליות חסרות / מונחים שהושמטו</span>
                </h3>
                {evaluation.missingLinks.length > 0 ? (
                  <ul className="space-y-1.5">
                    {evaluation.missingLinks.map((miss, i) => (
                      <li
                        key={i}
                        className="rounded-lg border border-rose-300/60 bg-rose-500/15 px-3 py-2 text-xs text-rose-900 dark:text-rose-200"
                      >
                        • {miss}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    מצוין! כל שלבי השרשרת הסיבתית הופיעו במלואם.
                  </p>
                )}
              </div>

              {/* How to Reach 100 */}
              {evaluation.score < 100 && (() => {
                const steps: string[] = [];
                if (evaluation.xray && !evaluation.xray.cause.found) {
                  steps.push("פתח את התשובה בזיהוי ברור של הגורם המשפיע או השינוי שנוצר בניסוי.");
                }
                if (evaluation.xray && !evaluation.xray.mechanism.found) {
                  steps.push("הוסף את חוליית המנגנון הביולוגי (תהליך תאי / מולקולרי שמקשר בין הגורם לתוצאה).");
                }
                if (evaluation.xray && !evaluation.xray.result.found) {
                  steps.push("סיים בתוצאה מדודה וברורה (כגון: קצב עולה/יורד, ריכוז משתנה, פגיעה בהומאוסטזיס).");
                }
                for (const m of evaluation.missingLinks.slice(0, 3)) {
                  steps.push(`שלב במפורש: ${m}`);
                }
                if (steps.length === 0) {
                  steps.push("דייק את המונחים הביולוגיים והצמד לניסוח של תשובת המופת למטה.");
                }
                return (
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/70 p-4 dark:border-amber-700/60 dark:bg-amber-950/25">
                    <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-black text-amber-900 dark:text-amber-200">
                      <Target className="h-4 w-4" />
                      <span>איך להשלים ל-100 נקודות ({100 - evaluation.score} נק׳ חסרות)</span>
                    </h3>
                    <ol className="list-inside list-decimal space-y-1 text-xs leading-relaxed text-slate-800 dark:text-slate-100">
                      {steps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ol>
                  </div>
                );
              })()}

              {/* Model 100% Answer */}
              <div className="max-w-[72ch] rounded-xl border border-brand bg-brand-soft p-4">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-brand">
                  <Award className="h-4 w-4" />
                  <span>תשובת מופת ל-100 נקודות</span>
                </h3>
                <div className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                  <BioText text={evaluation.modelAnswer} />
                </div>
              </div>

              {evaluation.feedback && (
                <p className="max-w-[72ch] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">הערת המעריך: </strong>
                  {evaluation.feedback}
                </p>
              )}
            </div>
          ) : (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-[#111b2e]/60">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <BookOpen className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                {mode === "unseen_12_2"
                  ? "סורק רנטגן לאנסין 12.2 (פרקינסון ותאי גזע)"
                  : "סורק הרנטגן לשאלות פתוחות"}
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                כתבו תשובה ולחצו על &ldquo;בדוק עם רנטגן בגרות&rdquo; — תקבלו פירוק חזותי של שלוש חוליות הניקוד:{" "}
                <strong>גורם ← מנגנון ← תוצאה</strong>.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
