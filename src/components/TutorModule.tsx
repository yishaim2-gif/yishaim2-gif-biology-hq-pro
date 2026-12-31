"use client";
import { aiFetch, getAiEngine, getAiModel, hasPersonalApiKey, isPuterSignedIn, puterSignIn } from "@/lib/ai-client";
import PuterExplanationModal from "./PuterExplanationModal";

import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Globe,
  History,
  ImagePlus,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Send,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { CAMPUS_IL_UNITS, CORE_AND_DEEPENING_COURSES, CurriculumUnit } from "@/lib/curriculum";
import type { PlayerStageEntry } from "@/types/app";
import PuterConnectBanner from "./PuterConnectBanner";
import TutorChatsSidebar, { type SavedAiThread } from "./TutorChatsSidebar";
import VoiceDictationButton from "./VoiceDictationButton";
import MiniMarkdown from "./MiniMarkdown";
import { retrieveRagContext, type RagCitation } from "@/lib/local-rag";
import { captureWebScreenAsJpeg, compressBlobToJpegDataUrl } from "@/lib/screen-capture";
import { friendlyErrorHe } from "@/lib/friendly-errors";
import type { NavTab } from "@/types/app";
import { useUiFeedback } from "./UiFeedback";

export interface LiveBrowserSnapshot {
  browserContext?: string;
  imageDataUrl?: string;
  pageLabel?: string;
}

export interface IncomingTutorPrompt {
  id: string;
  text: string;
  mode?: "full" | "socratic";
  answerStyle?: "concise" | "expanded" | "hint";
  quickAction?: "graph" | "simplify" | "compare";
  browserContext?: string;
  imageDataUrl?: string;
  pageLabel?: string;
}

interface TutorModuleProps {
  aiConfigured: boolean;
  onQuestionSaved: () => Promise<void>;
  player?: string;
  units?: CurriculumUnit[];
  playerStage?: PlayerStageEntry | null;
  onJumpToContent?: (tab: NavTab, unitId?: number, subchapterId?: string) => void;
  defaultHideSidebar?: boolean;
  incomingImage?: { id: string; dataUrl: string } | null;
  onConsumeIncomingImage?: () => void;
  liveBrowserReader?: () => Promise<LiveBrowserSnapshot | null>;
  incomingPrompt?: IncomingTutorPrompt | null;
  onConsumeIncomingPrompt?: () => void;
  compactBrowserMode?: boolean;
  slimPanel?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imageDataUrl?: string;
  browserReadBadge?: string;
  userPromptContext?: string;
  modelUsed?: string;
  savedToUnit?: number;
  citations?: RagCitation[];
  isOfflineRag?: boolean;
  offlineQuestionToQueue?: string;
  browserSnapshotRef?: LiveBrowserSnapshot | null;
}

interface QueuedOfflineAiQuestion {
  id: string;
  text: string;
  createdAt: string;
}

type TutorMode = "biology" | "strategy" | "tech";

