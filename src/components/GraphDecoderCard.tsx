"use client";

import React, { useState } from "react";
import { LineChart, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";

interface GraphDecoderCardProps {
  compact?: boolean;
  defaultOpen?: boolean;
}

/**
 * Visual Bagrut 043381 Graph Decoder:
 * Clarifies the classic exam trap between:
 *  (A) Reaction Rate vs. Substrate Concentration (plateau = enzyme saturation -> enzyme is limiting factor, rate is at Vmax!)
 *  (B) Product Amount vs. Time (plateau = substrate depleted -> reaction stopped, rate dropped to 0!)
 */
export default function GraphDecoderCard({ compact = false, defaultOpen = true }: GraphDecoderCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-3xl border border-indigo-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-indigo-900/60 dark:bg-[#111b2e]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
            <LineChart className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              מפענח גרפים מהיר (מוקש קלאסי בבגרות 043381)
            </h3>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              למה שני גרפים שנראים זהים לגמרי (״עולה ומתיישר״) אומרים דברים הפוכים?
            </p>
          </div>
        </div>
        {!compact && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:border-indigo-400 dark:border-slate-700 dark:bg-[#172338] dark:text-slate-200 cursor-pointer"
          >
            <span>{open ? "הסתר מדריך" : "פתח מדריך גרפים"}</span>
            {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {(compact || open) && (
        <div className="mt-4 space-y-3">
          <div className={`grid gap-3 ${compact ? "grid-cols-1" : "md:grid-cols-2"}`}>
            {/* Chart A: Reaction Rate vs Substrate Concentration */}
            <div className="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-3.5 dark:border-teal-900/60 dark:bg-teal-950/20">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                  א׳ • קצב תגובה מול ריכוז סובסטרט
                </span>
                <span className="text-[11px] font-extrabold text-teal-800 dark:text-teal-300">
                  התיישרות = קצב בשיאו!
                </span>
              </div>

              <svg
                viewBox="0 0 320 175"
                role="img"
                aria-label="גרף קצב תגובה אנזימטית מול ריכוז סובסטרט"
                className="w-full rounded-xl bg-white p-1 dark:bg-slate-950/70"
              >
                {/* Grid & plateau highlight */}
                <rect x="170" y="34" width="128" height="106" fill="rgba(13, 148, 136, 0.08)" rx="6" />
                <line x1="48" y1="44" x2="298" y2="44" stroke="#0d9488" strokeWidth="1" strokeDasharray="4 4" opacity="0.65" />

                {/* Axes */}
                <line x1="48" y1="140" x2="302" y2="140" stroke="#64748b" strokeWidth="2" />
                <line x1="48" y1="140" x2="48" y2="18" stroke="#64748b" strokeWidth="2" />
                {/* Arrows */}
                <polygon points="302,140 295,136 295,144" fill="#64748b" />
                <polygon points="48,18 44,25 52,25" fill="#64748b" />

                {/* Saturation curve */}
                <path
                  d="M 48 140 C 78 96, 118 46, 175 44 L 296 44"
                  fill="none"
                  stroke="#0d9488"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />

                {/* Markers */}
                <circle cx="175" cy="44" r="4.5" fill="#0d9488" />

                {/* Labels */}
                <text x="54" y="26" fontSize="11" fontWeight="700" direction="rtl" className="fill-teal-700 dark:fill-teal-300">
                  קצב תגובה (Y)
                </text>
                <text x="295" y="162" fontSize="11" fontWeight="700" direction="rtl" className="fill-slate-600 dark:fill-slate-300" textAnchor="end">
                  ריכוז סובסטרט [S] (X)
                </text>
                <text x="110" y="114" fontSize="10" fontWeight="700" direction="rtl" className="fill-teal-700 dark:fill-teal-300" textAnchor="middle">
                  סובסטרט מגביל
                </text>
                <text x="234" y="66" fontSize="10.5" fontWeight="800" direction="rtl" className="fill-teal-700 dark:fill-teal-300" textAnchor="middle">
                  רוויית אנזימים (Vmax)
                </text>
                <text x="234" y="81" fontSize="9.5" fontWeight="600" direction="rtl" className="fill-slate-600 dark:fill-slate-300" textAnchor="middle">
                  האנזים הוא הגורם המגביל
                </text>
              </svg>

              <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                <li>
                  • <strong>בעלייה:</strong> ריכוז הסובסטרט הוא הגורם המגביל — יותר סובסטרט = יותר התנגשויות ותצמידי E–S.
                </li>
                <li>
                  • <strong>בהתיישרות:</strong> כל האתרים הפעילים תפוסים (<strong>רוויה</strong>). הקצב <strong>אינו 0</strong> — הוא קבוע ובשיאו! רק הוספת אנזים תגביר אותו.
                </li>
              </ul>
            </div>

            {/* Chart B: Product Amount vs Time */}
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/20">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                  ב׳ • כמות תוצר מול זמן
                </span>
                <span className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300">
                  התיישרות = התגובה נעצרה (קצב 0)!
                </span>
              </div>

              <svg
                viewBox="0 0 320 175"
                role="img"
                aria-label="גרף כמות תוצר מצטברת מול זמן"
                className="w-full rounded-xl bg-white p-1 dark:bg-slate-950/70"
              >
                {/* Plateau zone highlight */}
                <rect x="175" y="34" width="123" height="106" fill="rgba(217, 119, 6, 0.08)" rx="6" />
                <line x1="48" y1="44" x2="298" y2="44" stroke="#d97706" strokeWidth="1" strokeDasharray="4 4" opacity="0.65" />

                {/* Axes */}
                <line x1="48" y1="140" x2="302" y2="140" stroke="#64748b" strokeWidth="2" />
                <line x1="48" y1="140" x2="48" y2="18" stroke="#64748b" strokeWidth="2" />
                <polygon points="302,140 295,136 295,144" fill="#64748b" />
                <polygon points="48,18 44,25 52,25" fill="#64748b" />

                {/* Product accumulation curve */}
                <path
                  d="M 48 140 C 74 88, 118 46, 178 44 L 296 44"
                  fill="none"
                  stroke="#d97706"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />

                {/* Slope tangent indicator */}
                <line x1="56" y1="126" x2="94" y2="68" stroke="#b45309" strokeWidth="1.5" strokeDasharray="3 3" />
                <circle cx="178" cy="44" r="4.5" fill="#d97706" />

                {/* Labels */}
                <text x="54" y="26" fontSize="11" fontWeight="700" direction="rtl" className="fill-amber-700 dark:fill-amber-300">
                  כמות תוצר מצטברת (Y)
                </text>
                <text x="295" y="162" fontSize="11" fontWeight="700" direction="rtl" className="fill-slate-600 dark:fill-slate-300" textAnchor="end">
                  זמן (דקות) (X)
                </text>
                <text x="114" y="114" fontSize="10" fontWeight="700" direction="rtl" className="fill-amber-700 dark:fill-amber-300" textAnchor="middle">
                  השיפוע = קצב התגובה
                </text>
                <text x="236" y="66" fontSize="10.5" fontWeight="800" direction="rtl" className="fill-amber-700 dark:fill-amber-300" textAnchor="middle">
                  שיפוע 0 ← קצב = 0!
                </text>
                <text x="236" y="81" fontSize="9.5" fontWeight="600" direction="rtl" className="fill-slate-600 dark:fill-slate-300" textAnchor="middle">
                  הסובסטרט אזל (או דנטורציה)
                </text>
              </svg>

              <ul className="mt-2.5 space-y-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                <li>
                  • <strong>בעלייה:</strong> ככל שהשיפוע תלול יותר, הקצב מהיר יותר (בהתחלה יש הכי הרבה סובסטרט).
                </li>
                <li>
                  • <strong>בהתיישרות:</strong> לא נוצר עוד תוצר ← <strong>קצב התגובה ירד ל-0</strong> כי הסובסטרט נגמר (או שהאנזים עבר דנטורציה).
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-indigo-200/70 bg-indigo-500/10 px-3.5 py-2.5 text-xs font-bold text-indigo-950 dark:border-indigo-800/60 dark:text-indigo-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
            <span>
              <strong>כלל הזהב בבגרות:</strong> לפני שעונים על גרף שמתיישר — בודקים תמיד את <strong>ציר Y וציר X</strong>!
              אם ציר Y הוא <strong>קצב</strong> ← הקצב בשיאו וקבוע; אם ציר Y הוא <strong>כמות מצטברת</strong> מול זמן ← הקצב ירד ל-0.
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
