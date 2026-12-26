"use client";

import React, { useEffect, useState } from "react";
import { Columns2, FileText, GraduationCap, FlaskConical, MessageSquareCode, ClipboardCheck } from "lucide-react";
import { SummaryItem } from "@/types/app";
import TutorModule from "./TutorModule";
import OpenGraderModule from "./OpenGraderModule";
import VirtualLabsModule from "./VirtualLabsModule";

interface SplitViewModuleProps {
  aiConfigured: boolean;
  onQuestionSaved: () => Promise<void>;
}

interface ExamBrief {
  id: string;
  title: string;
  fileUrl: string;
}

export default function SplitViewModule({ aiConfigured, onQuestionSaved }: SplitViewModuleProps) {
  const [rightKind, setRightKind] = useState<"summary" | "exam" | "lab">("exam");
  const [leftKind, setLeftKind] = useState<"tutor" | "open">("tutor");

  const [summaries, setSummaries] = useState<SummaryItem[]>([]);
  const [exams, setExams] = useState<ExamBrief[]>([]);
  const [selectedSummaryId, setSelectedSummaryId] = useState<string>("");
  const [selectedExamId, setSelectedExamId] = useState<string>("");

  useEffect(() => {
    void fetch("/api/summaries")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list: SummaryItem[] = j?.summaries || [];
        setSummaries(list);
        if (list[0]) setSelectedSummaryId(list[0].id);
      })
      .catch(() => undefined);

    void fetch("/api/exams")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const list: ExamBrief[] = j?.exams || [];
        setExams(list);
        if (list[0]) setSelectedExamId(list[0].id);
      })
      .catch(() => undefined);
  }, []);

  const currentSummary = summaries.find((s) => s.id === selectedSummaryId);
  const currentExam = exams.find((e) => e.id === selectedExamId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center gap-2">
          <Columns2 className="h-5 w-5 text-teal-600" />
          <div>
            <h1 className="text-base font-extrabold">מצב מסך מפוצל (Split View)</h1>
            <p className="text-xs text-slate-500">צפה בסיכום, בבגרות או במעבדה בצד ימין – ותרגל עם המורה ה-AI או שאלות פתוחות בצד שמאל</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            <span className="px-2 text-[11px] text-slate-500">צד ימין:</span>
            {[
              { id: "exam" as const, label: "בגרות PDF", icon: GraduationCap },
              { id: "summary" as const, label: "סיכום", icon: FileText },
              { id: "lab" as const, label: "מעבדה/גרף", icon: FlaskConical },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRightKind(item.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                    rightKind === item.id ? "bg-teal-600 text-white" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
            <span className="px-2 text-[11px] text-slate-500">צד שמאל:</span>
            {[
              { id: "tutor" as const, label: "מורה AI", icon: MessageSquareCode },
              { id: "open" as const, label: "שאלות פתוחות", icon: ClipboardCheck },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLeftKind(item.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition cursor-pointer ${
                    leftKind === item.id ? "bg-teal-600 text-white" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Right Pane (RTL first column) */}
        <div className="flex h-[78vh] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          {rightKind === "exam" && (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                <span className="text-xs font-bold">בחר בגרות:</span>
                <select
                  aria-label="בחירת בגרות לצפייה"
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  {exams.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </div>
              {currentExam ? (
                <iframe src={currentExam.fileUrl} title={currentExam.title} className="h-full w-full flex-1 border-0" />
              ) : (
                <div className="flex flex-1 items-center justify-center text-xs text-slate-500">אין בגרויות זמינות.</div>
              )}
            </>
          )}

          {rightKind === "summary" && (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                <span className="text-xs font-bold">בחר סיכום:</span>
                <select
                  aria-label="בחירת סיכום לצפייה"
                  value={selectedSummaryId}
                  onChange={(e) => setSelectedSummaryId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  {summaries.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
              {currentSummary ? (
                currentSummary.mimeType.startsWith("image/") ? (
                  <div className="flex-1 overflow-auto p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={currentSummary.fileUrl} alt={currentSummary.title} className="mx-auto max-w-full rounded-lg" />
                  </div>
                ) : (
                  <iframe src={currentSummary.fileUrl} title={currentSummary.title} className="h-full w-full flex-1 border-0" />
                )
              ) : (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-slate-500">
                  עדיין לא הועלו סיכומים. העלה סיכום בלשונית ״סיכומים וטבלאות עזר״ או צור סיכום חדש ב-AI.
                </div>
              )}
            </>
          )}

          {rightKind === "lab" && (
            <div className="flex-1 overflow-y-auto p-3">
              <VirtualLabsModule />
            </div>
          )}
        </div>

        {/* Left Pane (RTL second column) */}
        <div className="h-[78vh] min-w-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/80">
          {leftKind === "tutor" ? (
            <TutorModule aiConfigured={aiConfigured} onQuestionSaved={onQuestionSaved} defaultHideSidebar={true} />
          ) : (
            <OpenGraderModule aiConfigured={aiConfigured} />
          )}
        </div>
      </div>
    </div>
  );
}
