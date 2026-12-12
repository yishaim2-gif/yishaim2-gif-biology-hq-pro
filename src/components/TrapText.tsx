"use client";

import React from "react";
import { tokenizeTrapWords } from "@/lib/trap-words";

interface TrapTextProps {
  text: string;
  enabled?: boolean;
  className?: string;
}

export default function TrapText({ text, enabled = true, className }: TrapTextProps) {
  if (!enabled || !text) {
    return <span className={className}>{text}</span>;
  }

  const segments = tokenizeTrapWords(text);

  return (
    <span className={className}>
      {segments.map((seg, i) =>
        seg.trap ? (
          <mark
            key={i}
            title="מילת מוקש בבגרות – קרא בעיון!"
            className={
              seg.kind === "negation"
                ? "rounded-md bg-rose-500/15 px-1 py-0.5 font-extrabold text-rose-800 underline decoration-rose-400/90 decoration-wavy underline-offset-4 dark:bg-rose-500/25 dark:text-rose-200"
                : seg.kind === "absolute"
                  ? "rounded-md bg-amber-500/15 px-1 py-0.5 font-extrabold text-amber-900 underline decoration-amber-400/90 decoration-wavy underline-offset-4 dark:bg-amber-500/25 dark:text-amber-200"
                  : "rounded-md bg-sky-500/12 px-1 py-0.5 font-bold text-sky-900 underline decoration-sky-400/80 decoration-dotted underline-offset-4 dark:bg-sky-500/20 dark:text-sky-200"
            }
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </span>
  );
}
