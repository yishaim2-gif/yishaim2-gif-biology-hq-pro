"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Flame, Layers, RotateCcw, Sparkles, X, Zap } from "lucide-react";
import { SEED_FLASHCARDS } from "@/lib/seed-flashcards";
import { ALL_BAGRUT_TRAPS } from "@/lib/bagrut-traps";
import { getBreakDoneMessage } from "@/lib/easter-eggs";

interface ConfusingPair {
  id: string;
  aTitle: string;
  aDesc: string;
  bTitle: string;
  bDesc: string;
  prompt: string;
  answer: "a" | "b";
  explanation: string;
}

const CONFUSING_PAIRS: ConfusingPair[] = [
  {
    id: "diff-osm",
    aTitle: "דיפוזיה",
    aDesc: "מעבר חופשי של מומסים ממקום ריכוז גבוה של מומס לנמוך.",
    bTitle: "אוסמוזה",
    bDesc: "מעבר מים דרך קרום בררני מריכוז מומסים נמוך לגבוה.",
    prompt: "איזה תהליך מתאר תנועת מים דרך קרום בררני לעבר תמיסה מרוכזת יותר?",
    answer: "b",
    explanation: "אוסמוזה היא המקרה הפרטי של מים דרך קרום בררני — מריכוז מומסים נמוך (הרבה מים) לריכוז מומסים גבוה.",
  },
  {
    id: "resp-gas",
    aTitle: "נשימה תאית",
    aDesc: "תהליך כימי בתוך התא המפרק גלוקוז להפקת ATP (מתרחש גם בצמחים!).",
    bTitle: "חילוף גזים (נשימה חיצונית)",
    bDesc: "קליטת O₂ ופליטת CO₂ בין האורגניזם לסביבה (ריאות / זימים / פיוניות).",
    prompt: "איזה תהליך מתרחש במיטוכונדריה ובציטופלזמה של כל תא חי — כולל צמחים?",
    answer: "a",
    explanation: "נשימה תאית היא הפקת אנרגיה זמינה (ATP) מחומרים אורגניים; חילוף גזים רק מספק O₂ ומפנה CO₂.",
  },
  {
    id: "mit-mei",
    aTitle: "מיטוזה",
    aDesc: "חלוקה אחת שיוצרת 2 תאים דיפלואידיים (2n) זהים גנטית לתא האם.",
    bTitle: "מיוזה",
    bDesc: "שתי חלוקות שיוצרות 4 תאים הפלואידיים (n) שונים גנטית (גמטות).",
    prompt: "איזו חלוקה כוללת שחלוף והיצמדות כרומוזומים הומולוגיים ליצירת שונות גנטית?",
    answer: "b",
    explanation: "במיוזה I נצמדים הכרומוזומים ההומולוגיים, מתבצע שחלוף ומספר הכרומוזומים פוחת בחצי (2n → n).",
  },
  {
    id: "comp-noncomp",
    aTitle: "עיכוב תחרותי",
    aDesc: "המעכב דומה לסובסטרט ומתחרה על האתר הפעיל; העלאת ריכוז סובסטרט מתגברת עליו.",
    bTitle: "עיכוב לא-תחרותי",
    bDesc: "המעכב נקשר לאתר אחר (אלוסטרי) ומשנה את מבנה האתר הפעיל; Vmax יורד.",
    prompt: "איזה עיכוב נשאר גם כשמעלים מאוד את ריכוז הסובסטרט?",
    answer: "b",
    explanation: "בעיכוב לא-תחרותי המעכב לא מתחרה על האתר הפעיל ולכן עודף סובסטרט אינו מבטל את העיכוב.",
  },
  {
    id: "pro-euk",
    aTitle: "פרוקריוטי",
    aDesc: "ללא גרעין תחום בקרום וללא אברונים עטופים בקרום (חיידקים).",
    bTitle: "אאוקריוטי",
    bDesc: "בעל גרעין עטוף בקרום ואברונים פנימיים (בעלי חיים, צמחים, פטריות).",
    prompt: "באיזה סוג תא ה-DNA נמצא בציטופלזמה ומתבצעים תעתוק ותרגום בו-זמנית?",
    answer: "a",
    explanation: "בתאים פרוקריוטיים אין קרום גרעין ולכן אין שחבור mRNA והריבוזומים מתרגמים מיד במהלך התעתוק.",
  },
];

