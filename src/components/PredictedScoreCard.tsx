"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, Printer, Sparkles, Target, TrendingUp } from "lucide-react";
import { computePredictedBagrutScore, type PredictedBagrutBreakdown } from "@/lib/bagrut-predictor";
import { readCache, writeCache } from "@/lib/client-cache";
import type { SimHistoryEntry } from "@/lib/bagrut-traps";
import { isDueNow, type Sm2State } from "@/lib/sm2";

interface PredictedScoreCardProps {
  player: string;
  stageText?: string;
  cellPercent: number;
  accuracyPct: number;
  wrongBankCount: number;
  onStartAdaptiveMock: () => void;
}

interface CachedBagrutRes {
  simHistory?: SimHistoryEntry[];
  masteredTrapIds?: string[];
}

const TOTAL_TRAPS_COUNT = 59;

export default function PredictedScoreCard({
  player,
  stageText,
  cellPercent,
  accuracyPct,
  wrongBankCount,
  onStartAdaptiveMock,
}: PredictedScoreCardProps) {
  const snapshotKey = `predicted_snapshot_v1:${player}`;
  const [snapshot, setSnapshot] = useState<PredictedBagrutBreakdown | null>(null);
  const [masteredTrapIds, setMasteredTrapIds] = useState<string[]>([]);
  const [printing, setPrinting] = useState(false);

  // Hydrate last saved atomic snapshot immediately (zero flicker)
  useEffect(() => {
    const saved = readCache<PredictedBagrutBreakdown>(snapshotKey);
    if (saved && typeof saved.totalScore === "number") {
      setSnapshot(saved);
    }
  }, [snapshotKey]);

  // Fetch all inputs in parallel and commit ONE atomic predicted score update
  useEffect(() => {
    let active = true;
    const bagrutKey = `bagrut:${player}`;
    const flashKey = `flashcards_mastery:${player}`;

    void Promise.all([
      fetch(`/api/bagrut?player=${encodeURIComponent(player)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => readCache<CachedBagrutRes>(bagrutKey)),
      fetch(`/api/flashcards?player=${encodeURIComponent(player)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([bagrutRes, flashRes]) => {
      if (!active) return;
      const b = (bagrutRes as CachedBagrutRes | null) || readCache<CachedBagrutRes>(bagrutKey);
      if (bagrutRes) writeCache(bagrutKey, bagrutRes);
      const sims = Array.isArray(b?.simHistory) ? b.simHistory : [];
      const traps = Array.isArray(b?.masteredTrapIds) ? b.masteredTrapIds : [];
      setMasteredTrapIds((prev) =>
        prev.length === traps.length && prev.every((v, i) => v === traps[i]) ? prev : traps
      );

      let sm2Pct = readCache<number>(flashKey);
      const f = flashRes as { cards?: Array<{ known: boolean; sm2?: Sm2State }> } | null;
      if (f?.cards && f.cards.length > 0) {
        const knownOrNotDue = f.cards.filter((c) => c.known || (c.sm2 && !isDueNow(c.sm2))).length;
        sm2Pct = Math.round((knownOrNotDue / f.cards.length) * 100);
        writeCache(flashKey, sm2Pct);
      }
      if (typeof sm2Pct !== "number" || Number.isNaN(sm2Pct)) {
        sm2Pct = cellPercent;
      }

      const nextPredicted = computePredictedBagrutScore({
        cellPercent,
        accuracyPct,
        wrongBankCount,
        simHistory: sims,
        sm2MasteryPct: sm2Pct,
        trapsMasteredCount: traps.length,
        totalTrapsCount: TOTAL_TRAPS_COUNT,
      });
      setSnapshot((prev) => {
        if (prev && prev.totalScore === nextPredicted.totalScore && JSON.stringify(prev) === JSON.stringify(nextPredicted)) {
          return prev;
        }
        writeCache(snapshotKey, nextPredicted);
        return nextPredicted;
      });
    });

    return () => {
      active = false;
    };
  }, [player, cellPercent, accuracyPct, wrongBankCount, snapshotKey]);

  const predicted = useMemo(
    () =>
      snapshot ||
      computePredictedBagrutScore({
        cellPercent,
        accuracyPct,
        wrongBankCount,
        simHistory: [],
        sm2MasteryPct: cellPercent,
        trapsMasteredCount: 0,
        totalTrapsCount: TOTAL_TRAPS_COUNT,
      }),
    [snapshot, cellPercent, accuracyPct, wrongBankCount]
  );

  const handlePrintSheet = async () => {
    setPrinting(true);
    try {
      const [{ ALL_BAGRUT_TRAPS }, { printPersonalRevisionSheet }, wrongRes] = await Promise.all([
        import("@/lib/bagrut-traps"),
        import("@/lib/bagrut-predictor"),
        fetch(`/api/questions?mode=wrong_bank&player=${encodeURIComponent(player)}&limit=20`).catch(() => null),
      ]);

      let wrongQuestions: Array<{ unitId: number; question: string; explanation: string }> = [];
      if (wrongRes && wrongRes.ok) {
        const json = await wrongRes.json();
        if (Array.isArray(json.questions)) {
          wrongQuestions = json.questions.map((q: { unitId: number; question: string; explanation: string }) => ({
            unitId: q.unitId,
            question: q.question,
            explanation: q.explanation,
          }));
        }
      }

      let bookmarks: string[] = [];
      try {
        const rawBm = localStorage.getItem(`biohq_bookmarks_${player}`);
        if (rawBm) {
          const parsed = JSON.parse(rawBm);
          if (Array.isArray(parsed)) bookmarks = parsed.map(String);
        }
      } catch {
        // ignore
      }

      const masteredSet = new Set(masteredTrapIds);
      const unmasteredTraps = ALL_BAGRUT_TRAPS.filter((t) => !masteredSet.has(t.id)).map((t) => ({
        unitId: t.unitId,
        commonMistake: t.commonMistake,
        accurateRubric: t.accurateRubric,
      }));

      printPersonalRevisionSheet({
        player,
        stageText,
        predicted,
        bookmarks,
        wrongQuestions,
        unmasteredTraps,
      });
    } finally {
      setPrinting(false);
    }
  };

  const parts = [
    { key: "א׳", label: "ברירה (32)", val: predicted.partA, max: 32, bar: "bg-teal-500" },
    { key: "ב׳", label: "פתוחות (35)", val: predicted.partB, max: 35, bar: "bg-indigo-500" },
    { key: "ג׳", label: "אנסין (18)", val: predicted.partC, max: 18, bar: "bg-amber-500" },
    { key: "ד׳", label: "העמקה (15)", val: predicted.partD, max: 15, bar: "bg-emerald-500" },
  ];

  const tone =
    predicted.totalScore >= 85
      ? "text-emerald-700 dark:text-emerald-300"
      : predicted.totalScore >= 65
        ? "text-amber-700 dark:text-amber-300"
        : "text-rose-700 dark:text-rose-300";

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
              <Award className="h-4 w-4 text-brand" />
              <span>מאמן בגרות אדפטיבי • ציון חזוי חי (043381)</span>
            </h2>
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[10px] font-extrabold text-brand">
              רמת ביטחון: {predicted.confidenceLabel}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            שקלול חי לפי משקלי משרד החינוך (32 / 35 / 18 / 15) מתוך ההתקדמות, בנק השגיאות, SM-2 והסימולטור.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-700 dark:bg-[#172338]">
          <div className="text-right">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">ציון חזוי</div>
            <div className={`text-3xl font-black leading-none tabular-nums ${tone}`}>{predicted.totalScore}</div>
          </div>
          <TrendingUp className="h-5 w-5 text-brand" />
        </div>
      </div>

      {/* 4 Official Part Bars */}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {parts.map((p) => {
          const pct = Math.round((p.val / p.max) * 100);
          return (
            <div
              key={p.key}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/40"
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-slate-700 dark:text-slate-200">חלק {p.key} • {p.label}</span>
                <span className="tabular-nums text-slate-900 dark:text-white">
                  {p.val}/{p.max}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className={`h-full rounded-full ${p.bar}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Top gain insights + CTAs */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-extrabold text-slate-600 dark:text-slate-300">
            <Target className="h-3.5 w-3.5 text-amber-500" />
            הכי שווה לחזק:
          </span>
          {predicted.topGainTopics.length > 0 ? (
            predicted.topGainTopics.map((topic) => (
              <span
                key={topic}
                className="rounded-full bg-amber-500/12 px-2.5 py-0.5 font-bold text-amber-800 dark:text-amber-200"
              >
                {topic}
              </span>
            ))
          ) : (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
              שליטה מרשימה בכל המרכיבים!
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartAdaptiveMock}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black shadow-xs cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>מתכונת תפורה עליי</span>
          </button>
          <button
            type="button"
            disabled={printing}
            onClick={() => void handlePrintSheet()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{printing ? "מכין דף..." : "הפק דף חזרה אישי להדפסה"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
