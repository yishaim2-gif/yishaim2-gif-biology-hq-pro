"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Send,
  Reply,
  Pin,
  Trash2,
  Users,
  Trophy,
  Flame,
  Paperclip,
  X,
  Play,
  MessageSquare,
  Timer,
  ArrowDown,
  BarChart2,
  Loader2,
  LogOut,
} from "lucide-react";
import { BootstrapData, ChatMessage, LiveRoom, QuizQuestion, StudySessionState } from "@/types/app";
import { getSupabaseBrowser } from "@/lib/supabase";
import { compressImageFile } from "@/lib/image-compress";
import TrapText from "./TrapText";
import LeaderboardModule from "./LeaderboardModule";
import LiveChavrutaCard from "./LiveChavrutaCard";
import { useUiFeedback } from "./UiFeedback";

interface GroupChatTabProps {
  data: BootstrapData;
  player: string;
  onJoinLiveRoom: (room: LiveRoom) => void;
}

const QUICK_REACTIONS = ["👍", "🔥", "💡", "✅"] as const;

function dayKey(iso: string): string {
  return new Date(iso).toLocaleDateString("he-IL");
}

function formatDayDivider(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "היום";
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (d.toDateString() === yesterday.toDateString()) return "אתמול";
  try {
    return new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { day: "numeric", month: "long" }).format(d);
  } catch {
    return d.toLocaleDateString("he-IL");
  }
}

