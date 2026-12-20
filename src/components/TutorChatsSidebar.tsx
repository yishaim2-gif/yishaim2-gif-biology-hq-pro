"use client";

import React, { useMemo, useState } from "react";
import { Cloud, MessageSquarePlus, Search, Trash2 } from "lucide-react";

export interface SavedAiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  modelUsed?: string;
  savedToUnit?: number;
  hadImage?: boolean;
}

export interface SavedAiThread {
  id: string;
  title: string;
  tutorMode: "biology" | "strategy" | "tech";
  unitId?: number;
  subchapterId?: string;
  messages: SavedAiMessage[];
  updatedAt: string;
}

interface TutorChatsSidebarProps {
  threads: SavedAiThread[];
  activeThreadId: string | null;
  loading?: boolean;
  onNewChat: () => void;
  onSelectThread: (thread: SavedAiThread) => void;
  onDeleteThread: (threadId: string) => void;
}

export default function TutorChatsSidebar({
  threads,
  activeThreadId,
  loading = false,
  onNewChat,
  onSelectThread,
  onDeleteThread,
}: TutorChatsSidebarProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.subchapterId || "").toLowerCase().includes(q) ||
        t.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [threads, query]);

  return (
    <aside className="flex max-h-[300px] flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-xs lg:max-h-[calc(100vh-8.5rem)] lg:w-64 lg:shrink-0 dark:border-slate-800 dark:bg-[#111c2e]">
      <div className="flex items-center justify-between gap-2 pb-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-white">
          <Cloud className="h-3.5 w-3.5 text-emerald-600" />
          <span>שיחות שמורות ({threads.length})</span>
        </span>
        <button
          type="button"
          onClick={onNewChat}
          className="btn-brand inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>חדשה</span>
        </button>
      </div>

      <div className="relative mb-2">
        <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="חפש בשיחות..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-2.5 text-xs focus:border-brand focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950"
        />
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto pl-0.5">
        {loading ? (
          <p className="py-4 text-center text-[11px] text-slate-400">טוען שיחות מהענן...</p>
        ) : filtered.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-slate-400">
            {query ? "לא נמצאו שיחות תואמות." : "עוד אין שיחות שמורות — שאל שאלה והיא תישמר בענן."}
          </p>
        ) : (
          filtered.map((t) => {
            const active = t.id === activeThreadId;
            return (
              <div
                key={t.id}
                onClick={() => onSelectThread(t)}
                className={`group flex cursor-pointer items-start justify-between gap-1.5 rounded-xl border p-2 text-right transition ${
                  active
                    ? "border-brand bg-brand-soft"
                    : "border-slate-100 bg-slate-50/70 hover:border-brand/50 dark:border-slate-800 dark:bg-slate-900/50"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold text-slate-900 dark:text-white">{t.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                    {t.subchapterId && (
                      <span className="rounded bg-white px-1.5 py-0.5 font-bold text-brand dark:bg-slate-800">
                        {t.subchapterId}
                      </span>
                    )}
                    <span>{new Date(t.updatedAt).toLocaleDateString("he-IL")}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteThread(t.id);
                  }}
                  aria-label="מחק שיחה"
                  title="מחק שיחה"
                  className="shrink-0 rounded-lg p-1 text-slate-400 opacity-80 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
