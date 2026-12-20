"use client";
import { aiFetch } from "@/lib/ai-client";

import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  CheckCircle2,
  Compass,
  Database,
  Dna,
  ImagePlus,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Send,
  Table2,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { CAMPUS_IL_UNITS, CORE_AND_DEEPENING_COURSES, CurriculumUnit } from "@/lib/curriculum";
import type { PlayerStageEntry } from "@/types/app";
import PuterConnectBanner from "./PuterConnectBanner";
import TutorChatsSidebar, { type SavedAiThread } from "./TutorChatsSidebar";

interface TutorModuleProps {
  aiConfigured: boolean;
  onQuestionSaved: () => Promise<void>;
  player?: string;
  units?: CurriculumUnit[];
  playerStage?: PlayerStageEntry | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
  userPromptContext?: string;
  modelUsed?: string;
  savedToUnit?: number;
}

type TutorMode = "biology" | "strategy" | "tech";

export default function TutorModule({
  aiConfigured,
  onQuestionSaved,
  player = "דוד מזרחי",
  units = CAMPUS_IL_UNITS,
  playerStage = null,
}: TutorModuleProps) {
  const [tutorMode, setTutorMode] = useState<TutorMode>("biology");
  const [mode, setMode] = useState<"full" | "socratic">("full");
  const stageWelcomeHint = playerStage?.stageText
    ? `\n📍 אני רואה שהשלב השמור שלך כרגע הוא: **${playerStage.stageText}** — תמיד אפשר לבקש ממני הסבר, סיכום מהיר או שאלת תרגול לשלב הזה!`
    : "";
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: `שלום! אני העוזר החכם הכל-יכול של מפקדת הביולוגיה PRO v3.4.${stageWelcomeHint}\nאפשר לבחור למעלה בין 3 כובעים:\n🧬 מורה ביולוגיה (פתרונות 043381, גרפים וצילומי מסך Ctrl+V)\n🎯 אסטרטג בגרות ולוח זמנים (שלישי/רביעי/חמישי, פרק ד׳ וניקוד 15/20 = 32)\n🛠️ עזרה טכנית ידידותית (הפעלה ב-Windows, גיבוי וסנכרון ענן)`,
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [lastFailedSend, setLastFailedSend] = useState<{
    quickAction?: "graph" | "simplify" | "compare";
    text: string;
    image: string | null;
  } | null>(null);

  // Save-to-database state per message (defaults to student's saved stage unit)
  const [saveTargetUnit, setSaveTargetUnit] = useState<number>(playerStage?.unitId || 4);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [activeSavePicker, setActiveSavePicker] = useState<string | null>(null);

  useEffect(() => {
    if (playerStage?.unitId) setSaveTargetUnit(playerStage.unitId);
  }, [playerStage?.unitId]);

  // Optional Bagrut exam context
  const [examsList, setExamsList] = useState<{ id: string; title: string }[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [selectedQuestionRef, setSelectedQuestionRef] = useState<string>("");

  // Cloud AI conversation memory (biohq_state)
  const [threads, setThreads] = useState<SavedAiThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [loadingThreads, setLoadingThreads] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoadingThreads(true);
    fetch(`/api/ai-history?player=${encodeURIComponent(player)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (alive && json && Array.isArray(json.threads)) setThreads(json.threads);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoadingThreads(false);
      });
    return () => {
      alive = false;
    };
  }, [player]);

  const persistThread = async (threadId: string, nextMessages: ChatMessage[], modeOverride?: TutorMode) => {
    const clean = nextMessages.filter((m) => m.id !== "welcome");
    if (clean.length === 0) return;
    try {
      const res = await fetch("/api/ai-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_thread",
          playerName: player,
          thread: {
            id: threadId,
            tutorMode: modeOverride || tutorMode,
            unitId: playerStage?.unitId,
            subchapterId: playerStage?.subchapterId,
            messages: clean,
          },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.threads)) setThreads(json.threads);
      }
    } catch {
      // non-fatal
    }
  };

  const handleSelectThread = (thread: SavedAiThread) => {
    setActiveThreadId(thread.id);
    setTutorMode(thread.tutorMode);
    setMessages(
      thread.messages.length > 0
        ? thread.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.hadImage ? `[תמונה צורפה]\n${m.text}` : m.text,
            modelUsed: m.modelUsed,
            savedToUnit: m.savedToUnit,
          }))
        : [
            {
              id: "welcome",
              role: "assistant",
              text: "שיחה זו ריקה — אפשר להמשיך לשאול כאן.",
            },
          ]
    );
    setErrorMsg("");
  };

  const handleDeleteThread = async (threadId: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (activeThreadId === threadId) {
      setActiveThreadId(null);
      setMessages([
        {
          id: "welcome",
          role: "assistant",
          text: "השיחה נמחקה. שיחה חדשה מוכנה!",
        },
      ]);
    }
    try {
      await fetch("/api/ai-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_thread", playerName: player, threadId }),
      });
    } catch {
      // ignore
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/exams")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.exams)) {
          setExamsList(data.exams.map((ex: { id: string; title: string }) => ({ id: ex.id, title: ex.title })));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // Global Ctrl+V screenshot paste support
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              setPendingImage(reader.result);
            }
          };
          reader.readAsDataURL(blob);
          e.preventDefault();
          break;
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorMsg("יש לבחור קובץ תמונה (PNG, JPG, WEBP).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPendingImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const sendMessage = async (
    quickAction?: "graph" | "simplify" | "compare",
    customText?: string,
    overrideImage?: string | null
  ) => {
    const textToSend = (customText ?? inputText).trim();
    const imgToSend = overrideImage !== undefined ? overrideImage : pendingImage;

    if (!textToSend && !imgToSend && !quickAction) return;

    const displayUserText =
      textToSend ||
      (quickAction === "graph"
        ? "📊 פצח גרף"
        : quickAction === "simplify"
          ? "🗣️ פשט ניסוח שאלה"
          : quickAction === "compare"
            ? "📋 צור טבלת השוואה"
            : "צורף צילום מסך לפתרון");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: displayUserText,
      imageDataUrl: imgToSend || undefined,
    };

    const historyForApi = messages
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setPendingImage(null);
    setErrorMsg("");
    setLastFailedSend(null);
    setSending(true);

    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "tutor_chat",
          tutorMode,
          playerName: player,
          playerStageText: playerStage?.stageText || undefined,
          mode,
          quickAction: quickAction || "",
          message: textToSend,
          imageDataUrl: imgToSend,
          history: historyForApi,
          examId: tutorMode === "biology" && selectedExamId ? selectedExamId : undefined,
          questionRef: tutorMode === "biology" && selectedQuestionRef.trim() ? selectedQuestionRef.trim() : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בקבלת תשובה מהמורה.");

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: json.reply,
        imageDataUrl: imgToSend || undefined,
        userPromptContext: displayUserText,
        modelUsed: json.modelUsed,
      };
      const threadId = activeThreadId || `ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      if (!activeThreadId) setActiveThreadId(threadId);
      setMessages((prev) => {
        const next = [...prev, assistantMsg];
        void persistThread(threadId, next);
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בלתי צפויה.");
      setLastFailedSend({ quickAction, text: textToSend, image: imgToSend });
    } finally {
      setSending(false);
    }
  };

  const handleSaveToDatabase = async (msg: ChatMessage, unitId: number) => {
    setSavingMsgId(msg.id);
    setErrorMsg("");
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "extract_question",
          unitId,
          userPrompt: msg.userPromptContext || "",
          aiReply: msg.text,
          imageDataUrl: msg.imageDataUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שמירת השאלה למאגר נכשלה.");

      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, savedToUnit: unitId } : m))
      );
      setActiveSavePicker(null);
      await onQuestionSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בשמירה למאגר.");
    } finally {
      setSavingMsgId(null);
    }
  };

  const handleResetChat = () => {
    setActiveThreadId(null);
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        text: "שיחה חדשה נפתחה! בחר כובע למעלה (ביולוגיה / אסטרטגיה / עזרה טכנית) ושאל כל שאלה או הדבק צילום מסך.",
      },
    ]);
    setPendingImage(null);
    setErrorMsg("");
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row">
      <TutorChatsSidebar
        threads={threads}
        activeThreadId={activeThreadId}
        loading={loadingThreads}
        onNewChat={handleResetChat}
        onSelectThread={handleSelectThread}
        onDeleteThread={(id) => void handleDeleteThread(id)}
      />
      <div className="flex h-[calc(100vh-8.5rem)] min-h-[580px] min-w-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
      {/* Top Control Header + 3 Omniscient Tutor Mode Pills */}
      <div className="space-y-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              עוזר AI חכם רב-תחומי (Ctrl+V לצילומי מסך)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              מחובר בזמן אמת להתקדמות שלך ב-3+1 קורסים, ללוח השבועי (ג׳/ד׳/ה׳) ולמאגר הבגרויות
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tutorMode === "biology" && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setMode("full")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    mode === "full"
                      ? "bg-white text-teal-800 shadow-xs dark:bg-teal-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>פתרון מלא לבגרות</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("socratic")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    mode === "socratic"
                      ? "bg-white text-amber-800 shadow-xs dark:bg-amber-600 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>רמז בלבד (סוקרטי)</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleResetChat}
              title="נקה שיחה"
              className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <PuterConnectBanner message="כדי לשאול את מורה ה-AI ולנתח תמונות בחינם, הפעל חיבור בקליק:" />

        {/* 3 Mode Switcher Pills */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setTutorMode("biology")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
              tutorMode === "biology"
                ? "btn-brand border-transparent shadow-xs"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <Dna className="h-4 w-4" />
            <span>🧬 מורה ביולוגיה (043381)</span>
          </button>

          <button
            type="button"
            onClick={() => setTutorMode("strategy")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
              tutorMode === "strategy"
                ? "bg-indigo-600 text-white border-transparent shadow-xs"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <Compass className="h-4 w-4" />
            <span>🎯 אסטרטג בגרות ולוח זמנים</span>
          </button>

          <button
            type="button"
            onClick={() => setTutorMode("tech")}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
              tutorMode === "tech"
                ? "bg-amber-600 text-white border-transparent shadow-xs"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            <Wrench className="h-4 w-4" />
            <span>🛠️ עזרה טכנית באתר ובמחשב</span>
          </button>
        </div>

        {playerStage?.stageText && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-100">
              📍 השלב השמור שלך: <strong className="text-brand">{playerStage.stageText}</strong>
            </span>
            <button
              type="button"
              disabled={sending}
              onClick={() => {
                setTutorMode("biology");
                void sendMessage(
                  undefined,
                  `אני נמצא כרגע בשלב ${playerStage.stageText}. תוכל לתת לי סיכום קצר ומדויק לבגרות של השלב הזה + שאלת תרגול אחת לבדוק שהבנתי?`
                );
              }}
              className="btn-brand rounded-lg px-3 py-1 text-[11px] font-extrabold disabled:opacity-50 cursor-pointer"
            >
              🎯 הסבר ותרגל את שלב {playerStage.stageText}
            </button>
          </div>
        )}
      </div>

      {!aiConfigured && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          מנוע ה-AI זמין בחינם דרך Puter.js בהגדרות.
        </div>
      )}

      {/* Optional Bagrut Exam Context Selector (in Biology mode) */}
      {tutorMode === "biology" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60">
          <span className="font-bold text-slate-600 dark:text-slate-300">הקשר שאלון בגרות (אופציונלי):</span>
          <select
            aria-label="הקשר שאלון בגרות"
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="max-w-xs rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">ללא שאלון ספציפי (כללי)</option>
            {examsList.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title}
              </option>
            ))}
          </select>
          {selectedExamId && (
            <input
              type="text"
              value={selectedQuestionRef}
              onChange={(e) => setSelectedQuestionRef(e.target.value)}
              placeholder="מס׳ שאלה (למשל 11)"
              className="w-36 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold dark:border-teal-700 dark:bg-slate-950"
            />
          )}
          {selectedExamId && (
            <span className="text-[11px] text-teal-700 dark:text-teal-300">
              אפשר לכתוב בצ׳אט &quot;תסביר לי את שאלה 11&quot; — ה-AI יזהה את הנוסח אוטומטית!
            </span>
          )}
        </div>
      )}

      {/* Messages Stream */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-start" : "items-end"}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[78%] ${
                msg.role === "user"
                  ? "rounded-tr-sm bg-teal-700 text-white dark:bg-teal-600"
                  : "rounded-tl-sm border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-100"
              }`}
            >
              {msg.role === "user" && msg.imageDataUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={msg.imageDataUrl}
                  alt="צילום מסך שצורף"
                  className="mb-2.5 max-h-60 rounded-xl border border-white/20 object-contain"
                />
              )}
              <div className="whitespace-pre-wrap">{msg.text}</div>

              {msg.role === "assistant" && msg.id !== "welcome" && tutorMode === "biology" && (
                <div className="mt-3 border-t border-slate-200/80 pt-2.5 dark:border-slate-700/70">
                  {msg.savedToUnit ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>נשמר בהצלחה במאגר של יחידה {msg.savedToUnit}!</span>
                    </span>
                  ) : activeSavePicker === msg.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={saveTargetUnit}
                        onChange={(e) => setSaveTargetUnit(Number(e.target.value))}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {CORE_AND_DEEPENING_COURSES.map((course) => {
                          const cUnits = units.filter((u) => u.courseId === course.id);
                          if (cUnits.length === 0) return null;
                          return (
                            <optgroup key={course.id} label={course.title}>
                              {cUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  יחידה {u.id}: {u.shortTitle}
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        disabled={savingMsgId === msg.id}
                        onClick={() => handleSaveToDatabase(msg, saveTargetUnit)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                      >
                        {savingMsgId === msg.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Database className="h-3.5 w-3.5" />
                        )}
                        <span>אשר ושמור</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSavePicker(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        ביטול
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveSavePicker(msg.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 transition hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-teal-950/60 cursor-pointer"
                      >
                        <Database className="h-3.5 w-3.5" />
                        <span>שמור שאלה זו למאגר</span>
                      </button>
                      {msg.modelUsed && (
                        <span className="text-[10px] text-slate-400">{msg.modelUsed}</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-end">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              <span>מעבד את השאלה ומנסח תשובה מדויקת...</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {errorMsg && (
        <div className="mx-5 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{errorMsg}</span>
          <PuterConnectBanner
            compact
            forceShow
            onConnected={() => {
              if (lastFailedSend) {
                void sendMessage(lastFailedSend.quickAction, lastFailedSend.text, lastFailedSend.image);
              }
            }}
          />
        </div>
      )}

      {/* Contextual Quick Action Chips + Input Composer */}
      <div className="border-t border-slate-200 p-4 dark:border-slate-800">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-400">פעולות מהירות:</span>

          {tutorMode === "biology" && (
            <>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendMessage("graph")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <BarChart3 className="h-3.5 w-3.5 text-teal-600" />
                <span>פצח גרף</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendMessage("simplify")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-teal-600" />
                <span>פשט ניסוח שאלה</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void sendMessage("compare")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <Table2 className="h-3.5 w-3.5 text-teal-600" />
                <span>טבלת השוואה</span>
              </button>
            </>
          )}

          {tutorMode === "strategy" && (
            <>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(undefined, "איך לחלק את 4.5 השעות השבועיות שלנו בשלישי (שעתיים), רביעי (שעה) וחמישי (שעה וחצי) לפי ההתקדמות שלי כרגע?")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
              >
                <span>📅 חלק לי את השבוע (ג׳/ד׳/ה׳)</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(undefined, "הסבר את ההבדל בין 3 נושאי ההעמקה לבגרות ואיזה מהם הכי כדאי לנו לבחור")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
              >
                <span>🎯 איזה נושא העמקה לבחור?</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(undefined, "הסבר את שיטת הניקוד של שאלון 043381 (כלל 15/20 = 32 נק׳), המעבדה והביוחקר")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
              >
                <span>⚖️ מבנה הציון וכלל 15/20</span>
              </button>
            </>
          )}

          {tutorMode === "tech" && (
            <>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(undefined, "איך מתקינים ומפעילים את האתר במחשב Windows מ-ZIP בלי תקלות?")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
              >
                <span>💻 איך מפעילים במחשב?</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(undefined, "ה-AI מציג שגיאה או מבקש אישור — מה עושים עם Puter או Groq?")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
              >
                <span>🤖 בעיה בחיבור ל-AI</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() =>
                  void sendMessage(undefined, "איך שומרים גיבוי JSON או מסנכרנים התקדמות בין כל 4 החברים?")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
              >
                <span>💾 גיבוי וסנכרון ענן</span>
              </button>
            </>
          )}
        </div>

        {/* Pending Pasted Image Preview */}
        {pendingImage && (
          <div className="mb-3 inline-flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-2 dark:border-teal-900 dark:bg-teal-950/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pendingImage} alt="תצוגה מקדימה" className="h-14 w-14 rounded-lg object-cover" />
            <div className="text-xs">
              <p className="font-semibold text-teal-900 dark:text-teal-200">צילום מסך מצורף</p>
              <p className="text-slate-500 dark:text-slate-400">הוסף הוראה או לחץ שלח</p>
            </div>
            <button
              type="button"
              onClick={() => setPendingImage(null)}
              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex items-end gap-2"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFilePick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="העלה תמונה / צילום מסך"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
          >
            <ImagePlus className="h-5 w-5" />
          </button>

          <textarea
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              tutorMode === "biology"
                ? "שאל שאלה בביולוגיה או הדבק צילום מסך עם Ctrl+V..."
                : tutorMode === "strategy"
                  ? "שאל על חלוקת זמן, בחירת נושא העמקה או אסטרטגיית בגרות..."
                  : "שאל כל שאלה טכנית פשוטה (התקנה, גיבוי, שגיאות, אפליקציה)..."
            }
            className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />

          <button
            type="submit"
            disabled={sending || (!inputText.trim() && !pendingImage)}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span className="hidden sm:inline">שלח</span>
          </button>
        </form>
      </div>
      </div>
    </div>
  );
}
