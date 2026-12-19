"use client";
import { aiFetch } from "@/lib/ai-client";

import React, { useState } from "react";
import { PenLine, Sparkles, RefreshCw, CheckCircle2, AlertCircle, Camera, Loader2 } from "lucide-react";
import { pickOpenQuestion, OpenQ } from "@/lib/open-bank";
import TrapText from "./TrapText";

interface Grade {
  score: number;
  verdict: string;
  hitKeywords: string[];
  missingLinks: string[];
  modelAnswer: string;
  feedback: string;
}

export default function OpenQuestionCard({ unitId }: { unitId: number }) {
  const uid = unitId >= 1 && unitId <= 12 ? unitId : 4;
  const [q, setQ] = useState<OpenQ>(() => pickOpenQuestion(uid));
  const [answer, setAnswer] = useState("");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [err, setErr] = useState("");

  const call = async (payload: Record<string, unknown>) => {
    const res = await aiFetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "שגיאת AI");
    return json;
  };

  const transcribeImageFile = async (file: File) => {
    setTranscribing(true);
    setErr("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("קריאת התמונה נכשלה."));
        reader.readAsDataURL(file);
      });
      const json = await call({
        action: "tutor_chat",
        mode: "full",
        message: "תמלל במדויק את התשובה בכתב היד שבתמונה, מילה במילה בעברית, ללא תוספות או הערות. החזר רק את התמלול.",
        imageDataUrl: dataUrl,
        history: [],
      });
      if (json.reply) setAnswer((prev) => (prev.trim() ? `${prev}\n${json.reply}` : json.reply));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "שגיאה בתמלול כתב היד.");
    } finally {
      setTranscribing(false);
    }
  };

  const newAiQuestion = async () => {
    setBusy(true);
    setErr("");
    try {
      const json = await call({ action: "generate_open_question", unitId: uid });
      setQ({ title: json.title, question: json.question, expectedConcepts: json.expectedConcepts || [] });
      setAnswer("");
      setGrade(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "שגיאה");
      setQ(pickOpenQuestion(uid, q.question));
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    if (answer.trim().length < 15) {
      setErr("כתוב תשובה מלאה יותר (לפחות משפט או שניים).");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      setGrade(
        await call({
          action: "grade_open_answer",
          unitId: uid,
          subchapterId: q.subchapterId,
          question: q.question,
          studentAnswer: answer,
          expectedConcepts: q.expectedConcepts,
        })
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  };

  const toneClass = !grade
    ? ""
    : grade.score >= 80
      ? "border-emerald-200 bg-emerald-50/60"
      : grade.score >= 60
        ? "border-amber-200 bg-amber-50/60"
        : "border-rose-200 bg-rose-50/60";

  return (
    <section className="rounded-3xl border border-indigo-100 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111c2e]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
            <PenLine className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">שאלה פתוחה לסיום • {q.title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">ה-AI יבדוק אותך לפי מחוון בגרות</p>
          </div>
        </div>
        <button
          type="button"
          onClick={newAiQuestion}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
          שאלה חדשה (AI)
        </button>
      </div>

      <p className="mt-4 whitespace-pre-line rounded-2xl bg-slate-50 p-4 text-sm leading-7 text-slate-800 dark:bg-slate-900 dark:text-slate-200">
        <TrapText text={q.question} />
      </p>

      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={5}
        placeholder="כתוב כאן את תשובתך המלאה (או העלה צילום של כתב יד לתמלול אוטומטי)..."
        className="mt-3 w-full rounded-2xl border border-slate-200 bg-white p-3 text-sm leading-6 outline-none focus:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
      />

      {err && <p className="mt-2 text-xs font-semibold text-rose-600">{err}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={check}
          disabled={busy || transcribing}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          {busy ? "בודק..." : "בדוק את התשובה שלי"}
        </button>
        <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer">
          {transcribing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4 text-indigo-600" />}
          <span>{transcribing ? "מתמלל כתב יד..." : "בדיקת כתב יד (צילום)"}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void transcribeImageFile(f);
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {grade && (
        <div className={`mt-4 space-y-3 rounded-2xl border p-4 dark:bg-slate-900 ${toneClass}`}>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            ציון: {grade.score}/100 <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">• {grade.verdict}</span>
          </p>
          {grade.hitKeywords.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-xs">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {grade.hitKeywords.map((k) => (
                <span key={k} className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">{k}</span>
              ))}
            </p>
          )}
          {grade.missingLinks.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-xs">
              <AlertCircle className="h-4 w-4 text-rose-600" />
              {grade.missingLinks.map((k) => (
                <span key={k} className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-800">{k}</span>
              ))}
            </p>
          )}
          <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{grade.feedback}</p>
          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-indigo-700 dark:text-indigo-300">תשובת מופת</summary>
            <p className="mt-2 leading-6 text-slate-700 dark:text-slate-300">{grade.modelAnswer}</p>
          </details>
        </div>
      )}
    </section>
  );
}
