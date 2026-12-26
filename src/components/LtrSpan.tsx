import React from "react";

interface LtrSpanProps {
  children: React.ReactNode;
  className?: string;
}

/** Uniform BiDi-safe LTR inline wrapper for scores, fractions, ranges, units, extensions, and formulas. */
export default function LtrSpan({ children, className = "" }: LtrSpanProps) {
  return (
    <span dir="ltr" className={`inline-block tabular-nums ${className}`}>
      {children}
    </span>
  );
}
