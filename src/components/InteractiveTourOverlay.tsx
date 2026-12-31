"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, MousePointerClick, X } from "lucide-react";
import { isEnglishPlayer } from "@/lib/i18n";

export const INTERACTIVE_TOUR_DISMISS_PREFIX = "biohq_interactive_tour_dismissed_";

export function isInteractiveTourDismissed(player: string): boolean {
  if (typeof window === "undefined" || !player) return false;
  try {
    return localStorage.getItem(`${INTERACTIVE_TOUR_DISMISS_PREFIX}${player}`) === "1";
  } catch {
    return false;
  }
}

interface TourStep {
  targetSelector?: string;
  titleHe: string;
  titleEn: string;
  bodyHe: string;
  bodyEn: string;
  actionHintHe?: string;
  actionHintEn?: string;
}

const STEPS: TourStep[] = [
  {
    titleHe: "ברוכים הבאים! סיור אינטראקטיבי מהיר",
    titleEn: "Welcome! Quick Interactive Walkthrough",
    bodyHe: "בוא נלחץ יחד על 5 הכפתורים החשובים ביותר — זה לוקח פחות מדקה, ותמיד אפשר לסמן למטה שלא להציג שוב.",
    bodyEn: "Let's click through the 5 most important buttons together — takes under a minute, and you can disable this guide below.",
  },
  {
    targetSelector: "#nav-browser",
    titleHe: "1. דפדפן קמפוס IL + AI חי",
    titleEn: "1. Campus IL Browser + Live AI",
    bodyHe: "לחץ על הכפתור המואר כדי לפתוח את הקורס עם עוזר AI שקורא את העמוד ושומר את כל השיחות שלך.",
    bodyEn: "Click the highlighted button to open Campus IL right beside an AI tutor that reads the page and saves every chat.",
    actionHintHe: "לחץ על הכפתור המואר או על ״הבא״",
    actionHintEn: "Click the glowing button or Next",
  },
  {
    targetSelector: "#nav-practice",
    titleHe: "2. תרגול ובגרויות",
    titleEn: "2. Practice & Bagrut",
    bodyHe: "כאן מתרגלים שאלות אמריקאיות, בגרות 043381, מעבדה 043386 וכרטיסיות FSRS חכמות.",
    bodyEn: "Here you practice multiple-choice quizzes, Bagrut 043381, Lab 043386, and smart FSRS flashcards.",
    actionHintHe: "לחץ על הכפתור המואר או על ״הבא״",
    actionHintEn: "Click the glowing button or Next",
  },
  {
    targetSelector: "#nav-summaries",
    titleHe: "3. ספריית סיכומים",
    titleEn: "3. Summaries Library",
    bodyHe: "כל 80 תתי-הפרקים, 6 ניסויי הליבה ו-8 טבלאות ההשוואה מסודרים ומוכנים גם לאופליין.",
    bodyEn: "All 80 subchapters, 6 core labs, and 8 comparison tables — ready offline anytime.",
    actionHintHe: "לחץ על הכפתור המואר או על ״הבא״",
    actionHintEn: "Click the glowing button or Next",
  },
  {
    targetSelector: "#header-search-btn",
    titleHe: "4. חיפוש מהיר (Ctrl+K)",
    titleEn: "4. Quick Search (Ctrl+K)",
    bodyHe: "לחץ כאן כדי למצוא בשנייה כל מושג, ניסוי או תת-פרק מכל הקורסים.",
    bodyEn: "Click here to instantly jump to any concept, experiment, or subchapter.",
    actionHintHe: "לחץ על החיפוש או על ״הבא״",
    actionHintEn: "Click Search or Next",
  },
  {
    targetSelector: "#header-profile-btn",
    titleHe: "5. הפרופיל, הגדרות ואבטחה",
    titleEn: "5. Profile, Settings & Security",
    bodyHe: "מכאן מחליפים מצב תאורה, גודל גופן, שפה, קוד PIN אישי ונועלים את הפרופיל (Ctrl+L).",
    bodyEn: "Switch dark mode, font size, language, personal PIN, or lock your profile anytime (Ctrl+L).",
    actionHintHe: "סיימנו! לחץ על ״סיום ויציאה לדרך״",
    actionHintEn: "All set! Click Finish & Start",
  },
];

interface InteractiveTourOverlayProps {
  open: boolean;
  player: string;
  onClose: () => void;
}

