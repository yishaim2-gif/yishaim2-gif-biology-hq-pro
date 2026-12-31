"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Loader2,
  MapPin,
  Network,
  Pencil,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { BootstrapData, CourseId, DeepeningTrackId, PlayerStageEntry, SummaryItem } from "@/types/app";
import { DEEPENING_COMPARISON } from "@/lib/bagrut-knowledge";
import { formatHebrewDate } from "@/lib/hebrew-date";
import { computeStudentProgress, emitProgressChanged } from "@/lib/progress";
import { formatShortPlayerName } from "@/lib/curriculum";
import { isEnglishPlayer, isSimpleModePlayer } from "@/lib/i18n";
import { aiFetch } from "@/lib/ai-client";
import { buildWeeklySlotIcsEvents, downloadScheduleIcs, printScheduleHtml } from "@/lib/ics-export";
import dynamic from "next/dynamic";
import HeroProgressAndTip from "./HeroProgressAndTip";
import MyStudyPathModule from "./MyStudyPathModule";
import PwaInstallBanner from "./PwaInstallBanner";
import ResumeSessionBanner from "./ResumeSessionBanner";
import PredictedScoreCard from "./PredictedScoreCard";
import StagePickerInput from "./StagePickerInput";
import { useUiFeedback } from "./UiFeedback";
import { ModalLoadingSkeleton } from "./TabSkeleton";
import type { SavedSessionKind } from "@/lib/session-store";

const DailyLogAndQuizModal = dynamic(() => import("./DailyLogAndQuizModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען בוחן יומי..." />,
});
const ConceptWebModal = dynamic(() => import("./ConceptWebModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען קורי הביולוגיה..." />,
});
const BreakAndPairsModal = dynamic(() => import("./BreakAndPairsModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען מצב הפסקה..." />,
});
const CalmCramModal = dynamic(() => import("./CalmCramModal"), {
  loading: () => <ModalLoadingSkeleton label="טוען מצב רגוע..." />,
});

interface HomeTabProps {
  data: BootstrapData;
  player: string;
  onStartUnit: (unitId: number, subchapterId?: string) => void;
  onStartSprint: () => void;
  onStartAdaptiveMock?: () => void;
  onResumeSession?: (kind: SavedSessionKind) => void;
  onOpenWrongBank?: () => void;
  onNavigateTab: (tab: "summaries" | "tutor" | "practice" | "browser") => void;
  onDataChanged: () => Promise<void>;
  onStageUpdated?: (stage: PlayerStageEntry) => void;
}

interface AiScheduleItem {
  hebrewLabel: string;
  dateIso: string;
  goal: string;
  details: string;
  unitIds?: number[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2);
}

