"use client";

import React, { useMemo, useState } from "react";
import { Sun, Wind, Thermometer, CheckCircle2, XCircle, RotateCcw } from "lucide-react";

const CHALLENGE_QUESTIONS = [
  {
    id: "el-1",
    q: "הצב את עוצמת האור על 85% ואת ריכוז CO₂ על 0.03% (נמוך). כעת העלה את האור ל-100%. קצב הבועות לא משתנה — מדוע?",
    options: [
      "הכלורופיל התפרק באור חזק",
      "ריכוז CO₂ נמוך הפך לגורם המגביל של מעגל קלווין",
      "הצמח עבר לנשימה תאית בלבד",
    ],
    correct: 1,
    exp: "מרגע שהאור מספק מספיק ATP ו-NADPH, החלק היחסי שחסר הוא ריכוז CO₂ (גורם מגביל). העלאת CO₂ תקפיץ שוב את קצב שחרור O₂.",
  },
  {
    id: "el-2",
    q: "מה קורה בצמח אלודאה בחושך מוחלט (עוצמת אור = 0%)?",
    options: [
      "פוטוסינתזה ממשיכה בעזרת CO₂ בלבד",
      "אין פוטוסינתזה; הצמח מבצע רק נשימה תאית, קולט O₂ ופולט CO₂",
      "כל תהליכי התא נעצרים לחלוטין",
    ],
    correct: 1,
    exp: "מוקש בגרות קלאסי! צמחים נושמים 24 שעות ביממה. בחושך הפוטוסינתזה נעצרת ונשארת רק נשימה תאית, ולכן שחרור החמצן נטו הוא שלילי.",
  },
  {
    id: "el-3",
    q: "בטמפרטורה של 55°C מה קורה לקצב פליטת בועות O₂ ולמה?",
    options: [
      "הבועות יורדות כמעט לאפס עקב דנטורציה של אנזימי הפוטוסינתזה",
      "הבועות מוכפלות כי ריאקציות כימיות תמיד מאיצות בחום",
      "רק שחרור מים עולה",
    ],
    correct: 0,
    exp: "אנזימי הפוטוסינתזה (כגון רוביסקו) הם חלבונים. ב-55°C המבנה המרחבי נהרס (דנטורציה) והתהליך נבלם.",
  },
];

