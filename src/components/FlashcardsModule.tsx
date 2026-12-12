"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Layers, Lightbulb, RotateCcw, Shuffle, X } from "lucide-react";
import { CAMPUS_IL_UNITS, CORE_AND_DEEPENING_COURSES, CourseId, CurriculumCourse, CurriculumUnit } from "@/lib/curriculum";

interface Card {
  id: string;
  unitId: number;
  term: string;
  definition: string;
  tip?: string;
  source: string;
  known: boolean;
  seen: boolean;
}

export default function FlashcardsModule({
  player,
  courses = CORE_AND_DEEPENING_COURSES,
  units = CAMPUS_IL_UNITS,
  defaultCourseId,
  defaultUnitId,
  stageLabel,
}: {
  player: string;
  courses?: CurriculumCourse[];
  units?: CurriculumUnit[];
  defaultCourseId?: CourseId;
  defaultUnitId?: number;
  stageLabel?: string;
}) {
  const [cards, setCards] = useState<Card[]>([]);
  const [courseId, setCourseId] = useState<CourseId>(defaultCourseId || "cell");
  const [unit, setUnit] = useState<number>(defaultUnitId || 4);
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (defaultCourseId) setCourseId(defaultCourseId);
    if (defaultUnitId) setUnit(defaultUnitId);
  }, [defaultCourseId, defaultUnitId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/flashcards?player=${encodeURIComponent(player)}`);
      const json = await res.json();
      setCards(json.cards || []);
    } finally {
      setLoading(false);
    }
  }, [player]);

  useEffect(() => {
    void load();
  }, [load]);

  const courseUnits = useMemo(
    () => units.filter((u) => u.courseId === courseId),
    [units, courseId]
  );

  const handleSelectCourse = (cid: CourseId) => {
    setCourseId(cid);
    const first = units.find((u) => u.courseId === cid);
    if (first) setUnit(first.id);
  };

  const pool = useMemo(
    () => cards.filter((c) => c.unitId === unit && (!onlyUnknown || !c.known)),
    [cards, unit, onlyUnknown]
  );

  const poolKey = pool.map((c) => c.id).join(",");
  useEffect(() => {
    setOrder(pool.map((c) => c.id));
    setIdx(0);
    setFlipped(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, onlyUnknown, cards.length]);

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const current = order[idx] ? byId.get(order[idx]) : undefined;
  const unitCards = cards.filter((c) => c.unitId === unit);
  const knownCount = unitCards.filter((c) => c.known).length;
  const pct = unitCards.length ? Math.round((knownCount / unitCards.length) * 100) : 0;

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

  const mark = async (known: boolean) => {
    if (!current) return;
    setCards((prev) => prev.map((c) => (c.id === current.id ? { ...c, known, seen: true } : c)));
    void fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName: player, cardId: current.id, known }),
    });
    setFlipped(false);
    setTimeout(() => setIdx((i) => Math.min(i + 1, order.length)), 120);
  };

  const finished = order.length > 0 && idx >= order.length;
  void poolKey;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="rounded-3xl border border-white/70 bg-white/80 p-6 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-[#111c2e]">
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
          {stageLabel && (
            <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-extrabold text-brand">
              📍 השלב שלך: {stageLabel}
            </span>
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
                onClick={() => setUnit(info.id)}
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-bold">
              שליטה ביחידה: {knownCount}/{unitCards.length} ({pct}%)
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
            {onlyUnknown ? "כל המושגים ביחידה זו סומנו כידועים! 🎉" : "אין כרטיסיות ביחידה זו עדיין."}
          </p>
        </div>
      ) : finished ? (
        <div className="rounded-3xl border border-teal-200 bg-white p-10 text-center shadow-sm dark:border-teal-900 dark:bg-[#111c2e]">
          <p className="text-xl font-extrabold text-slate-900 dark:text-white">סיימת את הסיבוב! 👏</p>
          <p className="mt-2 text-sm text-slate-500">
            השליטה שלך ביחידה {unit} עומדת על {pct}%.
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
                {flipped ? "הגדרה לבגרות" : `יחידה ${current.unitId} • מושג`}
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

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => mark(false)}
                className="flex items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 py-3.5 text-sm font-extrabold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
              >
                <X className="h-5 w-5" />
                צריך חזרה
              </button>
              <button
                type="button"
                onClick={() => mark(true)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 cursor-pointer"
              >
                <Check className="h-5 w-5" />
                ידעתי!
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
