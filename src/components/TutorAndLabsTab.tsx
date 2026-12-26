"use client";

import React, { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { MessageSquareCode, FlaskConical, Columns2, Globe } from "lucide-react";
import { TabLoadingSkeleton } from "./TabSkeleton";
import type { CurriculumUnit } from "@/lib/curriculum";
import type { NavTab, PlayerStageEntry } from "@/types/app";

const TutorModule = dynamic(() => import("./TutorModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מורה AI..." />,
});
const VirtualLabsModule = dynamic(() => import("./VirtualLabsModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מעבדות וירטואליות..." />,
});
const Lab043386Trainer = dynamic(() => import("./Lab043386Trainer"), {
  loading: () => <TabLoadingSkeleton label="טוען מאמן מעבדה 043386..." />,
});
const SplitViewModule = dynamic(() => import("./SplitViewModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מסך מפוצל..." />,
});

interface TutorAndLabsTabProps {
  aiConfigured: boolean;
  labsEnabled: boolean;
  onQuestionSaved: () => Promise<void>;
  player?: string;
  units?: CurriculumUnit[];
  playerStage?: PlayerStageEntry | null;
  onJumpToContent?: (tab: NavTab, unitId?: number, subchapterId?: string) => void;
}

export default function TutorAndLabsTab({
  aiConfigured,
  labsEnabled,
  onQuestionSaved,
  player,
  units,
  playerStage,
  onJumpToContent,
}: TutorAndLabsTabProps) {
  const [view, setView] = useState<"tutor" | "labs" | "lab043386" | "split">("tutor");
  const [, startTransition] = useTransition();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => startTransition(() => setView("tutor"))}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
              view === "tutor"
                ? "bg-teal-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <MessageSquareCode className="h-4 w-4" />
            <span>עוזר AI (מבוסס סיכומים)</span>
          </button>

          {onJumpToContent && (
            <button
              type="button"
              onClick={() => onJumpToContent("browser")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-2 text-xs font-extrabold text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200 cursor-pointer"
            >
              <Globe className="h-4 w-4" />
              <span>עבור ללשונית דפדפן קמפוס IL + AI חי ↗</span>
            </button>
          )}

          {labsEnabled && (
            <>
              <button
                type="button"
                onClick={() => startTransition(() => setView("labs"))}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  view === "labs"
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>מעבדות וירטואליות (אוסמוזה ואנזימים)</span>
              </button>
              <button
                type="button"
                onClick={() => startTransition(() => setView("lab043386"))}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
                  view === "lab043386"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>מאמן מעבדה 043386 (מחוון מקומי)</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => startTransition(() => setView("split"))}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition cursor-pointer ${
              view === "split"
                ? "bg-teal-600 text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Columns2 className="h-4 w-4" />
            <span>מסך מפוצל (בגרות/סיכום לצד AI)</span>
          </button>
        </div>
      </div>

      {view === "tutor" && (
        <TutorModule
          aiConfigured={aiConfigured}
          onQuestionSaved={onQuestionSaved}
          player={player}
          units={units}
          playerStage={playerStage}
          onJumpToContent={onJumpToContent}
        />
      )}
      {view === "labs" && labsEnabled && <VirtualLabsModule />}
      {view === "lab043386" && labsEnabled && <Lab043386Trainer />}
      {view === "split" && <SplitViewModule aiConfigured={aiConfigured} onQuestionSaved={onQuestionSaved} />}
    </div>
  );
}
