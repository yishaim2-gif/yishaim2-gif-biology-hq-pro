"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  ClipboardCheck,
  Camera,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Award,
  BookOpen,
  ArrowLeft,
  XCircle,
} from "lucide-react";
import { aiFetch } from "@/lib/ai-client";
import { compressImageFile } from "@/lib/image-compress";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import TrapText from "./TrapText";
import BioText from "./BioText";

interface OpenGraderModuleProps {
  aiConfigured: boolean;
  defaultUnitId?: number;
  stageLabel?: string;
}

interface XRayStep {
  found: boolean;
  quote: string;
  feedback: string;
}

interface EvaluationResult {
  score: number;
  verdict: string;
  xray?: {
    cause: XRayStep;
    mechanism: XRayStep;
    result: XRayStep;
  };
  hitKeywords: string[];
  missingLinks: string[];
  modelAnswer: string;
  feedback: string;
  modelUsed?: string;
}

const SAMPLE_OPEN_QUESTION =
  "בניסוי מעבדה הוסיפו תמצית כבד (המכילה את האנזים קטלאז) לשתי מבחנות עם מי חמצן (H₂O₂). מבחנה א׳ הודגרה ב-37°C, ומבחנה ב׳ הורתחה מראש ב-95°C למשך 10 דקות ואז קוררה ל-37°C לפני הוספת מי החמצן. במבחנה א׳ נצפתה פליטה מהירה של בועות חמצן, ואילו במבחנה ב׳ כמעט לא נוצרו בועות. הסבר תוצאות אלו ברמה המולקולרית.";