export default function InteractiveTourOverlay({ open, player, onClose }: InteractiveTourOverlayProps) {
  const en = isEnglishPlayer(player);
  const [stepIdx, setStepIdx] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setDontShowAgain(isInteractiveTourDismissed(player));
  }, [open, player]);

  const currentStep = STEPS[stepIdx];

  useEffect(() => {
    if (!open) return;
    const selector = currentStep.targetSelector;
    if (!selector) {
      setRect(null);
      return;
    }

    const updateRect = () => {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setRect(null);
        return;
      }
      setRect({
        top: Math.max(4, r.top - 5),
        left: Math.max(4, r.left - 5),
        width: r.width + 10,
        height: r.height + 10,
      });
    };

    updateRect();
    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    // Automatically advance when the user actually clicks the highlighted element!
    const targetEl = document.querySelector(selector) as HTMLElement | null;
    const onTargetClick = () => {
      window.setTimeout(() => {
        if (stepIdx < STEPS.length - 1) {
          setStepIdx((s) => Math.min(STEPS.length - 1, s + 1));
        } else {
          finish();
        }
      }, 220);
    };
    targetEl?.addEventListener("click", onTargetClick, { once: true });

    return () => {
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
      targetEl?.removeEventListener("click", onTargetClick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIdx, currentStep.targetSelector]);

  if (!open) return null;

  const finish = () => {
    try {
      if (dontShowAgain) {
        localStorage.setItem(`${INTERACTIVE_TOUR_DISMISS_PREFIX}${player}`, "1");
      } else {
        localStorage.removeItem(`${INTERACTIVE_TOUR_DISMISS_PREFIX}${player}`);
      }
    } catch {
      // ignore
    }
    onClose();
  };

  const isLast = stepIdx === STEPS.length - 1;
  const PrevIcon = en ? ArrowLeft : ArrowRight;
  const NextIcon = en ? ArrowRight : ArrowLeft;

  // Position tooltip smartly next to the spotlighted element (fallback to centered)
  let cardStyle: React.CSSProperties = {
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
  };
  if (rect && typeof window !== "undefined") {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(340, vw - 24);
    const spaceBelow = vh - (rect.top + rect.height);
    const placeBelow = spaceBelow >= 210;
    const topPos = placeBelow ? rect.top + rect.height + 12 : Math.max(12, rect.top - 220);
    const leftPos = Math.max(12, Math.min(vw - cardW - 12, rect.left + rect.width / 2 - cardW / 2));
    cardStyle = { top: `${topPos}px`, left: `${leftPos}px`, width: `${cardW}px` };
  }

  return (
    <div dir={en ? "ltr" : "rtl"} className="no-print fixed inset-0 z-[70] pointer-events-none">
      {/* Subtle non-blocking overlay with spotlight hole */}
      {rect ? (
        <div
          className="fixed rounded-2xl border-2 border-teal-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.68),0_0_24px_rgba(45,212,191,0.75)] transition-all duration-300 pointer-events-none"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px] pointer-events-auto" />
      )}

      {/* Interactive Instruction Card */}
      <div
        role="dialog"
        aria-modal="true"
        className="pointer-events-auto fixed w-[min(360px,calc(100vw-24px))] rounded-3xl border border-teal-300/70 bg-white p-4 shadow-2xl transition-all duration-300 dark:border-teal-700/70 dark:bg-[#0f172a]"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <MousePointerClick className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[10px] font-black uppercase tracking-wide text-brand">
                {en ? `Step ${stepIdx + 1} of ${STEPS.length}` : `שלב ${stepIdx + 1} מתוך ${STEPS.length}`}
              </div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {en ? currentStep.titleEn : currentStep.titleHe}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label={en ? "Close guide" : "סגור מדריך"}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {en ? currentStep.bodyEn : currentStep.bodyHe}
        </p>

        {(currentStep.actionHintHe || currentStep.actionHintEn) && (
          <div className="mt-2 rounded-xl bg-teal-500/10 px-2.5 py-1.5 text-[11px] font-bold text-teal-800 dark:text-teal-200">
            👆 {en ? currentStep.actionHintEn : currentStep.actionHintHe}
          </div>
        )}

        {/* Explicitly requested checkbox: "אני לא רוצה יותר מדריך" */}
        <label className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            className="h-4 w-4 accent-teal-600"
          />
          <span>{en ? "Don't show this guide again" : "אני לא רוצה יותר מדריך"}</span>
        </label>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <PrevIcon className="h-3.5 w-3.5" />
            <span>{en ? "Back" : "הקודם"}</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={finish}
              className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-black cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{en ? "Finish & Start" : "סיום ויציאה לדרך"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIdx((s) => Math.min(STEPS.length - 1, s + 1))}
              className="btn-brand inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-black cursor-pointer"
            >
              <span>{en ? "Next" : "הבא"}</span>
              <NextIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
