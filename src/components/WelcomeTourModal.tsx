"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  BrainCircuit,
  CheckCircle2,
  Compass,
  Cpu,
  Home,
  KeyRound,
  Loader2,
  LogIn,
  MapPin,
  MessageSquareCode,
  MessagesSquare,
  Save,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import { getAiEngine, isPuterSignedIn, puterSignIn } from "@/lib/ai-client";
import type { PlayerStageEntry } from "@/types/app";
import StagePickerInput, { StageUnitRef } from "./StagePickerInput";

const STEP_TABS = [
  { id: 0, shortLabel: "1. איך מתמצאים", icon: Compass },
  { id: 1, shortLabel: "2. מה זה ה-AI?", icon: Sparkles },
  { id: 2, shortLabel: "3. איך מתחברים ל-AI", icon: LogIn },
  { id: 3, shortLabel: "4. השלב האישי שלך", icon: MapPin },
] as const;

interface WelcomeTourModalProps {
  open: boolean;
  initialStep?: number;
  onClose: () => void;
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
  player,
  units,
  playerStage,
  aiStatus,
  onOpenSettings,
  onAiConnected,
  onStageSaved,
}: WelcomeTourModalProps) {
  const [step, setStep] = useState(initialStep);
  const [connectingPuter, setConnectingPuter] = useState(false);
  const [puterConnectedNow, setPuterConnectedNow] = useState(false);
  const [connectMessage, setConnectMessage] = useState("");

  const [stageDraft, setStageDraft] = useState(playerStage?.stageText || "");
  const [syncSubchapters, setSyncSubchapters] = useState(true);
  const [savingStage, setSavingStage] = useState(false);
  const [stageFeedback, setStageFeedback] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep(initialStep);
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
      setStageFeedback(`השלב "${cleaned}" נשמר לתמיד בפרופיל של ${player}!`);
    } catch (err) {
      setStageFeedback(err instanceof Error ? err.message : "שגיאה בשמירת השלב.");
    } finally {
      setSavingStage(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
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
                מדריך התחלה מהיר • {step + 1} / {STEP_TABS.length}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                שלום {player} 👋
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="סגור מדריך"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Clickable Step Tabs */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {STEP_TABS.map((t) => {
              const TabIcon = t.icon;
              const active = step === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStep(t.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-extrabold transition cursor-pointer ${
                    active
                      ? "btn-brand shadow-xs"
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

        {/* Scrollable Step Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* STEP 1: HOW TO NAVIGATE */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  איך מתמצאים במפקדת הביולוגיה?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  האפליקציה מחולקת ל-5 לשוניות פשוטות בתפריט הצד (או בתחתית המסך בנייד). הנה מה שתמצא/י בכל אחת:
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  {
                    icon: Home,
                    title: "ראשי ומסלול לימוד",
                    desc: "השלב האישי שלך ('המשימה שלך עכשיו'), 4 קורסי הבגרות ותתי-הפרקים, לוח הזמנים השבועי וכפתור 'למדתי היום ← בוחן מיידי'.",
                  },
                  {
                    icon: BrainCircuit,
                    title: "תרגול, בגרויות ומתכונות",
                    desc: "שאלות אמריקאיות עם הדגשת מילות מוקש ('רק', 'אינו'), בנק שגיאות אישי, כרטיסיות מושגים, שאלות פתוחות ושאלוני בגרות במסך מפוצל.",
                  },
                  {
                    icon: BookOpenText,
                    title: "ספריית סיכומים",
                    desc: "כל הסיכומים ודפי החזרה של המגמה מסודרים לפי יחידות — כולל אפשרות להפוך סיכום לשאלות תרגול.",
                  },
                  {
                    icon: MessageSquareCode,
                    title: "מורה AI ומעבדות",
                    desc: "מורה פרטי לביולוגיה 5 יח״ל (אפשר להדביק צילומי מסך ב-Ctrl+V!) + סימולטור מעבדות (אוסמוזה, אנזימים ופוטוסינתזה).",
                  },
                  {
                    icon: MessagesSquare,
                    title: "צ׳אט המגמה ומובילים",
                    desc: "צ׳אט משותף לחברים לשאלות ושיתוף תרגילים, חדרי תרגול לייב וטבלת שיאים.",
                  },
                ].map((item) => {
                  const NavIcon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-[#172338]"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <NavIcon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 dark:text-white">{item.title}</div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-teal-200 bg-brand-soft px-4 py-3 text-xs text-slate-800 dark:border-teal-800/70 dark:text-slate-100">
                <strong className="text-brand">כלים מהירים שזמינים תמיד:</strong>{" "}
                חיפוש גלובלי (<kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold dark:bg-slate-800">Ctrl+K</kbd>),
                מילון מושגי בגרות ומפענח גרפים בצד, פנקס טיוטה צף למטה משמאל, וכפתור <strong>?</strong> למעלה לפתיחת המדריך שוב בכל זמן.
              </div>
            </div>
          )}

          {/* STEP 2: WHAT IS THE AI? */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  מה זה ה-AI באפליקציה ואיך הוא עוזר לך?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  ה-AI הוא <strong>מורה פרטי חכם לביולוגיה 5 יח״ל (שאלון 043381)</strong> שמשולב בתוך האפליקציה ומותאם במיוחד לסגנון שאלות הבגרות ומילות המוקש.
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    emoji: "🩺",
                    title: "מורה פרטי 24/7 + ניתוח צילומי מסך",
                    body: "נתקעת בשאלה או בגרף? פשוט לוחצים Ctrl+V (הדבקת צילום מסך) בלשונית 'מורה AI' והוא מסביר שלב-אחר-שלב בלי רק לזרוק תשובה.",
                  },
                  {
                    emoji: "🔬",
                    title: "בודק רנטגן לשאלות פתוחות",
                    body: "כותבים תשובה פתוחה בבגרות — וה-AI מפרק ובודק אותה לפי נוסחת משרד החינוך: גורם ➔ מנגנון ➔ תוצאה, ונותן ניקוד והערות לשיפור.",
                  },
                  {
                    emoji: "📄",
                    title: "פיצוח שאלוני בגרות וסיכומים",
                    body: "בעמדת הבגרויות ה-AI מזהה שאלות מתוך השאלון ומסביר כל סעיף. בספריית הסיכומים הוא הופך קבצים שהעליתם לשאלות תרגול.",
                  },
                  {
                    emoji: "⚡",
                    title: "בוחן מיידי ולו״ז אישי",
                    body: "בלחיצה על 'למדתי היום ← בוחן מיידי' ה-AI בונה לך בוחן ממוקד על מה שסיכמת היום (ואם אין AI זמין — האפליקציה עובדת גם מהמאגר המובנה!).",
                  },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#172338]"
                  >
                    <span className="text-xl leading-none">{card.emoji}</span>
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">{card.title}</div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {card.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 3: HOW TO CONNECT TO AI */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    איך מתחברים ל-AI? (בקליק אחד, חינם!)
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    לא צריך לשלם ולא צריך להסתבך — הדרך המומלצת לוקחת 10 שניות ונשמרת אוטומטית.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                    isAiReady
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${isAiReady ? "bg-emerald-500" : "bg-amber-500"}`} />
                  {isAiReady ? "מחובר ומוכן!" : "ממתין להפעלה"}
                </span>
              </div>

              {/* Option 1: Puter (Recommended 1-click free) */}
              <div className="rounded-2xl border-2 border-brand bg-brand-soft/60 p-4 dark:bg-[#14253a]">
                <div className="flex items-center gap-2 text-sm font-black text-brand">
                  <Sparkles className="h-4 w-4" />
                  <span>אפשרות 1 (מומלצת): חיבור חינמי בקליק אחד דרך Puter — בלי מפתח API</span>
                </div>
                <ol className="mt-2.5 list-decimal space-y-1.5 pr-5 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <li>
                    לוחצים על הכפתור הירוק <strong>&quot;הפעל AI חינמי עכשיו&quot;</strong> כאן למטה (או בכל מסך שמופיע בו כפתור ה-AI).
                  </li>
                  <li>
                    נפתח חלון התחברות קצר של <strong>Puter</strong> — לוחצים <strong>Continue / Sign in</strong> (חינם לגמרי, אפשר עם Google).
                  </li>
                  <li>
                    החלון נסגר אוטומטית והנקודה ליד <strong>&quot;הגדרות מנוע AI&quot;</strong> בצד הופכת לירוקה 🟢 — ומאז החיבור נשמר אצלך!
                  </li>
                </ol>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {isAiReady && activeEngine === "puter" ? (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>מנוע ה-AI החינמי כבר מחובר אצלך!</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={connectingPuter}
                      onClick={() => void handleConnectPuter()}
                      className="btn-brand inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm disabled:opacity-60 cursor-pointer"
                    >
                      {connectingPuter ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                      <span>הפעל AI חינמי עכשיו בקליק (Puter)</span>
                    </button>
                  )}
                </div>

                {connectMessage && (
                  <p className="mt-2 text-xs font-bold text-slate-700 dark:text-slate-200">{connectMessage}</p>
                )}
              </div>

              {/* Option 2: Groq / Gemini personal key */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#172338]">
                <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-white">
                  <KeyRound className="h-4 w-4 text-brand" />
                  <span>אפשרות 2 (למתקדמים): חיבור מפתח אישי חינמי של Groq או Google Gemini</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  אם מעדיפים מהירות שיא (Groq) או מודל Google Gemini אישי, לוחצים על <strong>&quot;הגדרות מנוע AI&quot;</strong> בתחתית תפריט הצד, בוחרים מנוע ומדביקים מפתח אישי (נשמר אצלך במכשיר בלבד).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 hover:border-brand hover:text-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>פתח הגדרות מנוע AI</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <Cpu className="h-3.5 w-3.5 shrink-0 text-brand" />
                <span>טיפ: אפשר להתחיל ללמוד ולתרגל גם בלי לחבר AI מיד — וכל תרגול והתקדמות נשמרים כרגיל.</span>
              </div>
            </div>
          )}

          {/* STEP 4: PERMANENT PERSONAL STAGE */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  באיזה שלב את/ה נמצא/ת עכשיו? (נשמר לתמיד!)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  הקלד/י את מספר תת-הפרק שבו את/ה עומד/ת (לדוג׳ <strong className="font-mono text-brand">3.4</strong>) או כל שלב חופשי אחר.
                  השלב נשמר לצמיתות תחת הפרופיל של <strong>{player}</strong>, ויוצג לך תמיד במסך הבית.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSaveStage(e)}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#172338]"
              >
                <StagePickerInput
                  inputId="tour-stage-input"
                  value={stageDraft}
                  onChange={setStageDraft}
                  units={units}
                  syncSubchapters={syncSubchapters}
                  onSyncSubchaptersChange={setSyncSubchapters}
                  savedStage={playerStage}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    תמיד אפשר לעדכן שוב בלחיצה על תג השלב במסך הבית.
                  </span>
                  <button
                    type="submit"
                    disabled={savingStage || !stageDraft.trim()}
                    className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    {savingStage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    <span>שמור שלב לתמיד</span>
                  </button>
                </div>

                {stageFeedback && (
                  <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{stageFeedback}</span>
                  </div>
                )}
              </form>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">מוכנים לצאת לדרך!</strong>{" "}
                ניתן לפתוח מחדש את המדריך הזה בכל רגע דרך כפתור <strong>&quot;מדריך התחלה ו-AI&quot;</strong> בתפריט הפרופיל או דרך <strong>?</strong> בראש המסך.
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 disabled:opacity-35 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>הקודם</span>
          </button>

          <div className="flex gap-1.5">
            {STEP_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-label={t.shortLabel}
                onClick={() => setStep(t.id)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  t.id === step ? "w-6 progress-brand" : "w-2 bg-slate-300 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>

          {step < STEP_TABS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="btn-brand inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              <span>הבא</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>בואו נתחיל!</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