export default function GroupChatTab({ data, player, onJoinLiveRoom }: GroupChatTabProps) {
  const { toast } = useUiFeedback();
  const [subTab, setSubTab] = useState<"chat" | "rooms" | "leaderboard">("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(true);
  const [dailyTrap, setDailyTrap] = useState<{
    dateKey: string;
    question: QuizQuestion;
    votes: Record<string, number>;
  } | null>(null);
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [studySession, setStudySession] = useState<StudySessionState | null>(data.studySession || null);
  const [sessionRemainingSec, setSessionRemainingSec] = useState(0);

  // Composer state
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [attachment, setAttachment] = useState<{ url: string; name: string } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [sending, setSending] = useState(false);
  const [postingDigest, setPostingDigest] = useState(false);

  // Smart scroll guard & lightbox
  const [showNewMsgPill, setShowNewMsgPill] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  // Live room creator (defaults to student's saved stage unit)
  const [roomUnit, setRoomUnit] = useState<number>(data.playerStage?.unitId || 4);
  const [roomCount, setRoomCount] = useState<5 | 10>(5);
  const [creatingRoom, setCreatingRoom] = useState(false);

  useEffect(() => {
    if (data.playerStage?.unitId) setRoomUnit(data.playerStage.unitId);
  }, [data.playerStage?.unitId]);

  // Interactive shared-question answers inside chat
  const [sharedChoice, setSharedChoice] = useState<Record<string, number>>({});

  const isNearBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }, []);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    setShowNewMsgPill(false);
  }, []);

  const loadChat = useCallback(async () => {
    try {
      const [cRes, rRes] = await Promise.all([
        fetch("/api/chat", { cache: "no-store" }),
        fetch("/api/live-rooms", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cj = await cRes.json();
        const nextMsgs: ChatMessage[] = cj.messages || [];
        const wasNear = isNearBottom();
        setMessages(nextMsgs);
        if (nextMsgs.length > prevCountRef.current && prevCountRef.current > 0) {
          if (wasNear) {
            setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 40);
          } else {
            setShowNewMsgPill(true);
          }
        }
        prevCountRef.current = nextMsgs.length;
        if (nextMsgs.length > 0) {
          try {
            localStorage.setItem("biohq_last_chat_id", nextMsgs[nextMsgs.length - 1].id);
          } catch {}
        }
        setDailyTrap(cj.dailyTrap || null);
        setStudySession(cj.studySession || null);
      }
      if (rRes.ok) {
        const rj = await rRes.json();
        setRooms(rj.rooms || []);
      }
    } catch {
      // ignore polling hiccup
    } finally {
      setLoadingChat(false);
    }
  }, [isNearBottom]);

  useEffect(() => {
    void loadChat();
    const timer = window.setInterval(() => void loadChat(), 5000);

    const sb = getSupabaseBrowser();
    let channel: ReturnType<NonNullable<typeof sb>["channel"]> | null = null;
    if (sb) {
      channel = sb
        .channel("biohq-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => void loadChat())
        .on("postgres_changes", { event: "*", schema: "public", table: "live_rooms" }, () => void loadChat())
        .subscribe();
    }

    return () => {
      window.clearInterval(timer);
      if (sb && channel) void sb.removeChannel(channel);
    };
  }, [loadChat]);

  // Study Session Pomodoro live countdown ticker
  useEffect(() => {
    if (!studySession || !studySession.active) {
      setSessionRemainingSec(0);
      return;
    }
    const tick = () => {
      const endMs = new Date(studySession.startedAt).getTime() + (studySession.durationMinutes || 20) * 60_000;
      const left = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
      setSessionRemainingSec(left);
      if (left === 0) setStudySession(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [studySession]);

  // Esc closes fullscreen lightbox
  useEffect(() => {
    if (!lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxUrl]);

  const uploadAndAttachBlob = async (rawBlob: Blob, rawName: string) => {
    setUploadingMedia(true);
    try {
      const { blob, filename } = rawBlob.type.startsWith("image/")
        ? await compressImageFile(rawBlob)
        : { blob: rawBlob, filename: rawName };
      const fd = new FormData();
      fd.append("file", new File([blob], rawName || filename, { type: blob.type || rawBlob.type }));
      const res = await fetch("/api/chat/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בהעלאת הקובץ.");
      setAttachment({ url: json.attachmentUrl, name: json.attachmentName || rawName });
      toast("התמונה/קובץ מוכן לשליחה!", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "שגיאה בהעלאת הקובץ.", "error");
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    void uploadAndAttachBlob(f, f.name);
    e.target.value = "";
  };

  const handlePasteInChat = (e: React.ClipboardEvent) => {
    const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"));
    const f = item?.getAsFile();
    if (f) {
      e.preventDefault();
      void uploadAndAttachBlob(f, `screenshot-${Date.now()}.jpg`);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !attachment) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: player,
          text: text.trim(),
          replyToId: replyTo?.id,
          replyPreview: replyTo ? `${replyTo.playerName}: ${replyTo.text.slice(0, 70)}` : undefined,
          attachmentUrl: attachment?.url,
          attachmentName: attachment?.name,
        }),
      });
      if (res.ok) {
        setText("");
        setReplyTo(null);
        setAttachment(null);
        await loadChat();
        setTimeout(() => scrollToBottom(), 50);
      } else {
        const j = await res.json().catch(() => null);
        toast(j?.error || "שליחת ההודעה נכשלה", "error");
      }
    } finally {
      setSending(false);
    }
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "react", messageId, emoji, playerName: player }),
    });
    await loadChat();
  };

  const handleStudySessionOp = async (op: "start" | "join" | "leave" | "stop") => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "study_session", op, playerName: player, durationMinutes: 20 }),
    });
    if (res.ok) {
      const j = await res.json();
      setStudySession(j.studySession || null);
      if (op === "start") toast("הופעל סשן למידה משותף (20 דק׳)! ⏱️", "success");
    }
  };

  const handlePostDigest = async () => {
    setPostingDigest(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "post_digest", playerName: player }),
      });
      if (res.ok) {
        await loadChat();
        scrollToBottom();
        toast("פורסם סיכום שבועי בצ׳אט המגמה!", "success");
      }
    } finally {
      setPostingDigest(false);
    }
  };

  const handleVoteDailyTrap = async (optionIndex: number) => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "vote_daily_trap", playerName: player, optionIndex }),
    });
    if (res.ok) await loadChat();
  };

  const handleDeleteMsg = async (id: string) => {
    const res = await fetch(`/api/chat?id=${encodeURIComponent(id)}&player=${encodeURIComponent(player)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadChat();
      toast("ההודעה נמחקה", "info");
    }
  };

  const handleCreateRoom = async () => {
    setCreatingRoom(true);
    try {
      const res = await fetch("/api/live-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostName: player, unitId: roomUnit, count: roomCount }),
      });
      const json = await res.json();
      if (res.ok && json.room) {
        await loadChat();
        onJoinLiveRoom(json.room);
      }
    } finally {
      setCreatingRoom(false);
    }
  };

  const myDailyVote = dailyTrap?.votes?.[player];
  const sessionMM = String(Math.floor(sessionRemainingSec / 60)).padStart(2, "0");
  const sessionSS = String(sessionRemainingSec % 60).padStart(2, "0");
  const inStudySession = Boolean(studySession?.participants?.includes(player));

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab("chat")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
              subTab === "chat"
                ? "btn-brand"
                : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#111b2e]"
            }`}
          >
            <MessageSquare className="h-4 w-4" /> צ׳אט המגמה החי
          </button>

          {data.siteConfig.featureFlags.liveRooms && (
            <button
              type="button"
              onClick={() => setSubTab("rooms")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                subTab === "rooms"
                  ? "btn-brand"
                  : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#111b2e]"
              }`}
            >
              <Users className="h-4 w-4" /> תרגול חי ביחד ({rooms.filter((r) => r.status === "open").length})
            </button>
          )}

          {data.siteConfig.featureFlags.leaderboard && (
            <button
              type="button"
              onClick={() => setSubTab("leaderboard")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                subTab === "leaderboard"
                  ? "btn-brand"
                  : "border border-slate-200 bg-white dark:border-slate-700 dark:bg-[#111b2e]"
              }`}
            >
              <Trophy className="h-4 w-4" /> מובילים ורצפים
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={postingDigest}
            onClick={() => void handlePostDigest()}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-200 cursor-pointer"
          >
            <BarChart2 className="h-3.5 w-3.5 text-brand" />
            <span>{postingDigest ? "מחשב..." : "פרסם סיכום שבועי"}</span>
          </button>

          <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            {data.storageMode === "supabase" ? "☁️ מסונכרן בזמן אמת" : "💻 מצב מקומי"}
          </span>
        </div>
      </div>

      {/* VIEW 1: GROUP CHAT + SILENT POMODORO + DAILY TRAP */}
      {subTab === "chat" && (
        <>
        <LiveChavrutaCard player={player} onInviteSent={() => void loadChat()} />
        <div className="space-y-4">
          {/* Upgrade 7: Group Silent Study Session (Pomodoro 20m) Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            {studySession && studySession.active ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Timer className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-brand">
                      ⏱️ לומדים יחד בשקט — נותרו{" "}
                      <span className="font-mono text-sm tabular-nums" dir="ltr">
                        {sessionMM}:{sessionSS}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      משתתפים עכשיו: {studySession.participants.join(", ")}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!inStudySession ? (
                    <button
                      type="button"
                      onClick={() => void handleStudySessionOp("join")}
                      className="btn-brand rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      הצטרף ללמידה
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleStudySessionOp("leave")}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> יציאה
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Timer className="h-4 w-4 text-brand" />
                  <span>רוצים לשבת 20 דקות ברצף בלי הסחות דעת? הפעילו סשן למידה משותף!</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleStudySessionOp("start")}
                  className="btn-brand rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                >
                  ⏱️ התחל סשן למידה שקט (20 דק׳)
                </button>
              </>
            )}
          </div>

          {/* Pinned Daily Trap Question */}
          {data.siteConfig.featureFlags.dailyTrap && dailyTrap && (
            <div className="rounded-3xl border border-amber-300/60 bg-amber-500/10 p-4 shadow-xs dark:border-amber-800/60">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-900 dark:text-amber-200">
                  <Flame className="h-4 w-4 text-amber-600" />
                  <span>שאלת המוקש היומית (נעוצה) • יחידה {dailyTrap.question.unitId}</span>
                </span>
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                  {Object.keys(dailyTrap.votes).length} ענו היום
                </span>
              </div>
              <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                <TrapText text={dailyTrap.question.question} />
              </p>
              <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                {dailyTrap.question.options.map((opt, idx) => {
                  const voters = Object.entries(dailyTrap.votes)
                    .filter(([, v]) => v === idx)
                    .map(([name]) => name.split(" ")[0]);
                  const revealed = myDailyVote !== undefined;
                  const isRight = idx === dailyTrap.question.correctIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void handleVoteDailyTrap(idx)}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right text-xs font-semibold transition cursor-pointer ${
                        revealed && isRight
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
                          : myDailyVote === idx
                            ? "border-rose-400 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                            : "border-amber-200/80 bg-white hover:border-brand dark:border-slate-700 dark:bg-[#111b2e]"
                      }`}
                    >
                      <span>{opt}</span>
                      {voters.length > 0 && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {voters.join(", ")}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {myDailyVote !== undefined && (
                <p className="mt-2 rounded-xl bg-white/90 p-2.5 text-xs leading-relaxed text-slate-700 dark:bg-[#111b2e] dark:text-slate-300">
                  <strong>הסבר:</strong> {dailyTrap.question.explanation}
                </p>
              )}
            </div>
          )}

          {/* Active Live Room Quick Banner */}
          {data.siteConfig.featureFlags.liveRooms && rooms[0]?.status === "open" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-300/60 bg-indigo-500/10 px-4 py-3">
              <div className="text-xs">
                <span className="font-extrabold text-indigo-900 dark:text-indigo-200">
                  🚀 חדר תרגול חי פתוח: {rooms[0].title}
                </span>
                <span className="mr-2 text-indigo-700 dark:text-indigo-300 tabular-nums">
                  ({rooms[0].participants.length} משתתפים)
                </span>
              </div>
              <button
                type="button"
                onClick={() => onJoinLiveRoom(rooms[0])}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" /> הצטרף לחדר
              </button>
            </div>
          )}

          {/* WhatsApp-Grade Chat Window */}
          <div className="relative flex h-[56vh] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <div
              ref={scrollContainerRef}
              onScroll={() => {
                if (isNearBottom()) setShowNewMsgPill(false);
              }}
              className="flex-1 overflow-y-auto bg-slate-50/70 p-4 dark:bg-[#090f1a]/60"
            >
              {loadingChat && messages.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className={`flex ${i % 2 === 0 ? "justify-end" : "justify-start"}`}>
                      <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
                    </div>
                  ))}
                </div>
              ) : (
                messages.map((m, idx) => {
                  const prev = idx > 0 ? messages[idx - 1] : null;
                  const showDayDivider = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
                  const groupedWithPrev =
                    Boolean(prev) &&
                    !showDayDivider &&
                    prev!.playerName === m.playerName &&
                    Math.abs(new Date(m.createdAt).getTime() - new Date(prev!.createdAt).getTime()) < 3 * 60_000;

                  const mine = m.playerName === player;
                  const picked = sharedChoice[m.id];

                  return (
                    <React.Fragment key={m.id}>
                      {showDayDivider && (
                        <div className="my-3 flex justify-center">
                          <span className="rounded-full border border-slate-200 bg-white px-3 py-0.5 text-[11px] font-bold text-slate-500 shadow-2xs dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-400">
                            {formatDayDivider(m.createdAt)}
                          </span>
                        </div>
                      )}

                      <div className={`flex flex-col ${mine ? "items-start" : "items-end"} ${groupedWithPrev ? "mt-1" : "mt-3"}`}>
                        <div
                          className={`group max-w-[85%] rounded-2xl px-4 py-2.5 shadow-2xs ${
                            mine
                              ? "btn-brand"
                              : "border border-slate-200 bg-white text-slate-900 dark:border-white/10 dark:bg-[#172338] dark:text-slate-100"
                          }`}
                        >
                          {!groupedWithPrev && (
                            <div className="mb-0.5 flex items-center justify-between gap-3 text-[11px] font-bold opacity-85">
                              <span className="flex flex-wrap items-center gap-1.5">
                                {m.pinned && <Pin className="h-3 w-3" />}
                                <span>{m.playerName}</span>
                                {data.playerStages?.[m.playerName]?.stageText && (
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${
                                      mine ? "bg-white/20 text-white" : "bg-brand-soft text-brand"
                                    }`}
                                  >
                                    שלב {data.playerStages[m.playerName].stageText}
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="tabular-nums">
                                  {new Date(m.createdAt).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
                                </span>
                                <button type="button" onClick={() => setReplyTo(m)} title="השב" className="opacity-70 hover:opacity-100 cursor-pointer">
                                  <Reply className="h-3.5 w-3.5" />
                                </button>
                                {mine && (
                                  <button type="button" onClick={() => void handleDeleteMsg(m.id)} title="מחק" className="opacity-70 hover:opacity-100 cursor-pointer">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {m.replyPreview && (
                            <div className="mt-1 rounded-lg bg-black/10 px-2.5 py-1 text-[11px] opacity-90">
                              ↩ {m.replyPreview}
                            </div>
                          )}

                          {m.text && <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.text}</p>}

                          {m.attachmentUrl && (
                            <div className="mt-2">
                              {/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(m.attachmentUrl) || m.attachmentUrl.startsWith("data:image/") ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={m.attachmentUrl}
                                  alt={m.attachmentName || "תמונה"}
                                  onClick={() => setLightboxUrl(m.attachmentUrl!)}
                                  className="max-h-60 cursor-zoom-in rounded-xl border border-black/10 object-cover transition hover:opacity-95"
                                />
                              ) : (
                                <a href={m.attachmentUrl} target="_blank" rel="noreferrer" className="underline text-xs">
                                  📎 {m.attachmentName || "קובץ מצורף"}
                                </a>
                              )}
                            </div>
                          )}

                          {/* Inline Shared Quiz Question Card */}
                          {m.sharedQuestion && (
                            <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-slate-900 dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-100">
                              <div className="text-[11px] font-extrabold text-brand">
                                שאלה משותפת • יחידה {m.sharedQuestion.unitId}
                              </div>
                              <p className="mt-1 text-xs font-bold">{m.sharedQuestion.question}</p>
                              <div className="mt-2 space-y-1">
                                {m.sharedQuestion.options.map((opt, i) => {
                                  const answered = picked !== undefined;
                                  const right = i === m.sharedQuestion!.correctIndex;
                                  return (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => setSharedChoice((p) => ({ ...p, [m.id]: i }))}
                                      className={`block w-full rounded-lg border px-2.5 py-1.5 text-right text-xs cursor-pointer ${
                                        answered && right
                                          ? "border-emerald-500 bg-emerald-500/15 font-bold text-emerald-900 dark:text-emerald-200"
                                          : picked === i
                                            ? "border-rose-400 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                                            : "border-slate-200 hover:border-brand dark:border-slate-700"
                                      }`}
                                    >
                                      {i + 1}. {opt}
                                    </button>
                                  );
                                })}
                              </div>
                              {picked !== undefined && (
                                <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                                  <strong>הסבר:</strong> {m.sharedQuestion.explanation}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Quick Emoji Reaction Bar */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {Object.entries(m.reactions || {}).map(([emoji, who]) =>
                              who.length > 0 ? (
                                <button
                                  key={emoji}
                                  type="button"
                                  title={who.join(", ")}
                                  onClick={() => void handleReaction(m.id, emoji)}
                                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                                    mine ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  <span className="tabular-nums">{who.length}</span>
                                </button>
                              ) : null
                            )}
                            <span className="flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                              {QUICK_REACTIONS.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => void handleReaction(m.id, em)}
                                  className="rounded-full px-1 text-xs hover:scale-125 transition cursor-pointer"
                                  title={`הגב ${em}`}
                                >
                                  {em}
                                </button>
                              ))}
                            </span>
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Smart Scroll Floating Pill */}
            {showNewMsgPill && (
              <button
                type="button"
                onClick={scrollToBottom}
                className="btn-brand absolute bottom-20 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-lg cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
                <span>הודעות חדשות</span>
              </button>
            )}

            {/* Composer with compressed image upload + Ctrl+V paste */}
            <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#111b2e]">
              {replyTo && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-slate-100 px-3 py-1 text-xs dark:bg-slate-800">
                  <span className="truncate">משיב ל-{replyTo.playerName}: {replyTo.text.slice(0, 60)}</span>
                  <button type="button" onClick={() => setReplyTo(null)} className="cursor-pointer">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {attachment && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-brand-soft px-3 py-1 text-xs text-brand">
                  <span>📎 {attachment.name}</span>
                  <button type="button" onClick={() => setAttachment(null)} className="cursor-pointer">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label
                  title="צרף צילום מסך (נדחס אוטומטית) או PDF"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300 cursor-pointer"
                >
                  {uploadingMedia ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleAttachFile} />
                </label>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onPaste={handlePasteInChat}
                  placeholder="כתוב הודעה (או הדבק צילום מסך עם Ctrl+V)..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#172338]"
                />
                <button
                  type="submit"
                  disabled={sending || uploadingMedia || (!text.trim() && !attachment)}
                  className="btn-brand inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" /> שלח
                </button>
              </div>
            </form>
          </div>
        </div>
        </>
      )}

      {/* VIEW 2: LIVE GROUP PRACTICE ROOMS */}

      {subTab === "rooms" && (
        <div className="space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <h2 className="text-base font-extrabold">פתח חדר תרגול משותף (תרגול חי ביחד)</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              בחר יחידה ומספר שאלות — ייפתח חדר עם קישור בצ׳אט כדי שכולם יפתרו את אותן השאלות וישוו תוצאות.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                value={roomUnit}
                onChange={(e) => setRoomUnit(Number(e.target.value))}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#172338]"
              >
                <option value={0}>כל היחידות (מעורב)</option>
                {data.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    יחידה {u.id}: {u.shortTitle}
                  </option>
                ))}
              </select>
              <select
                value={roomCount}
                onChange={(e) => setRoomCount(Number(e.target.value) === 10 ? 10 : 5)}
                className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-[#172338]"
              >
                <option value={5}>5 שאלות (ספרינט)</option>
                <option value={10}>10 שאלות (מלא)</option>
              </select>
              <button
                type="button"
                disabled={creatingRoom}
                onClick={handleCreateRoom}
                className="btn-brand rounded-xl px-5 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {creatingRoom ? "פותח חדר..." : "🚀 פתח חדר ושתף בצ׳אט"}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {rooms.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                עדיין אין חדרי תרגול פתוחים. פתח חדר ראשון למעלה!
              </p>
            ) : (
              rooms.map((room) => (
                <div
                  key={room.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold">{room.title}</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        נפתח ע״י {room.hostName} •{" "}
                        {new Date(room.createdAt).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJoinLiveRoom(room)}
                      className="btn-brand rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      התחל פתרון בחדר
                    </button>
                  </div>
                  {room.participants.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {room.participants.map((pt) => (
                        <div
                          key={pt.playerName}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-[#172338]"
                        >
                          <span className="font-bold">👤 {pt.playerName}</span>
                          <span className="font-extrabold text-brand tabular-nums">
                            {pt.finished ? `${pt.score}% (${pt.answered} שאלות)` : "פותר עכשיו..."}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: LEADERBOARD */}
      {subTab === "leaderboard" && data.siteConfig.featureFlags.leaderboard && (
        <LeaderboardModule
          currentPlayer={player}
          playerStages={data.playerStages || {}}
          totalUnits={data.units.length}
        />
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 left-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
            aria-label="סגור תמונה"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightboxUrl} alt="תצוגה מוגדלת" className="max-h-[90vh] max-w-[92vw] rounded-2xl object-contain" />
        </div>
      )}
    </div>
  );
}
