"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Eye, RotateCcw, Search, Zap } from "lucide-react";
import { ALL_BAGRUT_TRAPS, type BagrutTrapCard } from "@/lib/bagrut-traps";
import { CELL_COURSE_UNIT_LIST } from "@/lib/cell-course-data";
import { dedupFetchJson, invalidateCache, readCache } from "@/lib/client-cache";
import { scheduleDebouncedCloudSave } from "@/lib/cloud-sync";

interface BagrutTrapsCenterProps {
  player: string;
}

export default function BagrutTrapsCenter({ player }: BagrutTrapsCenterProps) {
  const [, startFilterTransition] = useTransition();
  const [unitFilter, setUnitFilter] = useState<number>(0); // 0 = all
  const [onlyRemaining, setOnlyRemaining] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string>("");

  // Blitz 5 Traps state
  const [blitzCards, setBlitzCards] = useState<BagrutTrapCard[] | null>(null);
  const [blitzIdx, setBlitzIdx] = useState(0);
  const [blitzRevealed, setBlitzRevealed] = useState(false);
  const [blitzMastered, setBlitzMastered] = useState(0);

  const loadTraps = useCallback(async () => {
    const cacheKey = `bagrut_v1:${player}`;
    const cached = readCache<{ trapsDone?: string[] }>(cacheKey);
    if (Array.isArray(cached?.trapsDone)) setDoneIds(new Set(cached.trapsDone));
    try {
      const json = await dedupFetchJson<{ trapsDone?: string[] }>(
        `/api/bagrut?player=${encodeURIComponent(player)}`,
        { cacheKey }
      );
      if (Array.isArray(json.trapsDone)) setDoneIds(new Set(json.trapsDone));
    } catch {
      // ignore
    }
  }, [player]);

  useEffect(() => {
    void loadTraps();
  }, [loadTraps]);

  const toggleTrap = async (trapId: string, nextDone: boolean) => {
    setSavingId(trapId);
    setDoneIds((prev) => {
      const copy = new Set(prev);
      if (nextDone) copy.add(trapId);
      else copy.delete(trapId);
      return copy;
    });
    invalidateCache(`bagrut_v1:${player}`);
    try {
      const res = await scheduleDebouncedCloudSave(
        `trap:${player}:${trapId}`,
        "/api/bagrut",
        { action: "toggle_trap", playerName: player, trapId, done: nextDone },
        { delayMs: 800 }
      );
      if (res && res.ok) {
        const json = await res.json();
        if (Array.isArray(json.trapsDone)) setDoneIds(new Set(json.trapsDone));
      }
    } finally {
      setSavingId("");
    }
  };

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return ALL_BAGRUT_TRAPS.filter((t) => {
      if (unitFilter > 0 && t.unitId !== unitFilter) return false;
      if (onlyRemaining && doneIds.has(t.id)) return false;
      if (q && !`${t.raw} ${t.unitTitle} ${t.commonMistake} ${t.accurateRubric}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [unitFilter, onlyRemaining, doneIds, deferredQuery]);

  const startBlitz5 = () => {
    const pool = filtered.length >= 5 ? filtered : ALL_BAGRUT_TRAPS.filter((t) => !doneIds.has(t.id));
    const source = pool.length >= 5 ? pool : ALL_BAGRUT_TRAPS;
    const picked = [...source].sort(() => Math.random() - 0.5).slice(0, 5);
    setBlitzCards(picked);
    setBlitzIdx(0);
    setBlitzRevealed(false);
    setBlitzMastered(0);
  };

  const pctDone = Math.round((doneIds.size / (ALL_BAGRUT_TRAPS.length || 59)) * 100);

  // Active 5-Trap Blitz overlay card
  if (blitzCards) {
    const finished = blitzIdx >= blitzCards.length;
    const card = blitzCards[blitzIdx];

    if (finished) {
      return (
        <div className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-xs dark:border-emerald-800/60 dark:bg-[#111b2e]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-xl font-black text-slate-900 dark:text-white">סיימת בזק 5 מוקשים!</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            הפנמת <strong className="text-emerald-600 tabular-nums">{blitzMastered}/5</strong> מוקשי בגרות — נשמר אוטומטית בענן.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={startBlitz5}
              className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>עוד בזק 5 מוקשים</span>
            </button>
            <button
              type="button"
              onClick={() => setBlitzCards(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold dark:border-slate-700 cursor-pointer"
            >
              חזרה לכל 59 המוקשים
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-3xl border border-amber-300/80 bg-white p-6 shadow-sm dark:border-amber-700/60 dark:bg-[#111b2e]">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-amber-800 dark:text-amber-200">
            <Zap className="h-3.5 w-3.5" />
            <span>בזק 5 מוקשים • {blitzIdx + 1} / 5</span>
          </span>
          <button
            type="button"
            onClick={() => setBlitzCards(null)}
            className="text-slate-500 hover:underline cursor-pointer"
          >
            צא מהבזק
          </button>
        </div>

        <div className="mt-4 text-xs font-bold text-brand">
          יחידה {card.unitId}: {card.unitTitle}
        </div>

        <div className="mt-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/60 dark:bg-rose-950/25">
          <div className="text-[11px] font-black text-rose-700 dark:text-rose-300">❌ הטעות הנפוצה (נסה לנסח נכון בראש):</div>
          <p className="mt-1 text-sm font-bold leading-relaxed text-slate-900 dark:text-white">{card.commonMistake}</p>
        </div>

        {!blitzRevealed ? (
          <button
            type="button"
            onClick={() => setBlitzRevealed(true)}
            className="btn-brand mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black cursor-pointer"
          >
            <Eye className="h-4 w-4" />
            <span>חשוף ניסוח מחוון מדויק</span>
          </button>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/25">
              <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">✅ ניסוח מחוון מדויק לבגרות 043381:</div>
              <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">{card.accurateRubric}</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setBlitzRevealed(false);
                  setBlitzIdx((i) => i + 1);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>עוד חזרה</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await toggleTrap(card.id, true);
                  setBlitzMastered((m) => m + 1);
                  setBlitzRevealed(false);
                  setBlitzIdx((i) => i + 1);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white hover:bg-emerald-700 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>הפנמתי! הבא</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + Progress + Blitz CTA */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <span>מרכז מוקשי בגרות ({ALL_BAGRUT_TRAPS.length} מוקשים)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              טעות נפוצה מול ניסוח מחוון מדויק מתוך קורס התא — הסימון &ldquo;הפנמתי&rdquo; נשמר בענן.
            </p>
          </div>
          <button
            type="button"
            onClick={startBlitz5}
            className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black cursor-pointer"
          >
            <Zap className="h-4 w-4" />
            <span>בזק 5 מוקשים</span>
          </button>
        </div>

        <div className="mt-4 space-y-1">
          <div className="flex justify-between text-xs font-bold">
            <span>התקדמות הפנמה</span>
            <span className="text-emerald-600 tabular-nums">
              {doneIds.size} / {ALL_BAGRUT_TRAPS.length} ({pctDone}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600 transition-all duration-300"
              style={{ width: `${pctDone}%` }}
            />
          </div>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            value={unitFilter}
            onChange={(e) => {
              const v = Number(e.target.value);
              startFilterTransition(() => setUnitFilter(v));
            }}
            aria-label="סנן מוקשים לפי יחידה"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
          >
            <option value={0}>כל 12 היחידות ({ALL_BAGRUT_TRAPS.length})</option>
            {CELL_COURSE_UNIT_LIST.map((u) => (
              <option key={u.unitId} value={u.unitId}>
                יחידה {u.unitId}: {u.title} ({u.bagrutTraps.length})
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute right-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="חפש מוקש (לדוג׳: אוסמוזה, ATP, שחבור)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-xs focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-950">
            <input
              type="checkbox"
              checked={onlyRemaining}
              onChange={(e) => {
                const c = e.target.checked;
                startFilterTransition(() => setOnlyRemaining(c));
              }}
              className="accent-emerald-600"
            />
            <span>רק שטרם הופנמו</span>
          </label>

          {(unitFilter > 0 || onlyRemaining || query.trim().length > 0) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                startFilterTransition(() => {
                  setUnitFilter(0);
                  setOnlyRemaining(false);
                });
              }}
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200 cursor-pointer"
            >
              נקה סינון
            </button>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((trap) => {
          const isDone = doneIds.has(trap.id);
          return (
            <article
              key={trap.id}
              className={`cv-auto flex flex-col justify-between rounded-2xl border p-4 shadow-xs transition ${
                isDone
                  ? "border-emerald-300/80 bg-emerald-50/40 dark:border-emerald-800/60 dark:bg-emerald-950/20"
                  : "border-slate-200 bg-white dark:border-white/10 dark:bg-[#111b2e]"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-extrabold text-brand">
                    יחידה {trap.unitId}: {trap.unitTitle}
                  </span>
                  <button
                    type="button"
                    disabled={savingId === trap.id}
                    onClick={() => void toggleTrap(trap.id, !isDone)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                      isDone
                        ? "border-emerald-500 bg-emerald-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isDone ? "הופנם" : "הפנמתי"}</span>
                  </button>
                </div>

                <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 px-3 py-2 text-xs dark:border-rose-900/50 dark:bg-rose-950/25">
                  <div className="text-[10px] font-black text-rose-700 dark:text-rose-300">❌ טעות נפוצה</div>
                  <p className="mt-0.5 leading-relaxed text-slate-800 dark:text-slate-100">{trap.commonMistake}</p>
                </div>

                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/25">
                  <div className="text-[10px] font-black text-emerald-700 dark:text-emerald-300">✅ ניסוח מחוון מדויק</div>
                  <p className="mt-0.5 leading-relaxed text-slate-800 dark:text-slate-100">{trap.accurateRubric}</p>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
          לא נמצאו מוקשים תואמים לסינון הנוכחי.
        </div>
      )}
    </div>
  );
}
