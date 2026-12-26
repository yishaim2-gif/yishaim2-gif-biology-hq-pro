"use client";

import React, { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { MessageSquareCode, FlaskConical, Columns2 } from "lucide-react";
import { TabLoadingSkeleton } from "./TabSkeleton";
import type { CurriculumUnit } from "@/lib/curriculum";
import type { PlayerStageEntry } from "@/types/app";

const TutorModule = dynamic(() => import("./TutorModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מורה AI..." />,
});
const VirtualLabsModule = dynamic(() => import("./VirtualLabsModule"), {
  loading: () => <TabLoadingSkeleton label="טוען מעבדות וירטואליות..." />,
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
}

export default function TutorAndLabsTab({
  aiConfigured,
  labsEnabled,
  onQuestionSaved,
  player,
  units,
  playerStage,
}: TutorAndLabsTabProps) {
  const [view, setView] = useState<"tutor" | "labs" | "split">("tutor");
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
            <span>עוזר AI (ביולוגיה + אסטרטגיה + תמיכה)</span>
          </button>

          {labsEnabled && (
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
            <span>מסך מפוצל (סיכום/גרף לצד מורה AI)</span>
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
        />
      )}
      {view === "labs" && labsEnabled && <VirtualLabsModule />}
      {view === "split" && <SplitViewModule aiConfigured={aiConfigured} onQuestionSaved={onQuestionSaved} />}
    </div>
  );
}