export default function TutorModule({
  aiConfigured,
  onQuestionSaved,
  player = "דוד מזרחי",
  units = CAMPUS_IL_UNITS,
  playerStage = null,
  onJumpToContent,
  defaultHideSidebar = false,
  incomingImage = null,
  onConsumeIncomingImage,
  liveBrowserReader,
  incomingPrompt = null,
  onConsumeIncomingPrompt,
  compactBrowserMode = false,
  slimPanel = false,
}: TutorModuleProps) {
  const { toast } = useUiFeedback();
  const [sidebarOpen, setSidebarOpen] = useState(!defaultHideSidebar);
  const [activeModelLabel, setActiveModelLabel] = useState<string>("");
  const [capturingScreen, setCapturingScreen] = useState(false);
  const [readingBrowser, setReadingBrowser] = useState(false);
  const [isOfflineNow, setIsOfflineNow] = useState(false);
  const [queuedAiQuestions, setQueuedAiQuestions] = useState<QueuedOfflineAiQuestion[]>([]);
  const offlineQueueKey = `biohq_offline_ai_queue_${player}`;
  const lastIncomingIdRef = useRef<string>("");
  const lastIncomingPromptIdRef = useRef<string>("");
  useEffect(() => {
    try {
      const eng = getAiEngine();
      const mdl = getAiModel(eng);
      setActiveModelLabel(mdl ? mdl.replace(/^models\//, "") : eng);
    } catch {
      setActiveModelLabel("Puter AI");
    }
    try {
      setIsOfflineNow(typeof navigator !== "undefined" ? !navigator.onLine : false);
      const rawQ = localStorage.getItem(offlineQueueKey);
      if (rawQ) {
        const parsed = JSON.parse(rawQ);
        if (Array.isArray(parsed)) setQueuedAiQuestions(parsed);
      }
    } catch {
      // ignore
    }
  }, [offlineQueueKey]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [tutorMode, setTutorMode] = useState<TutorMode>("biology");
  const [mode, setMode] = useState<"full" | "socratic">("full");
  const [toolsOpen, setToolsOpen] = useState(false);
  const stageWelcomeHint = playerStage?.stageText
    ? player?.includes("לאלו")
      ? `\n📍 Saved stage: ${playerStage.stageText}.`
      : `\n📍 השלב השמור שלך כרגע הוא: ${playerStage.stageText}.`
    : "";
  const isEn = Boolean(player && (player.trim() === "דוד לאלו" || player.includes("לאלו")));
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: compactBrowserMode
        ? isEn
          ? "Connected live to Campus IL (v4.0.0) 🟢\nI'll keep answers short & natural by default — highlight text on the page or ask below!"
          : "מחובר חי לקמפוס IL (v4.0.0) 🟢\nברירת מחדל: תשובות קצרות, טבעיות ולעניין (בלי תבניות חופרות). סמן טקסט בדף או שאל כאן למטה!"
        : isEn
          ? `Hi ${player}! I'm the Biology HQ PRO (v4.0.0) AI Tutor — concise natural answers by default, live Campus IL reading, smart offline MiniSearch RAG, and 1-click '+ FSRS' cards.${stageWelcomeHint}\nChoose a mode above:\n🧬 Biology Tutor (043381, graphs & screenshots)\n🎯 Bagrut Strategist & Schedule\n🛠️ Simple Tech Help`
          : `שלום! אני העוזר החכם של מפקדת הביולוגיה PRO (v4.0.0) — תשובות קצרות וטבעיות מבוססות סיכומים, קריאה חיה של קמפוס IL, מצב אופליין חכם וכפתורי ״+ כרטיסיית FSRS״.${stageWelcomeHint}\nאפשר לבחור למעלה בין 3 כובעים:\n🧬 מורה ביולוגיה (פתרונות 043381, גרפים וצילומי מסך)\n🎯 אסטרטג בגרות ולוח זמנים\n🛠️ עזרה פשוטה וידידותית`,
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
    browserSnapshot?: LiveBrowserSnapshot | null;
    modeOverride?: "full" | "socratic";
  } | null>(null);
  const [puterPrompt, setPuterPrompt] = useState<{
    open: boolean;
    connecting: boolean;
    error: string;
    pending?: {
      quickAction?: "graph" | "simplify" | "compare";
      customText?: string;
      overrideImage?: string | null;
      explicitSnapshot?: LiveBrowserSnapshot | null;
      modeOverride?: "full" | "socratic";
    };
  }>({ open: false, connecting: false, error: "" });

  // Save-to-database state per message (defaults to student's saved stage unit)
  const [saveTargetUnit, setSaveTargetUnit] = useState<number>(playerStage?.unitId || 4);
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [activeSavePicker, setActiveSavePicker] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  useEffect(() => {
    if (playerStage?.unitId) setSaveTargetUnit(playerStage.unitId);
  }, [playerStage?.unitId]);

  // Optional Bagrut exam context
  const [examsList, setExamsList] = useState<{ id: string; title: string }[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [selectedQuestionRef, setSelectedQuestionRef] = useState<string>("");

  // Cloud + local AI conversation memory (works reliably in BOTH Tutor and AI Reader / Campus IL!)
  const [threads, setThreads] = useState<SavedAiThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const threadsLocalKey = `biohq_ai_threads_${player}`;
  const activeThreadLocalKey = `biohq_ai_active_thread_${player}_${compactBrowserMode ? "browser" : "tutor"}`;
  const lastScreenshotSigRef = useRef<string>("");

  const readLocalThreads = (): SavedAiThread[] => {
    try {
      const raw = localStorage.getItem(threadsLocalKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as SavedAiThread[]) : [];
    } catch {
      return [];
    }
  };

  const writeLocalThreads = (list: SavedAiThread[]) => {
    try {
      localStorage.setItem(threadsLocalKey, JSON.stringify(list.slice(0, 50)));
    } catch {
      // ignore quota
    }
  };

  const setActiveThreadPersisted = (id: string | null) => {
    setActiveThreadId(id);
    try {
      if (id) localStorage.setItem(activeThreadLocalKey, id);
      else localStorage.removeItem(activeThreadLocalKey);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    let alive = true;
    const localList = readLocalThreads();
    if (localList.length > 0) setThreads(localList);

    const restoreSavedActive = (list: SavedAiThread[]) => {
      try {
        const savedId = localStorage.getItem(activeThreadLocalKey);
        if (!savedId) return;
        const found = list.find((t) => t.id === savedId);
        if (!found || found.messages.length === 0) return;
        setActiveThreadId(found.id);
        setTutorMode(found.tutorMode);
        setMessages(
          found.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.hadImage ? `[תמונה צורפה]\n${m.text}` : m.text,
            modelUsed: m.modelUsed,
            savedToUnit: m.savedToUnit,
          }))
        );
      } catch {
        // ignore
      }
    };

    if (localList.length > 0) restoreSavedActive(localList);

    setLoadingThreads(true);
    fetch(`/api/ai-history?player=${encodeURIComponent(player)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!alive) return;
        if (json && Array.isArray(json.threads)) {
          const cloudList = json.threads as SavedAiThread[];
          setThreads(cloudList);
          writeLocalThreads(cloudList);
          if (localList.length === 0 && cloudList.length > 0) {
            restoreSavedActive(cloudList);
          }
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoadingThreads(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, activeThreadLocalKey]);

  const persistThread = async (
    threadId: string,
    nextMessages: ChatMessage[],
    modeOverride?: TutorMode,
    meta?: { titleHint?: string; unitId?: number; subchapterId?: string }
  ) => {
    const clean = nextMessages.filter((m) => m.id !== "welcome");
    if (clean.length === 0) return;

    const firstUser = clean.find((m) => m.role === "user")?.text || "";
    const autoTitle =
      (meta?.titleHint && meta.titleHint.trim().slice(0, 60)) ||
      firstUser.replace(/\s+/g, " ").trim().slice(0, 48) ||
      (isEn ? "New Chat" : "שיחה חדשה");

    const localSaved: SavedAiThread = {
      id: threadId,
      title: autoTitle,
      tutorMode: modeOverride || tutorMode,
      unitId: meta?.unitId ?? playerStage?.unitId,
      subchapterId: meta?.subchapterId ?? playerStage?.subchapterId,
      messages: clean.slice(-60).map((m) => ({
        id: m.id,
        role: m.role,
        text: m.text.slice(0, 4000),
        modelUsed: m.modelUsed,
        savedToUnit: m.savedToUnit,
        hadImage: Boolean(m.imageDataUrl),
      })),
      updatedAt: new Date().toISOString(),
    };

    // Immediate local mirror so reopening AI Reader never loses even a single message
    setThreads((prev) => {
      const merged = [localSaved, ...prev.filter((t) => t.id !== threadId)].slice(0, 50);
      writeLocalThreads(merged);
      return merged;
    });
    setActiveThreadPersisted(threadId);

    try {
      const res = await fetch("/api/ai-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_thread",
          playerName: player,
          thread: {
            id: threadId,
            title: autoTitle,
            tutorMode: modeOverride || tutorMode,
            unitId: meta?.unitId ?? playerStage?.unitId,
            subchapterId: meta?.subchapterId ?? playerStage?.subchapterId,
            messages: clean,
          },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.threads)) {
          setThreads(json.threads);
          writeLocalThreads(json.threads);
        }
      }
    } catch {
      // already mirrored locally above
    }
  };

  const handleSelectThread = (thread: SavedAiThread) => {
    setActiveThreadPersisted(thread.id);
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
              text: isEn ? "This chat is empty — ask away!" : "שיחה זו ריקה — אפשר להמשיך לשאול כאן.",
            },
          ]
    );
    setErrorMsg("");
  };

  const handleDeleteThread = async (threadId: string) => {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      writeLocalThreads(next);
      return next;
    });
    if (activeThreadId === threadId) {
      setActiveThreadPersisted(null);
      setMessages([
        {
          id: "welcome",
          role: "assistant",
          text: isEn ? "Chat deleted. Ready for a new conversation!" : "השיחה נמחקה. שיחה חדשה מוכנה!",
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

  // Global Ctrl+V screenshot paste support (compressed to JPEG <= 1280px, q=0.78)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (!blob) continue;
          e.preventDefault();
          void compressBlobToJpegDataUrl(blob, 1280, 0.78)
            .then((jpeg) => setPendingImage(jpeg))
            .catch(() => setErrorMsg("לא הצלחנו לקרוא את התמונה שהודבקה. נסה לצלם שוב."));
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
    void compressBlobToJpegDataUrl(file, 1280, 0.78)
      .then((jpeg) => setPendingImage(jpeg))
      .catch(() => setErrorMsg("לא הצלחנו לדחוס את התמונה. נסה לבחור תמונה אחרת."));
    e.target.value = "";
  };

  const handleCaptureScreen = async () => {
    if (capturingScreen || sending) return;
    setCapturingScreen(true);
    setErrorMsg("");
    try {
      const jpeg = await captureWebScreenAsJpeg(1280, 0.78);
      setPendingImage(jpeg);
      toast("צילום המסך צורף! לחץ שלח או הוסף שאלה קצרה.", "success");
    } catch (err) {
      toast(friendlyErrorHe(err, "הצילום בוטל או לא זמין בדפדפן. אפשר להדביק עם Ctrl+V."), "info");
    } finally {
      setCapturingScreen(false);
    }
  };

  const saveQueuedOfflineQuestion = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setQueuedAiQuestions((prev) => {
      if (prev.some((q) => q.text === clean)) return prev;
      const next = [{ id: `oq-${Date.now()}`, text: clean, createdAt: new Date().toISOString() }, ...prev].slice(0, 15);
      try {
        localStorage.setItem(offlineQueueKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    toast("השאלה נשמרה! תישלח ל-AI אוטומטית ברגע שיחזור האינטרנט 📡", "success");
  };

  const sendMessage = async (
    quickAction?: "graph" | "simplify" | "compare",
    customText?: string,
    overrideImage?: string | null,
    skipPuterCheck = false,
    explicitSnapshot?: LiveBrowserSnapshot | null,
    modeOverride?: "full" | "socratic",
    answerStyleOverride?: "concise" | "expanded" | "hint"
  ) => {
    const textToSend = (customText ?? inputText).trim();
    const manualImg = overrideImage !== undefined ? overrideImage : pendingImage;

    if (!textToSend && !manualImg && !quickAction && !explicitSnapshot) return;

    const effectiveMode = modeOverride || mode;
    const effectiveAnswerStyle: "concise" | "expanded" | "hint" =
      answerStyleOverride || (effectiveMode === "socratic" ? "hint" : "concise");

    // 0-Signal Smart Offline Mode: deterministic MiniSearch RAG over 80 summaries + 59 Bagrut traps!
    const currentlyOffline = typeof navigator !== "undefined" && !navigator.onLine;
    if (currentlyOffline) {
      const displayUserText = textToSend || "שאלה במצב אופליין";
      const ragOffline = retrieveRagContext(displayUserText, { exams: examsList, limit: 3 });
      const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: displayUserText };
      let offlineBody = "";
      if (ragOffline.citations.length > 0) {
        const bullets = ragOffline.citations.map(
          (c, i) =>
            `${i + 1}. **${c.kind === "trap" ? "⚠️ מוקש בגרות" : "📖 סיכום"} — ${c.title}:** ${c.excerpt}`
        );
        offlineBody = `📡 **מצב אופליין חכם (ללא אינטרנט):** שלפתי עבורך מיד מתוך 80 הסיכומים והמוקשים המקומיים:\n\n${bullets.join("\n\n")}\n\n*רוצה הסבר מותאם מה-AI כשתחזור הקליטה? לחץ למטה על ״שמור שאלה ל-AI כשיחזור אינטרנט״!*`;
      } else {
        offlineBody = `📡 **אין כרגע קליטה** ולא נמצאה התאמה ישירה לניסוח הזה באינדקס המקומי.\nנסה מילות מפתח ביולוגיות קצרות (כגון: אוסמוזה, דנטורציה, גליקוליזה, משוב שלילי) — או שמור את השאלה לשליחה אוטומטית כשיחזור האינטרנט.`;
      }
      const assistantMsg: ChatMessage = {
        id: `a-off-${Date.now()}`,
        role: "assistant",
        text: offlineBody,
        modelUsed: "MiniSearch RAG (אופליין)",
        citations: ragOffline.citations.length > 0 ? ragOffline.citations : undefined,
        isOfflineRag: true,
        offlineQuestionToQueue: displayUserText,
      };
      const offThreadId = activeThreadId || `ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      setMessages((prev) => {
        const next = [...prev, userMsg, assistantMsg];
        void persistThread(offThreadId, next, tutorMode);
        return next;
      });
      setInputText("");
      setPendingImage(null);
      setIsOfflineNow(true);
      try {
        const { bumpLocalAiClientStat } = await import("@/lib/ai-cache-client");
        bumpLocalAiClientStat("offline");
      } catch {
        // ignore
      }
      return;
    }

    if (!skipPuterCheck) {
      const eng = getAiEngine();
      const hasPersonal = eng === "puter" ? false : hasPersonalApiKey(eng);
      if (eng === "puter" && !aiConfigured && !hasPersonal) {
        const signed = await isPuterSignedIn();
        if (!signed) {
          setPuterPrompt({
            open: true,
            connecting: false,
            error: "",
            pending: {
              quickAction,
              customText: textToSend,
              overrideImage: manualImg,
              explicitSnapshot,
              modeOverride: effectiveMode,
            },
          });
          return;
        }
      }
    }

    // Automatically read the live browser (hybrid DOM/iframe + auto Vision JPEG) whenever connected!
    let snapshot: LiveBrowserSnapshot | null = explicitSnapshot ?? null;
    if (!snapshot && liveBrowserReader && tutorMode === "biology") {
      setReadingBrowser(true);
      try {
        snapshot = await liveBrowserReader();
      } catch {
        snapshot = null;
      } finally {
        setReadingBrowser(false);
      }
    }

    // Smart screenshot dedup (#4): avoid re-sending the exact same heavy image on follow-up questions
    let autoImage = snapshot?.imageDataUrl || null;
    if (!manualImg && autoImage) {
      const sig = `${autoImage.length}:${autoImage.slice(64, 128)}:${autoImage.slice(-64)}`;
      if (lastScreenshotSigRef.current === sig && messages.some((m) => m.imageDataUrl)) {
        autoImage = null;
      } else {
        lastScreenshotSigRef.current = sig;
      }
    }

    const imgToSend = manualImg || autoImage || null;
    const browserCtxToSend = snapshot?.browserContext || undefined;
    const browserBadge =
      snapshot?.pageLabel ||
      (browserCtxToSend ? "נקרא חי מעמוד קמפוס IL הפתוח" : snapshot?.imageDataUrl ? "צילום חי מהחלון הפתוח" : undefined);

    const displayUserText =
      textToSend ||
      (quickAction === "graph"
        ? "📊 פצח גרף / מפה"
        : quickAction === "simplify"
          ? "🗣️ פשט ניסוח שאלה"
          : quickAction === "compare"
            ? "📋 צור טבלת השוואה"
            : "פתור והסבר את מה שמופיע במסך");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: displayUserText,
      imageDataUrl: imgToSend || undefined,
      browserReadBadge: browserBadge,
    };

    const historyForApi = messages
      .filter((m) => m.id !== "welcome" && !m.isOfflineRag)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setPendingImage(null);
    setErrorMsg("");
    setLastFailedSend(null);
    setSending(true);

    // Local MiniSearch RAG retrieval (use both user question & page heading if available)
    const ragQuery = snapshot?.pageLabel ? `${displayUserText} ${snapshot.pageLabel}` : displayUserText;
    const ragResult =
      tutorMode === "biology" && ragQuery
        ? retrieveRagContext(ragQuery, { exams: examsList, limit: 3 })
        : { citations: [], promptBlock: "" };

    try {
      const effectiveMessage =
        ragResult.promptBlock && textToSend
          ? `${textToSend}\n\n${ragResult.promptBlock}`
          : textToSend || ragResult.promptBlock || displayUserText;

      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "tutor_chat",
          tutorMode,
          playerName: player,
          playerStageText: playerStage?.stageText || undefined,
          mode: effectiveMode,
          answerStyle: effectiveAnswerStyle,
          skipCache: answerStyleOverride === "expanded",
          quickAction: quickAction || "",
          message: effectiveMessage,
          browserContext: browserCtxToSend,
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
        citations: ragResult.citations.length > 0 ? ragResult.citations : undefined,
        browserSnapshotRef: snapshot,
      };
      const threadId = activeThreadId || `ai-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const titleHint = snapshot?.pageLabel ? `${snapshot.pageLabel} — ${displayUserText}`.slice(0, 56) : undefined;
      setMessages((prev) => {
        const next = [...prev, assistantMsg];
        void persistThread(threadId, next, tutorMode, { titleHint });
        return next;
      });
    } catch (err) {
      setErrorMsg(friendlyErrorHe(err, "לא הצלחנו לקבל תשובה כרגע. נסה שוב בעוד רגע."));
      setLastFailedSend({
        quickAction,
        text: textToSend,
        image: manualImg,
        browserSnapshot: snapshot,
        modeOverride: effectiveMode,
      });
    } finally {
      setSending(false);
    }
  };

  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  // Monitor online/offline transitions and auto-send queued offline AI questions!
  useEffect(() => {
    const onOffline = () => setIsOfflineNow(true);
    const onOnline = () => {
      setIsOfflineNow(false);
      let pending: QueuedOfflineAiQuestion[] = [];
      try {
        const raw = localStorage.getItem(offlineQueueKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) pending = parsed;
      } catch {
        pending = [];
      }
      if (pending.length > 0) {
        localStorage.removeItem(offlineQueueKey);
        setQueuedAiQuestions([]);
        const first = pending[0];
        toast(`החיבור חזר! שולח אוטומטית את השאלה השמורה ל-AI…`, "info");
        window.setTimeout(() => {
          void sendMessageRef.current(undefined, first.text, null, true);
        }, 500);
      }
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [offlineQueueKey, toast]);

  useEffect(() => {
    if (!incomingImage?.id || !incomingImage.dataUrl) return;
    if (lastIncomingIdRef.current === incomingImage.id) return;
    lastIncomingIdRef.current = incomingImage.id;
    const dataUrl = incomingImage.dataUrl;
    onConsumeIncomingImage?.();
    setPendingImage(dataUrl);
    void sendMessageRef.current(
      undefined,
      "נתח בבקשה את השאלה המופיעה בצילום המסך (כולל גרף או טבלה אם יש), הסבר את המנגנון הביולוגי לפי מחוון 043381 ותן תשובה ברורה.",
      dataUrl
    );
  }, [incomingImage?.id, incomingImage?.dataUrl, onConsumeIncomingImage]);

  useEffect(() => {
    if (!incomingPrompt?.id) return;
    if (lastIncomingPromptIdRef.current === incomingPrompt.id) return;
    lastIncomingPromptIdRef.current = incomingPrompt.id;
    const payload = incomingPrompt;
    onConsumeIncomingPrompt?.();
    setTutorMode("biology");
    if (payload.mode) setMode(payload.mode);
    void sendMessageRef.current(
      payload.quickAction,
      payload.text,
      payload.imageDataUrl ?? undefined,
      false,
      {
        browserContext: payload.browserContext,
        imageDataUrl: payload.imageDataUrl,
        pageLabel: payload.pageLabel,
      },
      payload.mode,
      payload.answerStyle
    );
  }, [incomingPrompt, onConsumeIncomingPrompt]);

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
    setActiveThreadPersisted(null);
    lastScreenshotSigRef.current = "";
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        text: compactBrowserMode
          ? isEn
            ? "New chat started! Ask anything about the open Campus IL page — AI reads it automatically 🟢"
            : "שיחה חדשה נפתחה! שאל כל שאלה על העמוד הפתוח בקמפוס IL — ה-AI קורא אוטומטית את התוכן והתמונה מהדפדפן 🟢"
          : isEn
            ? "New chat started! Pick a mode above and ask anything or paste a screenshot."
            : "שיחה חדשה נפתחה! בחר כובע למעלה (ביולוגיה / אסטרטגיה / עזרה טכנית) ושאל כל שאלה או הדבק צילום מסך.",
      },
    ]);
    setPendingImage(null);
    setErrorMsg("");
  };

  return (
    <div
      className={
        compactBrowserMode || slimPanel
          ? "flex h-full min-h-0 flex-col gap-2"
          : "flex flex-col gap-3 lg:flex-row"
      }
    >
      {sidebarOpen && !(compactBrowserMode || slimPanel) && (
        <TutorChatsSidebar
          threads={threads}
          activeThreadId={activeThreadId}
          loading={loadingThreads}
          isEn={isEn}
          onNewChat={handleResetChat}
          onSelectThread={handleSelectThread}
          onDeleteThread={(id) => void handleDeleteThread(id)}
        />
      )}
      <div
        className={`flex min-w-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-[#111c2e] ${
          compactBrowserMode ? "h-full min-h-0" : "h-[calc(100vh-8.5rem)] min-h-[580px]"
        }`}
      >
      {/* Compact Top Control Header (History ALWAYS accessible, including in AI Reader / slimPanel!) */}
      <div className={`space-y-1.5 border-b border-slate-200 dark:border-slate-800 ${slimPanel ? "px-3 py-2" : "px-4 py-2.5"}`}>
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <h1 className="truncate text-sm font-black text-slate-900 dark:text-white">
              {compactBrowserMode ? (
                <span>{slimPanel ? (isEn ? "AI • Concise" : "AI • קצר ולעניין") : isEn ? "Browser AI Reader" : "עוזר AI לדפדפן"}</span>
              ) : isEn ? (
                <>
                  Smart AI Tutor (<span dir="ltr" className="inline-block tabular-nums">043381</span>)
                </>
              ) : (
                <>
                  מורה AI חכם (<span dir="ltr" className="inline-block tabular-nums">043381</span>)
                </>
              )}
            </h1>
            {isOfflineNow && (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-amber-800 dark:text-amber-200">
                {isEn ? "Offline • RAG" : "אופליין • RAG"}
              </span>
            )}
            {queuedAiQuestions.length > 0 && (
              <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-black text-sky-800 dark:text-sky-200">
                {isEn ? `${queuedAiQuestions.length} queued` : `${queuedAiQuestions.length} ממתינות`}
              </span>
            )}
            {!slimPanel && activeModelLabel && (
              <span
                dir="ltr"
                className="inline-block rounded-md border border-teal-200 bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
                title={isEn ? "Active model" : "המודל הפעיל כרגע"}
              >
                {activeModelLabel}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              title={isEn ? "Saved conversations" : "שיחות שמורות"}
            >
              <History className="h-3.5 w-3.5" />
              <span>
                {sidebarOpen
                  ? isEn
                    ? "Hide"
                    : "הסתר"
                  : isEn
                    ? `History (${threads.length})`
                    : `היסטוריה (${threads.length})`}
              </span>
            </button>
            {!compactBrowserMode && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  { id: "biology" as const, label: isEn ? "🧬 Biology" : "🧬 ביולוגיה", activeCls: "btn-brand" },
                  { id: "strategy" as const, label: isEn ? "🎯 Strategy" : "🎯 אסטרטגיה", activeCls: "bg-indigo-600 text-white" },
                  { id: "tech" as const, label: isEn ? "🛠️ Tech" : "🛠️ טכני", activeCls: "bg-amber-600 text-white" },
                ]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTutorMode(t.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                    tutorMode === t.id ? t.activeCls : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {tutorMode === "biology" && (
              <div className="hidden rounded-xl border border-slate-200 bg-slate-100 p-0.5 sm:inline-flex dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setMode("full")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    mode === "full"
                      ? "bg-white text-teal-800 shadow-xs dark:bg-teal-700 dark:text-white"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Check className="h-3 w-3" />
                  <span>מלא</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("socratic")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    mode === "socratic"
                      ? "bg-white text-amber-800 shadow-xs dark:bg-amber-600 dark:text-white"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Lightbulb className="h-3 w-3" />
                  <span>רמז</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                toolsOpen
                  ? "border-brand bg-brand-soft text-brand"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <span>{toolsOpen ? "הסתר כלים" : "כלים והקשר"}</span>
            </button>

            <button
              type="button"
              onClick={handleResetChat}
              title="נקה שיחה"
              aria-label="נקה שיחה"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {toolsOpen && (
          <div className="space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            <PuterConnectBanner message="כדי לשאול את מורה ה-AI ולנתח תמונות בחינם, הפעל חיבור בקליק:" />

            {!aiConfigured && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                מנוע ה-AI זמין בחינם דרך הגדרות החיבור המהיר.
              </div>
            )}

            {tutorMode === "biology" && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900/60">
                <span className="font-bold text-slate-600 dark:text-slate-300">הקשר שאלון בגרות:</span>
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
              </div>
            )}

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
                    setToolsOpen(false);
                    void sendMessage(
                      undefined,
                      `אני נמצא כרגע בשלב ${playerStage.stageText}. תוכל לתת לי סיכום קצר ומדויק לבגרות של השלב הזה + שאלת תרגול אחת לבדוק שהבנתי?`
                    );
                  }}
                  className="btn-brand rounded-lg px-3 py-1 text-[11px] font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  הסבר ותרגל את שלב {playerStage.stageText}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Messages Stream */}
      {sidebarOpen && (compactBrowserMode || slimPanel) && (
        <div className="border-b border-slate-200 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-slate-900/60">
          <TutorChatsSidebar
            compact
            isEn={isEn}
            threads={threads}
            activeThreadId={activeThreadId}
            loading={loadingThreads}
            onClose={() => setSidebarOpen(false)}
            onNewChat={handleResetChat}
            onSelectThread={handleSelectThread}
            onDeleteThread={(id) => void handleDeleteThread(id)}
          />
        </div>
      )}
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
              {msg.role === "user" && msg.browserReadBadge && (
                <div className="mb-1.5 inline-flex max-w-full items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-100">
                  <Globe className="h-3 w-3 shrink-0" />
                  <span className="truncate">נקרא חי מהדפדפן: {msg.browserReadBadge}</span>
                </div>
              )}
              {msg.role === "user" && msg.imageDataUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={msg.imageDataUrl}
                  alt="צילום מסך שצורף"
                  className="mb-2.5 max-h-44 rounded-xl border border-white/20 object-contain"
                />
              )}
              {msg.role === "assistant" ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(msg.text).catch(() => undefined);
                      setCopiedMsgId(msg.id);
                      window.setTimeout(() => setCopiedMsgId((cur) => (cur === msg.id ? null : cur)), 1100);
                      try {
                        const k = "biohq_tutor_copies";
                        const next = Number(sessionStorage.getItem(k) || "0") + 1;
                        sessionStorage.setItem(k, String(next));
                        if (next % 5 === 0) {
                          toast("מועבר באוסמוזה ישירה אל המחברת 📋", "info");
                        }
                      } catch {
                        // ignore
                      }
                    }}
                    title="העתק תשובה"
                    aria-label="העתק תשובה"
                    className="float-left mr-2 mb-1 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-600 transition hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                  >
                    {copiedMsgId === msg.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span className="text-emerald-700 dark:text-emerald-300">הועתק</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>העתק</span>
                      </>
                    )}
                  </button>
                  <MiniMarkdown text={msg.text} />
                </div>
              ) : (
                <div className="whitespace-pre-wrap">{msg.text}</div>
              )}

              {msg.role === "assistant" && msg.citations && msg.citations.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-700/70">
                  <div className="text-[10px] font-black text-slate-500 dark:text-slate-400">
                    📚 מקורות מצוטטים מהמפקדה (קפיצה ישירה):
                  </div>
                  <div className="grid gap-1.5 sm:grid-cols-3">
                    {msg.citations.map((cit) => {
                      const targetTab: NavTab = cit.kind === "summary" ? "summaries" : "practice";
                      const badgeCls =
                        cit.kind === "trap"
                          ? "border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
                          : cit.kind === "exam"
                            ? "border-indigo-200 bg-indigo-50/70 text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200"
                            : "border-teal-200 bg-teal-50/70 text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-200";
                      const kindLabel =
                        cit.kind === "trap" ? "⚠️ מוקש בגרות" : cit.kind === "exam" ? "🎓 בגרות 043381" : "📖 סיכום קמפוס IL";
                      return (
                        <button
                          key={cit.id}
                          type="button"
                          onClick={() => onJumpToContent?.(targetTab, cit.unitId, cit.subchapterId)}
                          className={`rounded-xl border px-2.5 py-2 text-right text-[11px] transition hover:opacity-85 cursor-pointer ${badgeCls}`}
                        >
                          <div className="font-black">{kindLabel}</div>
                          <div className="mt-0.5 truncate font-bold">{cit.title}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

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
                  ) : msg.isOfflineRag && msg.offlineQuestionToQueue ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => saveQueuedOfflineQuestion(msg.offlineQuestionToQueue || "")}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
                      >
                        <span>💾 שמור שאלה ל-AI כשיחזור אינטרנט</span>
                      </button>
                      {msg.modelUsed && (
                        <span className="text-[10px] text-slate-400">{msg.modelUsed}</span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() =>
                            void sendMessage(
                              undefined,
                              `הרחב בבקשה בצורה מלאה לבגרות 043381 על: ${msg.userPromptContext || "השאלה הקודמת"}`,
                              msg.imageDataUrl ?? null,
                              false,
                              msg.browserSnapshotRef ?? undefined,
                              "full",
                              "expanded"
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[10.5px] font-bold text-indigo-800 transition hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
                        >
                          <span>הרחב</span>
                        </button>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() =>
                            void sendMessage(
                              undefined,
                              `תן רמז קצר ומכוון בלי לגלות את התשובה עבור: ${msg.userPromptContext || "השאלה הקודמת"}`,
                              msg.imageDataUrl ?? null,
                              false,
                              msg.browserSnapshotRef ?? undefined,
                              "socratic",
                              "hint"
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50/70 px-2 py-0.5 text-[10.5px] font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
                        >
                          <span>רמז</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const key = `biohq_ai_fsrs_cards_${player}`;
                              const existing = JSON.parse(localStorage.getItem(key) || "[]");
                              const list = Array.isArray(existing) ? existing : [];
                              const firstLine = msg.text.replace(/[#*`]/g, "").split("\n").find((l) => l.trim().length > 4) || "מושג ממורה AI";
                              list.unshift({
                                id: `ai-fc-${Date.now()}`,
                                unitId: playerStage?.unitId || 5,
                                term: firstLine.trim().slice(0, 80),
                                definition: msg.text.replace(/[#*`]/g, "").trim().slice(0, 320),
                                createdAt: new Date().toISOString(),
                              });
                              localStorage.setItem(key, JSON.stringify(list.slice(0, 50)));
                              toast("נשמר ככרטיסיית FSRS אישית!", "success");
                            } catch {
                              toast("לא ניתן לשמור כרגע בדפדפן", "error");
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50/70 px-2 py-0.5 text-[10.5px] font-bold text-sky-800 transition hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
                        >
                          <span>+ כרטיסיית FSRS</span>
                        </button>
                        {!compactBrowserMode && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveSavePicker(msg.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-teal-800 transition hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300 cursor-pointer"
                            >
                              <Database className="h-3 w-3" />
                              <span>למאגר שאלות</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  const key = `biohq_personal_traps_${player}`;
                                  const existing = JSON.parse(localStorage.getItem(key) || "[]");
                                  const list = Array.isArray(existing) ? existing : [];
                                  const snippet = msg.text.replace(/[#*`]/g, "").trim().slice(0, 220);
                                  list.unshift(snippet);
                                  localStorage.setItem(key, JSON.stringify(list.slice(0, 40)));
                                  toast("נשמר למוקשים שלי (מופיע גם במצב 24 שע׳ לפני בגרות)!", "success");
                                } catch {
                                  toast("לא ניתן לשמור מוקש כרגע", "error");
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/60 px-2 py-0.5 text-[10.5px] font-bold text-rose-800 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 cursor-pointer"
                            >
                              <span>שמור למוקשים</span>
                            </button>
                            {onJumpToContent && (
                              <button
                                type="button"
                                onClick={() => onJumpToContent("practice", playerStage?.unitId || 5, playerStage?.subchapterId)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-indigo-800 transition hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-800 dark:text-indigo-200 cursor-pointer"
                              >
                                <span>בחן אותי</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      {msg.modelUsed && (
                        <span className="truncate text-[10px] text-slate-400">{msg.modelUsed}</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {(sending || readingBrowser) && (
          <div className="flex justify-end">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              <span>
                {readingBrowser
                  ? "קורא את העמוד הפתוח בדפדפן קמפוס IL..."
                  : "מעבד את השאלה מהעמוד ומנסח תשובה מדויקת..."}
              </span>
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
                void sendMessage(
                  lastFailedSend.quickAction,
                  lastFailedSend.text,
                  lastFailedSend.image,
                  true,
                  lastFailedSend.browserSnapshot,
                  lastFailedSend.modeOverride
                );
              }
            }}
          />
        </div>
      )}

      {/* Contextual Quick Action Chips + Input Composer */}
      <div className={`border-t border-slate-200 dark:border-slate-800 ${slimPanel ? "p-2.5" : "p-3.5"}`}>
        {!compactBrowserMode && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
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
                onClick={() => {
                  const lastUser = [...messages].reverse().find((m) => m.role === "user" && m.text.trim())?.text;
                  const topic = lastUser
                    ? lastUser.slice(0, 120)
                    : playerStage?.stageText
                      ? `שלב ${playerStage.stageText}`
                      : "";
                  void sendMessage(
                    "compare",
                    topic
                      ? `צור טבלת השוואה מסודרת לבגרות בפורמט Markdown (ללא LaTeX) בהקשר לנושא: ${topic}`
                      : "צור טבלת השוואה מסודרת לבגרות בפורמט Markdown (ללא LaTeX) עבור המושגים המרכזיים בפרק הנוכחי."
                  );
                }}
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
        )}

        {/* Pending Pasted Image Preview */}
        {pendingImage && (
          <div className="mb-2.5 inline-flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/50 p-1.5 dark:border-teal-900 dark:bg-teal-950/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pendingImage} alt="תצוגה מקדימה" className="h-12 w-12 rounded-lg object-cover" />
            <div className="text-[11px]">
              <p className="font-semibold text-teal-900 dark:text-teal-200">תמונה מצורפת</p>
              <p className="text-slate-500 dark:text-slate-400">לחץ שלח</p>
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
          className={compactBrowserMode ? "space-y-1.5" : "flex items-end gap-2"}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFilePick}
            className="hidden"
          />

          {!compactBrowserMode && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="העלה תמונה / צילום מסך"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
              >
                <ImagePlus className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={capturingScreen || sending}
                onClick={() => void handleCaptureScreen()}
                title="צלם מסך / בחר חלון (קמפוס IL) ושלח ל-AI"
                aria-label="צלם מסך"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 transition hover:border-indigo-400 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300 cursor-pointer"
              >
                {capturingScreen ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
              </button>
            </>
          )}

          <textarea
            ref={textareaRef}
            rows={compactBrowserMode ? 2 : 1}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              const el = e.currentTarget;
              el.style.height = "auto";
              el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
                if (textareaRef.current) textareaRef.current.style.height = compactBrowserMode ? "56px" : "44px";
              }
            }}
            placeholder={
              isEn
                ? tutorMode === "biology"
                  ? compactBrowserMode
                    ? "Ask anything about this page..."
                    : "Ask a biology question or paste a screenshot with Ctrl+V..."
                  : tutorMode === "strategy"
                    ? "Ask about study schedule, deepening track, or Bagrut strategy..."
                    : "Ask any simple tech question (install, backup, errors, app)..."
                : tutorMode === "biology"
                  ? compactBrowserMode
                    ? "שאל כל דבר על העמוד..."
                    : "שאל שאלה בביולוגיה או הדבק צילום מסך עם Ctrl+V..."
                  : tutorMode === "strategy"
                    ? "שאל על חלוקת זמן, בחירת נושא העמקה או אסטרטגיית בגרות..."
                    : "שאל כל שאלה טכנית פשוטה (התקנה, גיבוי, שגיאות, אפליקציה)..."
            }
            className={`max-h-36 w-full resize-none overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
              compactBrowserMode ? "min-h-[56px]" : "min-h-[44px] flex-1"
            }`}
          />

          {compactBrowserMode ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="העלה תמונה"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={capturingScreen || sending}
                  onClick={() => void handleCaptureScreen()}
                  title="צלם מסך"
                  aria-label="צלם מסך"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:border-indigo-400 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300 cursor-pointer"
                >
                  {capturingScreen ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                </button>
                <VoiceDictationButton
                  className="h-9 w-9 shrink-0"
                  onTranscript={(txt) =>
                    setInputText((prev) => (prev.trim() ? `${prev.trim()} ${txt}` : txt))
                  }
                />
              </div>
              <button
                type="submit"
                disabled={sending || readingBrowser || (!inputText.trim() && !pendingImage)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-teal-700 px-4 text-xs font-extrabold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
              >
                {sending || readingBrowser ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                <span>שלח</span>
              </button>
            </div>
          ) : (
            <>
              <VoiceDictationButton
                className="h-11 w-11 shrink-0"
                onTranscript={(txt) =>
                  setInputText((prev) => (prev.trim() ? `${prev.trim()} ${txt}` : txt))
                }
              />
              <button
                type="submit"
                disabled={sending || readingBrowser || (!inputText.trim() && !pendingImage)}
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500 cursor-pointer"
              >
                {sending || readingBrowser ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">שלח</span>
              </button>
            </>
          )}
        </form>
      </div>
      </div>

      <PuterExplanationModal
        open={puterPrompt.open}
        connecting={puterPrompt.connecting}
        errorMsg={puterPrompt.error}
        onCancel={() => {
          setSending(false);
          setPuterPrompt({ open: false, connecting: false, error: "" });
        }}
        onConfirm={() => {
          const pending = puterPrompt.pending;
          setPuterPrompt((prev) => ({ ...prev, connecting: true, error: "" }));
          void (async () => {
            try {
              const ok = await puterSignIn();
              if (!ok) {
                setSending(false);
                setPuterPrompt((prev) => ({
                  ...prev,
                  connecting: false,
                  error: "חלון ההתחברות נסגר לפני האישור — אפשר לנסות שוב או לבטל.",
                }));
                return;
              }
              if (typeof window !== "undefined") {
                window.dispatchEvent(new Event("biohq-ai-updated"));
              }
              setPuterPrompt({ open: false, connecting: false, error: "" });
              if (pending) {
                await sendMessage(
                  pending.quickAction,
                  pending.customText,
                  pending.overrideImage,
                  true,
                  pending.explicitSnapshot,
                  pending.modeOverride
                );
              }
            } catch (err) {
              setSending(false);
              setPuterPrompt((prev) => ({
                ...prev,
                connecting: false,
                error: err instanceof Error ? err.message : "ההתחברות בוטלה — אפשר לנסות שוב.",
              }));
            }
          })();
        }}
      />
    </div>
  );
}
