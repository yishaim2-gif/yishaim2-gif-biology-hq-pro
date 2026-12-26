"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Flame, Play, Trophy, Users, X, XCircle } from "lucide-react";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import type { LiveRoom, QuizQuestion } from "@/types/app";

interface ChavrutaMarathonCardProps {
  player: string;
}

export default function ChavrutaMarathonCard({ player }: ChavrutaMarathonCardProps) {
  const [rooms, setRooms] = useState<LiveRoom[]>([]);
  const [unitId, setUnitId] = useState<number>(0); // 0 = mixed Cell Course 1-12
  const [busy, setBusy] = useState(false);

  // Active local runner state for the synchronized 10-question marathon
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [loadingQs, setLoadingQs] = useState(false);
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [myScore, setMyScore] = useState(0);
  const [myWrongIds, setMyWrongIds] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  const fetchRooms = useCallback(async () => {
    try {
      const res = await fetch("/api/live-rooms", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (Array.isArray(json.rooms)) setRooms(json.rooms as LiveRoom[]);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void fetchRooms();
    const t = window.setInterval(() => void fetchRooms(), joinedRoomId ? 4000 : 10000);
    return () => window.clearInterval(t);
  }, [fetchRooms, joinedRoomId]);

  const activeMarathon = useMemo(
    () =>
      rooms.find(
        (r) =>
          r.status === "open" &&
          !r.subchapterId &&
          Array.isArray(r.questionIds) &&
          r.questionIds.length >= 10 &&
          r.questionIds[0] !== "__chavruta__"
      ),
    [rooms]
  );

  const startMarathonRoom = async () => {
    setBusy(true);
    try {
      const unitObj = CELL_COURSE_UNIT_LIST.find((u) => u.unitId === unitId);
      const res = await fetch("/api/live-rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostName: player,
          unitId,
          count: 10,
          title: unitObj
            ? `מרתון חברותא 2.0: יח׳ ${unitObj.unitId} — ${unitObj.title} (10 שאלות)`
            : "מרתון חברותא 2.0: קורס התא מעורב (10 שאלות)",
        }),
      });
      if (res.ok) {
        const json = await res.json();
        await fetchRooms();
        if (json?.room?.id && Array.isArray(json.room.questionIds)) {
          await joinMarathon(json.room as LiveRoom);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const joinMarathon = async (room: LiveRoom) => {
    setJoinedRoomId(room.id);
    setLoadingQs(true);
    setQIdx(0);
    setSelectedOpt(null);
    setMyScore(0);
    setMyWrongIds([]);
    setDone(false);
    try {
      const idsParam = encodeURIComponent(room.questionIds.slice(0, 10).join(","));
      const res = await fetch(`/api/questions?ids=${idsParam}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        const rawList: QuizQuestion[] = Array.isArray(json.questions) ? json.questions : [];
        const byId = new Map(rawList.map((q) => [q.id, q]));
        const ordered = room.questionIds.map((id) => byId.get(id)).filter((q): q is QuizQuestion => Boolean(q));
        setQuestions(ordered.length > 0 ? ordered : rawList.slice(0, 10));
      }
      await fetch("/api/live-rooms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          playerName: player,
          score: 0,
          answered: 0,
          wrongQuestionIds: [],
          finished: false,
        }),
      });
      await fetchRooms();
    } finally {
      setLoadingQs(false);
    }
  };

  const submitAnswer = async (optIdx: number) => {
    if (!joinedRoomId || selectedOpt !== null || !questions[qIdx]) return;
    const q = questions[qIdx];
    setSelectedOpt(optIdx);
    const isCorrect = optIdx === q.correctIndex;
    const nextScore = myScore + (isCorrect ? 1 : 0);
    const nextWrong = isCorrect ? myWrongIds : [...myWrongIds, q.id];
    const nextAnswered = qIdx + 1;
    const isFinished = nextAnswered >= questions.length;
    setMyScore(nextScore);
    setMyWrongIds(nextWrong);

    void fetch("/api/live-rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: joinedRoomId,
        playerName: player,
        score: nextScore,
        answered: nextAnswered,
        wrongQuestionIds: nextWrong,
        finished: isFinished,
      }),
    }).then(() => fetchRooms());
  };

  const nextQuestion = () => {
    if (qIdx + 1 >= questions.length) {
      setDone(true);
    } else {
      setQIdx((i) => i + 1);
      setSelectedOpt(null);
    }
  };

  const closeRoom = async (roomId: string) => {
    setBusy(true);
    try {
      await fetch("/api/live-rooms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, playerName: player, status: "closed" }),
      });
      setJoinedRoomId(null);
      setQuestions([]);
      setDone(false);
      await fetchRooms();
    } finally {
      setBusy(false);
    }
  };

  const liveRoomObj = rooms.find((r) => r.id === joinedRoomId) || activeMarathon;

  // Compute group missed-questions summary ("שאלות נפילה")
  const missedBreakdown = useMemo(() => {
    if (!liveRoomObj || questions.length === 0) return [];
    const missCount = new Map<string, string[]>();
    for (const part of liveRoomObj.participants) {
      for (const qid of part.wrongQuestionIds || []) {
        const list = missCount.get(qid) || [];
        if (!list.includes(part.playerName)) list.push(part.playerName);
        missCount.set(qid, list);
      }
    }
    return questions
      .map((q) => ({ q, missedBy: missCount.get(q.id) || [] }))
      .filter((item) => item.missedBy.length > 0)
      .sort((a, b) => b.missedBy.length - a.missedBy.length);
  }, [liveRoomObj, questions]);

  if (joinedRoomId && liveRoomObj) {
    const sortedParts = [...liveRoomObj.participants].sort((a, b) => b.score - a.score || b.answered - a.answered);
    const totalQs = Math.max(1, questions.length || liveRoomObj.questionIds.length);
    const currentQ = questions[qIdx];

    return (
      <section className="space-y-4 rounded-2xl border border-indigo-300/80 bg-indigo-50/40 p-4 dark:border-indigo-800/60 dark:bg-indigo-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Flame className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">{liveRoomObj.title}</h3>
              <p className="text-[11px] font-bold text-slate-500">
                התקדמות חיה מסונכרנת • {liveRoomObj.participants.length} משתתפים בחדר
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setJoinedRoomId(null);
                setDone(false);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              יציאה זמנית
            </button>
            <button
              type="button"
              onClick={() => void closeRoom(liveRoomObj.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200 cursor-pointer"
            >
              <X className="h-3 w-3" /> סגור חדר
            </button>
          </div>
        </div>

        {/* Live Participants Progress Bars */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {sortedParts.map((p, idx) => {
            const pct = Math.min(100, Math.round((p.answered / totalQs) * 100));
            return (
              <div
                key={p.playerName}
                className="rounded-xl border border-white/80 bg-white/90 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/70"
              >
                <div className="flex items-center justify-between font-extrabold">
                  <span>
                    {idx === 0 && p.score > 0 ? "🏆 " : ""}
                    {p.playerName}
                  </span>
                  <span className="tabular-nums text-indigo-700 dark:text-indigo-300">
                    {p.score}/{p.answered} {p.finished ? "✓" : ""}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-indigo-500 to-teal-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] text-slate-400">
                  {p.finished ? "סיים את המרתון!" : `שאלה ${p.answered} מתוך ${totalQs}`}
                </div>
              </div>
            );
          })}
        </div>

        {loadingQs ? (
          <div className="rounded-xl bg-white/80 p-6 text-center text-xs font-bold text-slate-500 dark:bg-slate-900">
            טוען את 10 השאלות המסונכרנות...
          </div>
        ) : done ? (
          <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/60 dark:bg-slate-950/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-500" />
                <h4 className="text-base font-black text-slate-900 dark:text-white">
                  סיימת את המרתון! ציון אישי: {myScore}/{questions.length}
                </h4>
              </div>
            </div>

            {/* Missed Questions Group Summary */}
            <div className="space-y-2">
              <h5 className="flex items-center gap-1.5 text-xs font-black text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4" />
                <span>סיכום שאלות נפילה קבוצתי ({missedBreakdown.length})</span>
              </h5>
              {missedBreakdown.length === 0 ? (
                <p className="rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                  אלופים! אף אחד בחדר לא נפל באף שאלה!
                </p>
              ) : (
                <div className="space-y-2">
                  {missedBreakdown.map(({ q, missedBy }) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3 text-xs dark:border-rose-900/50 dark:bg-rose-950/20"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white">{q.question}</span>
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300">
                          נפלו: {missedBy.join(", ")}
                        </span>
                      </div>
                      <p className="mt-1 font-bold text-emerald-700 dark:text-emerald-300">
                        ✅ תשובה נכונה: {q.options[q.correctIndex]}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {q.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : currentQ ? (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/80">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>שאלה {qIdx + 1} מתוך {questions.length}</span>
              <span>יחידה {currentQ.unitId}{currentQ.subchapterId ? ` • ${currentQ.subchapterId}` : ""}</span>
            </div>
            <p className="text-sm font-extrabold leading-relaxed text-slate-900 dark:text-white">
              {currentQ.question}
            </p>
            <div className="grid gap-2">
              {currentQ.options.map((opt, idx) => {
                const chosen = selectedOpt === idx;
                const isCorrect = idx === currentQ.correctIndex;
                let cls = "border-slate-200 bg-slate-50 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900";
                if (selectedOpt !== null) {
                  if (isCorrect) cls = "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200";
                  else if (chosen) cls = "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200";
                  else cls = "border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-900";
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={selectedOpt !== null}
                    onClick={() => void submitAnswer(idx)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-right text-xs font-bold transition cursor-pointer ${cls}`}
                  >
                    <span>{opt}</span>
                    {selectedOpt !== null && isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                    {selectedOpt !== null && chosen && !isCorrect && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                  </button>
                );
              })}
            </div>
            {selectedOpt !== null && (
              <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
                <p className="leading-relaxed text-slate-700 dark:text-slate-200">{currentQ.explanation}</p>
                <button
                  type="button"
                  onClick={nextQuestion}
                  className="btn-brand rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
                >
                  {qIdx + 1 >= questions.length ? "לסיכום המרתון ושאלות הנפילה ←" : "לשאלה הבאה ←"}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Flame className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              מרתון חברותא חי 2.0 (10 שאלות מסונכרנות)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              פותרים יחד במקביל את אותן 10 שאלות, רואים התקדמות חיה ומקבלים סיכום שאלות נפילה בסוף!
            </p>
          </div>
        </div>
      </div>

      {activeMarathon && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/80 bg-white p-3 dark:border-emerald-800/60 dark:bg-slate-950/70">
          <div className="flex items-center gap-2 text-xs">
            <Users className="h-4 w-4 text-emerald-600" />
            <span className="font-extrabold text-slate-900 dark:text-white">{activeMarathon.title}</span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-700 dark:text-emerald-300">
              {activeMarathon.participants.length} בפנים
            </span>
          </div>
          <button
            type="button"
            onClick={() => void joinMarathon(activeMarathon)}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-black text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" /> הצטרף למרתון עכשיו
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={unitId}
          onChange={(e) => setUnitId(Number(e.target.value))}
          aria-label="בחר יחידה למרתון"
          className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold dark:border-indigo-800 dark:bg-slate-950"
        >
          <option value={0}>כל קורס התא (יחידות 1–12 מעורב)</option>
          {CELL_COURSE_UNIT_LIST.map((u) => (
            <option key={u.unitId} value={u.unitId}>
              יחידה {u.unitId}: {u.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={() => void startMarathonRoom()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>פתח מרתון 10 שאלות מסונכרן</span>
        </button>
      </div>
    </section>
  );
}
