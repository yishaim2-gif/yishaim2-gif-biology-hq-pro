"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  BrainCircuit,
  CalendarCheck,
  CheckCircle2,
  Compass,
  FlaskConical,
  Globe,
  Keyboard,
  Loader2,
  Lock,
  LogIn,
  MapPin,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { getAiEngine, isPuterSignedIn, puterSignIn } from "@/lib/ai-client";
import { isEnglishPlayer } from "@/lib/i18n";
import type { PlayerStageEntry } from "@/types/app";
import StagePickerInput, { StageUnitRef } from "./StagePickerInput";

interface WelcomeTourModalProps {
  open: boolean;
  initialStep?: number;
  onClose: () => void;
  onOpenShortcuts?: () => void;
  player: string;
  units: StageUnitRef[];
  playerStage: PlayerStageEntry | null;
  aiStatus: "ready" | "amber" | "missing";
  sessionTimeoutMinutes?: number;
  onOpenSettings: () => void;
  onAiConnected: () => Promise<void> | void;
  onStageSaved: (stageText: string, syncSubchapters: boolean) => Promise<void>;
}

export default function WelcomeTourModal({
  open,
  initialStep = 0,
  onClose,
  onOpenShortcuts,
  player,
  units,
  playerStage,
  aiStatus,
  sessionTimeoutMinutes = 30,
  onOpenSettings,
  onAiConnected,
  onStageSaved,
}: WelcomeTourModalProps) {
  const en = isEnglishPlayer(player);

  const stepTabs = [
    { id: 0, shortLabel: en ? "1. Welcome & PIN" : "1. כניסה ואבטחה", icon: ShieldCheck },
    { id: 1, shortLabel: en ? "2. Study Path" : "2. מסלול אישי", icon: CalendarCheck },
    { id: 2, shortLabel: en ? "3. Campus IL + AI" : "3. דפדפן קמפוס IL", icon: Globe },
    { id: 3, shortLabel: en ? "4. Smart AI Tutor" : "4. מורה AI חכם", icon: Sparkles },
    { id: 4, shortLabel: en ? "5. Summaries & Labs" : "5. סיכומים ומעבדות", icon: BookOpenText },
    { id: 5, shortLabel: en ? "6. Practice & Bagrut" : "6. בגרות ו-X-Ray", icon: BrainCircuit },
    { id: 6, shortLabel: en ? "7. Live Chavruta" : "7. צ׳אט וחברותא", icon: Users },
    { id: 7, shortLabel: en ? "8. Offline & Tips" : "8. אופליין ועדכונים", icon: WifiOff },
  ] as const;

  const [step, setStep] = useState(Math.min(7, Math.max(0, initialStep)));
  const [connectingPuter, setConnectingPuter] = useState(false);
  const [puterConnectedNow, setPuterConnectedNow] = useState(false);
  const [connectMessage, setConnectMessage] = useState("");

  const [stageDraft, setStageDraft] = useState(playerStage?.stageText || "");
  const [syncSubchapters, setSyncSubchapters] = useState(true);
  const [savingStage, setSavingStage] = useState(false);
  const [stageFeedback, setStageFeedback] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep(Math.min(7, Math.max(0, initialStep)));
    setConnectMessage("");
    setStageFeedback("");
    setStageDraft(playerStage?.stageText || "");
    setSyncSubchapters(!playerStage);
    void isPuterSignedIn().then((signed) => setPuterConnectedNow(signed));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialStep]);

  if (!open) return null;

  const isAiReady = aiStatus === "ready" || puterConnectedNow;
  const activeEngine = getAiEngine();
  const isLast = step === stepTabs.length - 1;

  const handleConnectPuter = async () => {
    setConnectingPuter(true);
    setConnectMessage("");
    try {
      const ok = await puterSignIn();
      if (ok) {
        setPuterConnectedNow(true);
        setConnectMessage(
          en
            ? "Awesome! The free AI engine is connected and ready across the app."
            : "מעולה! מנוע ה-AI החינמי מחובר ומוכן לשימוש בכל האפליקציה."
        );
        await onAiConnected();
      } else {
        setConnectMessage(
          en
            ? "The sign-in popup closed before confirming — you can try again anytime."
            : "חלון ההתחברות נסגר לפני האישור — אפשר ללחוץ שוב בכל רגע."
        );
      }
    } catch {
      setConnectMessage(
        en
          ? "Could not open sign-in right now. Try again or check AI settings."
          : "לא ניתן היה לפתוח את חלון ההתחברות כרגע. נסה שוב או בדוק בהגדרות מנוע AI."
      );
    } finally {
      setConnectingPuter(false);
    }
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = stageDraft.trim();
    if (!cleaned) return;
    setSavingStage(true);
    setStageFeedback("");
    try {
      await onStageSaved(cleaned, syncSubchapters);
      setStageFeedback(
        en
          ? `Stage "${cleaned}" saved to the cloud for ${player}!`
          : `השלב "${cleaned}" נשמר בענן בפרופיל של ${player}!`
      );
    } catch (err) {
      setStageFeedback(err instanceof Error ? err.message : en ? "Failed saving stage." : "שגיאה בשמירת השלב.");
    } finally {
      setSavingStage(false);
    }
  };

  const PrevIcon = en ? ArrowLeft : ArrowRight;
  const NextIcon = en ? ArrowRight : ArrowLeft;

  return (
    <div
      role="dialog"
      aria-modal="true"
      dir={en ? "ltr" : "rtl"}
      aria-label={en ? "Biology HQ PRO Detailed Guide" : "מדריך מפורט — מפקדת הביולוגיה PRO"}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        {/* Header */}
        <div className="border-b border-slate-200/80 px-5 pt-4 pb-3 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-[11px] font-extrabold text-brand tabular-nums">
                <Compass className="h-3.5 w-3.5" />
                {en
                  ? `Complete Guide • Step ${step + 1} of ${stepTabs.length}`
                  : `מדריך המפקדה המלא • שלב ${step + 1} מתוך ${stepTabs.length}`}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {en ? `Hi ${player} (Full English Mode)` : `שלום ${player}`}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenShortcuts && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{en ? "Shortcuts" : "קיצורים"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={en ? "Close guide" : "סגור מדריך"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 8-Step Grid Navigation */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {stepTabs.map((t) => {
              const TabIcon = t.icon;
              const active = step === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStep(t.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-extrabold leading-tight transition cursor-pointer ${
                    active
                      ? "btn-brand shadow-xs"
                      : step > t.id
                        ? "border border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                        : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                  }`}
                >
                  <TabIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* STEP 1: Welcome, Personal PIN & 30-Min Security */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en
                    ? "Welcome to Biology HQ PRO (v4.0.0)"
                    : "ברוכים הבאים למפקדת הביולוגיה PRO (v4.0.0)"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "Your complete personal & study-group platform for the 5-unit Israeli Biology Bagrut (Exam 043381 + Campus IL Cell Course), backed by reliable isolated cloud storage."
                    : "המערכת האישית והקבוצתית שלנו להכנה לבגרות 5 יח״ל בביולוגיה (שאלון 043381 + קורס התא בקמפוס IL), עם שמירה חיצונית מבודדת ואמינה בענן מכל מכשיר."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <div className="flex items-center gap-2 text-xs font-black text-brand">
                    <Lock className="h-4 w-4" />
                    <span>{en ? "Isolated PBKDF2 Personal PIN" : "קוד PIN אישי שמור בענן מבודד"}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {en
                      ? "Every student sets a 4–6 digit PIN encrypted with PBKDF2 + salt in a dedicated cloud row (auth_pins_v1). Other tasks never overwrite your password, and the admin can directly set, unlock, or reset any PIN if forgotten."
                      : "לכל תלמיד קוד אישי בן 4–6 ספרות המוצפן ב-PBKDF2 בשורה ייעודית ונפרדת בענן (auth_pins_v1) — כך שכתיבות אחרות לעולם לא דורסות סיסמאות. המנהל יכול גם לעדכן, לשחרר נעילה או לאפס כל PIN בלחיצה."}
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-800/50 dark:bg-amber-950/25">
                  <div className="flex items-center gap-2 text-xs font-black text-amber-800 dark:text-amber-300">
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {en
                        ? `${sessionTimeoutMinutes}-Minute Auto-Lock`
                        : `נעילת אבטחה אוטומטית (${sessionTimeoutMinutes} דק׳)`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-amber-950/85 dark:text-amber-100/85">
                    {en
                      ? `Even on the same device, if you close or leave the app for more than ${sessionTimeoutMinutes} minutes, you'll be asked to re-enter your personal PIN using signed HttpOnly session cookies. While actively studying, your session slides forward silently.`
                      : `גם באותו מכשיר: אם יצאת מהאפליקציה או לא היית פעיל מעל ${sessionTimeoutMinutes} דקות, תתבקש להזין שוב את הסיסמה האישית שלך (עם עוגיות HttpOnly חתומות ומוגנות). בזמן למידה פעילה הסשן מתארך בשקט כדי לא להפריע.`}
                  </p>
                </div>
              </div>
              <div className="rounded-2xl border border-brand/25 bg-brand-soft p-3 text-xs font-bold text-brand">
                {en
                  ? "Tip: Your profile automatically displays the entire app, guide, and AI tutor in English! You can reopen this guide anytime via the ? button in the header."
                  : "טיפ: פרופיל דוד לאלו עובר אוטומטית לאנגלית מלאה (ממשק, מדריך ו-AI). אפשר לפתוח את המדריך הזה בכל רגע מכפתור ? בסרגל העליון."}
              </div>
            </div>
          )}

          {/* STEP 2: Personal Study Path & Stage Sync */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "Personal Study Path & Cloud Stage" : "מסלול העבודה האישי וסנכרון שלב בענן"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "Enter where you are in Campus IL (for example, 3.4 or 5.2). Your roadmap adapts proportionally to your weekly study days, syncs across all 80 subchapters, and updates the group progress tracker instantly."
                    : "הזן בדיוק איפה אתה נמצא בקמפוס IL (למשל 3.4 או 5.2). המערכת בונה תוכנית עבודה אישית פרופורציונלית לשעות הקבועות שלך, מסנכרנת מיד את כל 80 תתי-הפרקים ומעדכנת את טבלת הקבוצה."}
                </p>
              </div>
              <form
                onSubmit={(e) => void handleSaveStage(e)}
                className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-[#172338]"
              >
                <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-brand">
                  <MapPin className="h-4 w-4" />
                  <span>{en ? "Where are you right now? (Saved to cloud)" : "באיזה שלב אתה כרגע? (נשמר בענן)"}</span>
                </div>
                <StagePickerInput
                  inputId="tour-stage-input"
                  value={stageDraft}
                  onChange={setStageDraft}
                  units={units}
                  syncSubchapters={syncSubchapters}
                  onSyncSubchaptersChange={setSyncSubchapters}
                  savedStage={playerStage}
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  {stageFeedback ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{stageFeedback}</span>
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      {en ? "Example: type 3.4 and click Save" : "לדוגמה: הקלד 3.4 ולחץ שמור"}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={savingStage || !stageDraft.trim()}
                    className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    {savingStage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>{en ? "Save Stage" : "שמור שלב בענן"}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 3: Campus IL Browser + Live AI */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "Campus IL Browser + Live Screen AI" : "דפדפן קמפוס IL + מורה AI שקורא את הדף"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "Open Campus IL — or any valid website URL — right inside the app. In the Desktop app, the AI reads both the live Open edX iframe text (0 image credits!) and graphs when needed."
                    : "פתח את קמפוס IL (או כל כתובת אינטרנט רגילה) ישירות בלשונית הראשית של המפקדה. באפליקציית המחשב ה-AI קורא חי גם את ה-iframe של השיעור ותמליל הסרטון בחינם, ומפעיל צילום Vision חכם כשיש גרף או איור."}
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "True Fullscreen (F11) & Compact AI (Alt+A)" : "מסך מלא אמיתי (F11) ופאנל AI (Alt+A)"}</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Hide the sidebar and header completely for 100% browser space. A tiny AI pill stays in the corner — press Alt+A to toggle the 340px panel and Esc to collapse."
                      : "הסתר לגמרי את הסיידבר והכותרת לקבלת 100% מסך. גלולה זעירה נשארת בפינה — לחץ Alt+A לפתיחת חלונית AI צרה (340px) ו-Esc כדי לקפל מיד."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Highlight, Crop Graph & Video Quiz" : "סמן ושאל, גזור גרף ובוחן על סרטון"}</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Select any sentence inside the page to ask immediately, crop just a graph for targeted Vision analysis, or generate 3 quick quiz questions from a video transcript."
                      : "סמן משפט בדף לשאלה מיידית, גזור רק את הגרף לניתוח ממוקד, או לחץ ״בחן אותי על הסרטון״ ליצירת 3 שאלות אמריקאיות מהירות מתוך התמליל."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Web Floating PiP Window" : "חלונית AI צפה באתר (Chrome / Edge)"}</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "On Vercel web, pop out a floating AI window on top of your real Campus IL browser tab using Document Picture-in-Picture, or paste any screenshot with Ctrl+V."
                      : "בדפדפן הרגיל (Chrome/Edge) לחץ על ״חלונית AI צפה״ להצפת ה-AI מעל טאב קמפוס IL האמיתי, או הדבק כל צילום מסך עם Ctrl+V."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Rimon Filtering Friendly" : "תאימות מלאה לאינטרנט רימון"}</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "The desktop app honors your Windows system proxy and certificates automatically, never bypassing filtering, and saves your Campus IL login persistently."
                      : "האפליקציה משתמשת ב-proxy ובתעודת האבטחה של Windows (ללא עקיפה), שומרת התחברות קבועה לקמפוס IL, ותומכת גם בכתובת חופשית."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Smart AI Tutor (Concise Natural + Failover + Cache) */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "Smart AI Tutor (Concise, Natural & Multi-Provider)" : "מורה AI חכם — קצר, טבעי ומרובה ספקים"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "By default, the AI answers shortly and naturally — 1 to 3 crisp sentences without forced bullet templates — unless you click Expand or ask for more detail."
                    : "ברירת המחדל היא תשובה קצרה, טבעית וישירה (1–3 משפטים חדים בלי תבנית מאולצת של 3 נקודות קבועות), אלא אם לחצת ״הרחב״ או ביקשת במפורש פירוט נוסף."}
                </p>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "3 Hats in One Tutor:" : "3 כובעים במורה אחד:"}</strong>{" "}
                  {en
                    ? "Biology Tutor (043381 solutions, graphs & screenshots), Bagrut Strategist (schedule & priorities), and Friendly Tech Help."
                    : "מורה ביולוגיה (פתרונות 043381, גרפים וצילומי מסך), אסטרטג בגרות ולוח זמנים, ועזרה טכנית פשוטה."}
                </li>
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Automatic Failover & Shared Cache:" : "גיבוי אוטומטי ומטמון קבוצתי:"}</strong>{" "}
                  {en
                    ? "If one free provider hits rate limits (429/503), the server seamlessly switches across Gemini, Groq, OpenRouter, Cloudflare, SambaNova, and Puter.js. Repeated questions are served from SHA-256 cache instantly without wasting quota."
                    : "אם ספק אחד מגיע למכסה (429/503), השרת עובר אוטומטית ל-Gemini / Groq / OpenRouter / Cloudflare / SambaNova / Puter.js. שאלות שחברים כבר שאלו נשלפות מיד ממטמון SHA-256 וחוסכות קרדיטים."}
                </li>
              </ul>
              <div className="rounded-2xl border border-brand/30 bg-brand-soft p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-brand">
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {isAiReady
                        ? en
                          ? `AI Engine connected (${activeEngine === "puter" ? "Free Puter" : activeEngine})`
                          : `מנוע AI מחובר ומוכן (${activeEngine === "puter" ? "Puter חינמי" : activeEngine})`
                        : en
                          ? "Quick free AI connection (no API key needed):"
                          : "חיבור מהיר בחינם למורה ה-AI (ללא מפתח API):"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!isAiReady && (
                      <button
                        type="button"
                        disabled={connectingPuter}
                        onClick={() => void handleConnectPuter()}
                        className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[11px] font-black disabled:opacity-50 cursor-pointer"
                      >
                        {connectingPuter ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
                        <span>{en ? "Connect Free" : "התחבר בחינם"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>{en ? "Settings" : "הגדרות"}</span>
                    </button>
                  </div>
                </div>
                {connectMessage && (
                  <p className="mt-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">{connectMessage}</p>
                )}
              </div>
            </div>
          )}

          {/* STEP 5: Summaries, 6 Labs & 8 Tables */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "80 Summaries, 6 Core Labs & 8 Tables" : "ספריית 80 סיכומים, 6 מעבדות ו-8 טבלאות"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "All 12 Cell Course units and 80 subchapters distilled into crisp Bagrut 043381 language, with reading time badges, 'Read Today ✓' tags, and search highlighting."
                    : "כל 12 היחידות ו-80 תתי-הפרקים של קורס התא במקום אחד — כולל זמן קריאה משוער, תגית ״נקרא היום ✓״ והדגשת תוצאות חיפוש."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <BookOpenText className="h-5 w-5 text-brand" />
                  <div className="mt-2 text-xs font-black">{en ? "80 Subchapters" : "80 תתי-פרקים"}</div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Automatically opens to your saved cloud stage with key terms and Bagrut spotlights."
                      : "נפתחים אוטומטית על השלב השמור שלך עם זרקורי בגרות וניסויי מפתח."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <FlaskConical className="h-5 w-5 text-emerald-600" />
                  <div className="mt-2 text-xs font-black">{en ? "6 Interactive Labs" : "6 ניסויי ליבה"}</div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Dynamic SVG graphs (amylase, osmosis, yeast, elodea) with automatic X-Ray overlay."
                      : "גרפי SVG אינטראקטיביים (עמילאז, אוסמוזה, שמרים, אלודאה) עם רנטגן גרף מובנה."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <CheckCircle2 className="h-5 w-5 text-amber-600" />
                  <div className="mt-2 text-xs font-black">{en ? "8 Comparison Tables" : "8 טבלאות השוואה"}</div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Mitosis vs. Meiosis, Aerobic vs. Fermentation, DNA vs. RNA — with self-test mode."
                      : "מיטוזה מול מיוזה, אירובי מול תסיסה, DNA מול RNA — כולל מצב ״בחן את עצמך״."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: Practice, Bagrut 043381, 59 Traps, X-Ray & FSRS */}
          {step === 5 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "Bagrut 043381, 59 Traps, X-Ray & FSRS" : "סימולטור בגרות 043381, 59 מוקשים, X-Ray וכרטיסיות"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "Structured strictly around the official exam: Part A (32 pts), Part B (35 pts), Part C Unseen (18 pts), Part D Deepening (15 pts)."
                    : "תרגול מדויק למבנה הבגרות הרשמי: חלק א׳ (32 נק׳), חלק ב׳ (35 נק׳), חלק ג׳ אנסין (18 נק׳) וחלק ד׳ העמקה (15 נק׳)."}
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "59 Classic Traps + X-Ray Grader" : "59 מלכודות בגרות + בודק X-Ray"}</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Avoid common wording traps and train your answers with live word count and Cause → Mechanism → Result feedback."
                      : "השווה בין טעויות נפוצות לניסוח מחוון מדויק, עם ספירת מילים חיה ומשוב גורם ← מנגנון ← תוצאה."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Spaced Repetition (FSRS / SM-2)" : "כרטיסיות חכמות (FSRS / SM-2)"}</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Save any AI reply as a flashcard in one click (+ FSRS). Review with Forgot / Hard / Good / Easy intervals."
                      : "שמור כל תשובת AI לכרטיסייה בלחיצה אחת (+ FSRS) וחזור בזמנים אופטימליים (שכחתי / קשה / טוב / קל)."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 7: Live Chavruta & Group Chat */}
          {step === 6 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "Live Chavruta & Study Group Chat" : "חברותא חיה, צ׳אט קבוצתי וטבלת מובילים"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "Study together even from different rooms: synced Pomodoro timers, status indicators, and instant question sharing."
                    : "לומדים יחד גם מרחוק: טיימר פומודורו מסונכרן, שיתוף שאלות ללא חשיפת תשובה וסטטוס התקדמות בזמן אמת."}
                </p>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Unified Study Timer:" : "טיימר אחד מאוחד:"}</strong>{" "}
                  {en
                    ? "Switch in one click between Pomodoro 25/5, Deep Focus 45/10, or a quiet 20-minute sprint."
                    : "חברותא פומודורו 25/5, עומק 45/10, או סשן שקט של 20 דקות."}
                </li>
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>{en ? "Live Status & Sharing:" : "שיתוף שאלות ומעקב קבוצתי:"}</strong>{" "}
                  {en
                    ? "Mark yourself Mastering / Reviewing / Needs Help, send a practice question straight to chat, and cheer teammates on the weekly goal leaderboard."
                    : "סמן ״שולט בחומר״ / ״חוזר״ / ״צריך עזרה״, שתף שאלה מהתרגול ישירות לצ׳אט, ופרגן לחברים ביעד השבועי."}
                </li>
              </ul>
            </div>
          )}

          {/* STEP 8: Offline Mode, Auto-Updates, Shortcuts & Troubleshooting */}
          {step === 7 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {en ? "Offline Mode, Auto-Updates & Shortcuts" : "מצב אופליין מלא, עדכון אוטומטי וקיצורים"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {en
                    ? "Built for bus rides and low-signal study halls. Download the full offline pack once from Settings and keep studying with zero reception."
                    : "מותאם לישיבה ולאוטובוס ללא קליטה: הורד פעם אחת את חבילת האופליין בהגדרות והמשך ללמוד גם ב-0 קליטה."}
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <div className="flex items-center gap-1.5 font-black text-brand">
                    <WifiOff className="h-4 w-4" />
                    <span>{en ? "Zero-Signal Smart Mode" : "0 קליטה חכם (MiniSearch RAG)"}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Answers sync automatically when signal returns without duplicates. The AI falls back to local summary search and queues questions for later."
                      : "כל תשובה נשמרת בתור עם UUID ומסתנכרנת בחזרת קליטה ללא כפילויות וללא רענון עמוד. ה-AI שולף מקומית ושומר שאלות להמשך."}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <div className="flex items-center gap-1.5 font-black text-emerald-700 dark:text-emerald-300">
                    <RefreshCw className="h-4 w-4" />
                    <span>{en ? "Automatic Updates" : "עדכון אוטומטי לגרסה חדשה"}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {en
                      ? "Desktop checks for updates automatically every 20 minutes, downloads in the background, and offers a 1-click restart bar. Web notifies gently when a newer version is live."
                      : "אפליקציית המחשב בודקת ומורידה עדכונים אוטומטית כל 20 דקות ומציגה כפתור ״התקן והפעל מחדש עכשיו״. באתר מופיעה הודעה עדינה ללא מחיקת תשובות."}
                  </p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">{en ? "Quick search" : "חיפוש מהיר"}</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">Ctrl+K</kbd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">{en ? "Browser fullscreen" : "מסך מלא לדפדפן"}</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">F11</kbd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">{en ? "Toggle floating AI" : "חלונית AI צפה"}</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">Alt+A</kbd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">{en ? "Shortcuts / Zen mode" : "קיצורים / מצב מיקוד"}</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">? / F</kbd>
                </div>
              </div>
              {onOpenShortcuts && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-brand-soft px-3.5 py-2 text-xs font-extrabold text-brand hover:opacity-90 cursor-pointer"
                >
                  <Keyboard className="h-4 w-4" />
                  <span>{en ? "View full keyboard shortcuts" : "צפה ברשימת קיצורי המקלדת המלאה"}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-[#0e1726]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            {en ? "Skip & close" : "דלג וסגור"}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <PrevIcon className="h-3.5 w-3.5" />
              <span>{en ? "Previous" : "הקודם"}</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{en ? "Finish & Start Studying" : "סיום ויציאה לדרך"}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(stepTabs.length - 1, s + 1))}
                className="btn-brand inline-flex items-center gap-1 rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
              >
                <span>{en ? "Next" : "הבא"}</span>
                <NextIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
