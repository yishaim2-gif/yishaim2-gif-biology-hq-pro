"use client";

import React from "react";

export function TabLoadingSkeleton({ label = "טוען..." }: { label?: string }) {
  return (
    <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
      <div className="flex items-center justify-between">
        <div className="h-6 w-52 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        <span className="text-xs font-bold text-slate-400">{label}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/70" />
      </div>
      <div className="h-40 animate-pulse rounded-2xl bg-slate-100/80 dark:bg-slate-800/50" />
    </div>
  );
}

export function ModalLoadingSkeleton({ label = "טוען חלון..." }: { label?: string }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-overlay-open="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md space-y-3 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-slate-700 dark:bg-[#111b2e]">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-brand/30 border-t-brand" />
        <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{label}</p>
      </div>
    </div>
  );
}