export default function ElodeaLab() {
  const [light, setLight] = useState(60); // 0..100 %
  const [co2, setCo2] = useState(0.25); // 0.02..0.50 %
  const [temp, setTemp] = useState(25); // 5..55 C
  const [quizChoice, setQuizChoice] = useState<Record<string, number>>({});

  // Physiological rate model: Net O₂ production = Gross Photosynthesis - Respiration
  const stats = useMemo(() => {
    const lightFactor = light === 0 ? 0 : light / (light + 22);
    const co2Factor = co2 / (co2 + 0.12);
    const tempFactor =
      temp <= 28
        ? Math.max(0.08, temp / 28)
        : temp <= 35
          ? 1 - ((temp - 28) / 7) * 0.15
          : Math.max(0, 0.85 * Math.pow(Math.max(0, 1 - (temp - 35) / 16), 2.1));

    const grossPhoto = 100 * lightFactor * co2Factor * tempFactor;
    const respiration = 8 + Math.max(0, temp - 10) * 0.25 * (temp > 48 ? 0.25 : 1);
    const netRate = Math.round((grossPhoto - respiration) * 10) / 10;

    let limitingFactor = "מאוזן (אור + CO₂ + טמפ׳ בטווח מיטבי)";
    if (light === 0) {
      limitingFactor = "חושך מוחלט — פוטוסינתזה כבויה (נשימה תאית בלבד!)";
    } else if (temp >= 43) {
      limitingFactor = "טמפרטורה קיצונית — דנטורציה של אנזימי הפוטוסינתזה";
    } else if (Math.abs(netRate) <= 2.5) {
      limitingFactor = "נקודת פיצוי (קצב פוטוסינתזה ≈ קצב נשימה תאית, נטו ≈ 0)";
    } else if (lightFactor < co2Factor - 0.1) {
      limitingFactor = "עוצמת אור היא הגורם המגביל";
    } else if (co2Factor < lightFactor - 0.08) {
      limitingFactor = "ריכוז CO₂ הוא הגורם המגביל";
    } else if (temp < 15) {
      limitingFactor = "טמפרטורה נמוכה (אנרגיה קינטית נמוכה)";
    }

    return { grossPhoto: Math.round(grossPhoto * 10) / 10, respiration: Math.round(respiration * 10) / 10, netRate, limitingFactor };
  }, [light, co2, temp]);

  const bubbleCount = Math.max(0, Math.min(18, Math.round(Math.max(0, stats.netRate) / 4)));

  // Compensation curve points (Net O₂ vs Light % at current CO₂ & Temp)
  const curvePath = useMemo(() => {
    const pts: string[] = [];
    const co2Factor = co2 / (co2 + 0.12);
    const tempFactor =
      temp <= 28
        ? Math.max(0.08, temp / 28)
        : temp <= 35
          ? 1 - ((temp - 28) / 7) * 0.15
          : Math.max(0, 0.85 * Math.pow(Math.max(0, 1 - (temp - 35) / 16), 2.1));
    const resp = 8 + Math.max(0, temp - 10) * 0.25 * (temp > 48 ? 0.25 : 1);

    for (let l = 0; l <= 100; l += 5) {
      const lf = l === 0 ? 0 : l / (l + 22);
      const net = 100 * lf * co2Factor * tempFactor - resp;
      const x = 40 + (l / 100) * 295;
      const y = 135 - (net / 100) * 110;
      pts.push(`${l === 0 ? "M" : "L"}${x.toFixed(1)},${Math.max(10, Math.min(170, y)).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [co2, temp]);

  const activeX = 40 + (light / 100) * 295;
  const activeY = Math.max(10, Math.min(170, 135 - (stats.netRate / 100) * 110));

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 dark:border-white/10 dark:bg-[#111b2e]">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">מעבדת אלודאה — פוטוסינתזה ונשימה תאית</h2>
            <button
              type="button"
              onClick={() => {
                setLight(60);
                setCo2(0.25);
                setTemp(25);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold hover:bg-slate-50 dark:border-slate-700 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> איפוס
            </button>
          </div>

          <div className="space-y-4">
            <label className="block space-y-1.5 text-xs font-bold">
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  <Sun className="h-4 w-4 text-amber-500" /> עוצמת האור
                </span>
                <span className="tabular-nums text-brand">{light}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={light}
                onChange={(e) => setLight(Number(e.target.value))}
                className="bio-slider w-full"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-bold">
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  <Wind className="h-4 w-4 text-sky-500" /> ריכוז CO₂ במים
                </span>
                <span className="tabular-nums text-brand" dir="ltr">
                  {co2.toFixed(2)}%
                </span>
              </div>
              <input
                type="range"
                min={0.02}
                max={0.5}
                step={0.02}
                value={co2}
                onChange={(e) => setCo2(Number(e.target.value))}
                className="bio-slider w-full"
              />
            </label>

            <label className="block space-y-1.5 text-xs font-bold">
              <div className="flex justify-between">
                <span className="flex items-center gap-1.5">
                  <Thermometer className="h-4 w-4 text-rose-500" /> טמפרטורת המבחנה
                </span>
                <span className="tabular-nums text-brand" dir="ltr">
                  {temp}°C
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={55}
                step={1}
                value={temp}
                onChange={(e) => setTemp(Number(e.target.value))}
                className="bio-slider w-full"
              />
            </label>
          </div>

          {/* Live Telemetry */}
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-white/10 dark:bg-[#172338]">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">פוטוסינתזה גולמית</div>
              <div className="text-base font-black text-emerald-600 tabular-nums">{stats.grossPhoto}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">נשימה תאית</div>
              <div className="text-base font-black text-amber-600 tabular-nums">{stats.respiration}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">פליטת O₂ נטו</div>
              <div
                className={`text-base font-black tabular-nums ${
                  stats.netRate > 0 ? "text-brand" : "text-rose-600"
                }`}
                dir="ltr"
              >
                {stats.netRate > 0 ? `+${stats.netRate}` : stats.netRate}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-brand bg-brand-soft p-3 text-xs font-bold text-brand">
            אבחון גורם מגביל: {stats.limitingFactor}
          </div>
        </div>

        {/* SVG Beaker Simulation + Compensation Point Graph */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Elodea Tube Visual */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              <svg viewBox="0 0 220 210" className="h-52 w-full" aria-label="סימולציית צמח אלודאה משחרר בועות חמצן">
                {/* Lamp glow */}
                <circle
                  cx="35"
                  cy="35"
                  r={12 + (light / 100) * 16}
                  fill="#fbbf24"
                  opacity={0.15 + (light / 100) * 0.45}
                />
                <circle cx="35" cy="35" r="9" fill={light > 0 ? "#f59e0b" : "#475569"} />

                {/* Beaker & water */}
                <rect x="65" y="35" width="110" height="150" rx="14" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2.5" opacity="0.9" />
                {/* Inverted funnel + Elodea sprig */}
                <path d="M90,170 L120,110 L150,170 Z" fill="none" stroke="#64748b" strokeWidth="2" />
                <path
                  d="M120,165 Q108,145 122,125 Q132,140 120,165"
                  fill={temp >= 45 ? "#a16207" : "#15803d"}
                />
                <path
                  d="M120,158 Q135,142 120,122"
                  stroke={temp >= 45 ? "#ca8a04" : "#16a34a"}
                  strokeWidth="4"
                  fill="none"
                />

                {/* Rising O₂ Bubbles */}
                {Array.from({ length: bubbleCount }).map((_, i) => {
                  const yPos = 105 - ((i * 11) % 62);
                  const xPos = 114 + ((i * 7) % 12);
                  return (
                    <circle key={i} cx={xPos} cy={yPos} r={2.4 + (i % 2)} fill="#ffffff" stroke="#0284c7" strokeWidth="1" />
                  );
                })}
              </svg>
              <p className="mt-1 text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                קצב בועות נצפה: {bubbleCount > 0 ? `${bubbleCount * 2} בועות / דקה` : "0 בועות (אין פליטת O₂ נטו)"}
              </p>
            </div>

            {/* Compensation Point Graph */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
              <div className="mb-1 text-xs font-extrabold">עקומת נקודת הפיצוי (O₂ נטו כנגד אור)</div>
              <svg viewBox="0 0 360 205" className="w-full" aria-label="גרף נקודת הפיצוי בפוטוסינתזה">
                {/* Compensation horizontal 0-axis */}
                <line x1="40" y1="135" x2="345" y2="135" stroke="#ef4444" strokeDasharray="4 4" strokeWidth="1.4" />
                <text x="342" y="128" textAnchor="end" fontSize="11.5" fill="#dc2626" fontWeight="bold" direction="rtl">
                  קו 0 (נקודת פיצוי)
                </text>
                <line x1="40" y1="15" x2="40" y2="172" stroke="#94a3b8" strokeWidth="1.5" />
                <path d={curvePath} fill="none" stroke="var(--brand-600)" strokeWidth="3" />
                <circle cx={activeX} cy={activeY} r="6" fill="var(--brand-600)" stroke="#ffffff" strokeWidth="2.2" />
                <text x="192" y="194" textAnchor="middle" fontSize="12" fill="#64748b" fontWeight="bold" direction="rtl">
                  עוצמת אור (0% – 100%)
                </text>
              </svg>
              <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                מתחת לקו האדום הצמח צורך יותר O₂ בנשימה התאית משהוא מייצר בפוטוסינתזה.
              </p>
            </div>
          </div>

          {/* 3 Bagrut Challenge Questions */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
            <h3 className="text-xs font-extrabold text-brand">3 שאלות אתגר לבגרות על המעבדה</h3>
            {CHALLENGE_QUESTIONS.map((cq, qIdx) => {
              const picked = quizChoice[cq.id];
              return (
                <div key={cq.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-white/10 dark:bg-[#172338]">
                  <p className="font-bold">
                    {qIdx + 1}. {cq.q}
                  </p>
                  <div className="mt-2 space-y-1">
                    {cq.options.map((op, i) => {
                      const revealed = picked !== undefined;
                      const isRight = i === cq.correct;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setQuizChoice((prev) => ({ ...prev, [cq.id]: i }))}
                          className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-right transition cursor-pointer ${
                            revealed && isRight
                              ? "border-emerald-500 bg-emerald-500/15 font-bold text-emerald-900 dark:text-emerald-200"
                              : picked === i
                                ? "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200"
                                : "border-slate-200 bg-white hover:border-brand dark:border-slate-700 dark:bg-[#111b2e]"
                          }`}
                        >
                          <span>{op}</span>
                          {revealed && isRight && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                          {revealed && picked === i && !isRight && <XCircle className="h-3.5 w-3.5 text-rose-600" />}
                        </button>
                      );
                    })}
                  </div>
                  {picked !== undefined && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      <strong>הסבר בגרות:</strong> {cq.exp}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
