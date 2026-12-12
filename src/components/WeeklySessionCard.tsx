"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  CheckSquare,
  Clock,
  Edit3,
  ExternalLink,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { BootstrapData } from "@/types/app";
import { WEEKLY_ROUTINE_TEMPLATES, WeeklyStudySlot } from "@/lib/curriculum";
import { useUiFeedback } from "./UiFeedback";
import DailyLogAndQuizModal from "./DailyLogAndQuizModal";

interface WeeklySessionCardProps {
  data: BootstrapData;
  player: string;
  onStartUnit: (unitId: number, subchapterId?: string) => void;
  onNavigateTab: (tab: "summaries" | "tutor" | "practice") => void;
  onDataChanged: () => Promise<void>;
}

const DAY_NAMES = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "יום שישי"];
const STRIP_DAYS = [
  { dow: 0, label: "א׳" },
  { dow: 1, label: "ב׳" },
  { dow: 2, label: "ג׳ (2ש׳)" },
  { dow: 3, label: "ד׳ (1ש׳)" },
  { dow: 4, label: "ה׳ (1.5ש׳)" },
  { dow: 5, label: "ו׳" },
];

function playSoftBell(muted: boolean) {
  if (muted) return;
  try {
    if (localStorage.getItem("biohq_fx_muted") === "1") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 587.33;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio block
  }
}

function startOfWeekIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().slice(0, 10);
}

