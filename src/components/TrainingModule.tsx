"use client";

import { shareToChavrutaChat } from "@/lib/share-to-chat";

import React, { useMemo, useState } from "react";
import {
  Target,
  FlaskConical,
  BookOpenCheck,
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowLeft,
  AlertTriangle,
  Clock,
  RotateCcw,
} from "lucide-react";
import { aiFetch } from "@/lib/ai-client";
import {
  BUILTIN_EXPERIMENTS,
  COMMAND_WORDS,
  COMMON_MISTAKES,
  EXAM_TIMING_TIPS,
  EXPERIMENT_FIELDS,
  ExperimentScenario,
  recordStudyActivity,
} from "@/lib/bagrut-guide";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import { BootstrapData, QuizQuestion } from "@/types/app";
import TrapText from "./TrapText";

interface TrainingModuleProps {
  data: BootstrapData;
  player: string;
  onDataChanged: () => void;
  initialSubTab?: SubTab;
}

type SubTab = "adaptive" | "experiment" | "guide";

export default function TrainingModule({
  data,
  player,
  onDataChanged,
  initialSubTab = "adaptive",
}: TrainingModuleProps) {
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);

  // ---- Adaptive Diagnostic State ----
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagPool, setDiagPool] = useState<QuizQuestion[]>([]);
  const [diagCurrent, setDiagCurrent] = useState<QuizQuestion | null>(null);
  const [diagUsedIds, setDiagUsedIds] = useState<string[]>([]);
  const [diagDiff, setDiagDiff] = useState<"standard" | "bagrut">("standard");
  const [diagAnswers, setDiagAnswers] = useState<Array<{ q: QuizQuestion; chosen: number; correct: boolean }>>([]);
  const [diagSelected, setDiagSelected] = useState<number | null>(null);
  const [diagDone, setDiagDone] = useState(false);

  const DIAG_TOTAL = 12;

  const pickNextQuestion = (
    pool: QuizQuestion[],
    used: string[],
    targetDiff: "standard" | "bagrut"
  ): QuizQuestion | null => {
    const remaining = pool.filter((q) => !used.includes(q.id));
    if (remaining.length === 0) return null;
    const preferred = remaining.filter((q) => q.difficulty === targetDiff);
    const list = preferred.length > 0 ? preferred : remaining;
    return list[Math.floor(Math.random() * list.length)];
  };

  const startDiagnostic = async () => {
    setDiagLoading(true);
    setDiagDone(false);
    setDiagAnswers([]);
    setDiagSelected(null);
    try {
      const res = await fetch("/api/questions?mode=mixed&units=1,2,3,4,5,6,7,8,9,10,11,12&perUnit=6");
      const json = await res.json();
      const pool: QuizQuestion[] = Array.isArray(json.questions) ? json.questions : [];
      setDiagPool(pool);
      const first = pickNextQuestion(pool, [], "standard");
      setDiagCurrent(first);
      setDiagUsedIds(first ? [first.id] : []);
      setDiagDiff("standard");
    } finally {
      setDiagLoading(false);
    }
  };

  const handleDiagAnswer = (idx: number) => {
    if (!diagCurrent || diagSelected !== null) return;
    setDiagSelected(idx);
    const correct = idx === diagCurrent.correctIndex;
    const nextAnswers = [...diagAnswers, { q: diagCurrent, chosen: idx, correct }];
    setDiagAnswers(nextAnswers);
    recordStudyActivity(player, 1);

    const nextDiff: "standard" | "bagrut" = correct ? "bagrut" : "standard";
    setDiagDiff(nextDiff);
  };

  const handleDiagNext = () => {
    if (diagAnswers.length >= DIAG_TOTAL) {
      setDiagDone(true);
      setDiagCurrent(null);
      try {
        const correctCount = diagAnswers.filter((a) => a.correct).length;
        localStorage.setItem(
          `biohq_diag_${player}`,
          JSON.stringify({
            date: new Date().toISOString(),
            score: Math.round((correctCount / diagAnswers.length) * 100),
            total: diagAnswers.length,
          })
        );
      } catch {
        // ignore
      }
      onDataChanged();
      return;
    }
    const next = pickNextQuestion(diagPool, diagUsedIds, diagDiff);
    if (!next) {
      setDiagDone(true);
      setDiagCurrent(null);
      return;
    }
    setDiagCurrent(next);
    setDiagUsedIds((u) => [...u, next.id]);
    setDiagSelected(null);
  };

  const diagSummary = useMemo(() => {
    if (diagAnswers.length === 0) return null;
    const correct = diagAnswers.filter((a) => a.correct).length;
    const pct = Math.round((correct / diagAnswers.length) * 100);
    const byUnit = new Map<number, { total: number; ok: number }>();
    for (const a of diagAnswers) {
      const prev = byUnit.get(a.q.unitId) || { total: 0, ok: 0 };
      prev.total += 1;
      if (a.correct) prev.ok += 1;
      byUnit.set(a.q.unitId, prev);
    }
    const unitRows = Array.from(byUnit.entries())
      .map(([unitId, s]) => ({
        unitId,
        title: CAMPUS_IL_UNITS.find((u) => u.id === unitId)?.shortTitle || `יחידה ${unitId}`,
        pct: Math.round((s.ok / s.total) * 100),
        ok: s.ok,
        total: s.total,
      }))
      .sort((a, b) => a.pct - b.pct);

    const level =
      pct >= 80
        ? { label: "מוכן לבגרות (רמה גבוהה)", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" }
        : pct >= 55
          ? { label: "בדרך הנכונה (נדרש חיזוק נקודתי)", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" }
          : { label: "מתחיל (מומלץ לחזור על יסודות וכרטיסיות)", cls: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" };

    return { correct, total: diagAnswers.length, pct, unitRows, level };
  }, [diagAnswers]);

  // ---- Experiment Trainer State ----
  const [activeExp, setActiveExp] = useState<ExperimentScenario>(BUILTIN_EXPERIMENTS[0]);
  const [expAnswers, setExpAnswers] = useState<Record<string, string>>({});
  const [showModel, setShowModel] = useState(false);
  const [genUnit, setGenUnit] = useState(4);
  const [genLoading, setGenLoading] = useState(false);
  const [gradeLoading, setGradeLoading] = useState(false);
  const [expError, setExpError] = useState("");
  const [expGrade, setExpGrade] = useState<{
    score: number;
    overall: string;
    perField: Array<{ field: string; ok: boolean; feedback: string; modelAnswer: string }>;
  } | null>(null);

  const selectExperiment = (exp: ExperimentScenario) => {
    setActiveExp(exp);
    setExpAnswers({});
    setShowModel(false);
    setExpGrade(null);
    setExpError("");
  };

  const generateAiExperiment = async () => {
    setGenLoading(true);
    setExpError("");
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        body: JSON.stringify({ action: "generate_experiment", unitId: genUnit }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה ביצירת ניסוי.");
      selectExperiment({
        id: json.id,
        unitId: json.unitId,
        title: json.title,
        scenario: json.scenario,
        table: json.table,
        modelAnswers: json.modelAnswers || {},
      });
    } catch (err) {
      setExpError(err instanceof Error ? err.message : "שגיאה ביצירת ניסוי.");
    } finally {
      setGenLoading(false);
    }
  };

  const gradeExperiment = async () => {
    setGradeLoading(true);
    setExpError("");
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        body: JSON.stringify({
          action: "grade_experiment",
          scenario: `${activeExp.title}\n${activeExp.scenario}`,
          answers: expAnswers,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה בבדיקה.");
      setExpGrade(json);
      recordStudyActivity(player, 3);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : "שגיאה בבדיקת הניסוי.");
    } finally {
      setGradeLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">מרכז אימון בגרות (043381)</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            מבחן רמה אדפטיבי, מאמן ניתוח ניסויים לפרק ג׳ ומדריך מילות הוראה ומוקשי בגרות
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "adaptive" as const, label: "מבחן רמה אדפטיבי", icon: Target },
            { id: "experiment" as const, label: "מאמן ניתוח ניסויים", icon: FlaskConical },
            { id: "guide" as const, label: "איך עונים בבגרות", icon: BookOpenCheck },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUBTAB 1: ADAPTIVE DIAGNOSTIC */}
      {subTab === "adaptive" && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          {!diagCurrent && !diagDone && (
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                <Target className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-lg font-extrabold">מבחן רמה אדפטיבי ({DIAG_TOTAL} שאלות)</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                המבחן מתחיל בשאלות בסיס (קמפוס IL) ומעלה רמה ל״מוקש בגרות״ כשאתה עונה נכון — ובסיום מפיק מיפוי חוזקות
                וחולשות לפי יחידות ותוכנית עבודה אישית.
              </p>
              <p className="mt-2 text-xs text-slate-500">מאגר זמין כרגע: {data.stats.totalQuestions} שאלות פעילות</p>
              <button
                type="button"
                disabled={diagLoading}
                onClick={startDiagnostic}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
              >
                {diagLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />}
                <span>התחל מבחן רמה</span>
              </button>
            </div>
          )}

          {diagCurrent && (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-500">
                  שאלה {diagAnswers.length + (diagSelected === null ? 1 : 0)} מתוך {DIAG_TOTAL} • יחידה {diagCurrent.unitId}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    diagCurrent.difficulty === "bagrut"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                      : "bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200"
                  }`}
                >
                  {diagCurrent.difficulty === "bagrut" ? "רמת מוקש בגרות" : "רמת קמפוס IL"}
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full bg-teal-600 transition-all"
                  style={{ width: `${Math.round((diagAnswers.length / DIAG_TOTAL) * 100)}%` }}
                />
              </div>

              <h3 className="text-base font-bold leading-relaxed text-slate-900 dark:text-white">
                <TrapText text={diagCurrent.question} />
              </h3>

              <div className="space-y-2.5">
                <div className="mb-2 flex justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      const opts = diagCurrent.options.map((o, i) => `${i + 1}. ${o}`).join("\n");
                      const ok = await shareToChavrutaChat({
                        playerName: player,
                        kind: "שאלה אמריקאית",
                        subchapterOrUnit: diagCurrent.subchapterId ? `תת-פרק ${diagCurrent.subchapterId}` : `יחידה ${diagCurrent.unitId}`,
                        promptText: `${diagCurrent.question}\n${opts}`,
                      });
                      if (ok) alert("השאלה שותפה בצ׳אט החברותא!");
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    💬 שתף בצ׳אט החברותא
                  </button>
                </div>
                {diagCurrent.options.map((opt, idx) => {
                  const chosen = diagSelected === idx;
                  const isCorrect = idx === diagCurrent.correctIndex;
                  let cls =
                    "border-slate-200 bg-slate-50/70 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-800/60";
                  if (diagSelected !== null) {
                    if (isCorrect)
                      cls = "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200";
                    else if (chosen)
                      cls = "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200";
                    else cls = "border-slate-200 opacity-60 dark:border-slate-800";
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={diagSelected !== null}
                      onClick={() => handleDiagAnswer(idx)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-right text-sm font-medium transition cursor-pointer ${cls}`}
                    >
                      <span>
                        <TrapText text={opt} />
                      </span>
                      {diagSelected !== null && isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                      {diagSelected !== null && chosen && !isCorrect && <XCircle className="h-4 w-4 shrink-0 text-rose-600" />}
                    </button>
                  );
                })}
              </div>

              {diagSelected !== null && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                  <p className="font-bold text-slate-700 dark:text-slate-200">הסבר בגרות:</p>
                  <p className="leading-relaxed text-slate-600 dark:text-slate-300">{diagCurrent.explanation}</p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleDiagNext}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
                    >
                      <span>{diagAnswers.length >= DIAG_TOTAL ? "צפה בדוח הרמה" : "לשאלה הבאה"}</span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {diagDone && diagSummary && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-extrabold">תוצאות מבחן הרמה</h2>
                  <p className="text-xs text-slate-500">
                    ענית נכון על {diagSummary.correct} מתוך {diagSummary.total} שאלות ({diagSummary.pct}%)
                  </p>
                </div>
                <span className={`rounded-xl px-4 py-2 text-xs font-extrabold ${diagSummary.level.cls}`}>
                  {diagSummary.level.label}
                </span>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold text-slate-500">חוזקות וחולשות לפי יחידה (מהחלש לחזק)</h3>
                {diagSummary.unitRows.map((u) => (
                  <div key={u.unitId} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span>
                        יחידה {u.unitId}: {u.title}
                      </span>
                      <span>
                        {u.ok}/{u.total} ({u.pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          u.pct >= 80 ? "bg-emerald-500" : u.pct >= 60 ? "bg-amber-500" : "bg-rose-500"
                        }`}
                        style={{ width: `${u.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs dark:border-teal-900 dark:bg-teal-950/30">
                <p className="font-extrabold text-teal-900 dark:text-teal-200">תוכנית מומלצת עבורך:</p>
                <p className="mt-1 text-teal-800 dark:text-teal-300">
                  {diagSummary.unitRows[0] && diagSummary.unitRows[0].pct < 80
                    ? `התחל בחזרה על כרטיסיות המושגים ותרגול ממוקד ביחידה ${diagSummary.unitRows[0].unitId} (${diagSummary.unitRows[0].title}), ואז עבור לשאלת ניתוח ניסוי.`
                    : "השליטה שלך מעולה! עבור למצב הישרדות, עמדת הבגרויות ומאמן ניתוח הניסויים לפרק ג׳."}
                </p>
              </div>

              <button
                type="button"
                onClick={startDiagnostic}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>בצע מבחן רמה חדש</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: EXPERIMENT ANALYSIS TRAINER */}
      {subTab === "experiment" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex flex-wrap gap-1.5">
              {BUILTIN_EXPERIMENTS.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => selectExperiment(exp)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    activeExp.id === exp.id
                      ? "bg-teal-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  יח׳ {exp.unitId}: {exp.title.slice(0, 26)}…
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="יחידה לניסוי AI"
                value={genUnit}
                onChange={(e) => setGenUnit(Number(e.target.value))}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
              >
                {CAMPUS_IL_UNITS.slice(0, 8).map((u) => (
                  <option key={u.id} value={u.id}>
                    יחידה {u.id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={genLoading}
                onClick={generateAiExperiment}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
              >
                {genLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>צור ניסוי חדש (AI)</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{activeExp.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{activeExp.scenario}</p>

            {activeExp.table && activeExp.table.headers.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full max-w-lg border-collapse text-xs">
                  <thead>
                    <tr className="bg-teal-50 dark:bg-teal-950/50">
                      {activeExp.table.headers.map((h, i) => (
                        <th key={i} className="border border-slate-200 px-3 py-2 text-right font-extrabold dark:border-slate-700">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeExp.table.rows.map((row, ri) => (
                      <tr key={ri} className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/40">
                        {row.map((cell, ci) => (
                          <td key={ci} className="border border-slate-200 px-3 py-2 dark:border-slate-700">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {EXPERIMENT_FIELDS.map((f) => {
                const fieldGrade = expGrade?.perField.find((p) => p.field === f.key);
                return (
                  <div key={f.key} className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      {f.label}
                      <textarea
                        rows={2}
                        value={expAnswers[f.key] || ""}
                        onChange={(e) => setExpAnswers({ ...expAnswers, [f.key]: e.target.value })}
                        placeholder={`כתוב את ה${f.label}...`}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/50 p-2.5 text-xs font-normal dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                    {showModel && activeExp.modelAnswers[f.key] && (
                      <p className="rounded-lg bg-emerald-50 p-2 text-[11px] text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                        <strong>תשובת מופת:</strong> {activeExp.modelAnswers[f.key]}
                      </p>
                    )}
                    {fieldGrade && (
                      <div
                        className={`rounded-lg p-2 text-[11px] ${
                          fieldGrade.ok
                            ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                            : "bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                        }`}
                      >
                        <strong>{fieldGrade.ok ? "✓ מדויק: " : "✗ לשיפור: "}</strong>
                        {fieldGrade.feedback}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {expError && <p className="mt-3 text-xs font-bold text-rose-600">{expError}</p>}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={gradeLoading}
                onClick={gradeExperiment}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
              >
                {gradeLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>בדוק ניתוח עם AI</span>
              </button>
              <button
                type="button"
                onClick={() => setShowModel((v) => !v)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                {showModel ? "הסתר תשובות מופת" : "הצג תשובות מופת (לבדיקה עצמית)"}
              </button>
            </div>

            {expGrade && (
              <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900 dark:bg-teal-950/30">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-teal-900 dark:text-teal-200">ציון ניתוח הניסוי</span>
                  <span className="rounded-lg bg-teal-600 px-3 py-1 text-sm font-extrabold text-white">
                    {expGrade.score} / 100
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-teal-900/90 dark:text-teal-200/90">{expGrade.overall}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: BAGRUT GUIDE */}
      {subTab === "guide" && (
        <div className="space-y-5">
          {/* Command Words */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="text-base font-extrabold text-teal-800 dark:text-teal-300">מילות הוראה בבגרות בביולוגיה</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {COMMAND_WORDS.map((c) => (
                <div key={c.word} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">{c.word}</div>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">{c.meaning}</p>
                  <p className="mt-1.5 text-[11px] text-teal-700 dark:text-teal-300">
                    <strong>דוגמה:</strong> {c.example}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Top 12 Common Mistakes */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4" />
              <span>12 הטעויות הנפוצות ביותר בשאלון 043381</span>
            </h2>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {COMMON_MISTAKES.map((m, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                  <p className="font-bold text-rose-700 dark:text-rose-300">✗ {m.wrong}</p>
                  <p className="mt-1 text-emerald-800 dark:text-emerald-300">✓ {m.right}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Exam Timing */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/80">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <Clock className="h-4 w-4 text-teal-600" />
              <span>ניהול זמן ביום הבגרות (3 שעות)</span>
            </h2>
            <ul className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-300">
              {EXAM_TIMING_TIPS.map((tip, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-100 text-[10px] font-extrabold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                    {i + 1}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