export default function HomeTab({
  data,
  player,
  onStartUnit,
  onStartSprint,
  onStartAdaptiveMock,
  onResumeSession,
  onOpenWrongBank,
  onNavigateTab,
  onDataChanged,
  onStageUpdated,
}: HomeTabProps) {
  const { toast, confirm } = useUiFeedback();
  const [subView, setSubView] = useState<"curriculum" | "schedule">("curriculum");
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<CourseId | "all">(
    data.playerStage?.courseId || data.curriculumConfig?.activeCourseId || "cell"
  );
  const [expandedUnit, setExpandedUnit] = useState<number>(data.playerStage?.unitId || 5);
  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [conceptWebOpen, setConceptWebOpen] = useState(false);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [showDeepeningCompare, setShowDeepeningCompare] = useState(false);
  const [breakPairsMode, setBreakPairsMode] = useState<"break" | "pairs" | null>(null);
  const [calmCramOpen, setCalmCramOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  // Inline personal stage editor (saved permanently to server + localStorage)
  const [stageEditorOpen, setStageEditorOpen] = useState(false);
  const [stageDraft, setStageDraft] = useState(data.playerStage?.stageText || "");
  const [stageSyncSubs, setStageSyncSubs] = useState(true);
  const [savingStage, setSavingStage] = useState(false);
  const lastAppliedStageKeyRef = useRef<string>("");

  useEffect(() => {
    const stageKey = `${player}|${data.playerStage?.stageText || ""}|${data.playerStage?.updatedAt || ""}`;
    if (lastAppliedStageKeyRef.current === stageKey) return;
    lastAppliedStageKeyRef.current = stageKey;

    setStageDraft(data.playerStage?.stageText || "");
    if (data.playerStage?.unitId) {
      setExpandedUnit(data.playerStage.unitId);
    }
    if (data.playerStage?.courseId) {
      setSelectedCourseFilter(data.playerStage.courseId);
    }
    if (data.playerStage) {
      try {
        localStorage.setItem(`biohq_player_stage_${player}`, JSON.stringify(data.playerStage));
      } catch {
        // ignore
      }
    }
  }, [data.playerStage, player]);

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = stageDraft.trim();
    if (!cleaned) return;
    setSavingStage(true);
    try {
      const res = await fetch("/api/player-stage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerName: player,
          stageText: cleaned,
          syncSubchapters: stageSyncSubs,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בשמירת השלב.");
      const savedStage: PlayerStageEntry | undefined = json.stage;
      if (savedStage) {
        onStageUpdated?.(savedStage);
        try {
          localStorage.setItem(`biohq_player_stage_${player}`, JSON.stringify(savedStage));
        } catch {
          // ignore
        }
        if (savedStage.unitId) setExpandedUnit(savedStage.unitId);
        if (savedStage.courseId) setSelectedCourseFilter(savedStage.courseId);
      }
      setStageEditorOpen(false);
      await onDataChanged();
      toast(`השלב שלך (${cleaned}) נשמר לתמיד בפרופיל!`, "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "שגיאה בשמירת השלב.", "error");
    } finally {
      setSavingStage(false);
    }
  };

  // Sync activeCourseId from server on load or config update
  useEffect(() => {
    if (data.playerStage?.courseId) return;
    if (data.curriculumConfig?.activeCourseId) {
      setSelectedCourseFilter((prev: CourseId | "all") => (prev === "all" ? "all" : data.curriculumConfig.activeCourseId));
    }
  }, [data.curriculumConfig?.activeCourseId, data.playerStage?.courseId]);

  // Remember course selection per user
  useEffect(() => {
    if (data.playerStage?.courseId) return;
    try {
      const savedCourse = localStorage.getItem(`biohq_last_course_${player}`);
      if (
        savedCourse === "all" ||
        savedCourse === "cell" ||
        savedCourse === "human" ||
        savedCourse === "ecology" ||
        savedCourse === "deepening"
      ) {
        setSelectedCourseFilter(savedCourse);
      }
    } catch {
      // ignore
    }
  }, [player, data.playerStage?.courseId]);

  const displayedUnits = useMemo(() => {
    if (selectedCourseFilter === "all") return data.units;
    const filtered = data.units.filter((u) => u.courseId === selectedCourseFilter);
    return filtered.length > 0 ? filtered : data.units;
  }, [data.units, selectedCourseFilter]);

  // Dynamic next uncompleted subchapter (strictly honoring the student's active stage forward!)
  const nextUncompleted = useMemo(() => {
    const activeCid = data.playerStage?.courseId || data.curriculumConfig?.activeCourseId || "cell";
    const activeUnits = data.units.filter((u) => u.courseId === activeCid);
    const pool = activeUnits.length > 0 ? activeUnits : displayedUnits;
    const flatSubs = pool.flatMap((u) =>
      (u.subchapters || []).map((sc) => ({
        unitId: u.id,
        subchapterId: sc.id,
        label: `תת-פרק ${sc.id}`,
        title: sc.title,
        unitTitle: u.shortTitle,
      }))
    );

    const savedSubId = data.playerStage?.subchapterId;
    if (savedSubId) {
      // Find saved subchapter across all units first
      for (const u of data.units) {
        const sc = (u.subchapters || []).find((s) => s.id === savedSubId);
        if (sc && !(data.subchapterDoneBy[sc.id] || []).includes(player)) {
          return {
            unitId: u.id,
            subchapterId: sc.id,
            label: `תת-פרק ${sc.id}`,
            title: sc.title,
            unitTitle: u.shortTitle,
          };
        }
      }
      // If saved subchapter itself is already marked done, scan FORWARD from its index (never jump back to 1.6!)
      const savedIdx = flatSubs.findIndex((s) => s.subchapterId === savedSubId);
      if (savedIdx >= 0) {
        const nextAfter = flatSubs.slice(savedIdx + 1).find((s) => !(data.subchapterDoneBy[s.subchapterId] || []).includes(player));
        if (nextAfter) return nextAfter;
        return flatSubs[savedIdx];
      }
    }

    const firstUndone = flatSubs.find((s) => !(data.subchapterDoneBy[s.subchapterId] || []).includes(player));
    if (firstUndone) return firstUndone;

    const first = pool[0] || data.units[0];
    return {
      unitId: first?.id || 1,
      subchapterId: first?.subchapters?.[0]?.id,
      label: first ? `יחידה ${first.id}` : "יחידה 1",
      title: first?.subchapters?.[0]?.title || first?.title || "חזרה ומעקב בגרות",
      unitTitle: first?.shortTitle || "",
    };
  }, [data.playerStage, data.curriculumConfig?.activeCourseId, data.units, displayedUnits, data.subchapterDoneBy, player]);

  const [lastVisited, setLastVisited] = useState<{ unitId: number; subchapterId?: string; label: string } | null>(null);

  // Consecutive study-day streak from personal studyLogs
  const studyDayStreak = useMemo(() => {
    const dates = new Set(
      (data.studyLogs || []).filter((l) => l.playerName === player).map((l) => l.dateIso)
    );
    if (dates.size === 0) return 0;
    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const yest = new Date(today);
    yest.setDate(today.getDate() - 1);
    const yestIso = yest.toISOString().slice(0, 10);
    const cursor = dates.has(todayIso) ? new Date(today) : dates.has(yestIso) ? yest : null;
    if (!cursor) return 0;
    let streak = 0;
    for (let i = 0; i < 60; i++) {
      const iso = cursor.toISOString().slice(0, 10);
      if (!dates.has(iso)) break;
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [data.studyLogs, player]);

  // Inline milestone add/edit form state
  const [addingMilestone, setAddingMilestone] = useState(false);
  const [msMonth, setMsMonth] = useState("");
  const [msHint, setMsHint] = useState("");
  const [msGoal, setMsGoal] = useState("");

  // AI Schedule Builder
  const [constraints, setConstraints] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiPlan, setAiPlan] = useState<{ title: string; notes: string; items: AiScheduleItem[] } | null>(null);
  const [applyingSchedule, setApplyingSchedule] = useState(false);

  const hebrewDate = useMemo(() => formatHebrewDate(new Date()), []);

  // Progress ring: Single Source of Truth across header, Hero, study path, summaries, and group board
  const cellProgress = useMemo(() => {
    const p = computeStudentProgress({
      player,
      playerStage: data.playerStage,
      subchapterDoneBy: data.subchapterDoneBy,
      units: data.units,
    });
    return { total: p.totalCellSubchapters, done: p.completedCount, percent: p.percent };
  }, [data.units, data.subchapterDoneBy, data.playerStage, player]);

  const bagrutCountdownDays = useMemo(() => {
    const iso = data.curriculumConfig?.targetBagrutDateIso || "2028-06-15";
    const diffMs = new Date(`${iso}T09:00:00`).getTime() - Date.now();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }, [data.curriculumConfig?.targetBagrutDateIso]);

  // 12-Week Consistency Heatmap (84 days)
  const heatmapDays = useMemo(() => {
    const minutesByDate = new Map<string, number>();
    for (const log of data.studyLogs || []) {
      if (log.playerName === player) {
        minutesByDate.set(log.dateIso, (minutesByDate.get(log.dateIso) || 0) + log.minutesStudied);
      }
    }
    const cells: Array<{ dateIso: string; mins: number }> = [];
    const today = new Date();
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      cells.push({ dateIso: iso, mins: minutesByDate.get(iso) || 0 });
    }
    return cells;
  }, [data.studyLogs, player]);

  useEffect(() => {
    void fetch("/api/summaries")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.summaries) setSummaries(j.summaries);
      })
      .catch(() => undefined);

    try {
      const saved = localStorage.getItem(`biohq_last_pos_${player}`);
      if (saved) setLastVisited(JSON.parse(saved));
      else setLastVisited(null);
    } catch {
      // ignore
    }
  }, [player]);

  const currentMilestone = useMemo(() => {
    const firstUndone = data.schedule.find((m) => !m.completedBy.includes(player));
    return firstUndone || data.schedule[0] || null;
  }, [data.schedule, player]);

  const errorInsight = useMemo(() => {
    const er = data.errorReasons || { trap: 0, concept: 0, graph: 0, rushed: 0 };
    const rushedCount = er.rushed || 0;
    const total = er.trap + er.concept + er.graph + rushedCount;
    if (total < 2) return null;
    const entries: Array<{ key: "trap" | "concept" | "graph" | "rushed"; count: number; msg: string }> = [
      { key: "rushed", count: rushedCount, msg: "מקריאה מהירה מדי — עצור לשנייה וקרא את כל השאלה עד הסוף!" },
      { key: "trap", count: er.trap, msg: "ממילות מוקש ('רק', 'אינו', 'תמיד') — האט בקריאת מילים מודגשות!" },
      { key: "concept", count: er.concept, msg: "משכחת מושגים — מומלץ לחזק עם כרטיסיות FSRS!" },
      { key: "graph", count: er.graph, msg: "מבלבול בהבנה / גרפים — תרגל במעבדות ובמאמן פרק ג׳!" },
    ];
    entries.sort((a, b) => b.count - a.count);
    const top = entries[0];
    const pct = Math.round((top.count / total) * 100);
    return { pct, total, msg: top.msg };
  }, [data.errorReasons]);

  const handleSelectCourse = async (cid: CourseId | "all") => {
    setSelectedCourseFilter(cid);
    try {
      localStorage.setItem(`biohq_last_course_${player}`, cid);
    } catch {
      // ignore
    }
    if (cid !== "all") {
      const firstUnit = data.units.find((u) => u.courseId === cid);
      if (firstUnit) setExpandedUnit(firstUnit.id);
      await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_curriculum_order",
          activeCourseId: cid,
          rebuildRoadmap: false,
        }),
      });
      await onDataChanged();
    }
  };

  const handleMoveCourseOrder = async (cid: CourseId, direction: "earlier" | "later") => {
    const order = [...(data.curriculumConfig?.courseOrder || ["cell", "human", "ecology", "deepening"])];
    const idx = order.indexOf(cid);
    const targetIdx = direction === "earlier" ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= order.length) return;
    [order[idx], order[targetIdx]] = [order[targetIdx], order[idx]];

    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_curriculum_order",
        courseOrder: order,
        rebuildRoadmap: true,
      }),
    });
    if (res.ok) {
      await onDataChanged();
      toast("סדר הקורסים ומפת הדרך העברית התעדכנו בהתאם!", "success");
    }
  };

  const handleSelectDeepeningTrack = async (track: DeepeningTrackId) => {
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_curriculum_order",
        selectedDeepening: track,
        activeCourseId: "deepening",
        rebuildRoadmap: true,
      }),
    });
    if (res.ok) {
      await onDataChanged();
      toast("נושא ההעמקה (פרק ד׳) עודכן בכל האתר ובמאגר התרגול!", "success");
    }
  };

  const handleToggleSubchapter = async (subchapterId: string, currentlyDone: boolean) => {
    await fetch("/api/subchapters/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName: player, subchapterId, completed: !currentlyDone }),
    });
    await onDataChanged();
    emitProgressChanged({ player, reason: "subchapter_toggle" });
  };

  const handleToggleMilestone = async (milestoneId: string) => {
    await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName: player, milestoneId }),
    });
    await onDataChanged();
  };

  const handleResetRoadmapToOrder = async () => {
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_roadmap_to_order" }),
    });
    if (res.ok) {
      await onDataChanged();
      toast("מפת הדרך סונכרנה לסדר הקורסים המוגדר!", "success");
    }
  };

  const handleStartWithMemory = (unitId: number, subchapterId?: string, label?: string) => {
    try {
      localStorage.setItem(
        `biohq_last_pos_${player}`,
        JSON.stringify({ unitId, subchapterId, label: label || `יחידה ${unitId}` })
      );
    } catch {
      // ignore
    }
    onStartUnit(unitId, subchapterId);
  };

  const handleBuildAiSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiBusy(true);
    setAiError("");
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        body: JSON.stringify({
          action: "generate_schedule",
          constraints,
          unitIds: data.units.filter((u) => u.mastery < 80).slice(0, 12).map((u) => u.id),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בבניית לוח הזמנים.");
      setAiPlan({ title: json.title, notes: json.notes, items: json.items || [] });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "שגיאה בבניית לוח הזמנים.");
    } finally {
      setAiBusy(false);
    }
  };

  const handleApplyAiSchedule = async () => {
    if (!aiPlan || aiPlan.items.length === 0) return;
    const ok = await confirm({
      title: "החלת לוח הזמנים החדש",
      message: "האם לשמור את התוכנית שה-AI בנה כלוח הזמנים הפעיל באתר?",
      confirmLabel: "שמור כלוח הפעיל",
    });
    if (!ok) return;

    setApplyingSchedule(true);
    try {
      const nextSchedule = aiPlan.items.map((it, idx) => ({
        id: `ai-plan-${Date.now()}-${idx}`,
        hebrewMonth: it.hebrewLabel,
        gregorianHint: it.dateIso,
        goal: `${it.goal}${it.details ? ` — ${it.details}` : ""}`,
        unitIds: Array.isArray(it.unitIds) ? it.unitIds : [],
        completedBy: [],
      }));
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apply_schedule", schedule: nextSchedule }),
      });
      if (!res.ok) throw new Error("שמירת לוח הזמנים נכשלה.");
      await onDataChanged();
      toast("לוח הזמנים נשמר והוחל בהצלחה! 🎉", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "שגיאה בשמירה", "error");
    } finally {
      setApplyingSchedule(false);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msGoal.trim()) return;
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_milestone",
        milestone: { hebrewMonth: msMonth || "שלב חדש", gregorianHint: msHint || "מותאם", goal: msGoal.trim() },
      }),
    });
    if (res.ok) {
      setMsMonth("");
      setMsHint("");
      setMsGoal("");
      setAddingMilestone(false);
      await onDataChanged();
      toast("יעד נוסף ללוח הזמנים!", "success");
    }
  };

  const handleDeleteMilestone = async (milestoneId: string) => {
    const ok = await confirm({
      title: "מחיקת יעד מלוח הזמנים",
      message: "האם להסיר יעד זה מלוח הזמנים?",
      confirmLabel: "מחק",
      danger: true,
    });
    if (!ok) return;
    await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_milestone", milestoneId }),
    });
    await onDataChanged();
    toast("היעד הוסר", "info");
  };

  const handleMoveMilestone = async (milestoneId: string, direction: "up" | "down") => {
    await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "move_milestone", milestoneId, direction }),
    });
    await onDataChanged();
  };

  const activeCourseObj = data.courses.find((c) => c.id === (data.curriculumConfig?.activeCourseId || "cell"));
  const en = isEnglishPlayer(player);
  const simpleMode = isSimpleModePlayer(player);
  const weakUnit = useMemo(() => {
    const practiced = data.units.filter((u) => u.answeredCount > 0);
    if (practiced.length === 0) return data.units.find((u) => u.id === (data.playerStage?.unitId || 1)) || data.units[0];
    return [...practiced].sort((a, b) => a.mastery - b.mastery)[0];
  }, [data.playerStage?.unitId, data.units]);

  if (simpleMode && !showDetails) {
    return (
      <div dir={en ? "ltr" : "rtl"} className="space-y-4">
        <PwaInstallBanner />

        {/* Clean Hero Welcome Card */}
        <div className="overflow-hidden rounded-3xl border border-teal-500/30 bg-[#071320] text-white shadow-lg">
          <div className="grid items-center gap-4 md:grid-cols-[1.1fr_1fr]">
            <div className="relative h-36 w-full overflow-hidden sm:h-44">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand-banner.webp"
                alt="Biology HQ PRO — ביולוגיה נהורא"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <div className="space-y-2.5 px-5 pb-5 pt-1 md:py-5">
              <div className="text-[11px] font-extrabold text-teal-300">
                {en ? "Nehora Yeshiva • Biology HQ PRO" : "ישיבת נהורא • מפקדת הביולוגיה PRO"}
              </div>
              <h1 className="text-2xl font-black tracking-tight">
                {en ? `Hi ${player}!` : `שלום ${player}!`}
              </h1>
              <p className="text-xs leading-relaxed text-slate-200">
                {data.playerStage?.stageText
                  ? en
                    ? `Your saved stage: ${data.playerStage.stageText} • Pick one clear action below.`
                    : `השלב השמור שלך: ${data.playerStage.stageText} • בחר פעולה אחת פשוטה להתחלה:`
                  : en
                    ? "Simple, focused view — pick one button below to start studying."
                    : "תצוגה פשוטה ונקייה — לחץ על כפתור אחד למטה כדי להתחיל ללמוד."}
              </p>
            </div>
          </div>
        </div>

        {/* Today's 5-Min Focus (#13) */}
        <div className="rounded-3xl border border-amber-300/70 bg-amber-50/70 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-900 dark:text-amber-200">
                <Zap className="h-4 w-4 text-amber-600" />
                <span>{en ? "Today's 5-Min Focus" : "מיקוד 5 דקות להיום"}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {weakUnit
                  ? en
                    ? `Quick warm-up on: ${weakUnit.shortTitle}`
                    : `חימום קצר וממוקד על: ${weakUnit.shortTitle}`
                  : en
                    ? "5 quick questions to keep your streak alive!"
                    : "5 שאלות מהירות לשמירה על הרצף!"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => (weakUnit ? onStartUnit(weakUnit.id) : onStartSprint())}
              className="btn-brand inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-black cursor-pointer"
            >
              <Play className="h-4 w-4" />
              <span>{en ? "Start 5-Min Focus" : "התחל 5 דקות"}</span>
            </button>
          </div>
        </div>

        {/* 3 Big Clear Core Buttons */}
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigateTab("browser")}
            className="flex flex-col items-start gap-2 rounded-3xl border border-teal-200 bg-white p-5 text-start shadow-xs transition hover:border-teal-500 hover:shadow-md dark:border-teal-900/60 dark:bg-[#111b2e] cursor-pointer"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-700 dark:text-teal-300">
              <Globe className="h-6 w-6" />
            </span>
            <div className="text-base font-black text-slate-900 dark:text-white">
              {en ? "Campus IL + AI" : "קמפוס IL + AI"}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {en ? "Open the course with live AI & saved chats." : "פתח את הקורס עם מורה AI שקורא ושומר שיחות."}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("practice")}
            className="flex flex-col items-start gap-2 rounded-3xl border border-indigo-200 bg-white p-5 text-start shadow-xs transition hover:border-indigo-500 hover:shadow-md dark:border-indigo-900/60 dark:bg-[#111b2e] cursor-pointer"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
              <Brain className="h-6 w-6" />
            </span>
            <div className="text-base font-black text-slate-900 dark:text-white">
              {en ? "Practice & Bagrut" : "תרגול ובגרויות"}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {en ? "Quizzes, 043381 exams & smart flashcards." : "שאלות, בגרות 043381 וכרטיסיות חכמות."}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("summaries")}
            className="flex flex-col items-start gap-2 rounded-3xl border border-emerald-200 bg-white p-5 text-start shadow-xs transition hover:border-emerald-500 hover:shadow-md dark:border-emerald-900/60 dark:bg-[#111b2e] cursor-pointer"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <BookOpen className="h-6 w-6" />
            </span>
            <div className="text-base font-black text-slate-900 dark:text-white">
              {en ? "Summaries & Labs" : "סיכומים ומעבדות"}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {en ? "80 crisp lessons, 6 labs & 8 tables." : "80 סיכומים, 6 ניסויים ו-8 טבלאות השוואה."}
            </p>
          </button>
        </div>

        {/* Subtle escape hatch to see full dashboard anytime */}
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setShowDetails(true)}
            className="rounded-xl border border-slate-200 bg-white/80 px-4 py-2 text-xs font-bold text-slate-500 hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400 cursor-pointer"
          >
            {en ? "Show all advanced tools & schedule" : "הצג את כל הכלים המתקדמים והלו״ז"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div dir={en ? "ltr" : "rtl"} className="space-y-5">
      {simpleMode && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowDetails(false)}
            className="rounded-xl border border-brand/40 bg-brand-soft px-3 py-1.5 text-xs font-extrabold text-brand cursor-pointer"
          >
            {en ? "← Back to Simple View" : "← חזרה לתצוגה הפשוטה"}
          </button>
        </div>
      )}
      <PwaInstallBanner />

      {/* Flagship Biology HQ PRO — ביולוגיה נהורא Visual Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-teal-500/30 bg-[#071320] shadow-lg">
        <div className="grid items-center gap-3 md:grid-cols-[1.15fr_1fr]">
          <div className="relative h-36 w-full overflow-hidden sm:h-44">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand-banner.webp"
              alt="Biology HQ PRO — ביולוגיה נהורא"
              className="h-full w-full object-cover object-center"
            />
          </div>
          <div className="flex flex-col items-start justify-between gap-3 px-5 pb-4 pt-1 text-white md:py-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-black text-amber-300">
                <Sparkles className="h-3 w-3" />
                חדש! דפדפן קמפוס IL מובנה + מורה AI שקורא את הדפדפן
              </span>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                פתח את קורס התא בקמפוס IL ממש בתוך האפליקציה — המורה החכם קורא בזמן אמת את השאלה, הגרפים והאפשרויות שעל המסך ופותר לפי מחוון 043381!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("browser")}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-l from-teal-500 to-emerald-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-md transition hover:brightness-110 cursor-pointer"
            >
              <Globe className="h-4 w-4" />
              <span>פתח דפדפן קמפוס IL + AI חי</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* CARD 1: "התחל את הסשן של היום" — Clean 20-min guided flow + 3-min Yeshiva Break Mode */}
      <section
        className="rounded-3xl p-5 text-white shadow-lg sm:p-6"
        style={{ backgroundImage: "var(--hero-gradient)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur-xs">
              <Calendar className="h-3.5 w-3.5" />
              <span>{hebrewDate}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setStageDraft(data.playerStage?.stageText || "");
                setStageEditorOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[11px] font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25 cursor-pointer"
              title="השלב האישי שלך נשמר בענן — לחץ כדי לעדכן"
            >
              <MapPin className="h-3 w-3 text-amber-200" />
              <span>{data.playerStage ? `שלב ${data.playerStage.stageText}` : "בחר שלב (לדוג׳ 3.4)"}</span>
              <Pencil className="h-3 w-3 opacity-80" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCalmCramOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-[11px] font-extrabold text-white transition hover:bg-white/25 cursor-pointer"
          >
            <span>24 שע׳ לפני בגרות</span>
          </button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white/85">
              <Target className="h-4 w-4" />
              <span>התחל את הסשן של היום • שלום {player}</span>
            </div>
            <h1 className="text-xl font-black leading-snug sm:text-2xl">
              {nextUncompleted.label}: {nextUncompleted.title}
            </h1>
            <p className="text-xs leading-relaxed text-white/90 sm:text-sm">
              המלצה ל-20 דקות: כרטיסיות FSRS ← {nextUncompleted.label} ← שאלת מוקש אחת.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1.5 text-xs">
              <button
                type="button"
                onClick={() => setBreakPairsMode("pairs")}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 font-extrabold text-white transition hover:bg-white/25 cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5 text-amber-300" />
                <span>זוגות מבלבלים (30 שנ׳)</span>
              </button>
              <button
                type="button"
                onClick={() => setConceptWebOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 font-bold text-white/90 transition hover:bg-white/20 cursor-pointer"
              >
                <Network className="h-3.5 w-3.5" />
                <span>קורי הביולוגיה</span>
              </button>
              {activeCourseObj?.campusIlUrl && (
                <a
                  href={activeCourseObj.campusIlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 font-bold text-white/90 transition hover:bg-white/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>קמפוס IL</span>
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                handleStartWithMemory(nextUncompleted.unitId, nextUncompleted.subchapterId, nextUncompleted.label)
              }
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-black text-teal-900 shadow-lg transition hover:bg-slate-50 dark:bg-amber-300 dark:text-slate-950 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>המשך מאיפה שעצרתי ({nextUncompleted.label})</span>
            </button>
            <button
              type="button"
              onClick={() => setBreakPairsMode("break")}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-white/35 bg-white/15 px-4 py-2.5 text-sm font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25 cursor-pointer"
            >
              <Zap className="h-4 w-4 fill-amber-300 text-amber-300" />
              <span>מצב הפסקה בישיבה — 3 דקות</span>
            </button>
          </div>
        </div>

        {/* Inline Permanent Stage Editor */}
        {stageEditorOpen && (
          <form
            onSubmit={(e) => void handleSaveStage(e)}
            className="mt-4 rounded-2xl border border-white/30 bg-white p-4 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-[#111b2e] dark:text-slate-100"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-brand">
                <MapPin className="h-4 w-4" />
                <span>עדכון השלב האישי של {player} (נשמר לתמיד בפרופיל)</span>
              </div>
              <button
                type="button"
                onClick={() => setStageEditorOpen(false)}
                aria-label="סגור עריכת שלב"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <StagePickerInput
              inputId="home-stage-input"
              value={stageDraft}
              onChange={setStageDraft}
              units={data.units}
              syncSubchapters={stageSyncSubs}
              onSyncSubchaptersChange={setStageSyncSubs}
              savedStage={data.playerStage}
            />
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStageEditorOpen(false)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="submit"
                disabled={savingStage || !stageDraft.trim()}
                className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {savingStage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>שמור שלב לתמיד</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* CARD 2: "המשך תרגול שמור" (only renders when saved sessions exist; max 2 visible) */}
      <ResumeSessionBanner
        player={player}
        onResume={(kind) => {
          if (onResumeSession) onResumeSession(kind);
          else onNavigateTab("practice");
        }}
      />

      {/* CARD 3: Single Compact Progress & Countdown Card */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-500/15 text-base font-black text-teal-800 tabular-nums dark:text-teal-300">
            {cellProgress.percent}%
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
              <span>התקדמות בקורס התא</span>
              <span className="text-xs font-bold text-slate-500 tabular-nums" dir="ltr">
                {cellProgress.done}/{cellProgress.total}
              </span>
              {studyDayStreak > 0 && (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 tabular-nums dark:text-amber-300">
                  רצף {studyDayStreak} ימים
                </span>
              )}
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-300"
                style={{ width: `${Math.max(2, Math.min(100, cellProgress.percent))}%` }}
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>יעד קרוב: {currentMilestone?.hebrewMonth || "ר״ח אדר א׳ (תשפ״ז)"}</span>
              <span>•</span>
              <span className="tabular-nums">בגרות {data.curriculumConfig?.targetBagrutYear || "תשפ״ח"} בעוד {bagrutCountdownDays} ימים</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (onOpenWrongBank ? onOpenWrongBank() : onNavigateTab("practice"))}
            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100 tabular-nums dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200 cursor-pointer"
          >
            בנק שגיאות: {data.stats.wrongBankCount}
          </button>
          <button
            type="button"
            onClick={() => setDailyModalOpen(true)}
            className="btn-brand rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer"
          >
            בוחן יומי מהיר
          </button>
          <button
            type="button"
            onClick={onStartSprint}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
          >
            ספרינט 5 דק׳
          </button>
        </div>
      </section>

      {/* Collapsible Secondary Area: Full Progress, Planning, 4 Courses, Heatmap & Hebrew Schedule */}
      <button
        type="button"
        onClick={() => setShowDetails((v) => !v)}
        className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white/80 px-5 py-3 text-sm font-black text-slate-800 shadow-2xs transition hover:border-teal-500 dark:border-white/10 dark:bg-[#111b2e] dark:text-white cursor-pointer"
      >
        <span>התקדמות ותכנון מפורט (ציון חזוי, מסלול עבודה, 4 קורסים, מפת 12 שבועות ולוח זמנים עברי)</span>
        {showDetails ? <ChevronUp className="h-4 w-4 text-teal-600" /> : <ChevronDown className="h-4 w-4 text-teal-600" />}
      </button>

      {showDetails && (
        <div className="space-y-6">
          <HeroProgressAndTip
            percent={cellProgress.percent}
            stageLabel={data.playerStage?.stageText || ""}
            doneCount={cellProgress.done}
            totalCount={cellProgress.total}
            streakDays={studyDayStreak}
            continueLabel={lastVisited ? lastVisited.label : `${nextUncompleted.label}: ${nextUncompleted.title}`}
            onContinue={() =>
              lastVisited
                ? handleStartWithMemory(lastVisited.unitId, lastVisited.subchapterId, lastVisited.label)
                : handleStartWithMemory(nextUncompleted.unitId, nextUncompleted.subchapterId, nextUncompleted.label)
            }
          />

          <PredictedScoreCard
            player={player}
            stageText={data.playerStage?.stageText}
            cellPercent={cellProgress.percent}
            accuracyPct={(() => {
              const studied = data.units.filter((u) => u.courseId === "cell" && u.mastery > 0);
              return studied.length > 0
                ? Math.round(studied.reduce((acc, u) => acc + u.mastery, 0) / studied.length)
                : 0;
            })()}
            wrongBankCount={data.stats.wrongBankCount}
            onStartAdaptiveMock={() => {
              if (onStartAdaptiveMock) onStartAdaptiveMock();
              else onNavigateTab("practice");
            }}
          />

          <MyStudyPathModule
            player={player}
            playerStage={data.playerStage}
            onStartSubchapter={(unitId, subchapterId) => handleStartWithMemory(unitId, subchapterId, `תת-פרק ${subchapterId}`)}
          />

          {errorInsight && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-500/10 px-4 py-3 text-xs text-amber-950 dark:border-amber-800/70 dark:text-amber-200">
              <div className="flex items-center gap-2 font-bold">
                <Brain className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                <span>
                  מאבחן הטעויות שלך ({errorInsight.total} תיוגים): <strong className="tabular-nums">{errorInsight.pct}%</strong>{" "}
                  מהטעויות השבוע הן {errorInsight.msg}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("practice")}
                className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-amber-700 cursor-pointer"
              >
                תרגל חכם
              </button>
            </div>
          )}

          {/* SUB-VIEW SWITCHER */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubView("curriculum")}
              className={`inline-flex min-h-11 items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold transition cursor-pointer ${
                subView === "curriculum"
                  ? "btn-brand shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111b2e] dark:text-slate-200"
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>4 קורסי הבגרות ({data.units.length} יחידות)</span>
            </button>
        <button
          type="button"
          onClick={() => setSubView("schedule")}
          className={`inline-flex min-h-11 items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold transition cursor-pointer ${
            subView === "schedule"
              ? "btn-brand shadow-sm"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111b2e] dark:text-slate-200"
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span>לוח זמנים עברי דינמי + מחולל AI</span>
        </button>
      </div>

      {/* SUB-VIEW A: 4-PILLAR COURSE SWITCHER + UNITS */}
      {subView === "curriculum" && (
        <div className="space-y-4">
          {/* Ordered 4-Course Strip with Dynamic Reorder Controls */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                בחירת קורס ומעבר סדר לימוד (הזזה מעדכנת אוטומטית את לוח הזמנים ומפת הדרך!):
              </div>
              <button
                type="button"
                onClick={() => void handleSelectCourse("all")}
                className={`rounded-xl px-3 py-1 text-[11px] font-extrabold cursor-pointer ${
                  selectedCourseFilter === "all"
                    ? "btn-brand"
                    : "border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                }`}
              >
                הצג את כל {data.units.length} היחידות
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {data.courses.map((c, idx) => {
                const isSelected = selectedCourseFilter === c.id;
                const courseUnits = data.units.filter((u) => u.courseId === c.id);
                const rawTotalSubs = courseUnits.reduce((acc, u) => acc + u.subchapters.length, 0);
                const rawDoneSubs = courseUnits.reduce(
                  (acc, u) =>
                    acc + u.subchapters.filter((sc) => (data.subchapterDoneBy[sc.id] || []).includes(player)).length,
                  0
                );
                const totalSubs = c.id === "cell" ? cellProgress.total : rawTotalSubs;
                const doneSubs = c.id === "cell" ? cellProgress.done : rawDoneSubs;
                const pct = c.id === "cell" ? cellProgress.percent : totalSubs > 0 ? Math.round((doneSubs / totalSubs) * 100) : 0;

                return (
                  <div
                    key={c.id}
                    className={`flex flex-col justify-between rounded-2xl border p-3 transition ${
                      isSelected
                        ? "border-brand bg-brand-soft shadow-xs"
                        : "border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-[#172338]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => void handleSelectCourse(c.id)}
                        className="flex-1 text-right cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-slate-400">
                          <span>#{idx + 1} בסדר</span>
                          <span>• {doneSubs}/{totalSubs}</span>
                        </div>
                        <div className="text-xs font-black text-slate-900 dark:text-white">{c.title}</div>
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveCourseOrder(c.id, "earlier")}
                          title="הקדם קורס זה בסדר הלמידה"
                          className="rounded-md p-1 text-slate-500 hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === data.courses.length - 1}
                          onClick={() => void handleMoveCourseOrder(c.id, "later")}
                          title="דחה קורס זה לסדר מאוחר יותר"
                          className="rounded-md p-1 text-slate-500 hover:bg-white disabled:opacity-30 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div className="progress-brand h-full rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] font-extrabold text-brand tabular-nums">{pct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Deepening Track Picker + Comparison Card */}
            {(selectedCourseFilter === "deepening" || showDeepeningCompare) && (
              <div className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black text-indigo-900 dark:text-indigo-200">
                    <Compass className="h-4 w-4" />
                    <span>בחירת נושא העמקה לפרק ד׳ (15 נקודות בבגרות 043381):</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDeepeningCompare((v) => !v)}
                    className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-extrabold text-indigo-700 shadow-2xs dark:bg-slate-900 dark:text-indigo-300 cursor-pointer"
                  >
                    {showDeepeningCompare ? "סגור השוואת מסלולים" : "השווה בין 3 המסלולים"}
                  </button>
                </div>

                <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                  {DEEPENING_COMPARISON.map((item) => {
                    const active = data.curriculumConfig?.selectedDeepening === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-3 text-xs transition ${
                          active
                            ? "border-indigo-500 bg-white shadow-xs dark:bg-[#111b2e]"
                            : "border-indigo-200/70 bg-white/70 dark:border-slate-700 dark:bg-slate-900/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-black text-slate-900 dark:text-white">{item.title}</span>
                          {active && (
                            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              נבחר
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                          <strong>חיבור לליבה:</strong> {item.connectionToCore}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <strong>מתאים ל:</strong> {item.bestFor}
                        </p>
                        {!active && (
                          <button
                            type="button"
                            onClick={() => void handleSelectDeepeningTrack(item.id)}
                            className="mt-2 w-full rounded-lg bg-indigo-600 py-1.5 text-[11px] font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
                          >
                            בחר מסלול העמקה זה
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedCourseFilter !== "deepening" && (
              <div className="mt-2 text-left">
                <button
                  type="button"
                  onClick={() => setShowDeepeningCompare((v) => !v)}
                  className="text-[11px] font-bold text-brand hover:underline cursor-pointer"
                >
                  {showDeepeningCompare ? "הסתר השוואת נושאי העמקה" : "⚖️ השווה בין 3 נושאי ההעמקה לבגרות (פרק ד׳)"}
                </button>
              </div>
            )}
          </div>

          {/* Units List */}
          <div className="space-y-3">
            {displayedUnits.map((u) => {
              const open = expandedUnit === u.id;
              const unitSummaries = summaries.filter((s) => s.unitId === u.id);
              const barColor =
                u.mastery >= 80 ? "bg-emerald-500" : u.mastery >= 60 ? "bg-amber-500" : "progress-brand";

              return (
                <div
                  key={u.id}
                  className={`overflow-hidden rounded-2xl border bg-white transition dark:bg-[#111b2e] ${
                    u.isActiveFocus ? "border-brand shadow-sm" : "border-slate-200/80 dark:border-white/10"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedUnit(open ? 0 : u.id)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-right hover:bg-slate-50/70 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-7 min-w-7 items-center justify-center rounded-xl bg-brand-soft px-1.5 text-xs font-black text-brand tabular-nums">
                          {u.id}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{u.title}</span>
                        {u.isActiveFocus && (
                          <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[10px] font-extrabold text-brand">
                            מיקוד פעיל
                          </span>
                        )}
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          ({u.questionCount} שאלות)
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${u.mastery}%` }} />
                        </div>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">{u.mastery}%</span>
                      </div>
                    </div>
                    {open ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                  </button>

                  {open && (
                    <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 p-4 dark:border-white/10 dark:bg-[#172338]">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">תתי-פרקים ביחידה {u.id}:</span>
                        <button
                          type="button"
                          onClick={() => handleStartWithMemory(u.id, undefined, `יחידה ${u.id}`)}
                          className="btn-brand rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                        >
                          תרגל את כל יחידה {u.id}
                        </button>
                      </div>

                      {(u.subchapters || []).map((sc) => {
                        const doneBy = data.subchapterDoneBy[sc.id] || [];
                        const iDidIt = doneBy.includes(player);
                        const isMyStage = data.playerStage?.subchapterId === sc.id;
                        const matchedSummary =
                          unitSummaries.find((s) => s.subchapterId === sc.id) || unitSummaries[0];

                        return (
                          <div
                            key={sc.id}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                              isMyStage
                                ? "border-brand bg-brand-soft/40 shadow-2xs dark:bg-[#162742]"
                                : "border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#111b2e]"
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => void handleToggleSubchapter(sc.id, iDidIt)}
                                title={iDidIt ? "סומן כהושלם – לחץ לביטול" : "סמן שלמדתי תת-פרק זה"}
                                className="shrink-0 text-brand hover:scale-110 transition cursor-pointer"
                              >
                                {iDidIt ? (
                                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                ) : (
                                  <Circle className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <div className={`flex flex-wrap items-center gap-1.5 text-xs font-bold ${iDidIt ? "text-emerald-700 dark:text-emerald-300" : ""}`}>
                                  <span>{sc.id} • {sc.title}</span>
                                  {isMyStage && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-brand">
                                      <MapPin className="h-2.5 w-2.5" />
                                      השלב שלי
                                    </span>
                                  )}
                                </div>
                                {doneBy.length > 0 && (
                                  <div className="mt-1 flex flex-wrap items-center gap-1">
                                    <span className="text-[10px] text-slate-400">למדו:</span>
                                    {doneBy
                                      .filter((name) => name !== "יהודה קפלן" && name !== "יהודה")
                                      .map((name) => (
                                      <span
                                        key={name}
                                        title={name}
                                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                                      >
                                        <span>{getInitials(name)}</span>
                                        <span className="hidden sm:inline">{formatShortPlayerName(name, data.players)}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {matchedSummary && (
                                <a
                                  href={matchedSummary.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:border-brand hover:text-brand dark:border-slate-700 dark:text-slate-300"
                                >
                                  <FileText className="h-3.5 w-3.5" /> סיכום
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartWithMemory(u.id, sc.id, `תת-פרק ${sc.id}`)}
                                className="min-h-9 rounded-lg bg-brand-soft px-3 py-1.5 text-[11px] font-extrabold text-brand hover:opacity-85 cursor-pointer"
                              >
                                תרגל תת-פרק
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-VIEW B: DYNAMIC HEBREW CALENDAR SCHEDULE */}
      {subView === "schedule" && (
        <div className="space-y-5">
          {/* 12-WEEK CONSISTENCY HEATMAP */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-100">
                <Flame className="h-4 w-4 text-amber-500" />
                <span>מפת התמדה 12 שבועות אחרונים ({player})</span>
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                רצף פעיל: {studyDayStreak} ימים • סה״כ ימי תיעוד: {(data.studyLogs || []).filter((l) => l.playerName === player).length}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-12 gap-1 sm:grid-cols-[repeat(21,minmax(0,1fr))] lg:grid-cols-[repeat(28,minmax(0,1fr))]">
              {heatmapDays.map((cell) => {
                const bg =
                  cell.mins >= 90
                    ? "bg-emerald-600"
                    : cell.mins >= 45
                      ? "bg-emerald-400"
                      : cell.mins > 0
                        ? "bg-emerald-200 dark:bg-emerald-800"
                        : "bg-slate-100 dark:bg-slate-800";
                return (
                  <div
                    key={cell.dateIso}
                    title={`${cell.dateIso}: ${cell.mins} דק׳`}
                    className={`aspect-square w-full max-w-4 rounded-xs ${bg}`}
                  />
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-end gap-1.5 text-[10px] text-slate-400">
              <span>פחות</span>
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-100 dark:bg-slate-800" />
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-800" />
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" />
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
              <span>יותר</span>
            </div>
          </section>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold">מפת הדרך העברית הדינמית (תשפ״ז–תשפ״ט)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  מסודרת אוטומטית לפי סדר הקורסים הנבחר: {data.courses.map((c) => c.shortTitle).join(" ← ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleResetRoadmapToOrder()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> סנכרן לסדר הקורסים
                </button>
                <button
                  type="button"
                  onClick={() => setAddingMilestone((v) => !v)}
                  className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> הוסף שלב
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printScheduleHtml(
                      "לוח זמנים עברי – מפקדת הביולוגיה PRO v3.9.5",
                      data.schedule.map((m) => ({
                        month: `${m.hebrewMonth} (${m.gregorianHint})`,
                        goal: m.goal,
                        status: m.completedBy.includes(player) ? "הושלם ✓" : "בתהליך",
                      })),
                      data.studyLogs
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" /> הדפסה / PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const weeklyEvents = buildWeeklySlotIcsEvents(data.weeklyRoutine?.slots || []);
                    const roadmapEvents = data.schedule.map((m, idx) => ({
                      uid: `roadmap-${m.id}-${idx}`,
                      summary: `🎯 ביולוגיה 5 יח״ל: ${m.hebrewMonth}`,
                      description: m.goal,
                    }));
                    downloadScheduleIcs([...weeklyEvents, ...roadmapEvents]);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> ייצוא ליומן (.ics)
                </button>
              </div>
            </div>

            {addingMilestone && (
              <form
                onSubmit={handleAddMilestone}
                className="mt-3 grid gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12 dark:border-slate-700 dark:bg-[#172338]"
              >
                <input
                  type="text"
                  value={msMonth}
                  onChange={(e) => setMsMonth(e.target.value)}
                  placeholder="חודש עברי (למשל: אדר א׳ תשפ״ז)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="text"
                  value={msHint}
                  onChange={(e) => setMsHint(e.target.value)}
                  placeholder="תגית / שלב"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  type="text"
                  value={msGoal}
                  onChange={(e) => setMsGoal(e.target.value)}
                  placeholder="יעד מפורט (מה לומדים?)"
                  required
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  className="btn-brand rounded-xl px-3 py-2 text-xs font-extrabold sm:col-span-2 cursor-pointer"
                >
                  שמור שלב
                </button>
              </form>
            )}

            <div className="mt-4 space-y-2">
              {data.schedule.map((m, idx) => {
                const done = m.completedBy.includes(player);
                return (
                  <div
                    key={m.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                      done
                        ? "border-emerald-300/70 bg-emerald-500/10"
                        : "border-slate-200 bg-slate-50/50 dark:border-white/10 dark:bg-[#172338]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleMilestone(m.id)}
                      className="flex flex-1 items-start gap-3 text-right cursor-pointer"
                    >
                      {done ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold">{m.hebrewMonth}</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">({m.gregorianHint})</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{m.goal}</p>
                      </div>
                    </button>
                    <div className="flex flex-wrap items-center gap-1">
                      {m.completedBy
                        .filter((p) => p !== "יהודה קפלן" && p !== "יהודה")
                        .map((p) => (
                        <span
                          key={p}
                          title={p}
                          className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                        >
                          ✓ {formatShortPlayerName(p, data.players)}
                        </span>
                      ))}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveMilestone(m.id, "up")}
                        title="הזז למעלה"
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 disabled:opacity-30 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === data.schedule.length - 1}
                        onClick={() => void handleMoveMilestone(m.id, "down")}
                        title="הזז למטה"
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 disabled:opacity-30 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMilestone(m.id)}
                        title="מחק יעד"
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* AI Custom Schedule Builder */}
          <form
            onSubmit={handleBuildAiSchedule}
            className="space-y-3 rounded-2xl border border-slate-200 bg-brand-soft p-5 dark:border-white/10"
          >
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-brand">
              <Sparkles className="h-4 w-4" />
              <span>מחולל ועורך לוח הזמנים עם AI</span>
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              כתוב מבחנים קרובים או שינויים (למשל: ״יש לנו מבחן במתמטיקה בי׳ בטבת, תעדכן את הלו״ז״ או ״רוצים ללמוד אקולוגיה לפני גוף האדם״) — ואחר כך לחץ על <strong>החל ושמור כלוח הזמנים הפעיל</strong>!
            </p>
            <textarea
              rows={2}
              value={constraints}
              onChange={(e) => setConstraints(e.target.value)}
              placeholder="הזן בקשה או תאריכי מבחנים..."
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            {aiError && <p className="text-xs font-bold text-rose-600">{aiError}</p>}
            <button
              type="submit"
              disabled={aiBusy}
              className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
            >
              {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{aiBusy ? "בונה לוח זמנים..." : "בנה הצעת לוח זמנים מותאמת"}</span>
            </button>

            {aiPlan && (
              <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111b2e]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-extrabold">{aiPlan.title}</h4>
                    {aiPlan.notes && <p className="text-xs text-slate-500 dark:text-slate-400">{aiPlan.notes}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={applyingSchedule}
                      onClick={() => void handleApplyAiSchedule()}
                      className="btn-brand inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{applyingSchedule ? "שומר..." : "החל ושמור כלוח הזמנים הפעיל"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        printScheduleHtml(
                          aiPlan.title,
                          aiPlan.items.map((it) => ({
                            month: it.hebrewLabel,
                            goal: `${it.goal}${it.details ? ` — ${it.details}` : ""}`,
                            status: "מתוכנן",
                          }))
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" /> הדפס / PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadScheduleIcs(
                          aiPlan.items.map((it, idx) => ({
                            uid: `ai-ev-${idx}`,
                            summary: `ביולוגיה: ${it.goal}`,
                            description: `${it.hebrewLabel} – ${it.details}`,
                            dateStr: it.dateIso.replace(/-/g, ""),
                          }))
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> קובץ יומן (.ics)
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {aiPlan.items.map((it, i) => (
                    <div key={i} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-[#172338]">
                      <span className="font-extrabold text-brand">{it.hebrewLabel}</span>
                      <span className="mx-1.5 text-slate-400 tabular-nums">({it.dateIso})</span>
                      <p className="mt-0.5 font-bold">{it.goal}</p>
                      {it.details && <p className="mt-0.5 text-slate-600 dark:text-slate-300">{it.details}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      )}
        </div>
      )}

      <ConceptWebModal
        open={conceptWebOpen}
        onClose={() => setConceptWebOpen(false)}
        onPracticeUnits={(unitId) => handleStartWithMemory(unitId, undefined, `יחידה ${unitId}`)}
      />

      <BreakAndPairsModal
        mode={breakPairsMode}
        onClose={() => setBreakPairsMode(null)}
        playerUnitId={data.playerStage?.unitId || 5}
        player={player}
      />

      <CalmCramModal
        open={calmCramOpen}
        player={player}
        onClose={() => setCalmCramOpen(false)}
      />

      <DailyLogAndQuizModal
        open={dailyModalOpen}
        onClose={() => setDailyModalOpen(false)}
        data={data}
        player={player}
        defaultMinutes={90}
        onDataChanged={onDataChanged}
      />
    </div>
  );
}