export default function OpenGraderModule({ aiConfigured, defaultUnitId, stageLabel }: OpenGraderModuleProps) {
  const [unitId, setUnitId] = useState<number>(defaultUnitId || 4);
  const [questionText, setQuestionText] = useState<string>(SAMPLE_OPEN_QUESTION);
  const [studentAnswer, setStudentAnswer] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);

  useEffect(() => {
    if (defaultUnitId) setUnitId(defaultUnitId);
  }, [defaultUnitId]);
  void stageLabel;

  const transcribeHandwriting = async (file: File) => {
    setTranscribing(true);
    setErrorMsg("");
    try {
      const { blob } = await compressImageFile(file);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("קריאת התמונה נכשלה."));
        reader.readAsDataURL(blob);
      });
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "tutor_chat",
          mode: "full",
          message: "תמלל במדויק את התשובה בכתב היד שבתמונה, מילה במילה בעברית, ללא תוספות. החזר רק את התמלול.",
          imageDataUrl: dataUrl,
          history: [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "התמלול נכשל.");
      if (json.reply) setStudentAnswer((prev) => (prev.trim() ? `${prev}\n${json.reply}` : json.reply));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בתמלול כתב היד.");
    } finally {
      setTranscribing(false);
    }
  };

  const handleGenerateQuestion = async () => {
    setGenerating(true);
    setErrorMsg("");
    setEvaluation(null);
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_open_question",
          unitId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "שגיאה ביצירת שאלה פתוחה.");
      setQuestionText(json.question);
      setStudentAnswer("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בלתי צפויה.");
    } finally {
      setGenerating(false);
    }
  };

  const handleGradeAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() || !studentAnswer.trim()) {
      setErrorMsg("יש לוודא שנוסח השאלה ותשובת התלמיד מלאים לפני הבדיקה.");
      return;
    }

    setGrading(true);
    setErrorMsg("");
    try {
      const res = await aiFetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "grade_open_answer",
          unitId,
          question: questionText,
          studentAnswer,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "בדיקת התשובה נכשלה.");
      setEvaluation(json as EvaluationResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "שגיאה בבדיקה.");
    } finally {
      setGrading(false);
    }
  };

  const getScoreTone = (score: number) => {
    if (score >= 85) return "text-emerald-700 dark:text-emerald-300 border-emerald-300 bg-emerald-500/15";
    if (score >= 65) return "text-amber-700 dark:text-amber-300 border-amber-300 bg-amber-500/15";
    return "text-rose-700 dark:text-rose-300 border-rose-300 bg-rose-500/15";
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-white/10 dark:bg-[#111b2e]">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            בודק רנטגן לתשובה פתוחה (גורם ➔ מנגנון ➔ תוצאה)
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            מפרק את התשובה שלך ל-3 חוליות המחוון הרשמי של משרד החינוך ומסמן בדיוק היכן יורדות נקודות.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={unitId}
            onChange={(e) => setUnitId(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100"
          >
            {CAMPUS_IL_UNITS.map((u) => (
              <option key={u.id} value={u.id}>
                יחידה {u.id}: {u.shortTitle}
              </option>
            ))}
          </select>

          <button
            id="btn-generate-open-q"
            type="button"
            disabled={generating}
            onClick={handleGenerateQuestion}
            className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60 cursor-pointer"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>צור שאלה פתוחה לבגרות</span>
          </button>
        </div>
      </div>

      {!aiConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-500/15 px-4 py-3 text-xs font-medium text-amber-900 dark:text-amber-200">
          ניתן להפעיל AI חינמי (בלי מפתח) דרך חלון הגדרות המנוע.
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Editor Column */}
        <form onSubmit={handleGradeAnswer} className="space-y-4 xl:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <label className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>נוסח השאלה הפתוחה</span>
              <span className="font-normal text-slate-400">יחידה {unitId}</span>
            </label>
            <textarea
              rows={5}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="הדבק כאן שאלה פתוחה מבגרות או לחץ על 'צור שאלה פתוחה לבגרות'..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100"
            />
            {questionText.trim() && (
              <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-[#172338] dark:text-slate-300">
                <span className="ml-1.5 font-bold text-slate-400">זיהוי מוקשים ומושגים:</span>
                <TrapText text={questionText} />
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <label className="mb-2 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
              <span>התשובה שלך (גורם ➔ מנגנון ➔ תוצאה)</span>
              <span className="font-normal text-slate-400 tabular-nums">
                {studentAnswer.trim() ? `${studentAnswer.trim().split(/\s+/).length} מילים` : "0 מילים"}
              </span>
            </label>
            <textarea
              rows={7}
              value={studentAnswer}
              onChange={(e) => setStudentAnswer(e.target.value)}
              onPaste={(e) => {
                const item = Array.from(e.clipboardData.items).find((i) => i.type.startsWith("image/"));
                const f = item?.getAsFile();
                if (f) {
                  e.preventDefault();
                  void transcribeHandwriting(f);
                }
              }}
              placeholder="כתוב תשובה מדויקת (או הדבק Ctrl+V צילום של מחברת לתמלול אוטומטי)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-900 focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#172338] dark:text-slate-100"
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200 cursor-pointer">
                {transcribing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-brand" />}
                <span>{transcribing ? "מתמלל כתב יד..." : "תמלול ממחברת (תמונה)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void transcribeHandwriting(f);
                    e.target.value = "";
                  }}
                />
              </label>

              <button
                id="btn-grade-open-answer"
                type="submit"
                disabled={grading || !studentAnswer.trim()}
                className="btn-brand inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                <span>{grading ? "סורק רנטגן..." : "בדוק עם רנטגן בגרות"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* X-Ray Evaluation Card */}
        <div className="xl:col-span-6">
          {evaluation ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              {/* Score Header */}
              <div className={`flex items-center justify-between rounded-xl border p-4 ${getScoreTone(evaluation.score)}`}>
                <div>
                  <p className="text-xs font-semibold opacity-85">ציון מוערך לפי מחוון בגרות</p>
                  <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{evaluation.verdict}</p>
                </div>
                <div className="flex items-baseline gap-0.5 text-4xl font-black tabular-nums">
                  <span>{evaluation.score}</span>
                  <span className="text-sm font-semibold opacity-60">/100</span>
                </div>
              </div>

              {/* Visual 3-Step X-Ray Causal Chain Meter */}
              {evaluation.xray && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-white/10 dark:bg-[#172338]">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span>מפת רנטגן לתשובה: שרשרת סיבתית</span>
                    <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      גורם <ArrowLeft className="h-3 w-3" /> מנגנון <ArrowLeft className="h-3 w-3" /> תוצאה
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          key: "cause",
                          label: "🟦 גורם / שינוי",
                          step: evaluation.xray.cause,
                          foundTone: "border-sky-300 bg-sky-500/15 text-sky-900 dark:text-sky-200",
                        },
                        {
                          key: "mechanism",
                          label: "🟪 מנגנון ביולוגי",
                          step: evaluation.xray.mechanism,
                          foundTone: "border-purple-300 bg-purple-500/15 text-purple-900 dark:text-purple-200",
                        },
                        {
                          key: "result",
                          label: "🟩 תוצאה מדודה",
                          step: evaluation.xray.result,
                          foundTone: "border-emerald-300 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200",
                        },
                      ] as const
                    ).map((item) => (
                      <div
                        key={item.key}
                        className={`rounded-xl border p-2.5 text-xs ${
                          item.step.found
                            ? item.foundTone
                            : "border-rose-300 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                        }`}
                      >
                        <div className="flex items-center justify-between font-extrabold">
                          <span>{item.label}</span>
                          {item.step.found ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0" />
                          )}
                        </div>
                        {item.step.quote && item.step.quote !== "לא צוין" && (
                          <p className="mt-1 italic opacity-85">&ldquo;{item.step.quote}&rdquo;</p>
                        )}
                        <p className="mt-1 text-[11px] leading-snug opacity-95">{item.step.feedback}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Hit Keywords */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>מושגי מפתח שזוהו</span>
                </h3>
                {evaluation.hitKeywords.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {evaluation.hitKeywords.map((kw, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-emerald-300/60 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">לא זוהו מושגי חובה מדויקים בתשובה.</p>
                )}
              </div>

              {/* Missing Links */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                  <AlertCircle className="h-4 w-4" />
                  <span>חוליות חסרות / מונחים שהושמטו</span>
                </h3>
                {evaluation.missingLinks.length > 0 ? (
                  <ul className="space-y-1.5">
                    {evaluation.missingLinks.map((miss, i) => (
                      <li
                        key={i}
                        className="rounded-lg border border-rose-300/60 bg-rose-500/15 px-3 py-2 text-xs text-rose-900 dark:text-rose-200"
                      >
                        • {miss}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    מצוין! כל שלבי השרשרת הסיבתית הופיעו במלואם.
                  </p>
                )}
              </div>

              {/* Model 100% Answer */}
              <div className="max-w-[72ch] rounded-xl border border-brand bg-brand-soft p-4">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-brand">
                  <Award className="h-4 w-4" />
                  <span>תשובת מופת ל-100 נקודות</span>
                </h3>
                <div className="text-sm leading-7 text-slate-800 dark:text-slate-200">
                  <BioText text={evaluation.modelAnswer} />
                </div>
              </div>

              {evaluation.feedback && (
                <p className="max-w-[72ch] text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">הערת המעריך: </strong>
                  {evaluation.feedback}
                </p>
              )}
            </div>
          ) : (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center dark:border-slate-700 dark:bg-[#111b2e]/60">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <BookOpen className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                סורק הרנטגן לשאלות פתוחות
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                כתבו תשובה ולחצו על &ldquo;בדוק עם רנטגן בגרות&rdquo; — תקבלו פירוק חזותי של שלוש חוליות הניקוד:{" "}
                <strong>גורם ➔ מנגנון ➔ תוצאה</strong>.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
