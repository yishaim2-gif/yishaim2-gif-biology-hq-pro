"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Trophy, Flame, Users, Clock, Loader2, Medal } from "lucide-react";
import { LeaderboardData, PlayerStageEntry } from "@/types/app";
import { PROGRESS_CHANGED_EVENT } from "@/lib/progress";

interface LeaderboardModuleProps {
  currentPlayer: string;
  playerStages?: Record<string, PlayerStageEntry>;
  totalUnits?: number;
}

const MODE_LABELS: Record<string, string> = {
  single: "יחידה בודדת",
  mixed: "תרגול מעורב",
  wrong_bank: "בנק הטעויות",
  survival: "הישרדות",
};

export default function LeaderboardModule({
  currentPlayer,
  playerStages = {},
  totalUnits: propTotalUnits,
}: LeaderboardModuleProps) {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [kudosBusy, setKudosBusy] = useState<string>("");

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch("/api/leaderboard", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  useEffect(() => {
    const onProgress = () => void load(false);
    window.addEventListener(PROGRESS_CHANGED_EVENT, onProgress);
    return () => window.removeEventListener(PROGRESS_CHANGED_EVENT, onProgress);
  }, [load]);

  const sendKudos = async (targetPlayer: string) => {
    setKudosBusy(targetPlayer);
    try {
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "kudos", targetPlayer }),
      });
      if (res.ok) {
        const json = await res.json();
        setData((prev) =>
          prev
            ? {
                ...prev,
                playerSummaries: prev.playerSummaries.map((p) =>
                  p.playerName === targetPlayer ? { ...p, kudosCount: json.kudosCount ?? (p.kudosCount || 0) + 1 } : p
                ),
              }
            : prev
        );
      }
    } finally {
      setKudosBusy("");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
      </div>
    );
  }

  const totalUnits = data?.totalUnits || propTotalUnits || 29;

  if (!data) {
    return <p className="text-sm text-slate-500">אין נתוני מובילים עדיין.</p>;
  }
  const totalWeekly = data.playerSummaries.reduce((acc, p) => acc + (p.weeklyPractices || 0), 0);
  const weeklyGoal = data.weeklyGoalTarget && data.weeklyGoalTarget > 0
    ? data.weeklyGoalTarget
    : Math.max(20, data.playerSummaries.length * 7);
  const weeklyPct = Math.min(100, Math.round((totalWeekly / Math.max(1, weeklyGoal)) * 100));
  const weeklyLeaders = [...data.playerSummaries].sort(
    (a, b) => (b.weeklyPractices || 0) - (a.weeklyPractices || 0) || b.totalCorrect - a.totalCorrect
  );

  return (
    <div className="space-y-6">
      {/* כרטיס יעד קבוצתי שבועי */}
      <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-l from-emerald-50/80 via-white to-amber-50/50 p-5 shadow-xs dark:border-emerald-800/50 dark:from-emerald-950/30 dark:via-[#111b2e] dark:to-amber-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">יעד קבוצתי שבועי</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              תרגולים ורישומי לימוד משותפים של כל החברותא השבוע
            </p>
          </div>
          <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-black text-white tabular-nums">
            {totalWeekly} / {weeklyGoal} ({weeklyPct}%)
          </span>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600 transition-all duration-500"
            style={{ width: `${weeklyPct}%` }}
          />
        </div>
      </div>

      {/* כרטיס לכל חבר בקבוצה עם פרגון מהיר */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.playerSummaries.map((p) => (
          <div
            key={p.playerName}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-slate-900 dark:text-white">{p.playerName}</span>
                {p.stageText && (
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                    שלב {p.stageText}
                  </span>
                )}
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900/60">
                  <div className="font-black text-emerald-600 tabular-nums">{p.cellPercent ?? 0}%</div>
                  <div className="text-slate-500">קורס התא</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900/60">
                  <div className="font-black text-amber-600 tabular-nums">🔥 {p.studyStreakDays ?? 0}</div>
                  <div className="text-slate-500">ימי רצף</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900/60">
                  <div className="font-black text-sky-600 tabular-nums">{p.weeklyPractices ?? 0}</div>
                  <div className="text-slate-500">השבוע</div>
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={kudosBusy === p.playerName}
              onClick={() => void sendKudos(p.playerName)}
              className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-1.5 text-xs font-extrabold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200 cursor-pointer"
            >
              <span>👏 יישר כוח</span>
              <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-black tabular-nums dark:bg-slate-900/70">
                {p.kudosCount ?? 0}
              </span>
            </button>
          </div>
        ))}
      </div>

      {/* טבלת מובילים שבועית נקייה */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <h3 className="mb-3 text-sm font-black text-slate-900 dark:text-white">טבלת מובילים שבועית</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                <th className="py-2 font-bold">#</th>
                <th className="py-2 font-bold">חבר/ת קבוצה</th>
                <th className="py-2 font-bold">שלב</th>
                <th className="py-2 font-bold">תרגולים השבוע</th>
                <th className="py-2 font-bold">רצף ימים</th>
                <th className="py-2 font-bold">דיוק</th>
              </tr>
            </thead>
            <tbody>
              {weeklyLeaders.map((p, idx) => (
                <tr key={p.playerName} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                  <td className="py-2 font-black tabular-nums">{idx + 1}</td>
                  <td className="py-2 font-bold text-slate-900 dark:text-white">{p.playerName}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-300">{p.stageText || "—"}</td>
                  <td className="py-2 font-extrabold text-emerald-600 tabular-nums">{p.weeklyPractices ?? 0}</td>
                  <td className="py-2 tabular-nums">{p.studyStreakDays ?? 0}</td>
                  <td className="py-2 tabular-nums">{p.accuracy}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400">
          <Users className="h-4 w-4" />
          <span>טבלת קבוצת הלמידה (מסונכרנת לכל החברים)</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
          טבלת המובילים ושיאי הישרדות
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          מעקב תחרותי נקי ומדרבן אחר השלב הנוכחי של כל חבר, אחוזי דיוק, יחידות שהושלמו ורצפי הישרדות.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Player Mastery Standings */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-[#111c2e]">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Trophy className="h-5 w-5 text-amber-500" />
            <span>דירוג מצטבר של חברי הקבוצה</span>
          </h2>

          {!data || data.playerSummaries.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              עדיין אין תרגולים רשומים. השלם תרגול ראשון כדי להופיע בדירוג!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800">
                    <th className="pb-2.5">#</th>
                    <th className="pb-2.5">שם</th>
                    <th className="pb-2.5">שלב נוכחי</th>
                    <th className="pb-2.5">שאלות שנענו</th>
                    <th className="pb-2.5">דיוק</th>
                    <th className="pb-2.5">יחידות</th>
                    <th className="pb-2.5">שיא הישרדות</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.playerSummaries.map((p, idx) => {
                    const stageLabel = playerStages[p.playerName]?.stageText || p.stageText || "";
                    return (
                      <tr
                        key={p.playerName}
                        className={
                          p.playerName === currentPlayer
                            ? "bg-teal-50/60 dark:bg-teal-950/25"
                            : ""
                        }
                      >
                        <td className="py-3 font-bold text-slate-400">{idx + 1}</td>
                        <td className="py-3 font-bold text-slate-900 dark:text-white">
                          {p.playerName}
                          {p.playerName === currentPlayer && (
                            <span className="mr-1.5 rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                              אתה
                            </span>
                          )}
                        </td>
                        <td className="py-3">
                          {stageLabel ? (
                            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-brand">
                              📍 {stageLabel}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {p.totalCorrect}/{p.totalAnswered}
                        </td>
                        <td className="py-3">
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-bold tabular-nums ${
                              p.accuracy >= 80
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : p.accuracy >= 60
                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                            }`}
                          >
                            {p.accuracy}%
                          </span>
                        </td>
                        <td className="py-3 text-slate-600 dark:text-slate-300 tabular-nums">
                          {p.completedUnits}/{totalUnits}
                        </td>
                        <td className="py-3 font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {p.bestStreak}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Survival Streaks Hall of Fame */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-[#111c2e]">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <Flame className="h-5 w-5 text-amber-500" />
            <span>שיאי אתגר הישרדות</span>
          </h2>

          {!data || data.survivalTop.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              טרם נרשמו ריצות באתגר ההישרדות.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.survivalTop.slice(0, 8).map((row, idx) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-extrabold ${
                        idx === 0
                          ? "bg-amber-500 text-white"
                          : idx === 1
                            ? "bg-slate-400 text-white"
                            : idx === 2
                              ? "bg-amber-700 text-white"
                              : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {idx < 3 ? <Medal className="h-4 w-4" /> : idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{row.playerName}</p>
                      <p className="text-[11px] text-slate-400">
                        {new Date(row.createdAt).toLocaleDateString("he-IL")}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-amber-100 px-3 py-1 text-sm font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                    {row.streak} ברצף
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Runs Feed */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          <Clock className="h-4 w-4 text-teal-600" />
          <span>תרגולים אחרונים בקבוצה</span>
        </h2>

        {!data || data.recentScores.length === 0 ? (
          <p className="py-4 text-sm text-slate-500">אין פעילות עדיין.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {data.recentScores.slice(0, 12).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {item.playerName} •{" "}
                    <span className="font-medium text-teal-700 dark:text-teal-400">
                      {MODE_LABELS[item.mode] || item.mode}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.unitLabel}</p>
                </div>
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {item.mode === "survival" ? `🔥 ${item.streak}` : `${item.score}%`}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
