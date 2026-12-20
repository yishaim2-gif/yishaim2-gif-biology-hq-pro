"use client";

import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Clock, LogOut, Megaphone, Play, RotateCcw, Timer, Users, X } from "lucide-react";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import type { ChavrutaStatus, LiveRoom, StudySessionState } from "@/types/app";
import MiniGuideBanner from "./MiniGuideBanner";

interface LiveChavrutaCardProps {
  player: string;
  onInviteSent?: () => void;
  studySession?: StudySessionState | null;
  sessionRemainingSec?: number;
  onStudySessionOp?: (op: "start" | "join" | "leave") => void;
}

const STATUS_META: Record<ChavrutaStatus, { label: string; cls: string }> = {
  mastering: { label: "שולט בחומר", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-700/60" },
  reviewing: { label: "חוזר על החומר", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-300/60 dark:border-sky-700/60" },
  needs_help: { label: "צריך עזרה", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300/60 dark:border-amber-700/60" },
};

function computePomodoro(startedAtIso?: string, mode: "25-5" | "45-10" = "25-5", nowMs = Date.now()) {
  const workMin = mode === "45-10" ? 45 : 25;
  const breakMin = mode === "45-10" ? 10 : 5;
  const cycleSec = (workMin + breakMin) * 60;
  const startMs = startedAtIso ? new Date(startedAtIso).getTime() : nowMs;
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000)) % cycleSec;
  const isBreak = elapsedSec >= workMin * 60;
  const remainingSec = isBreak ? cycleSec - elapsedSec : workMin * 60 - elapsedSec;
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");
  return { isBreak, display: `${mm}:${ss}`, workMin, breakMin };
}

export default function LiveChavrutaCard({
  player,
  onInviteSent,
  studySession = null,
  sessionRemainingSec = 0,
  onStudySessionOp,
}: LiveChavrutaCardProps) {
  const allSubchapters = useMemo(
    () =>
      CELL_COURSE_UNIT_LIST.flatMap((u) =>
        Object.values(u.subchapters).map((sc) => ({
          id: sc.id,
          unitId: u.unitId,
          label: `${sc.id} — ${sc.title}`,
        }))
      ),
    []
  );

  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [selectedSub, setSelectedSub] = useState<string>(allSubchapters[0]?.id || "1.1");
  const [mode, setMode] = useState<"25-5" | "45-10" | "silent-20">("25-5");
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [inviteMsg, setInviteMsg] = useState("");

  const fetchRooms = async () => {
    try {
      const res = await fetch("/api/live-rooms", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.rooms)) setRooms(json.rooms);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void fetchRooms();
    const poll = window.setInterval(() => void fetchRooms(), 10_000);
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, []);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.status === "open" && Boolean(r.subchapterId)),
    [rooms]
  );

  const createChavruta = async () => {
    setBusy(true);
    try {
      const sc = allSubchapters.find((s) => s.id === selectedSub);
      const res = await fetch("/api/live-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "chavruta",
          hostName: player,
          unitId: sc?.unitId || 1,
          subchapterId: selectedSub,
          pomodoroMode: mode === "45-10" ? "45-10" : "25-5",
          studyStatus: "reviewing",
          title: `חברותא חיה: ${sc ? sc.label : selectedSub}`,
        }),
      });
      if (res.ok) {
        await fetchRooms();
        onInviteSent?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const patchRoom = async (roomId: string, payload: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch("/api/live-rooms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, playerName: player, ...payload }),
      });
      if (res.ok) await fetchRooms();
    } finally {
      setBusy(false);
    }
  };

  const callFriendsInChat = async (room: LiveRoom) => {
    setBusy(true);
    try {
      const pMode = room.pomodoroMode === "45-10" ? "45/10" : "25/5";
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: player,
          text: `📢 הזמנה לחברותא חיה! אני לומד/ת עכשיו את תת-פרק ${room.subchapterId} בטיימר פומודורו ${pMode}. מוזמנים להצטרף לחדר למעלה!`,
        }),
      });
      if (res.ok) {
        setInviteMsg("ההזמנה נשלחה לצ׳אט!");
        onInviteSent?.();
        window.setTimeout(() => setInviteMsg(""), 2500);
      }
    } finally {
      setBusy(false);
    }
  };

  if (activeRoom) {
    const pom = computePomodoro(activeRoom.pomodoroStartedAt, activeRoom.pomodoroMode || "25-5", nowMs);
    const myPart = activeRoom.participants.find((p) => p.playerName === player);
    const myStatus: ChavrutaStatus = myPart?.studyStatus || "reviewing";

    return (
      <section className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Users className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">{activeRoom.title}</h3>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                מארח: {activeRoom.hostName} • פומודורו {pom.workMin}/{pom.breakMin}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-black tabular-nums dark:border-slate-700 dark:bg-slate-900">
              <Clock className={`h-4 w-4 ${pom.isBreak ? "text-amber-500" : "text-emerald-600"}`} />
              <span>{pom.isBreak ? "הפסקה" : "ריכוז"}: {pom.display}</span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void patchRoom(activeRoom.id, { pomodoroStartedAt: new Date().toISOString() })}
              title="אפס טיימר מסונכרן"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void patchRoom(activeRoom.id, { status: "closed" })}
              title="סגור חדר חברותא"
              className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-400 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {activeRoom.participants.map((p) => {
            const st = STATUS_META[p.studyStatus || "reviewing"];
            return (
              <span
                key={p.playerName}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${st.cls}`}
              >
                <span>{p.playerName}</span>
                <span className="opacity-70">•</span>
                <span>{st.label}</span>
              </span>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 pt-3 dark:border-emerald-800/40">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">הסטטוס שלי:</span>
            {(Object.keys(STATUS_META) as ChavrutaStatus[]).map((k) => (
              <button
                key={k}
                type="button"
                disabled={busy}
                onClick={() => void patchRoom(activeRoom.id, { studyStatus: k })}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  myStatus === k
                    ? STATUS_META[k].cls + " ring-2 ring-emerald-500/30"
                    : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {STATUS_META[k].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {inviteMsg && <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{inviteMsg}</span>}
            <button
              type="button"
              disabled={busy}
              onClick={() => void callFriendsInChat(activeRoom)}
              className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-black cursor-pointer"
            >
              <Megaphone className="h-3.5 w-3.5" />
              <span>קרא לחברה בצ׳אט</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const silentActive = Boolean(studySession?.active && onStudySessionOp);
  const inSilentSession = Boolean(studySession?.participants?.includes(player));
  const silentMM = String(Math.floor(sessionRemainingSec / 60)).padStart(2, "0");
  const silentSS = String(sessionRemainingSec % 60).padStart(2, "0");

  if (silentActive && studySession) {
    return (
      <section className="space-y-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-4 dark:border-indigo-800/60 dark:bg-indigo-950/25">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Timer className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-black text-slate-900 dark:text-white">
                טיימר מאוחד • לומדים יחד בשקט
              </div>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                משתתפים: {studySession.participants.join(", ")}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 font-mono text-sm font-black text-indigo-700 tabular-nums dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300" dir="ltr">
              {silentMM}:{silentSS}
            </span>
            {!inSilentSession ? (
              <button
                type="button"
                onClick={() => onStudySessionOp?.("join")}
                className="btn-brand rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
              >
                הצטרף לסשן
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStudySessionOp?.("leave")}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> יציאה
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50">
      <MiniGuideBanner
        storageKey="biohq_guide_chavruta"
        title="חברותא חיה וחדרי לימוד משותפים"
        tips={[
          "טיימר אחד מאוחד: בחרו פומודורו 25/5 או 45/10 סביב תת-פרק מקורס התא, או עברו למצב ״סשן שקט 20 דק׳״ לריכוז משותף.",
          "בתוך החדר ניתן לסמן סטטוס אישי (שולט בחומר / חוזר / צריך עזרה) ולקרוא לחברים ישירות לצ׳אט הקבוצתי.",
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-brand" />
          <h3 className="text-sm font-black text-slate-900 dark:text-white">חברותא חיה וטיימר משותף</h3>
        </div>
        <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
          {(
            [
              { id: "25-5", label: "פומודורו 25/5" },
              { id: "45-10", label: "עומק 45/10" },
              ...(onStudySessionOp ? [{ id: "silent-20" as const, label: "סשן שקט 20 דק׳" }] : []),
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                mode === m.id ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {mode === "silent-20" && onStudySessionOp ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/50 px-3.5 py-2.5 dark:border-indigo-800/60 dark:bg-indigo-950/20">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Timer className="h-4 w-4 text-indigo-600" />
            <span>20 דקות ריכוז שקט משותפות לכל החברותא ללא הסחות דעת.</span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onStudySessionOp("start")}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>התחל סשן שקט (20 דק׳)</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSub}
            onChange={(e) => setSelectedSub(e.target.value)}
            aria-label="בחר תת-פרק לחברותא"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {allSubchapters.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busy}
            onClick={() => void createChavruta()}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>פתח חדר חברותא</span>
          </button>
        </div>
      )}
    </section>
  );
}
