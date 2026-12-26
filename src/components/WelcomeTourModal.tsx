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
  Keyboard,
  Loader2,
  Lock,
  LogIn,
  MapPin,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { getAiEngine, isPuterSignedIn, puterSignIn } from "@/lib/ai-client";
import type { PlayerStageEntry } from "@/types/app";
import StagePickerInput, { StageUnitRef } from "./StagePickerInput";

const STEP_TABS = [
  { id: 0, shortLabel: "1. ברוכים הבאים", icon: Compass },
  { id: 1, shortLabel: "2. מסלול העבודה", icon: CalendarCheck },
  { id: 2, shortLabel: "3. סיכומים ומעבדה", icon: BookOpenText },
  { id: 3, shortLabel: "4. חברותא חיה", icon: Users },
  { id: 4, shortLabel: "5. בגרות ו-AI", icon: BrainCircuit },
  { id: 5, shortLabel: "6. FSRS וקיצורים", icon: Keyboard },
] as const;

interface WelcomeTourModalProps {
  open: boolean;
  initialStep?: number;
  onClose: () => void;
  onOpenShortcuts?: () => void;
  player: string;
  units: StageUnitRef[];
  playerStage: PlayerStageEntry | null;
  aiStatus: "ready" | "amber" | "missing";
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
  onOpenSettings,
  onAiConnected,
  onStageSaved,
}: WelcomeTourModalProps) {
  const [step, setStep] = useState(Math.min(5, Math.max(0, initialStep)));
  const [connectingPuter, setConnectingPuter] = useState(false);
  const [puterConnectedNow, setPuterConnectedNow] = useState(false);
  const [connectMessage, setConnectMessage] = useState("");

  const [stageDraft, setStageDraft] = useState(playerStage?.stageText || "");
  const [syncSubchapters, setSyncSubchapters] = useState(true);
  const [savingStage, setSavingStage] = useState(false);
  const [stageFeedback, setStageFeedback] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep(Math.min(5, Math.max(0, initialStep)));
    setConnectMessage("");
    setStageFeedback("");
    setStageDraft(playerStage?.stageText || "");
    setSyncSubchapters(!playerStage);
    void isPuterSignedIn().then((signed) => setPuterConnectedNow(signed));
    // Intentionally reset only when the modal opens (not when playerStage updates after saving inside the modal)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialStep]);

  if (!open) return null;

  const isAiReady = aiStatus === "ready" || puterConnectedNow;
  const activeEngine = getAiEngine();
  const isLast = step === STEP_TABS.length - 1;

  const handleConnectPuter = async () => {
    setConnectingPuter(true);
    setConnectMessage("");
    try {
      const ok = await puterSignIn();
      if (ok) {
        setPuterConnectedNow(true);
        setConnectMessage("מעולה! מנוע ה-AI החינמי מחובר ומוכן לשימוש בכל האפליקציה.");
        await onAiConnected();
      } else {
        setConnectMessage("חלון ההתחברות נסגר לפני האישור — אפשר ללחוץ שוב בכל רגע.");
      }
    } catch {
      setConnectMessage("לא ניתן היה לפתוח את חלון ההתחברות כרגע. נסה שוב או בדוק בהגדרות מנוע AI.");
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
      setStageFeedback(`השלב "${cleaned}" נשמר בענן בפרופיל של ${player}!`);
    } catch (err) {
      setStageFeedback(err instanceof Error ? err.message : "שגיאה בשמירת השלב.");
    } finally {
      setSavingStage(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מדריך התמצאות — מפקדת הביולוגיה PRO"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        {/* Top Header */}
        <div className="border-b border-slate-200/80 px-5 pt-4 pb-3 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-soft px-3 py-1 text-[11px] font-extrabold text-brand tabular-nums">
                מדריך המפקדה • שלב {step + 1} מתוך {STEP_TABS.length}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                שלום {player}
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
                  <span className="hidden sm:inline">קיצורים</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="סגור מדריך"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Clickable 6 Step Tabs (unclipped, balanced 3x2 grid) */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {STEP_TABS.map((t) => {
              const TabIcon = t.icon;
              const active = step === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStep(t.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-extrabold leading-tight transition cursor-pointer ${
                    active
                      ? "btn-brand shadow-xs"
                      : step > t.id
                        ? "border border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300"
                        : "border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand dark:border-slate-700 dark:bg-[#172338] dark:text-slate-300"
                  }`}
                >
                  <TabIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{t.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* STEP 1: Welcome, Profile & Personal PIN */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  ברוכים הבאים למפקדת הביולוגיה PRO (v3.7.5)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  המערכת האישית והקבוצתית שלנו להכנה לבגרות 5 יח״ל בביולוגיה (שאלון 043381 + קורס התא בקמפוס IL) — מסונכרנת אוטומטית בענן בין כל המכשירים.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <div className="flex items-center gap-2 text-xs font-black text-brand">
                    <ShieldCheck className="h-4 w-4" />
                    <span>בחירת פרופיל אישי</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    לכל חבר בקבוצה פרופיל נפרד עם שלב שמור, רצף ימי לימוד, כרטיסיות FSRS / SM-2 והיסטוריית שיחות AI. ניתן להחליף פרופיל דרך תפריט השם בכותרת העליונה.
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-800/50 dark:bg-amber-950/25">
                  <div className="flex items-center gap-2 text-xs font-black text-amber-800 dark:text-amber-300">
                    <Lock className="h-4 w-4" />
                    <span>הגנה בקוד PIN אישי</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-amber-950/85 dark:text-amber-100/85">
                    בחרו קוד אישי בן <span dir="ltr" className="inline-block tabular-nums">4–6</span> ספרות — הוא נשמר מגובב (PBKDF2 + Salt) בענן. לאחר שמוגדר קוד, אי אפשר לעבור לפרופיל שלכם בלי להזין אותו (והמנהל יכול לאפס אם שכחתם).
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-brand/25 bg-brand-soft p-3 text-xs font-bold text-brand">
                טיפ: אפשר לפתוח את המדריך הזה בכל רגע מכפתור סימן השאלה <strong>?</strong> בסרגל העליון.
              </div>
            </div>
          )}

          {/* STEP 2: Personal Study Path & Stage Picker */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  מסלול העבודה האישי שלי (יעד ר״ח אדר א)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  המערכת בונה לוח עבודה פרופורציונלי לפי השעות הקבועות שלך (יום ג׳ 2 שע׳, יום ד׳ 1 שע׳, יום ה׳ 1 שע׳ — ניתנות לעריכה). כל שינוי בשלב או סימון ״בוצע״ מסתנכרן מיד לכל 80 תתי-הפרקים ולטבלת הקבוצה.
                </p>
              </div>

              <form onSubmit={(e) => void handleSaveStage(e)} className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-[#172338]">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-brand">
                  <MapPin className="h-4 w-4" />
                  <span>באיזה שלב אתה כרגע? (נשמר בענן)</span>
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
                    <span className="text-[11px] text-slate-500">לדוגמה: הקלד 3.4 ולחץ שמור</span>
                  )}
                  <button
                    type="submit"
                    disabled={savingStage || !stageDraft.trim()}
                    className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    {savingStage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>שמור שלב בענן</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 3: Summaries, Labs & Comparison Tables */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  סיכומים, מעבדה וטבלאות השוואה
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  כל החומר הרשמי של קורס התא (12 יחידות ו-80 תתי-פרקים) במקום אחד — מנוסח חד ומדויק לבגרות 043381.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <BookOpenText className="h-5 w-5 text-brand" />
                  <div className="mt-2 text-xs font-black">80 תתי-פרקים</div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    נפתחים אוטומטית על השלב השמור שלך עם זרקורי בגרות וניסויי מפתח.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <FlaskConical className="h-5 w-5 text-emerald-600" />
                  <div className="mt-2 text-xs font-black">6 ניסויי ליבה</div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    גרפי SVG אינטראקטיביים (עמילאז, אוסמוזה, שמרים, אלודאה ועוד) עם שכבת רנטגן גרף.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-700 dark:bg-[#172338]">
                  <CheckCircle2 className="h-5 w-5 text-amber-600" />
                  <div className="mt-2 text-xs font-black">8 טבלאות השוואה</div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    מיטוזה מול מיוזה, אירובי מול תסיסה, DNA מול RNA ועוד — כולל מצב ״בחן את עצמך״.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Live Chavruta & Study Rooms */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  חברותא חיה וחדרי לימוד משותפים
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  לומדים יחד גם מרחוק: לשונית הצ׳אט מאחדת חדר חברותא עם טיימר מסונכרן, צ׳אט קבוצתי וסטטוס התקדמות בזמן אמת.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>טיימר אחד מאוחד:</strong> בחר מצב בלחיצה — חברותא פומודורו 25/5, עומק 45/10, או סשן שקט של 20 דקות.
                </li>
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>סטטוס ושיתוף שאלות:</strong> סמן ״שולט בחומר״, ״חוזר על החומר״ או ״צריך עזרה״, ושתף שאלה מהתרגול ישירות לצ׳אט (בלי לחשוף את התשובה!).
                </li>
                <li className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>טבלת מובילים ויעד שבועי:</strong> עקוב אחר ההתקדמות הקבוצתית ופרגן לחברים ב״יישר כוח״.
                </li>
              </ul>
            </div>
          )}

          {/* STEP 5: Bagrut 043381 Simulator, Traps, X-Ray & AI Tutor */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  סימולטור בגרות 043381, מלכודות, X-Ray ומורה AI
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  תרגול מכוון בדיוק למבנה הבגרות הרשמי: חלק א׳ (32 נק׳), חלק ב׳ (35 נק׳), חלק ג׳ אנסין (18 נק׳) וחלק ד׳ העמקה (15 נק׳).
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>מלכודות בגרות + בודק X-Ray</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    59 מוקשים קלאסיים מול ניסוח מחוון מדויק, וסרגל מנחה גורם ← מנגנון ← תוצאה עם רמז מושגים חי.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-[#172338]">
                  <strong>מורה AI עם היסטוריה בענן</strong>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    עונה לפי חומר קמפוס IL, מקבל צילומי מסך (Ctrl+V), ושומר את כל השיחות שלך בענן להמשך מכל מכשיר.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-brand/30 bg-brand-soft p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-brand">
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {isAiReady
                        ? `מנוע AI מחובר ומוכן (${activeEngine === "puter" ? "Puter חינמי" : activeEngine})`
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
                        <span>התחבר בחינם</span>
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
                      <span>הגדרות</span>
                    </button>
                  </div>
                </div>
                {connectMessage && (
                  <p className="mt-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">{connectMessage}</p>
                )}
              </div>
            </div>
          )}

          {/* STEP 6: SM-2 Flashcards, Weak Spot Radar & Shortcuts */}
          {step === 5 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  כרטיסיות FSRS / SM-2, רדאר חולשות וקיצורי מקלדת
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  המערכת מתזמנת לך חזרה מרווחת חכמה (שכחתי / קשה / טוב / קל) ומזהה אוטומטית אילו יחידות דורשות חיזוק.
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">חיפוש מהיר בכל החומר</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">Ctrl+K</kbd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">מצב מיקוד (ללא הסחות)</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">F</kbd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">פתיחת מדריך וקיצורים</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">?</kbd>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-[#172338]">
                  <span className="font-bold">תשובה מהירה / היפוך</span>
                  <kbd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-black shadow-2xs dark:bg-slate-800" dir="ltr">1–4 / Space</kbd>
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
                  <span>צפה ברשימת קיצורי המקלדת המלאה</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer Navigation: Skip / Prev / Next / Finish */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-[#0e1726]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            דלג וסגור
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>הקודם</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>סיום ויציאה לדרך</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEP_TABS.length - 1, s + 1))}
                className="btn-brand inline-flex items-center gap-1 rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
              >
                <span>הבא</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
