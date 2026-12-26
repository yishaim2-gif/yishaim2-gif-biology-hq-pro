"use client";

import { shareToChavrutaChat } from "@/lib/share-to-chat";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Layers, Lightbulb, RotateCcw, Shuffle } from "lucide-react";
import { CAMPUS_IL_UNITS, CORE_AND_DEEPENING_COURSES, CourseId, CurriculumCourse, CurriculumUnit } from "@/lib/curriculum";
import {
  computeNextSm2,
  formatIntervalLabel,
  isDueNow,
  SM2_RATINGS,
  type Sm2Rating,
  type Sm2State,
} from "@/lib/sm2";
import {
  computeNextFsrs,
  DEFAULT_FSRS_RETENTION,
  formatFsrsRetention,
  isFsrsDueNow,
  MARATHON_FSRS_RETENTION,
  type FsrsState,
} from "@/lib/fsrs";
import MiniGuideBanner from "./MiniGuideBanner";
import { loadSession, saveSession } from "@/lib/session-store";
import { scheduleDebouncedCloudSave } from "@/lib/cloud-sync";

interface SavedFlashcardSession {
  courseId: CourseId;
  unit: number;
  subFilter: string;
  onlyUnknown: boolean;
  onlyDue: boolean;
  idx: number;
  flipped: boolean;
}

interface Card {
  id: string;
  unitId: number;
  subchapterId?: string;
  term: string;
  definition: string;
  tip?: string;
  source: string;
  known: boolean;
  seen: boolean;
  sm2?: Sm2State;
  fsrs?: FsrsState;
}

