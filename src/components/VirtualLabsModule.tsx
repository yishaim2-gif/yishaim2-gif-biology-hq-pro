"use client";

import React, { useMemo, useState } from "react";
import { Droplets, Activity, Thermometer, Gauge, RotateCcw, Info, Sun } from "lucide-react";
import LabAtlas from "./LabAtlas";
import ElodeaLab from "./ElodeaLab";

type LabTab = "osmosis" | "enzymes" | "photosynthesis";
type EnzymeGraphAxis = "substrate" | "temperature" | "ph";

function computeTempFactor(temp: number): number {
  if (temp <= 0) return 0.04;
  if (temp <= 37) {
    // Rising kinetic energy (Q10-like smooth curve)
    return Math.min(1, 0.05 + 0.95 * Math.pow(temp / 37, 1.45));
  }
  if (temp <= 43) {
    // Near optimum plateau tapering slightly
    return 1 - ((temp - 37) / 6) * 0.12;
  }
  if (temp < 62) {
    // Rapid thermal denaturation cliff
    const frac = (temp - 43) / 19;
    return Math.max(0, 0.88 * Math.pow(1 - frac, 2.2));
  }
  return 0;
}

function computePhFactor(ph: number): number {
  const dist = Math.abs(ph - 7.0);
  if (dist >= 4.2) return 0;
  return Math.max(0, Math.exp(-0.34 * dist * dist));
}

function computeSubstrateFactor(sub: number): number {
  if (sub <= 0) return 0;
  const km = 18;
  return sub / (km + sub);
}

function computeRate(temp: number, ph: number, sub: number, enzymeMult: 1 | 2): number {
  const raw =
    100 *
    enzymeMult *
    computeTempFactor(temp) *
    computePhFactor(ph) *
    computeSubstrateFactor(sub);
  return Math.round(raw * 10) / 10;
}