interface BreakAndPairsModalProps {
  mode: "break" | "pairs" | null;
  onClose: () => void;
  playerUnitId?: number;
  player?: string;
}

/** Focused modal hosting (1) 3-min Yeshiva Break Mode (3 smart cards + 1 trap) and (2) 30-sec Confusing Pairs duel. */
export default function BreakAndPairsModal({ mode, onClose, playerUnitId = 5, player = "" }: BreakAndPairsModalProps) {
  const [step, setStep] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [trapRevealed, setTrapRevealed] = useState(false);
  const [pairIdx, setPairIdx] = useState(0);
  const [pairPick, setPairPick] = useState<"a" | "b" | null>(null);
  const [pairScore, setPairScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [pairsDone, setPairsDone] = useState(false);

  const breakCards = useMemo(() => {
    const upTo = SEED_FLASHCARDS.filter((c) => c.unitId <= Math.max(1, playerUnitId));
    const pool = upTo.length >= 3 ? upTo : SEED_FLASHCARDS;
    const daySeed = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
    const start = daySeed % Math.max(1, pool.length - 3);
    return pool.slice(start, start + 3);
  }, [playerUnitId]);

  const breakTrap = useMemo(() => {
    const upTo = ALL_BAGRUT_TRAPS.filter((t) => t.unitId <= Math.max(1, playerUnitId));
    const pool = upTo.length > 0 ? upTo : ALL_BAGRUT_TRAPS;
    const daySeed = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
    return pool[daySeed % pool.length];
  }, [playerUnitId]);

  useEffect(() => {
    if (!mode) return;
    setStep(0);
    setFlipped(false);
    setTrapRevealed(false);
    setPairIdx(0);
    setPairPick(null);
    setPairScore(0);
    setTimeLeft(30);
    setPairsDone(false);
  }, [mode]);

  useEffect(() => {
    if (mode !== "pairs" || pairsDone) return;
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setPairsDone(true);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, pairsDone]);

  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, onClose]);

  if (!mode) return null;

  const currentPair = CONFUSING_PAIRS[pairIdx];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "break" ? "מצב הפסקה בישיבה — 3 דקות" : "זוגות מבלבלים — 30 שניות"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            {mode === "break" ? (
              <>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-500/15 text-teal-700 dark:text-teal-300">
                  <Zap className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">מצב הפסקה בישיבה — 3 דקות</h2>
                  <p className="text-[11px] text-slate-500">3 כרטיסיות FSRS + שאלת מוקש אחת במסך נקי</p>
                </div>
              </>
            ) : (
              <>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Flame className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">זוגות מבלבלים (30 שניות)</h2>
                  <p className="text-[11px] text-slate-500">דו-קרב מהיר על 5 ההבחנות הקלאסיות בבגרות</p>
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* MODE 1: 3-MIN BREAK */}
        {mode === "break" && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-full transition ${
                    i <= step
                      ? i === 3
                        ? "bg-amber-500"
                        : "bg-teal-600"
                      : "bg-slate-200 dark:bg-slate-800"
                  }`}
                />
              ))}
            </div>

            {step < 3 ? (
              <>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300">
                    <Layers className="h-3.5 w-3.5" /> כרטיסייה {step + 1} מתוך 3
                  </span>
                  <span>יחידה {breakCards[step].unitId}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFlipped((v) => !v)}
                  className="flex min-h-44 w-full flex-col items-center justify-center rounded-2xl border border-teal-200 bg-teal-50/50 p-6 text-center transition hover:border-teal-400 dark:border-teal-900 dark:bg-teal-950/25 cursor-pointer"
                >
                  {!flipped ? (
                    <>
                      <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">מושג מפתח (לחץ להיפוך)</span>
                      <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{breakCards[step].term}</div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-xs font-extrabold text-teal-700 dark:text-teal-300">{breakCards[step].term}</div>
                      <p className="text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
                        {breakCards[step].definition}
                      </p>
                      {breakCards[step].tip && (
                        <p className="rounded-xl bg-white/80 px-3 py-1.5 text-[11px] font-bold text-amber-800 dark:bg-slate-900/70 dark:text-amber-300">
                          טיפ בגרות: {breakCards[step].tip}
                        </p>
                      )}
                    </div>
                  )}
                </button>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setFlipped(false);
                      setStep((s) => s + 1);
                    }}
                    className="btn-brand rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
                  >
                    {step === 2 ? "לשאלת המוקש האחרונה ←" : "הכרטיסייה הבאה ←"}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-black text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" /> מוקש בגרות • יחידה {breakTrap.unitId}
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-sm dark:border-amber-800/60 dark:bg-amber-950/25">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300">הטעות הנפוצה:</div>
                  <p className="mt-1 font-bold text-slate-900 dark:text-white">{breakTrap.commonMistake}</p>
                </div>
                {trapRevealed ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm dark:border-emerald-800/60 dark:bg-emerald-950/25">
                    <div className="flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> ניסוח המחוון המדויק:
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-900 dark:text-white">{breakTrap.accurateRubric}</p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTrapRevealed(true)}
                    className="w-full rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 cursor-pointer"
                  >
                    חשוף את הניסוח המדויק של המחוון
                  </button>
                )}
                <div className="flex items-center justify-between pt-2">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5 shrink-0" /> {getBreakDoneMessage(player)}
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="btn-brand rounded-xl px-5 py-2 text-xs font-black cursor-pointer"
                  >
                    חזרה ללימוד
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODE 2: 30-SEC CONFUSING PAIRS */}
        {mode === "pairs" && (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-amber-800 tabular-nums dark:text-amber-300">
                <Clock className="h-3.5 w-3.5" /> <span dir="ltr">{timeLeft}s</span>
              </span>
              <span className="text-slate-500 tabular-nums">
                זוג {Math.min(pairIdx + 1, CONFUSING_PAIRS.length)}/{CONFUSING_PAIRS.length} • ניקוד: {pairScore}
              </span>
            </div>

            {pairsDone ? (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 text-center dark:border-emerald-800/60 dark:bg-emerald-950/25">
                <div className="text-3xl font-black text-emerald-700 tabular-nums dark:text-emerald-300" dir="ltr">
                  {pairScore} / {CONFUSING_PAIRS.length}
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {pairScore >= 4 ? "חד כתער! הבחנות בגרות חזקות מאוד." : "כדאי לחזור שוב על ההבדלים הקלאסיים!"}
                </p>
                <div className="flex justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPairIdx(0);
                      setPairPick(null);
                      setPairScore(0);
                      setTimeLeft(30);
                      setPairsDone(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-extrabold hover:bg-slate-50 dark:border-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> שחק שוב
                  </button>
                  <button type="button" onClick={onClose} className="btn-brand rounded-xl px-5 py-2 text-xs font-black cursor-pointer">
                    סיום
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:bg-slate-900/60 dark:text-white">
                  {currentPair.prompt}
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(["a", "b"] as const).map((side) => {
                    const title = side === "a" ? currentPair.aTitle : currentPair.bTitle;
                    const desc = side === "a" ? currentPair.aDesc : currentPair.bDesc;
                    const isRight = side === currentPair.answer;
                    const chosen = pairPick === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        disabled={pairPick !== null}
                        onClick={() => {
                          setPairPick(side);
                          if (isRight) setPairScore((s) => s + 1);
                        }}
                        className={`rounded-2xl border p-4 text-right transition cursor-pointer ${
                          pairPick === null
                            ? "border-slate-200 bg-white hover:border-amber-400 dark:border-slate-700 dark:bg-slate-950"
                            : isRight
                              ? "border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200"
                              : chosen
                                ? "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                                : "border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800"
                        }`}
                      >
                        <div className="text-sm font-black">{title}</div>
                        <p className="mt-1 text-[11px] leading-relaxed opacity-85">{desc}</p>
                      </button>
                    );
                  })}
                </div>
                {pairPick !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50/70 p-3 text-xs dark:bg-teal-950/30">
                    <span className="flex-1 text-slate-800 dark:text-slate-100">{currentPair.explanation}</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (pairIdx + 1 >= CONFUSING_PAIRS.length) setPairsDone(true);
                        else {
                          setPairIdx((i) => i + 1);
                          setPairPick(null);
                        }
                      }}
                      className="btn-brand shrink-0 rounded-xl px-4 py-1.5 text-xs font-black cursor-pointer"
                    >
                      {pairIdx + 1 >= CONFUSING_PAIRS.length ? "לסיכום" : "הבא ←"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