export default function FlashcardsModule({
  player,
  courses = CORE_AND_DEEPENING_COURSES,
  units = CAMPUS_IL_UNITS,
  defaultCourseId,
  defaultUnitId,
  defaultSubchapterId,
  stageLabel,
}: {
  player: string;
  courses?: CurriculumCourse[];
  units?: CurriculumUnit[];
  defaultCourseId?: CourseId;
  defaultUnitId?: number;
  defaultSubchapterId?: string;
  stageLabel?: string;
}) {
  const [cards, setCards] = useState<Card[]>([]);
  const [scheduler, setScheduler] = useState<"fsrs" | "sm2">("fsrs");
  const [targetRetention, setTargetRetention] = useState<number>(DEFAULT_FSRS_RETENTION);
  const [courseId, setCourseId] = useState<CourseId>(defaultCourseId || "cell");
  const [unit, setUnit] = useState<number>(defaultUnitId || 4);
  const [subFilter, setSubFilter] = useState<string>("");
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [onlyDue, setOnlyDue] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const lastStageKeyRef = useRef<string>("");
  const pendingRestoreIdxRef = useRef<{ idx: number; flipped: boolean } | null>(null);
  const restoredOnceRef = useRef(false);

  useEffect(() => {
    try {
      const savedAlgo = localStorage.getItem(`biohq_fc_algo_${player}`);
      if (savedAlgo === "sm2" || savedAlgo === "fsrs") setScheduler(savedAlgo);
      const savedRet = Number(localStorage.getItem(`biohq_fc_ret_${player}`));
      if (Number.isFinite(savedRet) && savedRet >= 0.8 && savedRet <= 0.97) {
        setTargetRetention(savedRet);
      }
    } catch {
      // ignore
    }
  }, [player]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/flashcards?player=${encodeURIComponent(player)}`);
      const json = await res.json();
      const loadedCards = Array.isArray(json.cards) ? (json.cards as Card[]) : [];
      setCards(loadedCards);
      if (loadedCards.length > 0) {
        void import("@/lib/offline-db")
          .then((m) => m.saveOfflineSnapshot(`flashcards:${player}`, loadedCards))
          .catch(() => undefined);
      }
    } catch {
      try {
        const { getOfflineSnapshot } = await import("@/lib/offline-db");
        const cached = await getOfflineSnapshot<Card[]>(`flashcards:${player}`);
        if (cached) setCards(cached);
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, [player]);

  useEffect(() => {
    void load();
  }, [load]);

  // Restore saved SM-2 session or sync to student's saved stage once cards have loaded
  useEffect(() => {
    if (loading) return;
    if (!restoredOnceRef.current) {
      restoredOnceRef.current = true;
      const saved = loadSession<SavedFlashcardSession>(player, "flashcards");
      if (saved?.payload) {
        setCourseId(saved.payload.courseId);
        setUnit(saved.payload.unit);
        setSubFilter(saved.payload.subFilter || "");
        setOnlyUnknown(Boolean(saved.payload.onlyUnknown));
        setOnlyDue(Boolean(saved.payload.onlyDue));
        pendingRestoreIdxRef.current = { idx: saved.payload.idx || 0, flipped: Boolean(saved.payload.flipped) };
        lastStageKeyRef.current = `${player}|${defaultCourseId || ""}|${defaultUnitId || ""}|${defaultSubchapterId || ""}`;
        return;
      }
    }

    const key = `${player}|${defaultCourseId || ""}|${defaultUnitId || ""}|${defaultSubchapterId || ""}`;
    if (lastStageKeyRef.current === key) return;
    lastStageKeyRef.current = key;

    if (defaultCourseId) setCourseId(defaultCourseId);
    if (defaultUnitId) setUnit(defaultUnitId);
    if (defaultSubchapterId && cards.some((c) => c.subchapterId === defaultSubchapterId)) {
      setSubFilter(defaultSubchapterId);
    } else {
      setSubFilter("");
    }
  }, [loading, player, defaultCourseId, defaultUnitId, defaultSubchapterId, cards]);

  const courseUnits = useMemo(
    () => units.filter((u) => u.courseId === courseId),
    [units, courseId]
  );

  const selectedUnitObj = useMemo(
    () => units.find((u) => u.id === unit),
    [units, unit]
  );

  const handleSelectCourse = (cid: CourseId) => {
    setCourseId(cid);
    const first = units.find((u) => u.courseId === cid);
    if (first) {
      setUnit(first.id);
      setSubFilter("");
    }
  };

  const unitCards = useMemo(
    () => cards.filter((c) => c.unitId === unit),
    [cards, unit]
  );

  const subCardCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of unitCards) {
      if (c.subchapterId) map[c.subchapterId] = (map[c.subchapterId] || 0) + 1;
    }
    return map;
  }, [unitCards]);

  const hasSubTaggedCardsInUnit = Object.keys(subCardCounts).length > 0;

  // Live count of cards due for review today (FSRS or SM-2, filtered up to playerStage)
  const dueTodayUpToStage = useMemo(() => {
    const maxUnit = defaultUnitId && defaultUnitId >= 1 && defaultUnitId <= 12 ? defaultUnitId : 12;
    return cards.filter((c) => c.unitId <= maxUnit && (scheduler === "fsrs" ? isFsrsDueNow(c.fsrs) : isDueNow(c.sm2))).length;
  }, [cards, defaultUnitId, scheduler]);

  const scopedCards = useMemo(
    () => (subFilter ? unitCards.filter((c) => c.subchapterId === subFilter) : unitCards),
    [unitCards, subFilter]
  );

  const pool = useMemo(
    () =>
      onlyDue
        ? cards.filter((c) => {
            const maxUnit = defaultUnitId && defaultUnitId >= 1 && defaultUnitId <= 12 ? defaultUnitId : 12;
            return c.unitId <= maxUnit && (scheduler === "fsrs" ? isFsrsDueNow(c.fsrs) : isDueNow(c.sm2));
          })
        : scopedCards.filter((c) => !onlyUnknown || !c.known),
    [scopedCards, onlyUnknown, onlyDue, cards, defaultUnitId, scheduler]
  );

  const poolKey = pool.map((c) => c.id).join(",");
  useEffect(() => {
    const nextOrder = pool.map((c) => c.id);
    setOrder(nextOrder);
    if (pendingRestoreIdxRef.current && nextOrder.length > 0) {
      setIdx(Math.min(pendingRestoreIdxRef.current.idx, nextOrder.length - 1));
      setFlipped(pendingRestoreIdxRef.current.flipped);
      pendingRestoreIdxRef.current = null;
    } else {
      setIdx(0);
      setFlipped(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, subFilter, onlyUnknown, onlyDue, cards.length, scheduler]);

  // Auto-save flashcards position when actively studying
  useEffect(() => {
    if (loading || !restoredOnceRef.current || order.length === 0) return;
    if (idx === 0 && !flipped && !onlyDue && !onlyUnknown) return;
    saveSession<SavedFlashcardSession>({
      kind: "flashcards",
      player,
      label: onlyDue ? `חזרת ${scheduler.toUpperCase()} יומית` : `כרטיסיות יחידה ${unit}${subFilter ? ` (${subFilter})` : ""}`,
      subtitle: `כרטיסייה ${idx + 1} מתוך ${order.length}`,
      paused: false,
      progressPct: Math.round(((idx + 1) / Math.max(1, order.length)) * 100),
      payload: { courseId, unit, subFilter, onlyUnknown, onlyDue, idx, flipped },
    });
  }, [loading, player, courseId, unit, subFilter, onlyUnknown, onlyDue, idx, flipped, order.length, scheduler]);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const current = order[idx] ? byId.get(order[idx]) : undefined;
  const knownCount = scopedCards.filter((c) => c.known).length;
  const pct = scopedCards.length ? Math.round((knownCount / scopedCards.length) * 100) : 0;

  const shuffle = () => {
    const arr = [...order];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setOrder(arr);
    setIdx(0);
    setFlipped(false);
  };

  const changeScheduler = (next: "fsrs" | "sm2") => {
    setScheduler(next);
    try {
      localStorage.setItem(`biohq_fc_algo_${player}`, next);
    } catch {
      // ignore
    }
  };

  const changeRetention = (nextRet: number) => {
    const clamped = Math.max(0.8, Math.min(0.97, nextRet));
    setTargetRetention(clamped);
    try {
      localStorage.setItem(`biohq_fc_ret_${player}`, String(clamped));
    } catch {
      // ignore
    }
  };

  const rateCard = async (rating: Sm2Rating) => {
    if (!current) return;
    const isKnown = rating === "good" || rating === "easy";
    if (scheduler === "fsrs") {
      const nextFsrs = computeNextFsrs(current.fsrs, rating, targetRetention);
      setCards((prev) =>
        prev.map((c) => (c.id === current.id ? { ...c, known: isKnown, seen: true, fsrs: nextFsrs } : c))
      );
      void scheduleDebouncedCloudSave(
        `fsrs:${player}:${current.id}`,
        "/api/flashcards",
        { action: "rate_fsrs", playerName: player, cardId: current.id, rating, targetRetention },
        { delayMs: 800 }
      );
    } else {
      const nextSm2 = computeNextSm2(current.sm2, rating);
      setCards((prev) =>
        prev.map((c) => (c.id === current.id ? { ...c, known: isKnown, seen: true, sm2: nextSm2 } : c))
      );
      void scheduleDebouncedCloudSave(
        `sm2:${player}:${current.id}`,
        "/api/flashcards",
        { action: "rate_sm2", playerName: player, cardId: current.id, rating },
        { delayMs: 800 }
      );
    }
    setFlipped(false);
    setTimeout(() => setIdx((i) => Math.min(i + 1, order.length)), 120);
  };

  const finished = order.length > 0 && idx >= order.length;
  void poolKey;

  // Keyboard shortcut: Space flips the current flashcard
  useEffect(() => {
    if (finished || !current) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finished, current]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <MiniGuideBanner
        storageKey="biohq_guide_sm2"
        title="כרטיסיות SM-2 וחזרה מרווחת"
        tips={[
          "לחצו Space (או על הכרטיסייה) כדי לחשוף את ההגדרה וטיפ הבגרות.",
          "דרגו כל מושג: שכחתי / קשה / טוב / קל — מנוע SM-2 קובע אוטומטית מתי תחזרו אליו שוב (ככל שתדעו טוב יותר, המרווח גדל).",
          "המסנן ״ממתין לחזרה היום״ מציג רק את הכרטיסיות שדורשות חזרה עכשיו עד השלב האישי שלכם.",
        ]}
      />
      <header className="rounded-3xl border border-white/70 bg-white/80 p-5 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-[#111c2e]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">כרטיסיות מושגים (כל 4 הקורסים)</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                הפכו כרטיסייה, סמנו &quot;ידעתי&quot; או &quot;צריך חזרה&quot;. כרטיסיות חדשות מתווספות אוטומטית מהסיכומים.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyDue((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
                onlyDue
                  ? "border-amber-500 bg-amber-500 text-white"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
              }`}
              title="סינון כרטיסיות הממתינות לחזרה היום עד השלב האישי שלך"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span className="tabular-nums">ממתין לחזרה היום: {dueTodayUpToStage}</span>
            </button>
            {stageLabel && (
              <button
                type="button"
                onClick={() => {
                  setOnlyDue(false);
                  if (defaultCourseId) setCourseId(defaultCourseId);
                  if (defaultUnitId) setUnit(defaultUnitId);
                  if (defaultSubchapterId && cards.some((c) => c.subchapterId === defaultSubchapterId)) {
                    setSubFilter(defaultSubchapterId);
                  } else {
                    setSubFilter("");
                  }
                }}
                className="rounded-full bg-brand-soft px-3 py-1 text-xs font-extrabold text-brand transition hover:opacity-85 cursor-pointer"
                title="קפוץ ליחידה ולתת-הפרק השמורים שלך"
              >
                📍 השלב שלך: {stageLabel}
              </button>
            )}
          </div>
        </div>

        {/* FSRS / SM-2 Algorithm Selector & Retention Control */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200/70 bg-indigo-50/50 px-3 py-2 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/25">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-extrabold text-indigo-900 dark:text-indigo-200">מנוע חזרה:</span>
            <button
              type="button"
              onClick={() => changeScheduler("fsrs")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                scheduler === "fsrs"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "border border-indigo-200 bg-white text-indigo-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
              }`}
            >
              FSRS (מומלץ)
            </button>
            <button
              type="button"
              onClick={() => changeScheduler("sm2")}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                scheduler === "sm2"
                  ? "bg-teal-600 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              SM-2 הקלאסי
            </button>
          </div>

          {scheduler === "fsrs" && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                <span>יעד שימור:</span>
                <input
                  type="range"
                  min={0.8}
                  max={0.97}
                  step={0.01}
                  value={targetRetention}
                  onChange={(e) => changeRetention(Number(e.target.value))}
                  aria-label="יעד שימור FSRS"
                  className="w-24 accent-indigo-600"
                />
                <span className="w-9 text-left font-mono text-[11px] font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {formatFsrsRetention(targetRetention)}
                </span>
              </label>
              <button
                type="button"
                onClick={() =>
                  changeRetention(
                    Math.abs(targetRetention - MARATHON_FSRS_RETENTION) < 0.005
                      ? DEFAULT_FSRS_RETENTION
                      : MARATHON_FSRS_RETENTION
                  )
                }
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  Math.abs(targetRetention - MARATHON_FSRS_RETENTION) < 0.005
                    ? "border-amber-500 bg-amber-500 text-white"
                    : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                }`}
              >
                🔥 מרתון לפני בגרות (95%)
              </button>
            </div>
          )}
        </div>

        {/* Course Pillar Filter */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {courses.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => handleSelectCourse(c.id)}
              className={`rounded-xl px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
                courseId === c.id
                  ? "btn-brand"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {c.shortTitle}
            </button>
          ))}
        </div>

        {/* Dynamic Unit Filter Pills */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {courseUnits.map((info) => {
            const countForUnit = cards.filter((c) => c.unitId === info.id).length;
            const isStageUnit = defaultUnitId === info.id;
            return (
              <button
                key={info.id}
                type="button"
                onClick={() => {
                  setUnit(info.id);
                  setSubFilter("");
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  unit === info.id
                    ? "bg-teal-600 text-white shadow-md shadow-teal-500/25"
                    : isStageUnit
                      ? "border border-brand bg-brand-soft text-brand"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {isStageUnit ? "📍 " : ""}יח׳ {info.id}: {info.shortTitle} ({countForUnit})
              </button>
            );
          })}
        </div>

        {/* Optional Subchapter Filter */}
        {selectedUnitObj && selectedUnitObj.subchapters.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
              סינון לפי תת-פרק (אופציונלי):
            </label>
            <select
              value={subFilter}
              onChange={(e) => setSubFilter(e.target.value)}
              className="max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">כל תתי-הפרקים ביחידה ({unitCards.length} כרטיסיות)</option>
              {selectedUnitObj.subchapters.map((sc) => {
                const cnt = subCardCounts[sc.id] || 0;
                if (hasSubTaggedCardsInUnit && cnt === 0) return null;
                return (
                  <option key={sc.id} value={sc.id}>
                    {sc.id} – {sc.title} ({cnt})
                  </option>
                );
              })}
            </select>
            {subFilter && (
              <button
                type="button"
                onClick={() => setSubFilter("")}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                נקה סינון
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold">
              {subFilter ? `שליטה בתת-פרק ${subFilter}` : "שליטה ביחידה"}: {knownCount}/{scopedCards.length} ({pct}%)
            </span>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyUnknown}
                onChange={(e) => setOnlyUnknown(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              <span>רק מושגים לחזרה</span>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={shuffle}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5" />
              ערבב
            </button>
            <button
              type="button"
              onClick={() => {
                setIdx(0);
                setFlipped(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              התחל מחדש
            </button>
          </div>
        </div>

        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-teal-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </header>

      {loading ? (
        <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white/90 p-8 dark:border-slate-800 dark:bg-[#111c2e]">
          <div className="mx-auto h-4 w-28 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
          <div className="mx-auto h-8 w-3/4 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="mx-auto h-4 w-1/2 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          <div className="flex justify-center gap-3 pt-4">
            <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>
      ) : order.length === 0 ? (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-10 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
          <p className="text-base font-bold text-emerald-800 dark:text-emerald-200">
            {onlyDue
              ? "אין כרטיסיות הממתינות לחזרה היום — כל הכבוד!"
              : onlyUnknown
                ? "כל המושגים בסינון זה סומנו כידועים! 🎉"
                : subFilter
                  ? `אין עדיין כרטיסיות משויכות ישירות לתת-פרק ${subFilter}.`
                  : "אין כרטיסיות ביחידה זו עדיין."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {(onlyDue || onlyUnknown) && (
              <button
                type="button"
                onClick={() => {
                  setOnlyDue(false);
                  setOnlyUnknown(false);
                }}
                className="btn-brand rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                הצג את כל הכרטיסיות ביחידה
              </button>
            )}
            {subFilter && unitCards.length > 0 && (
              <button
                type="button"
                onClick={() => setSubFilter("")}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
              >
                הצג את כל {unitCards.length} הכרטיסיות ביחידה {unit}
              </button>
            )}
          </div>
        </div>
      ) : finished ? (
        <div className="rounded-3xl border border-teal-200 bg-white p-10 text-center shadow-sm dark:border-teal-900 dark:bg-[#111c2e]">
          <p className="text-xl font-extrabold text-slate-900 dark:text-white">סיימת את הסיבוב! 👏</p>
          <p className="mt-2 text-sm text-slate-500">
            השליטה שלך {subFilter ? `בתת-פרק ${subFilter}` : `ביחידה ${unit}`} עומדת על {pct}%.
          </p>
          <button
            type="button"
            onClick={() => {
              setIdx(0);
              setFlipped(false);
            }}
            className="mt-5 rounded-2xl bg-teal-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-teal-700 cursor-pointer"
          >
            סיבוב נוסף
          </button>
        </div>
      ) : (
        current && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>
                כרטיסייה {idx + 1} מתוך {order.length}
              </span>
              <span>לחצו על הכרטיסייה כדי להפוך</span>
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  const ok = await shareToChavrutaChat({
                    playerName: player,
                    kind: "כרטיסיית מושג",
                    subchapterOrUnit: current.subchapterId ? `תת-פרק ${current.subchapterId}` : `יחידה ${current.unitId}`,
                    promptText: current.term,
                  });
                  if (ok) alert("המושג שותף בצ׳אט החברותא!");
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                💬 שתף בצ׳אט החברותא
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className={`group flex min-h-[260px] w-full flex-col items-center justify-center rounded-3xl border p-8 text-center shadow-lg transition-all cursor-pointer ${
                flipped
                  ? "border-teal-300 bg-gradient-to-br from-teal-50 via-white to-sky-50 dark:border-teal-800 dark:from-teal-950/40 dark:via-[#111c2e] dark:to-slate-900"
                  : "border-white/80 bg-white hover:border-teal-200 dark:border-slate-800 dark:bg-[#111c2e]"
              }`}
            >
              <span className="mb-3 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                {flipped
                  ? `הגדרה לבגרות${current.subchapterId ? ` • תת-פרק ${current.subchapterId}` : ""}`
                  : `יחידה ${current.unitId}${current.subchapterId ? ` • תת-פרק ${current.subchapterId}` : ""} • מושג`}
              </span>
              <div className="max-w-xl text-xl font-extrabold leading-relaxed text-slate-900 dark:text-white">
                {flipped ? current.definition : current.term}
              </div>
              {flipped && current.tip && (
                <div className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <Lightbulb className="h-4 w-4 shrink-0" />
                  <span>{current.tip}</span>
                </div>
              )}
            </button>

            {flipped ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                  <span>
                    {scheduler === "fsrs"
                      ? `חזרה חכמה (FSRS • יעד שימור ${formatFsrsRetention(targetRetention)}) — מחשב עקומת שכחה אישית`
                      : "חזרה אקטיבית (SM-2) — שכחתי: 10 דק׳ • קשה: 12 שע׳ • טוב: יומיים • קל: 4 ימים"}
                  </span>
                  {scheduler === "fsrs" && current.fsrs ? (
                    <span className="tabular-nums">
                      יציבות זיכרון: {current.fsrs.stability.toFixed(1)} ימים • קושי: {current.fsrs.difficulty.toFixed(1)}/10
                    </span>
                  ) : current.sm2 ? (
                    <span className="tabular-nums">
                      חזרה קודמת: {formatIntervalLabel(current.sm2.intervalDays)}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SM2_RATINGS.map((r) => {
                    const previewDays =
                      scheduler === "fsrs"
                        ? computeNextFsrs(current.fsrs, r.id, targetRetention).intervalDays
                        : computeNextSm2(current.sm2, r.id).intervalDays;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => void rateCard(r.id)}
                        className={`flex flex-col items-center justify-center rounded-2xl border px-3 py-2.5 text-center transition cursor-pointer ${r.tone}`}
                      >
                        <span className="text-sm font-black">{r.label}</span>
                        <span className="mt-0.5 text-[10px] font-bold opacity-80">
                          {formatIntervalLabel(previewDays, r.id)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="btn-brand inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-black shadow-sm cursor-pointer"
                >
                  <span>הצג הגדרה ודרג שליטה (Space)</span>
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