export default function WeeklySessionCard({
  data,
  player,
  onStartUnit,
  onNavigateTab,
  onDataChanged,
}: WeeklySessionCardProps) {
  const { toast } = useUiFeedback();
  const routine =
    data.weeklyRoutine && data.weeklyRoutine.slots?.length > 0
      ? data.weeklyRoutine
      : WEEKLY_ROUTINE_TEMPLATES.group;
  const slots = routine.slots;

  const [slotId, setSlotId] = useState<string>(slots[0].id);
  const slot: WeeklyStudySlot = useMemo(() => {
    const dow = new Date().getDay();
    return slots.find((s) => s.id === slotId) || slots.find((s) => s.dayOfWeek === dow) || slots[0];
  }, [slots, slotId]);

  const [pomodoroMode, setPomodoroMode] = useState<"full" | "pomo25">("full");
  const targetMinutes = useMemo(() => {
    const base = pomodoroMode === "pomo25" ? 25 : slot.durationMinutes;
    return data.curriculumConfig?.busyExamShield ? Math.max(15, Math.round(base * 0.5)) : base;
  }, [pomodoroMode, slot.durationMinutes, data.curriculumConfig?.busyExamShield]);

  const [secondsLeft, setSecondsLeft] = useState(targetMinutes * 60);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [editingRoutine, setEditingRoutine] = useState(false);
  const [draftSlots, setDraftSlots] = useState<WeeklyStudySlot[]>(slots);
  const [savingRoutine, setSavingRoutine] = useState(false);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [streakFreezeUsed, setStreakFreezeUsed] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      setMuted(localStorage.getItem("biohq_timer_muted") === "1");
      const monthKey = new Date().toISOString().slice(0, 7);
      setStreakFreezeUsed(localStorage.getItem(`biohq_freeze_${player}_${monthKey}`) === "1");
    } catch {
      // ignore
    }
  }, [player]);

  useEffect(() => {
    setDraftSlots(slots);
  }, [slots]);

  useEffect(() => {
    setRunning(false);
    setSecondsLeft(targetMinutes * 60);
  }, [slot.id, targetMinutes]);

  useEffect(() => {
    if (!running) return;
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playSoftBell(muted);
          toast("הסשן הסתיים! זמן מעולה לתעד 'מה למדתי היום?' ולעשות בוחן מיידי 🎉", "success");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [running, muted, toast]);

  const activeCourseId =
    data.playerStage?.courseId || data.curriculumConfig?.activeCourseId || data.courses[0]?.id || "cell";
  const activeCourse = data.courses.find((c) => c.id === activeCourseId) || data.courses[0];

  // Dynamically find subchapters across active course OR full syllabus (no <= 12 cap!)
  const activeCourseSubchapters = useMemo(() => {
    const courseUnits = data.units.filter((u) => u.courseId === activeCourseId);
    const list = courseUnits.length > 0 ? courseUnits : data.units;
    return list.flatMap((u) => u.subchapters.map((s) => ({ unitId: u.id, id: s.id, title: s.title })));
  }, [data.units, activeCourseId]);

  const myNextSubchapter = useMemo(() => {
    const savedSubId = data.playerStage?.subchapterId;
    if (savedSubId && !(data.subchapterDoneBy[savedSubId] || []).includes(player)) {
      const fromActive = activeCourseSubchapters.find((sc) => sc.id === savedSubId);
      if (fromActive) return fromActive;
      for (const u of data.units) {
        const sc = (u.subchapters || []).find((s) => s.id === savedSubId);
        if (sc) return { unitId: u.id, id: sc.id, title: sc.title };
      }
    }
    return (
      activeCourseSubchapters.find((sc) => !(data.subchapterDoneBy[sc.id] || []).includes(player)) ||
      activeCourseSubchapters[0] || { unitId: 5, id: "5.1", title: "גליקוליזה" }
    );
  }, [activeCourseSubchapters, data.playerStage?.subchapterId, data.subchapterDoneBy, data.units, player]);

  const peerPositions = useMemo(() => {
    return data.players.map((pName) => {
      const doneList = activeCourseSubchapters.filter((sc) =>
        (data.subchapterDoneBy[sc.id] || []).includes(pName)
      );
      const nextSub = activeCourseSubchapters.find(
        (sc) => !(data.subchapterDoneBy[sc.id] || []).includes(pName)
      );
      const savedStageText = data.playerStages?.[pName]?.stageText;
      const pct = Math.round((doneList.length / Math.max(1, activeCourseSubchapters.length)) * 100);
      return {
        name: pName,
        doneCount: doneList.length,
        total: activeCourseSubchapters.length,
        remainingCount: Math.max(0, activeCourseSubchapters.length - doneList.length),
        currentPos: savedStageText || (nextSub ? nextSub.id : `סיום ${activeCourse?.shortTitle || "הקורס"}!`),
        pct,
      };
    });
  }, [activeCourseSubchapters, data.players, data.playerStages, data.subchapterDoneBy, activeCourse]);

  const myPeerStats = peerPositions.find((p) => p.name === player) || peerPositions[0];

  // Dynamic pace calculation toward next milestone / Bagrut target
  const recommendedPerWeek = useMemo(() => {
    const remaining = myPeerStats?.remainingCount || 0;
    if (remaining <= 0) return 0;
    return Math.max(1, Math.min(8, Math.ceil(remaining / 10)));
  }, [myPeerStats?.remainingCount]);

  // Weekly logged minutes & consistency streak
  const weekStart = startOfWeekIso();
  const myLogs = useMemo(
    () => (data.studyLogs || []).filter((l) => l.playerName === player),
    [data.studyLogs, player]
  );
  const loggedMinutesThisWeek = useMemo(
    () => myLogs.filter((l) => l.dateIso >= weekStart).reduce((s, l) => s + l.minutesStudied, 0),
    [myLogs, weekStart]
  );
  const weeklyGoalMinutes = useMemo(() => {
    const raw = slots.reduce((s, x) => s + x.durationMinutes, 0);
    return data.curriculumConfig?.busyExamShield ? Math.round(raw * 0.5) : raw;
  }, [slots, data.curriculumConfig?.busyExamShield]);
  const weeklyRingPct = Math.min(100, Math.round((loggedMinutesThisWeek / Math.max(1, weeklyGoalMinutes)) * 100));

  const studyWeeksStreak = useMemo(() => {
    const uniqueDates = Array.from(new Set(myLogs.map((l) => l.dateIso)));
    return Math.max(uniqueDates.length > 0 ? 1 : 0, Math.min(24, uniqueDates.length + (streakFreezeUsed ? 1 : 0)));
  }, [myLogs, streakFreezeUsed]);

  const recentPeerLogs = useMemo(() => (data.studyLogs || []).slice(0, 4), [data.studyLogs]);

  const handleSwitchTemplate = async (templateId: "group" | "breaks") => {
    setSavingRoutine(true);
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_routine", templateId }),
      });
      if (res.ok) {
        await onDataChanged();
        setSlotId(WEEKLY_ROUTINE_TEMPLATES[templateId].slots[0].id);
        toast(
          templateId === "group"
            ? "הופעלה תוכנית הליבה: שלישי 120ד׳ • רביעי 60ד׳ • חמישי 90ד׳"
            : "הוחלף למצב קליל לימי עומס",
          "success"
        );
      }
    } finally {
      setSavingRoutine(false);
    }
  };

  const handleToggleBusyShield = async () => {
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_busy_shield" }),
    });
    if (res.ok) {
      await onDataChanged();
      toast(
        !data.curriculumConfig?.busyExamShield
          ? "הופעל מגן 'שבוע עמוס במבחנים' (היעדים השבועיים קוצצו ב-50%)"
          : "בוטל מגן השבוע העמוס — חזרנו לקצב המלא!",
        "info"
      );
    }
  };

  const handleSaveCustomRoutine = async () => {
    setSavingRoutine(true);
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_routine",
          templateId: "custom",
          weeklyRoutine: { templateId: "custom", slots: draftSlots },
        }),
      });
      if (res.ok) {
        setEditingRoutine(false);
        await onDataChanged();
        toast("שגרת הלמידה האישית נשמרה!", "success");
      }
    } finally {
      setSavingRoutine(false);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      localStorage.setItem("biohq_timer_muted", next ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const toggleStreakFreeze = () => {
    if (streakFreezeUsed) return;
    setStreakFreezeUsed(true);
    try {
      const monthKey = new Date().toISOString().slice(0, 7);
      localStorage.setItem(`biohq_freeze_${player}_${monthKey}`, "1");
    } catch {
      // ignore
    }
    toast("הופעל הקפאת רצף חודשית! הרצף שלך מוגן ❄️", "success");
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const timerProgress = Math.max(0, Math.min(1, secondsLeft / Math.max(1, targetMinutes * 60)));
  const svgCirc = 2 * Math.PI * 26;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Weekly Schedule (Tue 120m / Wed 60m / Thu 90m) + Timer + Daily Log CTA */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-[#111b2e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold">
                <CalendarCheck className="h-4 w-4 text-brand" />
                <span>תוכנית שבועית (שלישי שעתיים • רביעי שעה • חמישי שעה וחצי)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                יעד שבועי: <strong className="tabular-nums">{weeklyGoalMinutes}</strong> דק׳ • בסיום כל לימוד לחצו על תיעוד ← בוחן מיידי
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={savingRoutine}
                onClick={() => void handleSwitchTemplate("group")}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                  routine.templateId === "group" || routine.templateId === "extended"
                    ? "btn-brand"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                }`}
              >
                ג׳/ד׳/ה׳ רגיל (4.5 ש׳)
              </button>
              <button
                type="button"
                disabled={savingRoutine}
                onClick={() => void handleSwitchTemplate("breaks")}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                  routine.templateId === "breaks"
                    ? "btn-brand"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                }`}
              >
                מצב קצר
              </button>
              <button
                type="button"
                onClick={() => void handleToggleBusyShield()}
                title="הפעל/בטל מגן שבוע עמוס במבחנים (-50%)"
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                  data.curriculumConfig?.busyExamShield
                    ? "bg-amber-500 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-400 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                }`}
              >
                <Shield className="h-3 w-3" />
                <span>שבוע עמוס</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingRoutine((v) => !v)}
                title="ערוך ימים ודקות"
                className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive Weekly Strip Sun–Fri */}
          <div className="mt-3 grid grid-cols-6 gap-1.5">
            {STRIP_DAYS.map((d) => {
              const matchedSlot = slots.find((s) => s.dayOfWeek === d.dow);
              const isToday = new Date().getDay() === d.dow;
              const isSelected = matchedSlot && matchedSlot.id === slot.id;
              return (
                <button
                  key={d.dow}
                  type="button"
                  disabled={!matchedSlot}
                  onClick={() => matchedSlot && setSlotId(matchedSlot.id)}
                  className={`rounded-xl border px-1.5 py-1.5 text-center text-[10px] font-extrabold transition ${
                    isSelected
                      ? "btn-brand border-transparent cursor-pointer"
                      : matchedSlot
                        ? "border-teal-200 bg-teal-50/70 text-teal-900 hover:border-brand dark:border-teal-800/60 dark:bg-teal-950/30 dark:text-teal-200 cursor-pointer"
                        : "border-slate-200/60 bg-slate-50/40 text-slate-400 dark:border-slate-800 dark:bg-slate-900/30"
                  } ${isToday ? "ring-2 ring-amber-400/70" : ""}`}
                >
                  <div>{d.label}</div>
                  {matchedSlot && (
                    <div className="mt-0.5 text-[9px] opacity-85 tabular-nums">{matchedSlot.durationMinutes}ד׳</div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Inline Editable Routine Drawer */}
          {editingRoutine && (
            <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>התאמת ימים ומשך סשנים</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleSaveCustomRoutine()}
                    className="btn-brand inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                  >
                    <Check className="h-3 w-3" /> שמור
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSlots(slots);
                      setEditingRoutine(false);
                    }}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold cursor-pointer dark:border-slate-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
              {draftSlots.map((ds, idx) => (
                <div key={ds.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <select
                    value={ds.dayOfWeek}
                    onChange={(e) => {
                      const dow = Number(e.target.value);
                      setDraftSlots((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, dayOfWeek: dow, dayLabel: DAY_NAMES[dow] || "יום" } : x))
                      );
                    }}
                    className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
                  >
                    {DAY_NAMES.map((dn, dIdx) => (
                      <option key={dIdx} value={dIdx}>
                        {dn}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={ds.durationMinutes}
                    onChange={(e) => {
                      const mins = Math.max(5, Math.min(240, Number(e.target.value) || 60));
                      setDraftSlots((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, durationMinutes: mins, durationLabel: `${mins} דק׳` } : x
                        )
                      );
                    }}
                    className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={ds.focusTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftSlots((prev) => prev.map((x, i) => (i === idx ? { ...x, focusTitle: val } : x)));
                    }}
                    className="col-span-5 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Circular SVG Pomodoro Timer + Mode Split */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-brand-soft px-4 py-3 dark:border-white/10">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-brand">{slot.focusTitle}</p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {slot.dayLabel} • יעד סשן: {targetMinutes} דק׳
                {data.curriculumConfig?.busyExamShield ? " (מופחת 50%)" : ""}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPomodoroMode("full")}
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                    pomodoroMode === "full" ? "btn-brand" : "bg-white/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  סשן מלא ({slot.durationMinutes}ד׳)
                </button>
                <button
                  type="button"
                  onClick={() => setPomodoroMode("pomo25")}
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                    pomodoroMode === "pomo25" ? "btn-brand" : "bg-white/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  פומודורו 25+5
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {/* Circular SVG Timer Ring */}
              <div className="relative flex h-16 w-16 items-center justify-center">
                <svg className="h-16 w-16 -rotate-90" viewBox="0 0 60 60">
                  <circle cx="30" cy="30" r="26" fill="none" stroke="rgba(148,163,184,0.25)" strokeWidth="5" />
                  <circle
                    cx="30"
                    cy="30"
                    r="26"
                    fill="none"
                    stroke="var(--brand-600)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={svgCirc}
                    strokeDashoffset={svgCirc * (1 - timerProgress)}
                  />
                </svg>
                <span className="absolute font-mono text-xs font-black text-brand tabular-nums" dir="ltr">
                  {mm}:{ss}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                aria-label={running ? "השהה טיימר" : "הפעל טיימר"}
                className="btn-brand rounded-xl p-2 cursor-pointer"
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(targetMinutes * 60);
                }}
                aria-label="אפס טיימר"
                className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "הפעל צליל" : "השתק צליל"}
                className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Checklist Blocks */}
          <div className="mt-3 space-y-2">
            {slot.blocks.map((blk, i) => {
              const key = `${slot.id}-${i}`;
              const done = Boolean(checked[key]);
              return (
                <div
                  key={key}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                    done
                      ? "border-emerald-300/70 bg-emerald-500/10 text-emerald-800 line-through opacity-75 dark:text-emerald-200"
                      : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#172338]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setChecked((p) => ({ ...p, [key]: !p[key] }))}
                    className="flex flex-1 items-center gap-2 text-right font-semibold cursor-pointer"
                  >
                    {done ? (
                      <CheckSquare className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Square className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-brand tabular-nums dark:bg-slate-800">
                      <Clock className="h-3 w-3" /> {blk.minutes}ד׳
                    </span>
                    <span>
                      {blk.target === "next_subchapter"
                        ? `${blk.title} (${myNextSubchapter.id})`
                        : blk.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (blk.target === "next_subchapter") {
                        onStartUnit(myNextSubchapter.unitId, myNextSubchapter.id);
                      } else {
                        onNavigateTab(blk.target);
                      }
                    }}
                    className="btn-brand inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                  >
                    <span>{blk.actionLabel}</span>
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Primary CTA: What I studied today -> Instant Quiz */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDailyModalOpen(true)}
              className="btn-brand inline-flex flex-1 min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-black shadow-md cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>מה למדתי היום? ← תיעוד ובוחן בגרות מיידי</span>
            </button>
            {activeCourse?.campusIlUrl && (
              <a
                href={activeCourse.campusIlUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>פתח בקמפוס IL</span>
              </a>
            )}
          </div>
        </section>

        {/* Right Side: Live Weekly Minutes Ring, Streak, Pace Calculator & Peer Weekly Pulse */}
        <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-[#111b2e]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold">
                <Users className="h-4 w-4 text-brand" />
                <span>דופק הלמידה והקצב החי</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-black text-amber-700 dark:text-amber-300 tabular-nums">
                  <Flame className="h-3.5 w-3.5" />
                  {studyWeeksStreak} ימי רצף
                </span>
                <button
                  type="button"
                  disabled={streakFreezeUsed}
                  onClick={toggleStreakFreeze}
                  title="הקפאת רצף חודשית (1 לחודש)"
                  className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer"
                >
                  {streakFreezeUsed ? "❄️ מוגן" : "❄️ הקפאה"}
                </button>
              </div>
            </div>

            {/* Weekly Minutes Bar */}
            <div className="mt-2.5 rounded-2xl border border-slate-200 bg-brand-soft px-3.5 py-2.5 text-xs dark:border-white/10">
              <div className="flex items-center justify-between font-extrabold text-brand">
                <span>דקות השבוע ({player}):</span>
                <span className="tabular-nums">
                  {loggedMinutesThisWeek} / {weeklyGoalMinutes} דק׳ ({weeklyRingPct}%)
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/70 dark:bg-slate-800">
                <div className="progress-brand h-full rounded-full transition-all" style={{ width: `${weeklyRingPct}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                בקורס <strong>{activeCourse?.shortTitle}</strong> נותרו {myPeerStats?.remainingCount ?? 0} תתי-פרקים —{" "}
                <strong className="tabular-nums">{recommendedPerWeek} תתי-פרקים בשבוע</strong> שומרים על הקצב המושלם!
              </p>
            </div>

            {/* Peer Positions */}
            <div className="mt-3 space-y-2">
              {peerPositions.map((p) => (
                <div
                  key={p.name}
                  className="space-y-1 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800 dark:bg-[#172338]"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>👤 {p.name}</span>
                    <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-brand tabular-nums">
                      הבא: {p.currentPos} ({p.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="progress-brand h-full rounded-full transition-all" style={{ width: `${p.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Peer Weekly Pulse */}
            {recentPeerLogs.length > 0 && (
              <div className="mt-3 space-y-1 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-[#172338]">
                <div className="text-[11px] font-extrabold text-slate-500">מה החברים למדו השבוע:</div>
                {recentPeerLogs.map((l) => (
                  <div key={l.id} className="truncate text-[11px] text-slate-700 dark:text-slate-300">
                    • <strong>{l.playerName.split(" ")[0]}</strong> ({l.minutesStudied}ד׳):{" "}
                    {l.summaryText || `יחידות ${l.unitIds.join(", ")}`}
                    {l.quizScore ? ` [${l.quizScore.correct}/${l.quizScore.total}]` : ""}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#172338]">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              התחנה הבאה בקמפוס IL: <strong>{myNextSubchapter.id} • {myNextSubchapter.title}</strong>
            </p>
            <button
              type="button"
              onClick={() => onStartUnit(myNextSubchapter.unitId, myNextSubchapter.id)}
              className="btn-brand mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>פתח ותרגל את {myNextSubchapter.id} עכשיו</span>
            </button>
          </div>
        </section>
      </div>

      <DailyLogAndQuizModal
        open={dailyModalOpen}
        onClose={() => setDailyModalOpen(false)}
        data={data}
        player={player}
        defaultMinutes={slot.durationMinutes}
        onDataChanged={onDataChanged}
      />
    </>
  );
}
