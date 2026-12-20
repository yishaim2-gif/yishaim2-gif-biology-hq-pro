"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Gauge,
  Loader2,
  Play,
  Printer,
  RefreshCw,
  Settings2,
} from "lucide-react";
import {
  CAMPUS_STUDY_SPECS,
  computePaceMetrics,
  DEFAULT_STUDY_PATH_CONFIG,
  printStudyPathHtml,
  type SavedStudyPlan,
  type StudyPathConfig,
} from "@/lib/study-path";
import { emitProgressChanged, PROGRESS_CHANGED_EVENT } from "@/lib/progress";
import { dedupFetchJson, readCache, writeCache } from "@/lib/client-cache";
import { normalizeHebrewDateString } from "@/lib/hebrew-date";
import type { PlayerStageEntry } from "@/types/app";
import MiniGuideBanner from "./MiniGuideBanner";

interface MyStudyPathModuleProps {
  player: string;
  playerStage: PlayerStageEntry | null;
  onStartSubchapter?: (unitId: number, subchapterId: string) => void;
}

export default function MyStudyPathModule({
  player,
  playerStage,
  onStartSubchapter,
}: MyStudyPathModuleProps) {
  const [plan, setPlan] = useState<SavedStudyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cloudSavedMsg, setCloudSavedMsg] = useState("");
  const [draftCfg, setDraftCfg] = useState<StudyPathConfig>(DEFAULT_STUDY_PATH_CONFIG);

  const cacheKey = `study_plan_v1:${player}`;

  const loadPlan = useCallback(async (forceFresh = false) => {
    const cached = !forceFresh ? readCache<{ plan?: SavedStudyPlan }>(cacheKey) : null;
    if (cached?.plan) {
      setPlan(cached.plan);
      setDraftCfg(cached.plan.config);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const json = await dedupFetchJson<{ plan?: SavedStudyPlan }>(
        `/api/study-plan?player=${encodeURIComponent(player)}`,
        { cacheKey, forceFresh }
      );
      if (json.plan) {
        setPlan(json.plan);
        setDraftCfg(json.plan.config);
      }
    } catch {
      // keep cached plan if offline
    } finally {
      setLoading(false);
    }
  }, [player, cacheKey]);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  useEffect(() => {
    const onGlobalChange = (e: Event) => {
      const detail = (e as CustomEvent<{ reason?: string }>).detail;
      if (detail?.reason === "study_plan_self") return;
      void loadPlan();
    };
    window.addEventListener(PROGRESS_CHANGED_EVENT, onGlobalChange);
    return () => window.removeEventListener(PROGRESS_CHANGED_EVENT, onGlobalChange);
  }, [loadPlan]);

  const doneSet = useMemo(() => new Set(plan?.doneIds || []), [plan?.doneIds]);

  const pace = useMemo(
    () => (plan ? computePaceMetrics(plan.sessions, doneSet) : null),
    [plan, doneSet]
  );

  // Pick Today's Task session (exact today, or next upcoming uncompleted session)
  const todaySession = useMemo(() => {
    if (!plan || !pace) return null;
    const exact = plan.sessions.find((s) => s.dateIso === pace.todayIso);
    if (exact && exact.items.some((it) => !doneSet.has(it.id))) return exact;
    return (
      plan.sessions.find((s) => s.items.some((it) => !doneSet.has(it.id))) ||
      exact ||
      plan.sessions[0] ||
      null
    );
  }, [plan, pace, doneSet]);

  const flashCloudSaved = (msg = "נשמר בענן") => {
    setCloudSavedMsg(msg);
    window.setTimeout(() => setCloudSavedMsg(""), 2500);
  };

  const toggleItem = async (itemId: string, nextDone: boolean) => {
    if (!plan) return;
    // Optimistic update
    setPlan((prev) => {
      if (!prev) return prev;
      const set = new Set(prev.doneIds);
      if (nextDone) set.add(itemId);
      else set.delete(itemId);
      return { ...prev, doneIds: Array.from(set) };
    });
    const res = await fetch("/api/study-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_item", playerName: player, itemId, done: nextDone }),
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.plan) writeCache(cacheKey, { plan: json.plan });
      flashCloudSaved("נשמר בענן");
    }
    emitProgressChanged({ player, reason: "study_plan_self" });
  };

  const saveOrRecalc = async (action: "save_config" | "recalculate_from_today") => {
    setBusy(true);
    try {
      const cfg =
        action === "recalculate_from_today" && !settingsOpen
          ? { ...draftCfg, startSubchapterId: playerStage?.subchapterId || draftCfg.startSubchapterId }
          : draftCfg;
      const res = await fetch("/api/study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, playerName: player, config: cfg }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.plan) {
          setPlan(json.plan);
          setDraftCfg(json.plan.config);
          writeCache(cacheKey, { plan: json.plan });
          setSettingsOpen(false);
          flashCloudSaved(action === "save_config" ? "היעד והשעות נשמרו בענן" : "חושב מחדש ונשמר בענן");
          emitProgressChanged({ player, reason: "study_plan_self" });
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading || !plan || !pace) {
    return null;
  }

  const paceMeta =
    pace.status === "ahead"
      ? { label: "מקדים את הקצב! 🔥", cls: "border-emerald-300 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200" }
      : pace.status === "on_track"
        ? { label: "בקצב מצוין ✅", cls: "border-sky-300 bg-sky-500/15 text-sky-800 dark:text-sky-200" }
        : { label: "כדאי להאיץ קצת ⚡", cls: "border-amber-300 bg-amber-500/15 text-amber-900 dark:text-amber-200" };

  return (
    <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
      <MiniGuideBanner
        storageKey="biohq_guide_studypath"
        title="מסלול העבודה האישי עד ר״ח אדר א"
        tips={[
          "הלוח מתחיל אוטומטית מהשלב השמור שלך ומחלק את שאלות קמפוס IL (יחידות 3–12) פרופורציונלית לפי ימי ג׳, ד׳ וה׳.",
          "לחצו ״יעד ושעות״ כדי לעדכן את תאריך היעד או שעות הלימוד, ו״חשב מחדש מהיום״ בכל פעם שהקצב משתנה.",
          "סימון ״בוצע״ בכל המטלות של תת-פרק מסנכרן אוטומטית את האחוז הכולל שלך בכותרת, במסך הבית ובטבלת הקבוצה.",
        ]}
      />
      {/* Always-visible "המטלה שלי להיום" Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-black text-brand">
              <CalendarCheck className="h-3.5 w-3.5" />
              <span>המטלה שלי להיום • מסלול העבודה שלי</span>
            </span>
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${paceMeta.cls}`}>
              <Gauge className="h-3 w-3" />
              <span>{paceMeta.label}</span>
            </span>
            {cloudSavedMsg && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                <Check className="h-3 w-3" />
                <span>{cloudSavedMsg}</span>
              </span>
            )}
          </div>
          {todaySession && (
            <p className="mt-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              {todaySession.weekdayLabel} • {normalizeHebrewDateString(todaySession.hebrewDate)} ({todaySession.dateIso}) —{" "}
              <span className="text-brand">{todaySession.totalQuestions} שאלות קמפוס IL</span> ({todaySession.hours} שע׳)
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveOrRecalc("recalculate_from_today")}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 text-brand" />}
            <span>חשב מחדש מהיום</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>יעד ושעות</span>
          </button>
          <button
            type="button"
            onClick={() => printStudyPathHtml(player, plan.config, plan.sessions, doneSet)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>הדפס PDF</span>
          </button>
        </div>
      </div>

      {/* Pace Progress Bar */}
      <div className="space-y-1">
        <div className="flex flex-wrap justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
          <span>הושלמו: {pace.doneQ} / {pace.totalQ} שאלות ({pace.pct}%)</span>
          <span>יעד עד היום: {pace.expectedQ} שאלות • סיום: {plan.config.lastStudyDateIso} (ר״ח אדר א תשפ״ז: {plan.config.targetDateIso})</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600 transition-all duration-500"
            style={{ width: `${pace.pct}%` }}
          />
        </div>
      </div>

      {/* Today's Actionable Items */}
      {todaySession && (
        <div className="grid gap-2 sm:grid-cols-2">
          {todaySession.items.map((it) => {
            const checked = doneSet.has(it.id);
            return (
              <div
                key={it.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-xs ${
                  checked
                    ? "border-emerald-300/80 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/20"
                    : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50"
                }`}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => void toggleItem(it.id, e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-600"
                  />
                  <span className={`min-w-0 ${checked ? "line-through opacity-70" : ""}`}>
                    <strong className="text-slate-900 dark:text-white">
                      {it.subchapterId}{it.partLabel ? ` (${it.partLabel})` : ""} — {it.title}
                    </strong>
                    <span className="mr-1.5 inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {it.questionCount} שאלות
                      {it.kind === "exam" ? " • מבחן" : it.kind === "unseen" ? " • אנסין" : it.kind === "final_exam" ? " • מבחן סיום" : ""}
                    </span>
                  </span>
                </label>
                {onStartSubchapter && (
                  <button
                    type="button"
                    onClick={() => onStartSubchapter(it.unitId, it.subchapterId)}
                    title="קפוץ לתרגול"
                    className="shrink-0 rounded-lg bg-brand-soft p-1.5 text-brand hover:opacity-80 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Editable Target Date & Tue/Wed/Thu Hours Panel */}
      {settingsOpen && (
        <div className="grid gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs sm:grid-cols-2 lg:grid-cols-3 dark:border-indigo-800/60 dark:bg-indigo-950/20">
          <label className="space-y-1 font-bold">
            <span>התחלה מתת-פרק:</span>
            <select
              value={draftCfg.startSubchapterId}
              onChange={(e) => setDraftCfg((c) => ({ ...c, startSubchapterId: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            >
              {CAMPUS_STUDY_SPECS.map((s) => (
                <option key={s.subchapterId} value={s.subchapterId}>
                  {s.subchapterId} — {s.title} ({s.questions} שא׳)
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 font-bold">
            <span>תאריך יעד (ר״ח אדר א תשפ״ז):</span>
            <input
              type="date"
              value={draftCfg.targetDateIso}
              onChange={(e) => setDraftCfg((c) => ({ ...c, targetDateIso: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="space-y-1 font-bold">
            <span>יום לימוד אחרון:</span>
            <input
              type="date"
              value={draftCfg.lastStudyDateIso}
              onChange={(e) => setDraftCfg((c) => ({ ...c, lastStudyDateIso: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="space-y-1 font-bold">
            <span>יום ג׳ (שעות • ברירת מחדל 2 / 50%):</span>
            <input
              type="number"
              min={0}
              max={8}
              step={0.5}
              value={draftCfg.tueHours}
              onChange={(e) => setDraftCfg((c) => ({ ...c, tueHours: Number(e.target.value) }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="space-y-1 font-bold">
            <span>יום ד׳ (שעות • ברירת מחדל 1 / 25%):</span>
            <input
              type="number"
              min={0}
              max={8}
              step={0.5}
              value={draftCfg.wedHours}
              onChange={(e) => setDraftCfg((c) => ({ ...c, wedHours: Number(e.target.value) }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <label className="space-y-1 font-bold">
            <span>יום ה׳ (שעות • ברירת מחדל 1 / 25%):</span>
            <input
              type="number"
              min={0}
              max={8}
              step={0.5}
              value={draftCfg.thuHours}
              onChange={(e) => setDraftCfg((c) => ({ ...c, thuHours: Number(e.target.value) }))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="rounded-xl border border-slate-300 px-3.5 py-1.5 font-bold cursor-pointer"
            >
              ביטול
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveOrRecalc("save_config")}
              className="btn-brand rounded-xl px-4 py-1.5 font-black cursor-pointer"
            >
              שמור וצור מסלול מחדש
            </button>
          </div>
        </div>
      )}

      {/* Expand/Collapse Full Schedule Table */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 py-2 text-xs font-extrabold text-slate-700 hover:border-brand dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200 cursor-pointer"
      >
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        <span>{expanded ? "הסתר את כל מסלול העבודה" : `הצג את כל מסלול העבודה (${plan.sessions.length} ימי לימוד)`}</span>
      </button>

      {expanded && (
        <div className="max-h-[420px] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-right text-xs">
            <thead className="sticky top-0 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <tr>
                <th className="px-3 py-2 font-black">תאריך לועזי / עברי</th>
                <th className="px-3 py-2 font-black">שעות</th>
                <th className="px-3 py-2 font-black">תתי-פרקים ומשימות (סמן בוצע)</th>
                <th className="px-3 py-2 font-black">סה״כ</th>
              </tr>
            </thead>
            <tbody>
              {plan.sessions.map((s) => (
                <tr
                  key={s.id}
                  className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${
                    s.dateIso === pace.todayIso ? "bg-brand-soft/40" : ""
                  }`}
                >
                  <td className="whitespace-nowrap px-3 py-2.5 align-top">
                    <div className="font-black text-slate-900 dark:text-white">{s.weekdayLabel} • {s.dateIso}</div>
                    <div className="text-[11px] text-slate-500">{normalizeHebrewDateString(s.hebrewDate)}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 align-top text-[11px] font-bold">
                    {s.hours} שע׳ ({s.sharePct}%)
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="space-y-1">
                      {s.items.map((it) => {
                        const checked = doneSet.has(it.id);
                        return (
                          <label key={it.id} className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => void toggleItem(it.id, e.target.checked)}
                              className="h-3.5 w-3.5 accent-emerald-600"
                            />
                            <span className={checked ? "line-through opacity-60" : ""}>
                              <strong>{it.subchapterId}{it.partLabel ? ` (${it.partLabel})` : ""}</strong> {it.title} — {it.questionCount} שא׳
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-top font-black text-brand tabular-nums">
                    {s.totalQuestions}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
