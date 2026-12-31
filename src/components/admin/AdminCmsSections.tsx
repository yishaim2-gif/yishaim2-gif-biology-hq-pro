"use client";

import React, { useState } from "react";
import {
  Save,
  Plus,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  Pin,
  Users,
  Cpu,
  ToggleLeft,
  Calendar,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { AccentPalette, ChatMessage, CourseId, DailyStudyLog, DeepeningTrackId, GuyAiResource, SiteConfig } from "@/types/app";
import { CORE_AND_DEEPENING_COURSES, CurriculumConfig, DEEPENING_TRACK_LABELS, ScheduleMilestone, WeeklyRoutineConfig } from "@/lib/curriculum";
import type { AdminAuditEntry } from "@/lib/audit-log";
import { decryptJsonBackup, encryptJsonBackup, isEncryptedBackupEnvelope } from "@/lib/web-crypto";
import { useUiFeedback } from "../UiFeedback";

export interface CmsData {
  siteConfig: SiteConfig;
  players: string[];
  hasPinByPlayer?: Record<string, boolean>;
  pinLockouts?: Record<string, { attempts: number; lockedUntil: number }>;
  lastLoginAt?: Record<string, string>;
  sessionTimeoutMinutes?: number;
  sessionEpoch?: number;
  storageStatus?: "supabase" | "local";
  aiKeysConfigured?: {
    gemini: boolean;
    groq: boolean;
    openrouter: boolean;
    sambanova: boolean;
  };
  weeklyGoalTarget?: number;
  groupPin: string;
  pinEnabled: boolean;
  curriculumConfig?: CurriculumConfig;
  schedule: ScheduleMilestone[];
  weeklyRoutine?: WeeklyRoutineConfig;
  studyLogs?: DailyStudyLog[];
  guyAiLinks: GuyAiResource[];
  chatMessages: ChatMessage[];
  leaderboardCount: number;
  auditLog?: AdminAuditEntry[];
}

interface CmsSectionProps {
  cms: CmsData;
  setCms: React.Dispatch<React.SetStateAction<CmsData | null>>;
  adminFetch: (url: string, init?: RequestInit) => Promise<Response>;
  notify: (ok: boolean, text: string) => void;
  onChanged: () => void;
  reload: () => Promise<void>;
}

const ACCENTS: Array<{ id: AccentPalette; label: string; dot: string }> = [
  { id: "teal", label: "טורקיז מדעי", dot: "bg-teal-600" },
  { id: "indigo", label: "אינדיגו אקדמי", dot: "bg-indigo-600" },
  { id: "emerald", label: "אזמרגד טבע", dot: "bg-emerald-600" },
  { id: "sky", label: "כחול שמיים", dot: "bg-sky-600" },
  { id: "rose", label: "ורד מודרני", dot: "bg-rose-600" },
];

export function BrandingAndFlagsSection({ cms, setCms, adminFetch, notify, onChanged }: CmsSectionProps) {
  const sc = cms.siteConfig;
  const updateSc = (patch: Partial<SiteConfig>) =>
    setCms((prev) => (prev ? { ...prev, siteConfig: { ...prev.siteConfig, ...patch } } : prev));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_site_config", siteConfig: cms.siteConfig }),
    });
    if (res.ok) {
      notify(true, "המיתוג ומתגי הפיצ׳רים נשמרו בהצלחה!");
      onChanged();
    } else {
      notify(false, "שמירת ההגדרות נכשלה.");
    }
  };

  const flags = [
    { key: "chat" as const, label: "צ׳אט המגמה החי" },
    { key: "labs" as const, label: "מעבדות וירטואליות (אוסמוזה ואנזימים)" },
    { key: "leaderboard" as const, label: "טבלת מובילים ורצפים" },
    { key: "guyAiMocks" as const, label: "מדור מתכונות GuyAI" },
    { key: "liveRooms" as const, label: "חדרי תרגול חי משותפים" },
    { key: "dailyTrap" as const, label: "שאלת המוקש היומית בצ׳אט" },
  ];

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs font-bold">
          כותרת האתר
          <input
            type="text"
            value={sc.title}
            onChange={(e) => updateSc({ title: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="block text-xs font-bold">
          כותרת משנה
          <input
            type="text"
            value={sc.subtitle}
            onChange={(e) => updateSc({ subtitle: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      </div>

      <label className="block text-xs font-bold">
        הודעת ברוכים הבאים במסך הכניסה
        <textarea
          rows={2}
          value={sc.welcomeMessage}
          onChange={(e) => updateSc({ welcomeMessage: e.target.value })}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
      </label>

      <label className="block text-xs font-bold">
        באנר הודעה נעוץ בראש האתר (ריק = מוסתר)
        <input
          type="text"
          value={sc.announcement}
          onChange={(e) => updateSc({ announcement: e.target.value })}
          placeholder="למשל: מתכונת ביום שלישי – להשלים תת-פרק 4.4!"
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        />
      </label>

      <div>
        <span className="block text-xs font-bold">פלטת צבע ראשית</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => updateSc({ accentColor: a.id })}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                sc.accentColor === a.id
                  ? "border-slate-900 bg-slate-100 dark:border-white dark:bg-slate-800"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <span className={`h-3.5 w-3.5 rounded-full ${a.dot}`} />
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
          <ToggleLeft className="h-4 w-4 text-teal-600" />
          <span>מתגי פיצ׳רים (הצגה / הסתרה לכל התלמידים)</span>
        </h4>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {flags.map((f) => (
            <label key={f.key} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-bold dark:bg-slate-900 cursor-pointer">
              <span>{f.label}</span>
              <input
                type="checkbox"
                checked={sc.featureFlags[f.key]}
                onChange={(e) =>
                  updateSc({ featureFlags: { ...sc.featureFlags, [f.key]: e.target.checked } })
                }
                className="h-4 w-4 accent-teal-600"
              />
            </label>
          ))}
        </div>
      </div>

      <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700 cursor-pointer">
        <Save className="h-4 w-4" /> שמור מיתוג ומתגי פיצ׳רים
      </button>
    </form>
  );
}

export function CommunityAndSecuritySection({ cms, setCms, adminFetch, notify, onChanged, reload }: CmsSectionProps) {
  const { confirm } = useUiFeedback();
  const [newPlayer, setNewPlayer] = useState("");
  const [newAdminPw, setNewAdminPw] = useState("");
  const [announcementDraft, setAnnouncementDraft] = useState(cms.siteConfig.announcement || "");
  const [weeklyGoalDraft, setWeeklyGoalDraft] = useState(String(cms.weeklyGoalTarget || 21));
  const [sessionTimeoutDraft, setSessionTimeoutDraft] = useState(String(cms.sessionTimeoutMinutes || 30));
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [savingPinFor, setSavingPinFor] = useState<string>("");
  const [revokingAll, setRevokingAll] = useState(false);
  const [storageCheck, setStorageCheck] = useState<{ busy: boolean; ok?: boolean; text?: string }>({ busy: false });
  const [storageRows, setStorageRows] = useState<Array<{ id: string; updatedAt: string; sizeBytes: number }>>([]);
  const [loadingRows, setLoadingRows] = useState(false);

  const loadStorageMonitor = async () => {
    setLoadingRows(true);
    try {
      const res = await adminFetch("/api/admin/cms?action=storage_monitor");
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json.rows)) {
        setStorageRows(json.rows);
        notify(true, `נטענו ${json.rows.length} שורות מ-Supabase!`);
      } else {
        notify(false, json.error || "שגיאה בטעינת ניטור השורות.");
      }
    } finally {
      setLoadingRows(false);
    }
  };

  const copyWhatsAppReport = async () => {
    const withPin = cms.players.filter((p) => cms.hasPinByPlayer?.[p]).length;
    const recentLogins = cms.players
      .map((p) => {
        const dt = cms.lastLoginAt?.[p];
        return `• ${p}: ${dt ? new Date(dt).toLocaleDateString("he-IL") : "טרם התחבר"}${cms.hasPinByPlayer?.[p] ? " (PIN ✓)" : ""}`;
      })
      .join("\n");
    const report = [
      `📊 *דוח מגמת ביולוגיה PRO — v${cms.siteConfig.version}*`,
      `👥 תלמידים פעילים: ${cms.players.length} (${withPin} עם PIN מאובטח)`,
      `☁️ אחסון: ${cms.storageStatus === "supabase" ? "Supabase מבודד ✓" : "מקומי"}`,
      `⏱️ נעילת אבטחה: ${cms.sessionTimeoutMinutes || 30} דק׳ | דור סשנים: #${cms.sessionEpoch || 1}`,
      `🎯 יעד שבועי: ${cms.weeklyGoalTarget || 21} תרגולים`,
      "",
      "*סטטוס התחברות אחרונה:*",
      recentLogins,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(report);
      notify(true, "דוח שבועי ל-WhatsApp הועתק! אפשר להדביק בקבוצת המגמה.");
    } catch {
      notify(false, "לא ניתן להעתיק אוטומטית בדפדפן זה.");
    }
  };

  const addPlayer = async () => {
    const trimmed = newPlayer.trim();
    if (trimmed.length < 2) return;
    const next = Array.from(new Set([...cms.players, trimmed]));
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_players", players: next }),
    });
    if (res.ok) {
      setNewPlayer("");
      setCms((p) => (p ? { ...p, players: next } : p));
      notify(true, `התלמיד/ה "${trimmed}" נוסף לקבוצה.`);
      onChanged();
    } else {
      const json = await res.json().catch(() => ({}));
      notify(false, json.error || "הוספת המשתמש נכשלה.");
    }
  };

  const removePlayer = async (name: string) => {
    if (cms.players.length <= 1) return;
    const next = cms.players.filter((p) => p !== name);
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_players", players: next }),
    });
    if (res.ok) {
      setCms((p) => (p ? { ...p, players: next } : p));
      notify(true, `התלמיד/ה "${name}" הוסר.`);
      onChanged();
    } else {
      const json = await res.json().catch(() => ({}));
      notify(false, json.error || "הסרת המשתמש נכשלה.");
    }
  };

  const setUserPin = async (name: string) => {
    const clean = (pinDrafts[name] || "").replace(/\D/g, "").slice(0, 6);
    if (!/^\d{4,6}$/.test(clean)) {
      notify(false, `הקוד האישי עבור ${name} חייב להכיל 4 עד 6 ספרות.`);
      return;
    }
    setSavingPinFor(name);
    try {
      const res = await adminFetch("/api/admin/cms", {
        method: "POST",
        body: JSON.stringify({ action: "set_user_pin", playerName: name, pin: clean }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setPinDrafts((prev) => ({ ...prev, [name]: "" }));
        setCms((p) =>
          p
            ? {
                ...p,
                hasPinByPlayer: { ...(p.hasPinByPlayer || {}), [name]: true },
                pinLockouts: json.lockouts || p.pinLockouts,
              }
            : p
        );
        notify(true, `הקוד האישי של ${name} נשמר באחסון החיצוני בהצלחה!`);
        onChanged();
      } else {
        notify(false, json.error || `שמירת הקוד עבור ${name} נכשלה.`);
      }
    } finally {
      setSavingPinFor("");
    }
  };

  const unlockUserPin = async (name: string) => {
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "unlock_user_pin", playerName: name }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setCms((p) => (p ? { ...p, pinLockouts: json.lockouts || {} } : p));
      notify(true, `הנעילה של ${name} שוחררה בהצלחה.`);
      onChanged();
    } else {
      notify(false, json.error || "שחרור הנעילה נכשל.");
    }
  };

  const resetUserPin = async (name: string) => {
    const ok = await confirm({
      title: `איפוס קוד אישי ל-${name}`,
      message: `לאפס את הקוד האישי של ${name}? בכניסה הבאה הוא יתבקש לבחור קוד חדש.`,
      confirmLabel: "אפס קוד PIN",
      danger: true,
    });
    if (!ok) return;
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "reset_user_pin", playerName: name }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setCms((p) =>
        p
          ? {
              ...p,
              hasPinByPlayer: { ...(p.hasPinByPlayer || {}), [name]: false },
              pinLockouts: json.lockouts || p.pinLockouts,
            }
          : p
      );
      notify(true, `הקוד האישי של ${name} אופס בהצלחה.`);
      onChanged();
    } else {
      notify(false, json.error || "איפוס הקוד נכשל.");
    }
  };

  const revokeAllSessions = async () => {
    const ok = await confirm({
      title: "ניתוק כפוי של כל המכשירים",
      message: "לנתק מיידית את כל המכשירים המחוברים? כל החברים יתבקשו להזין שוב את הקוד האישי שלהם.",
      confirmLabel: "נתק את כולם",
      danger: true,
    });
    if (!ok) return;
    setRevokingAll(true);
    try {
      const res = await adminFetch("/api/admin/cms", {
        method: "POST",
        body: JSON.stringify({ action: "revoke_all_sessions" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setCms((p) => (p ? { ...p, sessionEpoch: json.sessionEpoch || (p.sessionEpoch || 1) + 1 } : p));
        notify(true, `כל הסשנים הפעילים נותקו! (דור אבטחה ${json.sessionEpoch || ""})`);
        onChanged();
      } else {
        notify(false, json.error || "ניתוק המכשירים נכשל.");
      }
    } finally {
      setRevokingAll(false);
    }
  };

  const checkSupabaseHealth = async () => {
    setStorageCheck({ busy: true });
    try {
      const res = await fetch("/api/health/supabase", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok !== false && json.configured !== false) {
        setStorageCheck({ busy: false, ok: true, text: "מחובר ותקין — כל הכתיבות נשמרות בענן (Supabase)." });
      } else if (json.configured === false) {
        setStorageCheck({ busy: false, ok: false, text: "Supabase לא מוגדר בסביבה זו — פועל במצב שמירה מקומית." });
      } else {
        setStorageCheck({ busy: false, ok: false, text: json.error || "זוהתה תקלה בחיבור לאחסון החיצוני." });
      }
    } catch {
      setStorageCheck({ busy: false, ok: false, text: "אין תקשורת לשרת לבדיקת האחסון." });
    }
  };

  const saveAnnouncement = async (text: string) => {
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_announcement", announcement: text }),
    });
    if (res.ok) {
      setAnnouncementDraft(text);
      setCms((p) => (p ? { ...p, siteConfig: { ...p.siteConfig, announcement: text } } : p));
      notify(true, text ? "ההכרזה המוצמדת פורסמה בדף הבית!" : "ההכרזה המוצמדת הוסרה.");
      onChanged();
    }
  };

  const saveWeeklyGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(5, Math.min(500, Number(weeklyGoalDraft) || 21));
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_weekly_goal", weeklyGoalTarget: num }),
    });
    if (res.ok) {
      setWeeklyGoalDraft(String(num));
      setCms((p) => (p ? { ...p, weeklyGoalTarget: num } : p));
      notify(true, `היעד השבועי הקבוצתי עודכן ל-${num} תרגולים.`);
      onChanged();
    }
  };

  const exportCloudBackup = async () => {
    const res = await adminFetch("/api/admin/cms?action=export_all");
    if (!res.ok) {
      notify(false, "ייצוא הגיבוי נכשל.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `biology-hq-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify(true, "גיבוי JSON מלא מהענן הורד בהצלחה.");
  };

  const importCloudBackup = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const ok = await confirm({
        title: "שחזור גיבוי JSON מלא",
        message: "לשחזר את כל הנתונים מהקובץ לענן? פעולה זו דורסת את המצב הנוכחי.",
        confirmLabel: "שחזר גיבוי",
        danger: true,
      });
      if (!ok) return;
      const res = await adminFetch("/api/admin/cms", {
        method: "POST",
        body: JSON.stringify({ action: "import_full_db", db: parsed }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        notify(true, "הגיבוי שוחזר בהצלחה לענן!");
        await reload();
        onChanged();
      } else {
        notify(false, json.error || "שחזור הגיבוי נכשל.");
      }
    } catch {
      notify(false, "קובץ JSON אינו תקין.");
    }
  };

  const saveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    const timeoutVal = Math.max(5, Math.min(240, Math.round(Number(sessionTimeoutDraft) || 30)));
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({
        action: "update_security",
        pinEnabled: cms.pinEnabled,
        groupPin: cms.groupPin,
        sessionTimeoutMinutes: timeoutVal,
        newAdminPassword: newAdminPw.trim() || undefined,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setNewAdminPw("");
      setSessionTimeoutDraft(String(timeoutVal));
      setCms((p) => (p ? { ...p, sessionTimeoutMinutes: timeoutVal } : p));
      notify(true, `הגדרות האבטחה נשמרו בענן! (ניתוק אוטומטי לאחר ${timeoutVal} דקות)`);
      onChanged();
    } else {
      notify(false, json.error || "שמירת הגדרות האבטחה נכשלה.");
    }
  };

  const resetLeaderboard = async () => {
    const ok = await confirm({
      title: "איפוס טבלת מובילים",
      message: "לאפס את כל תוצאות טבלת המובילים? פעולה זו אינה הפיכה.",
      confirmLabel: "אפס תוצאות",
      danger: true,
    });
    if (!ok) return;
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "reset_leaderboard" }),
    });
    if (res.ok) {
      notify(true, "טבלת המובילים אופסה.");
      await reload();
      onChanged();
    }
  };

  const togglePinMsg = async (m: ChatMessage) => {
    await adminFetch("/api/chat", { method: "PATCH", body: JSON.stringify({ id: m.id, pinned: !m.pinned }) });
    await reload();
  };

  const deleteMsg = async (id: string) => {
    await adminFetch(`/api/chat?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await reload();
  };

  return (
    <div className="space-y-6">
      {/* Live Cloud Storage Health & Session Epoch */}
      <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
              סטטוס אחסון חיצוני (Supabase) וסשנים פעילים
            </h4>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-800/80 dark:text-emerald-300/80">
              מצב נוכחי: <strong>{cms.storageStatus === "supabase" ? "ענן מבודד (auth_pins_v1 + main + ai_telemetry_v1)" : "שמירה מקומית"}</strong>
              {" • "}דור אבטחה: <strong>#{cms.sessionEpoch || 1}</strong>
              {" • "}פסק זמן: <strong>{cms.sessionTimeoutMinutes || 30} דק׳</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={storageCheck.busy}
              onClick={() => void checkSupabaseHealth()}
              className="rounded-xl border border-emerald-400 bg-white px-3 py-1.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100/60 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200 cursor-pointer"
            >
              {storageCheck.busy ? "בודק..." : "בדוק חיבור לענן"}
            </button>
            <button
              type="button"
              disabled={loadingRows}
              onClick={() => void loadStorageMonitor()}
              className="rounded-xl border border-sky-400 bg-white px-3 py-1.5 text-xs font-extrabold text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-200 cursor-pointer"
            >
              {loadingRows ? "טוען שורות..." : "ניטור שורות Supabase"}
            </button>
            <button
              type="button"
              onClick={() => void copyWhatsAppReport()}
              className="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-teal-700 cursor-pointer"
            >
              דוח ל-WhatsApp
            </button>
            <button
              type="button"
              disabled={revokingAll}
              onClick={() => void revokeAllSessions()}
              className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              {revokingAll ? "מנתק..." : "נתק את כל המכשירים עכשיו"}
            </button>
          </div>
        </div>
        {storageCheck.text && (
          <div
            className={`mt-2.5 rounded-xl px-3 py-2 text-xs font-bold ${
              storageCheck.ok
                ? "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
                : "bg-rose-500/15 text-rose-900 dark:text-rose-200"
            }`}
          >
            {storageCheck.text}
          </div>
        )}
        {storageRows.length > 0 && (
          <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-emerald-200/70 bg-white/90 p-2 dark:border-emerald-900/50 dark:bg-slate-900/70">
            <table className="w-full text-right text-[11px]">
              <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                <tr>
                  <th className="py-1 font-bold">שורה (id)</th>
                  <th className="py-1 font-bold">גודל</th>
                  <th className="py-1 font-bold">עודכן לאחרונה</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {storageRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1 font-mono font-bold text-slate-800 dark:text-slate-200" dir="ltr">
                      {r.id}
                    </td>
                    <td className="py-1 tabular-nums text-slate-600 dark:text-slate-400">
                      {(r.sizeBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-1 tabular-nums text-slate-500" dir="ltr">
                      {r.updatedAt
                        ? new Date(r.updatedAt).toLocaleString("he-IL", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pinned Announcement for HomeTab */}
      <div className="rounded-2xl border border-amber-300/70 bg-amber-50/40 p-4 dark:border-amber-800/60 dark:bg-amber-950/20">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-amber-900 dark:text-amber-200">
          <Pin className="h-4 w-4" /> הכרזה מוצמדת לדף הבית (מופיעה לכולם)
        </h4>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <input
            type="text"
            value={announcementDraft}
            onChange={(e) => setAnnouncementDraft(e.target.value)}
            placeholder="כתוב הודעה קצרה שתוצמד בראש דף הבית לכל הקבוצה..."
            className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={() => void saveAnnouncement(announcementDraft.trim())}
            className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-amber-700 cursor-pointer"
          >
            פרסם הכרזה
          </button>
          {cms.siteConfig.announcement && (
            <button
              type="button"
              onClick={() => void saveAnnouncement("")}
              className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              מחק הכרזה
            </button>
          )}
        </div>
      </div>

      {/* Players & Full Personal PIN Control */}
      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold">
          <Users className="h-4 w-4 text-teal-600" /> שליטה מלאה בחברי הקבוצה ובסיסמאות אישיות ({cms.players.length})
        </h4>
        <p className="mt-1 text-[11px] text-slate-500">
          כל קוד נשמר מוצפן ב-PBKDF2 בשורה מבודדת בענן (<code>auth_pins_v1</code>) — אפשר לקבוע, לשנות, לשחרר נעילה או לאפס לכל משתמש ישירות מכאן.
        </p>
        <div className="mt-3 space-y-2.5">
          {cms.players.map((p) => {
            const hasPin = Boolean(cms.hasPinByPlayer?.[p]);
            const lock = cms.pinLockouts?.[p];
            const isLocked = Boolean(lock && lock.lockedUntil > Date.now());
            const lastLogin = cms.lastLoginAt?.[p];
            const draft = pinDrafts[p] || "";
            return (
              <div
                key={p}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2.5 text-xs font-bold dark:border-slate-700/80 dark:bg-slate-800/70"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-900 dark:text-white">{p}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      hasPin
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    }`}
                  >
                    {hasPin ? "🔐 קוד שמור בענן" : "טרם הוגדר קוד"}
                  </span>
                  {isLocked && (
                    <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300">
                      נעול ({lock?.attempts || 5} ניסיונות)
                    </span>
                  )}
                  {lastLogin && (
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                      כניסה אחרונה:{" "}
                      {new Date(lastLogin).toLocaleString("he-IL", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={6}
                    value={draft}
                    onChange={(e) =>
                      setPinDrafts((prev) => ({
                        ...prev,
                        [p]: e.target.value.replace(/\D/g, "").slice(0, 6),
                      }))
                    }
                    placeholder={hasPin ? "קוד חדש" : "הגדר PIN"}
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-mono text-[11px] font-bold dark:border-slate-600 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    disabled={savingPinFor === p || draft.length < 4}
                    onClick={() => void setUserPin(p)}
                    className="rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-teal-700 disabled:opacity-40 cursor-pointer"
                  >
                    {savingPinFor === p ? "שומר..." : hasPin ? "עדכן PIN" : "קבע PIN"}
                  </button>
                  {isLocked && (
                    <button
                      type="button"
                      onClick={() => void unlockUserPin(p)}
                      className="rounded-lg border border-emerald-400 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      שחרר נעילה
                    </button>
                  )}
                  {hasPin && (
                    <button
                      type="button"
                      onClick={() => void resetUserPin(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> אפס PIN
                    </button>
                  )}
                  {cms.players.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void removePlayer(p)}
                      title={`הסר את ${p}`}
                      className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={newPlayer}
            onChange={(e) => setNewPlayer(e.target.value)}
            placeholder="שם תלמיד/ה חדש..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <button type="button" onClick={() => void addPlayer()} className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> הוסף
          </button>
        </div>
      </div>

      {/* Weekly Group Goal + Cloud JSON Backup/Restore */}
      <div className="grid gap-3 sm:grid-cols-2">
        <form onSubmit={(e) => void saveWeeklyGoal(e)} className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <h4 className="text-sm font-extrabold">יעד שבועי קבוצתי</h4>
          <div className="flex gap-2">
            <input
              type="number"
              min={5}
              max={500}
              value={weeklyGoalDraft}
              onChange={(e) => setWeeklyGoalDraft(e.target.value)}
              className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-slate-700 dark:bg-slate-900"
            />
            <button type="submit" className="rounded-xl bg-teal-600 px-4 py-1.5 text-xs font-bold text-white cursor-pointer">
              שמור יעד
            </button>
          </div>
          <p className="text-[11px] text-slate-500">מספר תרגולים משותפים בשבוע בטבלת הקבוצה.</p>
        </form>

        <div className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <h4 className="text-sm font-extrabold">גיבוי ושחזור JSON מלא מהענן</h4>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void exportCloudBackup()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> ייצא JSON
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" /> שחזר מגיבוי
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importCloudBackup(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Group PIN, Session Timeout & Admin Password */}
      <form onSubmit={saveSecurity} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h4 className="text-sm font-extrabold">אבטחת התחברות, ניתוק אוטומטי וסיסמת מנהל</h4>
        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={cms.pinEnabled}
            onChange={(e) => setCms((p) => (p ? { ...p, pinEnabled: e.target.checked } : p))}
            className="h-4 w-4 accent-teal-600"
          />
          <span>דרוש קוד קבוצה בכניסה ראשונה</span>
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-bold">
            קוד קבוצה (4+ ספרות)
            <input
              type="text"
              dir="ltr"
              value={cms.groupPin}
              onChange={(e) => setCms((p) => (p ? { ...p, groupPin: e.target.value } : p))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="block text-xs font-bold">
            נעילה אוטומטית אחרי יציאה (דקות)
            <input
              type="number"
              min={5}
              max={240}
              dir="ltr"
              value={sessionTimeoutDraft}
              onChange={(e) => setSessionTimeoutDraft(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="block text-xs font-bold">
            שינוי סיסמת מנהל (השאר ריק ללא שינוי)
            <input
              type="password"
              dir="ltr"
              value={newAdminPw}
              onChange={(e) => setNewAdminPw(e.target.value)}
              placeholder="לפחות 6 תווים..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
        </div>
        <button type="submit" className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white cursor-pointer">
          שמור אבטחה
        </button>
      </form>

      {/* Chat Moderation & Leaderboard Reset */}
      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold">ניהול הודעות צ׳אט ({cms.chatMessages.length})</h4>
          <button
            type="button"
            onClick={() => void resetLeaderboard()}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" /> אפס טבלת מובילים ({cms.leaderboardCount})
          </button>
        </div>
        <div className="mt-3 max-h-52 space-y-1.5 overflow-y-auto">
          {cms.chatMessages.slice().reverse().map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900">
              <div className="min-w-0 flex-1 truncate">
                <strong>{m.playerName}:</strong> {m.text || "(שאלה/קובץ)"}
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => void togglePinMsg(m)} className={`rounded p-1 cursor-pointer ${m.pinned ? "text-amber-600" : "text-slate-400"}`}>
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => void deleteMsg(m.id)} className="rounded p-1 text-rose-500 cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ScheduleAndLinksSection({ cms, setCms, adminFetch, notify, onChanged }: CmsSectionProps) {
  const [newMonth, setNewMonth] = useState("");
  const [newGoal, setNewGoal] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  const saveSchedule = async (next: ScheduleMilestone[]) => {
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_schedule", schedule: next }),
    });
    if (res.ok) {
      setCms((p) => (p ? { ...p, schedule: next } : p));
      notify(true, "לוח הזמנים העברי עודכן!");
      onChanged();
    }
  };

  const saveLinks = async (next: GuyAiResource[]) => {
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_guyai_links", links: next }),
    });
    if (res.ok) {
      setCms((p) => (p ? { ...p, guyAiLinks: next } : p));
      notify(true, "קישורי GuyAI והמתכונות עודכנו!");
      onChanged();
    }
  };

  const saveCurriculumOrder = async (patch: Partial<CurriculumConfig>) => {
    const nextCfg: CurriculumConfig = {
      courseOrder: cms.curriculumConfig?.courseOrder || ["cell", "human", "ecology", "deepening"],
      selectedDeepening: cms.curriculumConfig?.selectedDeepening || "gene_regulation",
      activeCourseId: cms.curriculumConfig?.activeCourseId || "cell",
      targetBagrutYear: cms.curriculumConfig?.targetBagrutYear || "תשפ״ח (יוני 2028)",
      targetBagrutDateIso: cms.curriculumConfig?.targetBagrutDateIso || "2028-06-15",
      ...patch,
    };
    const res = await adminFetch("/api/schedule", {
      method: "POST",
      body: JSON.stringify({
        action: "update_curriculum_order",
        ...nextCfg,
        rebuildRoadmap: true,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setCms((p) =>
        p ? { ...p, curriculumConfig: json.curriculumConfig || nextCfg, schedule: json.schedule || p.schedule } : p
      );
      notify(true, "סדר הקורסים ומסלול ההעמקה עודכנו במערכת ובלוח הזמנים!");
      onChanged();
    }
  };

  const deleteStudyLog = async (logId: string) => {
    const res = await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "delete_study_log", logId }),
    });
    if (res.ok) {
      setCms((p) => (p ? { ...p, studyLogs: (p.studyLogs || []).filter((l) => l.id !== logId) } : p));
      notify(true, "רישום הלמידה נמחק.");
      onChanged();
    }
  };

  const orderList: CourseId[] = cms.curriculumConfig?.courseOrder || ["cell", "human", "ecology", "deepening"];

  return (
    <div className="space-y-6">
      {/* Super-Admin 3+1 Course Order, Deepening Track & Target Bagrut Date */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
        <h4 className="text-sm font-extrabold text-indigo-900 dark:text-indigo-200">
          🧭 ניהול מבנה 3+1 קורסים, נושא העמקה ויעד בגרות
        </h4>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-bold">סדר לימוד הקורסים:</span>
            {orderList.map((cid, idx) => {
              const c = CORE_AND_DEEPENING_COURSES.find((x) => x.id === cid);
              return (
                <div key={cid} className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs dark:bg-slate-900">
                  <span className="font-bold">#{idx + 1} {c?.title || cid}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...orderList];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        void saveCurriculumOrder({ courseOrder: copy });
                      }}
                      className="rounded border px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-30 cursor-pointer"
                    >
                      הקדם
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderList.length - 1}
                      onClick={() => {
                        const copy = [...orderList];
                        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                        void saveCurriculumOrder({ courseOrder: copy });
                      }}
                      className="rounded border px-1.5 py-0.5 text-[10px] font-bold disabled:opacity-30 cursor-pointer"
                    >
                      אחר
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-bold">
              נושא העמקה נבחר (פרק ד׳)
              <select
                value={cms.curriculumConfig?.selectedDeepening || "gene_regulation"}
                onChange={(e) => void saveCurriculumOrder({ selectedDeepening: e.target.value as DeepeningTrackId })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {(Object.keys(DEEPENING_TRACK_LABELS) as DeepeningTrackId[]).map((tid) => (
                  <option key={tid} value={tid}>
                    {DEEPENING_TRACK_LABELS[tid]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-bold">
              תאריך יעד לבגרות העיונית 043381
              <input
                type="date"
                value={cms.curriculumConfig?.targetBagrutDateIso || "2028-06-15"}
                onChange={(e) => void saveCurriculumOrder({ targetBagrutDateIso: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold">
          <Calendar className="h-4 w-4 text-teal-600" /> עריכת לוח זמנים עברי ({cms.schedule.length} יעדים)
        </h4>
        <div className="mt-3 space-y-2">
          {cms.schedule.map((m, idx) => (
            <div key={m.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-900">
              <span className="w-28 shrink-0 font-extrabold">{m.hebrewMonth}</span>
              <input
                type="text"
                value={m.goal}
                onChange={(e) => {
                  const copy = [...cms.schedule];
                  copy[idx] = { ...copy[idx], goal: e.target.value };
                  setCms((p) => (p ? { ...p, schedule: copy } : p));
                }}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => void saveSchedule(cms.schedule.filter((x) => x.id !== m.id))}
                className="p-1 text-rose-500 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={newMonth}
            onChange={(e) => setNewMonth(e.target.value)}
            placeholder="חודש עברי (למשל: סיוון תשפ״ח)"
            className="w-44 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="text"
            value={newGoal}
            onChange={(e) => setNewGoal(e.target.value)}
            placeholder="יעד לימודי..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={() => {
              if (!newMonth.trim() || !newGoal.trim()) return;
              const next = [
                ...cms.schedule,
                { id: `ms-${Date.now()}`, hebrewMonth: newMonth.trim(), gregorianHint: "", goal: newGoal.trim(), unitIds: [], completedBy: [] },
              ];
              setNewMonth("");
              setNewGoal("");
              void saveSchedule(next);
            }}
            className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            הוסף יעד
          </button>
          <button
            type="button"
            onClick={() => void saveSchedule(cms.schedule)}
            className="rounded-xl border border-teal-500 px-3.5 py-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 cursor-pointer"
          >
            שמור עריכות לו״ז
          </button>
        </div>
      </div>

      {/* Study Logs Audit */}
      {(cms.studyLogs || []).length > 0 && (
        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <h4 className="text-sm font-extrabold">יומני &quot;מה למדתי היום&quot; ({cms.studyLogs!.length})</h4>
          <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
            {cms.studyLogs!.slice(0, 20).map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-900">
                <span className="truncate">
                  <strong>{log.playerName}</strong> ({log.dateIso}, {log.minutesStudied}ד׳): {log.summaryText || log.unitIds.join(",")}
                </span>
                <button type="button" onClick={() => void deleteStudyLog(log.id)} className="text-rose-500 cursor-pointer">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GuyAI Links */}
      <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold">
          <ExternalLink className="h-4 w-4 text-violet-600" /> קישורי GuyAI ומתכונות ({cms.guyAiLinks.length})
        </h4>
        <div className="mt-3 space-y-2">
          {cms.guyAiLinks.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900">
              <div className="min-w-0 flex-1 truncate">
                <strong>{l.title}</strong> — <span className="text-slate-500">{l.url}</span>
              </div>
              <button type="button" onClick={() => void saveLinks(cms.guyAiLinks.filter((x) => x.id !== l.id))} className="text-rose-500 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
            placeholder="כותרת הקישור..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="url"
            dir="ltr"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://www.guyai.co.il/..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={() => {
              if (!linkTitle.trim() || !linkUrl.trim()) return;
              const next: GuyAiResource[] = [
                ...cms.guyAiLinks,
                { id: `link-${Date.now()}`, title: linkTitle.trim(), description: "נוסף ע״י מנהל המגמה", url: linkUrl.trim(), category: "mock" },
              ];
              setLinkTitle("");
              setLinkUrl("");
              void saveLinks(next);
            }}
            className="rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
          >
            הוסף קישור
          </button>
        </div>
      </div>
    </div>
  );
}

export function AiAndBackupSection({ cms, setCms, adminFetch, notify, onChanged, reload }: CmsSectionProps) {
  const [groqKey, setGroqKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [sambanovaKey, setSambanovaKey] = useState("");
  const [backupPassword, setBackupPassword] = useState("");
  const [clearingAudit, setClearingAudit] = useState(false);

  const saveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminFetch("/api/admin/cms", {
      method: "POST",
      body: JSON.stringify({ action: "update_site_config", siteConfig: cms.siteConfig }),
    });
    if (groqKey.trim() || geminiKey.trim() || openrouterKey.trim() || sambanovaKey.trim()) {
      await adminFetch("/api/admin/cms", {
        method: "POST",
        body: JSON.stringify({
          action: "update_ai_keys",
          ...(groqKey.trim() ? { groqApiKey: groqKey.trim() } : {}),
          ...(geminiKey.trim() ? { geminiApiKey: geminiKey.trim() } : {}),
          ...(openrouterKey.trim() ? { openrouterApiKey: openrouterKey.trim() } : {}),
          ...(sambanovaKey.trim() ? { sambanovaApiKey: sambanovaKey.trim() } : {}),
        }),
      });
      setGroqKey("");
      setGeminiKey("");
      setOpenrouterKey("");
      setSambanovaKey("");
      await reload();
    }
    notify(true, "הגדרות ה-AI המרכזיות נשמרו!");
    onChanged();
  };

  const handleExportBackup = async (encrypt: boolean) => {
    if (encrypt && backupPassword.trim().length < 4) {
      notify(false, "להצפנה בסיסמה הזן לפחות 4 תווים.");
      return;
    }
    const res = await adminFetch("/api/admin/cms?action=export_all");
    if (!res.ok) {
      notify(false, "ייצוא הגיבוי נכשל.");
      return;
    }
    const rawJson = await res.json();
    let payload: unknown = rawJson;
    let filename = `biology-hq-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (encrypt) {
      payload = await encryptJsonBackup(rawJson, backupPassword.trim());
      filename = `biology-hq-backup-encrypted-${new Date().toISOString().slice(0, 10)}.json`;
      notify(true, "הגיבוי הוצפן ב-AES-256-GCM והורד!");
    } else {
      notify(true, "הגיבוי הורד בהצלחה!");
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFullImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      let parsed: unknown = JSON.parse(await f.text());
      if (isEncryptedBackupEnvelope(parsed)) {
        const pw = backupPassword.trim() || window.prompt("הגיבוי מוצפן ב-AES-GCM. הזן את סיסמת הפענוח:") || "";
        if (!pw) {
          notify(false, "בוטל — נדרשת סיסמה לפענוח הגיבוי המוצפן.");
          e.target.value = "";
          return;
        }
        parsed = await decryptJsonBackup(parsed, pw);
      }
      const res = await adminFetch("/api/admin/cms", {
        method: "POST",
        body: JSON.stringify({ action: "import_full_db", db: parsed }),
      });
      if (res.ok) {
        notify(true, "מסד הנתונים שוחזר במלואו מהגיבוי!");
        await reload();
        onChanged();
      } else {
        notify(false, "קובץ הגיבוי אינו תקין.");
      }
    } catch (err) {
      notify(false, err instanceof Error ? err.message : "שגיאה בקריאת קובץ JSON.");
    }
    e.target.value = "";
  };

  const handleClearAudit = async () => {
    setClearingAudit(true);
    try {
      const res = await adminFetch("/api/admin/cms", {
        method: "POST",
        body: JSON.stringify({ action: "clear_audit_log" }),
      });
      if (res.ok) {
        setCms((p) => (p ? { ...p, auditLog: [] } : p));
        notify(true, "יומן הביקורת נוקה.");
      }
    } finally {
      setClearingAudit(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={saveAi} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold">
          <Cpu className="h-4 w-4 text-teal-600" /> ניהול מנוע AI לכלל התלמידים
        </h4>
        <label className="block text-xs font-bold">
          מנוע ברירת מחדל
          <select
            value={cms.siteConfig.defaultAiEngine}
            onChange={(e) =>
              setCms((p) =>
                p
                  ? {
                      ...p,
                      siteConfig: {
                        ...p.siteConfig,
                        defaultAiEngine: e.target.value as "puter" | "groq" | "gemini",
                      },
                    }
                  : p
              )
            }
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="puter">Puter.js (חינמי ללא מפתח – מומלץ)</option>
            <option value="groq">Groq API (Llama 3.3 70B)</option>
            <option value="gemini">Google Gemini API</option>
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold">
            <span className="flex items-center justify-between">
              <span>מפתח Groq מרכזי (אופציונלי)</span>
              {cms.aiKeysConfigured?.groq && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  מוגדר ✓
                </span>
              )}
            </span>
            <input
              type="password"
              dir="ltr"
              value={groqKey}
              onChange={(e) => setGroqKey(e.target.value)}
              placeholder="gsk_..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="block text-xs font-bold">
            <span className="flex items-center justify-between">
              <span>מפתח Gemini מרכזי (אופציונלי)</span>
              {cms.aiKeysConfigured?.gemini && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  מוגדר ✓
                </span>
              )}
            </span>
            <input
              type="password"
              dir="ltr"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIza..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="block text-xs font-bold">
            <span className="flex items-center justify-between">
              <span>מפתח OpenRouter (Failover חינמי)</span>
              {cms.aiKeysConfigured?.openrouter && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  מוגדר ✓
                </span>
              )}
            </span>
            <input
              type="password"
              dir="ltr"
              value={openrouterKey}
              onChange={(e) => setOpenrouterKey(e.target.value)}
              placeholder="sk-or-..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <label className="block text-xs font-bold">
            <span className="flex items-center justify-between">
              <span>מפתח SambaNova (Vision Failover)</span>
              {cms.aiKeysConfigured?.sambanova && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  מוגדר ✓
                </span>
              )}
            </span>
            <input
              type="password"
              dir="ltr"
              value={sambanovaKey}
              onChange={(e) => setSambanovaKey(e.target.value)}
              placeholder="sn-..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
        </div>
        <label className="block text-xs font-bold">
          הנחיות נוספות למורה ה-AI (System Prompt)
          <textarea
            rows={3}
            value={cms.siteConfig.aiSystemPrompt}
            onChange={(e) =>
              setCms((p) =>
                p ? { ...p, siteConfig: { ...p.siteConfig, aiSystemPrompt: e.target.value } } : p
              )
            }
            placeholder="למשל: הדגש תמיד רצף סיבתי קצר ודוגמאות מקמפוס IL..."
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="block text-xs font-bold">
          הנחיות נוספות לתמיכה הטכנית באתר (יוזרקו למצב 🛠️ עזרה טכנית)
          <textarea
            rows={2}
            value={cms.siteConfig.customTechFaq || ""}
            onChange={(e) =>
              setCms((p) =>
                p ? { ...p, siteConfig: { ...p.siteConfig, customTechFaq: e.target.value } } : p
              )
            }
            placeholder="למשל: כתובת ה-Vercel המעודכנת של הקבוצה או הוראות ייחודיות לביה״ס..."
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <button type="submit" className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-extrabold text-white cursor-pointer">
          שמור הגדרות AI
        </button>
      </form>

      {/* Full DB Backup & Restore (with optional AES-256-GCM encryption) */}
      <div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/25">
        <h4 className="text-sm font-extrabold text-teal-900 dark:text-teal-200">
          גיבוי ושחזור מלא של מסד הנתונים (JSON + הצפנת AES-GCM אופציונלית)
        </h4>
        <div className="max-w-sm">
          <input
            type="password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            placeholder="סיסמת הצפנה/פענוח (אופציונלי, 4+ תווים)..."
            className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2 text-xs dark:border-teal-800 dark:bg-slate-900"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportBackup(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            <Download className="h-4 w-4" /> הורד גיבוי מלא (JSON)
          </button>

          <button
            type="button"
            onClick={() => void handleExportBackup(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            <Download className="h-4 w-4" /> הורד גיבוי מוצפן (AES-GCM)
          </button>

          <label className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400 bg-white px-4 py-2 text-xs font-extrabold text-teal-800 dark:bg-slate-900 dark:text-teal-200 cursor-pointer">
            <Upload className="h-4 w-4" /> שחזר מגיבוי (רגיל / מוצפן)
            <input type="file" accept=".json" className="hidden" onChange={handleFullImport} />
          </label>

          <button
            type="button"
            onClick={() => {
              window.location.href = "/api/download-project";
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white dark:bg-slate-700 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" /> הורד את כל האתר (ZIP)
          </button>
        </div>
      </div>

      {/* Lightweight Admin Audit Log (up to 100 latest sensitive actions) */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            יומן ביקורת מנהל ({cms.auditLog?.length || 0}/100 פעולות אחרונות)
          </h4>
          {(cms.auditLog?.length || 0) > 0 && (
            <button
              type="button"
              disabled={clearingAudit}
              onClick={() => void handleClearAudit()}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
            >
              נקה יומן
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-500">
          מתעד רק פעולות רגישות (כניסת מנהל, איפוס PIN, ייצוא/שחזור גיבוי, שינויי אבטחה) — ללא סיסמאות או תוכן פרטי.
        </p>
        {!cms.auditLog || cms.auditLog.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
            אין עדיין רשומות ביומן הביקורת.
          </div>
        ) : (
          <ul className="max-h-60 space-y-1.5 overflow-y-auto pl-1 text-xs">
            {cms.auditLog.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {entry.summary}
                  {entry.target ? (
                    <span className="mr-1.5 rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {entry.target}
                    </span>
                  ) : null}
                </span>
                <span className="font-mono text-[10px] text-slate-400" dir="ltr">
                  {new Date(entry.at).toLocaleString("he-IL", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
