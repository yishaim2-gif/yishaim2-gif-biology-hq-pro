"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";

interface MiniGuideBannerProps {
  title: string;
  tips: string[];
  storageKey?: string;
  defaultOpen?: boolean;
}

/** Compact, collapsible contextual mini-guide box placed cleanly at the top of key tabs. */
export default function MiniGuideBanner({
  title,
  tips,
  storageKey,
  defaultOpen = false,
}: MiniGuideBannerProps) {
  const [open, setOpen] = useState<boolean>(() => {
    if (!storageKey || typeof window === "undefined") return defaultOpen;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === "1") return true;
      if (saved === "0") return false;
    } catch {
      // ignore
    }
    return defaultOpen;
  });

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, next ? "1" : "0");
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  return (
    <div className="no-print rounded-2xl border border-brand/25 bg-brand-soft/60 px-3.5 py-2 text-xs dark:border-brand/30 dark:bg-[#15243b]">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-right font-extrabold text-brand cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
          <span>איך להשתמש: {title}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-bold opacity-85">
          <span>{open ? "הסתר טיפ" : "הצג טיפ"}</span>
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>
      {open && (
        <ul className="mt-2 list-disc space-y-1 border-t border-brand/15 pt-2 pr-5 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200">
          {tips.map((tip, idx) => (
            <li key={idx}>{tip}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