export default function VirtualLabsModule() {
  const [activeLab, setActiveLab] = useState<LabTab>("osmosis");

  // =====================================
  // Lab 1: Osmosis & Tonicity State
  // =====================================
  const [externalSolute, setExternalSolute] = useState<number>(0.9);
  const internalSolute = 0.9;

  const osmosisState = useMemo(() => {
    const diff = externalSolute - internalSolute;
    if (externalSolute < 0.35) {
      return {
        type: "hypotonic_extreme" as const,
        label: "תמיסה היפוטונית קיצונית (ריכוז מומסים נמוך מאוד)",
        tone: "bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800",
        rbcStatus: "המוליזה (התפוצצות התא)",
        plantStatus: "לחץ טורגור מרבי (תא מתוח ושלם)",
        waterFlow: "כניסה חזקה של מים אל תוך התא",
        explanation:
          "ריכוז המומסים בסביבה החיצונית נמוך משמעותית מהריכוז בתוך התא (0.9%), ולכן ריכוז המים בחוץ גבוה יותר. מים נכנסים במהירות דרך הקרום הבררני בתהליך אוסמוזה במורד מפל הריכוזים. לתא הדם האדום אין דופן קשיח, ולכן הנפח עולה עד להתפוצצות הקרום (המוליזה). בתא הצמח, החלולית מתמלאת מים ולוחצת את קרום התא אל הדופן הקשיח – נוצר לחץ טורגור גבוה המונע התפוצצות.",
      };
    }
    if (diff < -0.1) {
      return {
        type: "hypotonic" as const,
        label: "תמיסה היפוטונית (כניסת מים באוסמוזה)",
        tone: "bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800",
        rbcStatus: "התנפחות (סיכון להמוליזה)",
        plantStatus: "טורגור גבוה (חלולית מלאה)",
        waterFlow: "מעבר נטו של מים פנימה (H₂O ← תא)",
        explanation:
          "הסביבה היפוטונית ביחס לפנים התא (ריכוז מומסים נמוך יותר בחוץ). עקב מפל ריכוזים, קיים מעבר נטו של מים פנימה דרך הקרום הבררני באוסמוזה. תא הדם האדום מתנפח, ובתא הצמח החלולית גדלה ויוצרת לחץ טורגור כנגד דופן התאית הקשיח.",
      };
    }
    if (Math.abs(diff) <= 0.1) {
      return {
        type: "isotonic" as const,
        label: "תמיסה איזוטונית (שיווי משקל דינמי)",
        tone: "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800",
        rbcStatus: "תקין (צורת דיסקית דו-קעורה)",
        plantStatus: "תקין / רפוי (ללא פלזמוליזה)",
        waterFlow: "שיווי משקל: קצב כניסת המים = קצב יציאתם (נטו 0)",
        explanation:
          "ריכוז המומסים בתמיסה החיצונית שווה לריכוז בתוך התא (~0.9%). מוקש בגרות חשוב: מולקולות המים ממשיכות לעבור דרך הקרום הבררני בשני הכיוונים, אך קצב הכניסה שווה לקצב היציאה ולכן אין מעבר נטו ואין שינוי בנפח התאים.",
      };
    }
    return {
      type: "hypertonic" as const,
      label: "תמיסה היפרטונית (יציאת מים באוסמוזה)",
      tone: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800",
      rbcStatus: "התכווצות והצטמקות (Crenation)",
      plantStatus: "פלזמוליזה (היפרדות הקרום מהדופן)",
      waterFlow: "מעבר נטו של מים החוצה (תא ← סביבה)",
      explanation:
        "ריכוז המומסים בסביבה החיצונית גבוה מ-0.9% (ולכן ריכוז המים בחוץ נמוך יותר). מים יוצאים מהתאים החוצה באוסמוזה דרך הקרום הבררני במורד מפל ריכוזי המים. תא הדם האדום מאבד נפח ומתכווץ. בתא הצמח, החלולית מתכווצת וקרום התא ניתק ומתרחק מדופן התא הקשיח – תופעת הפלזמוליזה.",
    };
  }, [externalSolute]);

  // Visual geometry derived continuously from externalSolute
  const rbcScale =
    externalSolute < 0.35
      ? 1.24
      : externalSolute <= 0.9
        ? 1 + ((0.9 - externalSolute) / 0.55) * 0.2
        : Math.max(0.68, 1 - ((externalSolute - 0.9) / 1.6) * 0.32);

  const plasmolysisInset =
    externalSolute <= 0.9
      ? 0
      : Math.min(28, ((externalSolute - 0.9) / 1.6) * 28);

  const vacuoleScale =
    externalSolute < 0.9
      ? Math.min(1.18, 1 + ((0.9 - externalSolute) / 0.9) * 0.18)
      : Math.max(0.38, 1 - ((externalSolute - 0.9) / 1.6) * 0.62);

  // =====================================
  // Lab 2: Enzyme Kinetics State
  // =====================================
  const [temperature, setTemperature] = useState<number>(37);
  const [ph, setPh] = useState<number>(7.0);
  const [substrate, setSubstrate] = useState<number>(35);
  const [enzymeMult, setEnzymeMult] = useState<1 | 2>(1);
  const [graphAxis, setGraphAxis] = useState<EnzymeGraphAxis>("substrate");

  const currentRate = useMemo(
    () => computeRate(temperature, ph, substrate, enzymeMult),
    [temperature, ph, substrate, enzymeMult]
  );

  const limitingDiagnostic = useMemo(() => {
    if (temperature >= 58) {
      return {
        badge: "דנטורציה תרמית בלתי הפיכה",
        color: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800",
        explanation:
          "בטמפרטורה גבוהה כל כך, הקשרים החלשים המייצבים את המבנה המרחבי של האנזים נשברו (דנטורציה). האתר הפעיל התעוות ואינו מתאים עוד לסובסטרט, ולכן לא נוצרים תצמידי אנזים-סובסטרט והתגובה נעצרת באופן בלתי הפיך.",
      };
    }
    if (ph <= 3.0 || ph >= 11.0) {
      return {
        badge: "דנטורציה עקב pH קיצוני",
        color: "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800",
        explanation:
          "ערכי pH קיצוניים משנים את המטענים החשמליים בשיירים של חומצות האמינו באנזים, שוברים קשרים מייצבים ומשנים את המבנה המרחבי של האתר הפעיל (דנטורציה). הפעילות האנזימטית צונחת לאפס.",
      };
    }
    if (substrate === 0) {
      return {
        badge: "אין סובסטרט במערכת (ריכוז 0%)",
        color: "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
        explanation:
          "ריכוז הסובסטרט הוא הגורם המגביל המוחלט: ללא מולקולות סובסטרט, גם אנזים פעיל בתנאים מיטביים אינו יכול ליצור תוצר.",
      };
    }
    if (temperature <= 14) {
      return {
        badge: "גורם מגביל: טמפרטורה נמוכה (אנרגיה קינטית נמוכה)",
        color: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800",
        explanation:
          "האנזים תקין ולא עבר דנטורציה! הקצב נמוך משום שבקור האנרגיה הקינטית של המולקולות נמוכה, ולכן תדירות ההתנגשויות היעילות בין האנזים לסובסטרט נמוכה. תופעה זו הפיכה בחימום.",
      };
    }
    if (temperature >= 46) {
      return {
        badge: "גורם מגביל: דנטורציה חלקית מחום גבוה",
        color: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
        explanation:
          "מעל הטמפרטורה המיטבית (37°C), חלק ממולקולות האנזים מתחילות לאבד את המבנה המרחבי שלהן (דנטורציה), ולכן קצב התגובה יורד בחדות למרות האנרגיה הקינטית הגבוהה.",
      };
    }
    if (Math.abs(ph - 7) >= 2.0) {
      return {
        badge: "גורם מגביל: סטייה מ-pH מיטבי (7.0)",
        color: "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
        explanation:
          "ה-pH הנוכחי רחוק מה-pH המיטבי (7.0) של האנזים, דבר הפוגע בהתאמה המבנית של האתר הפעיל ומגביל את קצב יצירת תצמיד אנזים-סובסטרט.",
      };
    }
    if (substrate < 55) {
      return {
        badge: "גורם מגביל: ריכוז הסובסטרט",
        color: "bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800",
        explanation:
          "קיימים אתרים פעילים פנויים רבים באנזים. העלאת ריכוז הסובסטרט תגדיל את תדירות יצירת תצמידי אנזים-סובסטרט ותעלה ישירות את קצב התגובה (החלק העולה של עקומת הרוויה).",
      };
    }
    return {
      badge: `גורם מגביל: ריכוז האנזים (מצב רוויה • ${enzymeMult}x)`,
      color: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
      explanation:
        "המערכת הגיעה לרוויה (החלק האופקי בגרף): כמעט כל האתרים הפעילים של מולקולות האנזים תפוסים בו-זמנית. הוספת סובסטרט נוסף כמעט לא תעלה את הקצב – רק הכפלת ריכוז האנזים (1x → 2x) תכפיל את Vmax!",
    };
  }, [temperature, ph, substrate, enzymeMult]);

  // SVG Graph Coordinates
  const graphW = 500;
  const graphH = 230;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const innerW = graphW - padL - padR;
  const innerH = graphH - padT - padB;

  const buildCurvePath = (axis: EnzymeGraphAxis, mult: 1 | 2) => {
    const pts: string[] = [];
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      let rate = 0;
      if (axis === "substrate") {
        rate = computeRate(temperature, ph, frac * 100, mult);
      } else if (axis === "temperature") {
        rate = computeRate(frac * 80, ph, substrate, mult);
      } else {
        rate = computeRate(temperature, 1 + frac * 12, substrate, mult);
      }
      const x = padL + frac * innerW;
      const y = padT + innerH - (Math.min(200, rate) / 200) * innerH;
      pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  };

  const activePoint = useMemo(() => {
    const fracX =
      graphAxis === "substrate"
        ? substrate / 100
        : graphAxis === "temperature"
          ? temperature / 80
          : (ph - 1) / 12;
    const x = padL + fracX * innerW;
    const y = padT + innerH - (Math.min(200, currentRate) / 200) * innerH;
    return { x, y };
  }, [graphAxis, substrate, temperature, ph, currentRate, innerW, innerH]);

  return (
    <div className="space-y-6">
      {/* Module Header + Lab Switcher */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-[#111c2e]">
        <div>
          <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">
            100% אופליין • סימולציות מדעיות בזמן אמת
          </div>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900 dark:text-white">
            מעבדות ביולוגיה וירטואליות לבגרות
          </h1>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            id="lab-tab-osmosis"
            type="button"
            onClick={() => setActiveLab("osmosis")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              activeLab === "osmosis"
                ? "bg-white text-teal-800 shadow-xs dark:bg-teal-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
            }`}
          >
            <Droplets className="h-4 w-4" />
            <span>אוסמוזה וטוניות (יחידה 3)</span>
          </button>
          <button
            id="lab-tab-enzymes"
            type="button"
            onClick={() => setActiveLab("enzymes")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              activeLab === "enzymes"
                ? "btn-brand shadow-xs"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>קינטיקת אנזימים (יחידה 4)</span>
          </button>
          <button
            id="lab-tab-photosynthesis"
            type="button"
            onClick={() => setActiveLab("photosynthesis")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              activeLab === "photosynthesis"
                ? "btn-brand shadow-xs"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
            }`}
          >
            <Sun className="h-4 w-4" />
            <span>פוטוסינתזה ונשימה — אלודאה (יח׳ 5–6)</span>
          </button>
        </div>
      </div>

      {activeLab !== "photosynthesis" && (
        <LabAtlas topic={activeLab === "osmosis" ? "osmosis" : "enzymes"} />
      )}

      {/* ===================================================================== */}
      {/* LAB 1: OSMOSIS & TONICITY (UNIT 3)                                    */}
      {/* ===================================================================== */}
      {activeLab === "osmosis" && (
        <div className="space-y-5">
          {/* Controls Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="osmosis-slider" className="text-sm font-bold text-slate-900 dark:text-white">
                    ריכוז המומסים בתמיסה החיצונית (NaCl)
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      פנים התא (קבוע): 0.9%
                    </span>
                    <span className="rounded-lg bg-teal-700 px-3 py-1 text-sm font-extrabold text-white">
                      {externalSolute.toFixed(2)}%
                    </span>
                  </div>
                </div>
                <input
                  id="osmosis-slider"
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={externalSolute}
                  onChange={(e) => setExternalSolute(parseFloat(e.target.value))}
                  className="bio-slider w-full"
                />
                <div className="flex justify-between text-[11px] font-medium text-slate-400">
                  <span>0.0% (מים מזוקקים)</span>
                  <span>0.9% (איזוטוני)</span>
                  <span>2.5% (היפרטוני מרוכז)</span>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "0.0% מזוקקים", val: 0.0 },
                  { label: "0.5% היפוטוני", val: 0.5 },
                  { label: "0.9% איזוטוני", val: 0.9 },
                  { label: "2.0% היפרטוני", val: 2.0 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setExternalSolute(preset.val)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      Math.abs(externalSolute - preset.val) < 0.03
                        ? "border-teal-600 bg-teal-700 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Side-by-Side Animated Cell SVGs */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* RED BLOOD CELL */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    תא דם אדום (תא בעל חיים — ללא דופן)
                  </h2>
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    מצב נוכחי: {osmosisState.rbcStatus}
                  </p>
                </div>
                <span className="rounded-md bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  פנים: 0.9%
                </span>
              </div>

              <div className="mt-4 flex items-center justify-center rounded-xl bg-slate-50/90 p-4 dark:bg-slate-900/70">
                <svg viewBox="0 0 320 220" className="h-56 w-full max-w-sm">
                  {/* External solute particles */}
                  {Array.from({ length: Math.round(externalSolute * 18) }).map((_, i) => {
                    const angle = (i * 137.5 * Math.PI) / 180;
                    const r = 82 + (i % 4) * 14;
                    const cx = 160 + Math.cos(angle) * Math.min(142, r * 1.15);
                    const cy = 110 + Math.sin(angle) * Math.min(95, r * 0.85);
                    return <circle key={i} cx={cx} cy={cy} r={2.3} fill="#0d9488" opacity={0.45} />;
                  })}

                  {/* Water flow arrows */}
                  {osmosisState.type.startsWith("hypotonic") && (
                    <g stroke="#0284c7" strokeWidth="2.5" fill="none" strokeLinecap="round">
                      <line x1="36" y1="110" x2="78" y2="110" />
                      <polyline points="70,104 78,110 70,116" />
                      <line x1="284" y1="110" x2="242" y2="110" />
                      <polyline points="250,104 242,110 250,116" />
                      <text x="54" y="96" fontSize="11" fill="#0284c7" fontWeight="bold" textAnchor="middle">
                        H₂O
                      </text>
                      <text x="266" y="96" fontSize="11" fill="#0284c7" fontWeight="bold" textAnchor="middle">
                        H₂O
                      </text>
                    </g>
                  )}
                  {osmosisState.type === "hypertonic" && (
                    <g stroke="#d97706" strokeWidth="2.5" fill="none" strokeLinecap="round">
                      <line x1="92" y1="110" x2="46" y2="110" />
                      <polyline points="54,104 46,110 54,116" />
                      <line x1="228" y1="110" x2="274" y2="110" />
                      <polyline points="266,104 274,110 266,116" />
                      <text x="66" y="96" fontSize="11" fill="#d97706" fontWeight="bold" textAnchor="middle">
                        H₂O
                      </text>
                      <text x="254" y="96" fontSize="11" fill="#d97706" fontWeight="bold" textAnchor="middle">
                        H₂O
                      </text>
                    </g>
                  )}
                  {osmosisState.type === "isotonic" && (
                    <g stroke="#059669" strokeWidth="2" fill="none" strokeLinecap="round">
                      <line x1="48" y1="104" x2="82" y2="104" />
                      <polyline points="76,100 82,104 76,108" />
                      <line x1="82" y1="118" x2="48" y2="118" />
                      <polyline points="54,114 48,118 54,122" />
                      <text x="64" y="94" fontSize="10" fill="#059669" fontWeight="bold" textAnchor="middle">
                        H₂O ⇄
                      </text>
                    </g>
                  )}

                  {/* RBC Body */}
                  {osmosisState.type === "hypotonic_extreme" ? (
                    /* Hemolysis: Burst cell */
                    <g transform="translate(160,110)">
                      <circle r="66" fill="#ef4444" opacity="0.16" />
                      <path
                        d="M -52,-25 A 58,58 0 0,1 18,-55 M 38,-42 A 58,58 0 0,1 52,25 M 35,48 A 58,58 0 0,1 -44,38 M -56,12 A 58,58 0 0,1 -52,-25"
                        fill="none"
                        stroke="#dc2626"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray="18 8"
                      />
                      <circle cx="-18" cy="-12" r="7" fill="#dc2626" opacity="0.55" />
                      <circle cx="22" cy="14" r="6" fill="#dc2626" opacity="0.55" />
                      <circle cx="8" cy="-24" r="5" fill="#dc2626" opacity="0.45" />
                      <text y="6" textAnchor="middle" fill="#b91c1c" fontSize="14" fontWeight="800">
                        המוליזה!
                      </text>
                    </g>
                  ) : osmosisState.type === "hypertonic" ? (
                    /* Crenated / Shrunken spiky RBC */
                    <g transform={`translate(160,110) scale(${rbcScale})`} style={{ transition: "transform 220ms ease" }}>
                      <path
                        d={(() => {
                          const spikes = 14;
                          const outerR = 54;
                          const innerR = 40 - Math.min(8, (externalSolute - 0.9) * 5);
                          const coords: string[] = [];
                          for (let i = 0; i < spikes * 2; i++) {
                            const r = i % 2 === 0 ? outerR : innerR;
                            const a = (i * Math.PI) / spikes;
                            coords.push(`${i === 0 ? "M" : "L"}${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`);
                          }
                          return coords.join(" ") + " Z";
                        })()}
                        fill="#dc2626"
                        stroke="#991b1b"
                        strokeWidth="3.5"
                      />
                      <circle r="20" fill="#b91c1c" opacity="0.55" />
                    </g>
                  ) : (
                    /* Normal or Swollen RBC */
                    <g transform={`translate(160,110) scale(${rbcScale})`} style={{ transition: "transform 220ms ease" }}>
                      <circle r="54" fill="#ef4444" stroke="#b91c1c" strokeWidth="4" />
                      <circle
                        r={osmosisState.type === "isotonic" ? 26 : 14}
                        fill="#b91c1c"
                        opacity={osmosisState.type === "isotonic" ? 0.45 : 0.2}
                      />
                    </g>
                  )}
                </svg>
              </div>
            </div>

            {/* PLANT CELL */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    תא צמח (בעל דופן תאית קשיח וחלולית)
                  </h2>
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    מצב נוכחי: {osmosisState.plantStatus}
                  </p>
                </div>
                <span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  דופן קשיח
                </span>
              </div>

              <div className="mt-4 flex items-center justify-center rounded-xl bg-slate-50/90 p-4 dark:bg-slate-900/70">
                <svg viewBox="0 0 320 220" className="h-56 w-full max-w-sm">
                  {/* Rigid Outer Cell Wall (never changes size!) */}
                  <rect
                    x="62"
                    y="26"
                    width="196"
                    height="168"
                    rx="20"
                    fill="#dcfce7"
                    stroke="#15803d"
                    strokeWidth="9"
                  />

                  {/* Hypertonic gap label during plasmolysis */}
                  {plasmolysisInset > 10 && (
                    <text x="160" y="46" textAnchor="middle" fontSize="10" fill="#92400e" fontWeight="700">
                      הקרום נפרד מהדופן (פלזמוליזה)
                    </text>
                  )}

                  {/* Plasma Membrane (detaches inward during plasmolysis) */}
                  <rect
                    x={70 + plasmolysisInset}
                    y={34 + plasmolysisInset * 0.85}
                    width={180 - plasmolysisInset * 2}
                    height={152 - plasmolysisInset * 1.7}
                    rx={14 + plasmolysisInset * 0.45}
                    fill="#bbf7d0"
                    stroke="#0f766e"
                    strokeWidth="3"
                    style={{ transition: "all 220ms ease" }}
                  />

                  {/* Central Vacuole */}
                  <ellipse
                    cx="160"
                    cy="112"
                    rx={Math.max(22, 56 * vacuoleScale)}
                    ry={Math.max(16, 42 * vacuoleScale)}
                    fill="#38bdf8"
                    fillOpacity="0.45"
                    stroke="#0284c7"
                    strokeWidth="2.2"
                    style={{ transition: "all 220ms ease" }}
                  />
                  <text x="160" y="115" textAnchor="middle" fontSize="11" fill="#0369a1" fontWeight="800">
                    חלולית
                  </text>

                  {/* Chloroplasts */}
                  {[
                    { cx: 102 + plasmolysisInset * 0.8, cy: 62 + plasmolysisInset * 0.6 },
                    { cx: 218 - plasmolysisInset * 0.8, cy: 62 + plasmolysisInset * 0.6 },
                    { cx: 102 + plasmolysisInset * 0.8, cy: 158 - plasmolysisInset * 0.6 },
                    { cx: 218 - plasmolysisInset * 0.8, cy: 158 - plasmolysisInset * 0.6 },
                  ].map((c, i) => (
                    <ellipse
                      key={i}
                      cx={c.cx}
                      cy={c.cy}
                      rx="11"
                      ry="6"
                      fill="#16a34a"
                      style={{ transition: "all 220ms ease" }}
                    />
                  ))}

                  {/* Water arrows */}
                  {osmosisState.type.startsWith("hypotonic") && (
                    <g stroke="#0284c7" strokeWidth="2.5" fill="none" strokeLinecap="round">
                      <line x1="16" y1="110" x2="54" y2="110" />
                      <polyline points="46,104 54,110 46,116" />
                      <line x1="304" y1="110" x2="266" y2="110" />
                      <polyline points="274,104 266,110 274,116" />
                    </g>
                  )}
                  {osmosisState.type === "hypertonic" && (
                    <g stroke="#d97706" strokeWidth="2.5" fill="none" strokeLinecap="round">
                      <line x1="54" y1="110" x2="16" y2="110" />
                      <polyline points="24,104 16,110 24,116" />
                      <line x1="266" y1="110" x2="304" y2="110" />
                      <polyline points="296,104 304,110 296,116" />
                    </g>
                  )}
                </svg>
              </div>
            </div>
          </div>

          {/* Dynamic Bagrut Explanation Box */}
          <div className={`rounded-2xl border p-5 ${osmosisState.tone}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold">
                <Info className="h-5 w-5 shrink-0" />
                <span>{osmosisState.label}</span>
              </h3>
              <span className="rounded-lg bg-white/70 px-3 py-1 text-xs font-bold text-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
                {osmosisState.waterFlow}
              </span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed">{osmosisState.explanation}</p>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* LAB 2: ENZYME KINETICS & LIMITING FACTOR (UNIT 4)                     */}
      {/* ===================================================================== */}
      {activeLab === "enzymes" && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Controls Column */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-5 dark:border-slate-800 dark:bg-[#111c2e]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                משתני הניסוי (מערכת אנזימטית)
              </h2>
              <button
                type="button"
                onClick={() => {
                  setTemperature(37);
                  setPh(7.0);
                  setSubstrate(35);
                  setEnzymeMult(1);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>איפוס למיטבי</span>
              </button>
            </div>

            {/* Temperature Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                  <Thermometer className="h-4 w-4 text-rose-500" />
                  טמפרטורה (מיטבית: 37°C)
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-900 dark:bg-slate-800 dark:text-white">
                  {temperature}°C
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={1}
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className="bio-slider w-full"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0°C (קפוא / איטי)</span>
                <span>37°C</span>
                <span>80°C (דנטורציה)</span>
              </div>
            </div>

            {/* pH Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700 dark:text-slate-200">רמת חומציות pH (מיטבית: 7.0)</span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-900 dark:bg-slate-800 dark:text-white">
                  pH {ph.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={13}
                step={0.5}
                value={ph}
                onChange={(e) => setPh(Number(e.target.value))}
                className="bio-slider w-full"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>1 (חומצי מאוד)</span>
                <span>7 (ניטרלי)</span>
                <span>13 (בסיסי מאוד)</span>
              </div>
            </div>

            {/* Substrate Concentration Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700 dark:text-slate-200">ריכוז הסובסטרט (%)</span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-900 dark:bg-slate-800 dark:text-white">
                  {substrate}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={substrate}
                onChange={(e) => setSubstrate(Number(e.target.value))}
                className="bio-slider w-full"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0%</span>
                <span>50%</span>
                <span>100% (רוויה)</span>
              </div>
            </div>

            {/* Enzyme Concentration Toggle */}
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">ריכוז האנזים במבחנה</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  בדוק איך הכפלת אנזים מכפילה את Vmax ברוויה
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800">
                {([1, 2] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setEnzymeMult(m)}
                    className={`rounded-md px-3 py-1 text-xs font-extrabold transition cursor-pointer ${
                      enzymeMult === m
                        ? "bg-teal-700 text-white"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>
            </div>

            {/* Live Rate Meter */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                  <Gauge className="h-4 w-4 text-teal-600" />
                  קצב התגובה הנוכחי
                </span>
                <span className="text-xl font-extrabold text-teal-700 dark:text-teal-400">
                  {currentRate.toFixed(1)}{" "}
                  <span className="text-xs font-medium text-slate-500">יח׳/דקה</span>
                </span>
              </div>
              <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    currentRate === 0
                      ? "bg-rose-500"
                      : currentRate < 45
                        ? "bg-amber-500"
                        : "bg-teal-600"
                  }`}
                  style={{ width: `${Math.min(100, (currentRate / 200) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Graph + Limiting Factor Diagnosis Column */}
          <div className="space-y-4 xl:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111c2e]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  גרף קצב פעילות האנזים בזמן אמת
                </h2>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                  {(
                    [
                      { id: "substrate", label: "מול סובסטרט" },
                      { id: "temperature", label: "מול טמפרטורה" },
                      { id: "ph", label: "מול pH" },
                    ] as const
                  ).map((ax) => (
                    <button
                      key={ax.id}
                      type="button"
                      onClick={() => setGraphAxis(ax.id)}
                      className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                        graphAxis === ax.id
                          ? "bg-teal-700 text-white"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {ax.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* SVG Chart (LTR coordinate space for standard scientific graphs) */}
              <div className="mt-4 overflow-hidden rounded-xl bg-slate-50 p-3 dark:bg-slate-900/70" dir="ltr">
                <svg viewBox={`0 0 ${graphW} ${graphH}`} className="h-60 w-full">
                  {/* Horizontal Grid lines */}
                  {[0, 50, 100, 150, 200].map((val) => {
                    const y = padT + innerH - (val / 200) * innerH;
                    return (
                      <g key={val}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={graphW - padR}
                          y2={y}
                          stroke="currentColor"
                          className="text-slate-200 dark:text-slate-800"
                          strokeDasharray={val === 0 ? undefined : "4 4"}
                        />
                        <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {/* Axes */}
                  <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="#64748b" strokeWidth="1.5" />
                  <line
                    x1={padL}
                    y1={padT + innerH}
                    x2={graphW - padR}
                    y2={padT + innerH}
                    stroke="#64748b"
                    strokeWidth="1.5"
                  />

                  {/* Secondary reference curve (1x vs 2x comparison) */}
                  <path
                    d={buildCurvePath(graphAxis, enzymeMult === 2 ? 1 : 2)}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.7"
                    strokeDasharray="5 5"
                    opacity="0.65"
                  />

                  {/* Active Curve */}
                  <path
                    d={buildCurvePath(graphAxis, enzymeMult)}
                    fill="none"
                    stroke="#0d9488"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />

                  {/* Crosshair for current operating point */}
                  <line
                    x1={activePoint.x}
                    y1={activePoint.y}
                    x2={activePoint.x}
                    y2={padT + innerH}
                    stroke="#0d9488"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padL}
                    y1={activePoint.y}
                    x2={activePoint.x}
                    y2={activePoint.y}
                    stroke="#0d9488"
                    strokeWidth="1.2"
                    strokeDasharray="3 3"
                  />

                  {/* Operating Point Dot */}
                  <circle cx={activePoint.x} cy={activePoint.y} r="9" fill="#0d9488" opacity="0.22" />
                  <circle cx={activePoint.x} cy={activePoint.y} r="5" fill="#0f766e" stroke="#ffffff" strokeWidth="2" />

                  {/* Axis Labels */}
                  <text
                    x={padL + innerW / 2}
                    y={graphH - 8}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="bold"
                    fill="#475569"
                  >
                    {graphAxis === "substrate"
                      ? "ריכוז הסובסטרט (0% – 100%)"
                      : graphAxis === "temperature"
                        ? "טמפרטורה (0°C – 80°C)"
                        : "רמת pH (1 – 13)"}
                  </text>
                </svg>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 bg-teal-600" />
                    עקומה פעילה ({enzymeMult}x אנזים)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-slate-400" />
                    השוואה ({enzymeMult === 2 ? "1x" : "2x"} אנזים)
                  </span>
                </div>
                <span>ציר Y: קצב התגובה האנזימטית</span>
              </div>
            </div>

            {/* Limiting Factor Diagnostic Card */}
            <div className={`rounded-2xl border p-5 ${limitingDiagnostic.color}`}>
              <div className="text-xs font-bold uppercase tracking-wide opacity-80">
                אבחון גורם מגביל (Bagrut Analysis)
              </div>
              <h3 className="mt-1 text-base font-extrabold">{limitingDiagnostic.badge}</h3>
              <p className="mt-2 text-sm leading-relaxed">{limitingDiagnostic.explanation}</p>
            </div>
          </div>
        </div>
      )}

      {activeLab === "photosynthesis" && <ElodeaLab />}

      {/* Practical Lab 043386 & Excel Graph Checklist (15% of Grade) */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111b2e]">
        <h3 className="text-sm font-black text-slate-900 dark:text-white">
          🧪 צ׳ק-ליסט בגרות מעבדה (שאלון 043386 — 15%) וגרף אקסל מנצח
        </h3>
        <div className="mt-2.5 grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
            <div className="font-extrabold text-brand">1. טבלה וכותרות תקניות</div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              חובה לרשום בכל כותרת את שם המשתנה + יחידת מידה בסוגריים (למשל: טמפרטורה (°C), נפח O₂ (מ״ל)).
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
            <div className="font-extrabold text-brand">2. פיזור XY (קו) מול עמודות</div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              משתנה בלתי תלוי רציף וכמותי (טמפ׳, זמן, ריכוז) ← <strong>פיזור XY עם קו</strong>. בדיד/קטגוריה (סוג רקמה/אנזים) ← <strong>עמודות</strong>.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-700 dark:bg-[#172338]">
            <div className="font-extrabold text-brand">3. השערה + בקרה</div>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              השערה חייבת לכלול קשר בין משתנים + <strong>בסיס ביולוגי קצר</strong>. ציינו תמיד 3 גורמים קבועים זהים!
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
