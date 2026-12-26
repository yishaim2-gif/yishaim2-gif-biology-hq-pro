"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  FlaskConical,
  AlertCircle,
  RotateCcw,
  Award,
  Eye,
  BarChart3,
  LineChart,
} from "lucide-react";
import FormulaToolbar from "./FormulaToolbar";

interface LabDataset {
  id: string;
  title: string;
  subtitle: string;
  researchQuestion: string;
  xLabel: string;
  xUnit: string;
  yLabel: string;
  yUnit: string;
  correctGraph: "line" | "bar";
  graphReasonKeywords: string[];
  controlDesc: string;
  controlKeywords: string[];
  bioKeywords: string[];
  titleKeywords: string[];
  modelTitle: string;
  modelGraphReason: string;
  modelExplanation: string;
  rows: Array<{ x: string; y: number }>;
}

const LAB_DATASETS: LabDataset[] = [
  {
    id: "catalase-temp",
    title: "ניסוי 1: השפעת הטמפרטורה על קצב פעילות קטלאז",
    subtitle: "שאלון מעבדה 043386 • אנזימים",
    researchQuestion: "מהי השפעת הטמפרטורה (°C) על קצב פירוק מי החמצן (מ״ל חמצן בדקה) על-ידי האנזים קטלאז?",
    xLabel: "טמפרטורה",
    xUnit: "°C",
    yLabel: "קצב פליטת חמצן",
    yUnit: "מ״ל/דקה",
    correctGraph: "line",
    graphReasonKeywords: ["רציף", "רציפה", "ערכי ביניים", "טמפרטורה"],
    controlDesc: "מבחנה ללא אנזים (או עם אנזים מורתח) באותה טמפרטורה וריכוז מי חמצן",
    controlKeywords: ["ללא אנזים", "מורתח", "מים מזוקקים", "בלי אנזים"],
    bioKeywords: ["אנרגיה קינטית", "התנגשויות", "דנטורציה", "אתר פעיל", "אופטימום", "מבנה מרחבי"],
    titleKeywords: ["טמפרטורה", "קטלאז", "חמצן", "קצב"],
    modelTitle: "השפעת הטמפרטורה (°C) על קצב פליטת החמצן (מ״ל/דקה) בפירוק מי חמצן על-ידי קטלאז",
    modelGraphReason: "המשתנה הבלתי תלוי (טמפרטורה) הוא משתנה רציף וניתן למדוד או לשער ערכי ביניים בין הנקודות.",
    modelExplanation:
      "מ-10°C עד 37°C עליית הטמפרטורה מגדילה את האנרגיה הקינטית ותדירות ההתנגשויות היעילות בין האנזים לסובסטרט (עליית קצב). מעל 40°C חלה דנטורציה של האנזים — שינוי בלתי הפיך במבנה המרחבי של האתר הפעיל, ולכן קצב התגובה צונח לאפס.",
    rows: [
      { x: "10", y: 4 },
      { x: "20", y: 11 },
      { x: "30", y: 19 },
      { x: "37", y: 26 },
      { x: "45", y: 18 },
      { x: "55", y: 5 },
      { x: "65", y: 0 },
    ],
  },
  {
    id: "osmosis-potato",
    title: "ניסוי 2: אוסמוזה במקלוני תפוח אדמה בתמיסות סוכרוז שונות",
    subtitle: "שאלון מעבדה 043386 • קרום התא",
    researchQuestion: "כיצד משפיע ריכוז תמיסת הסוכרוז (M) על השינוי היחסי במסת מקלוני תפוח האדמה (%)?",
    xLabel: "ריכוז תמיסת סוכרוז",
    xUnit: "M",
    yLabel: "שינוי במסת תפוח האדמה",
    yUnit: "%",
    correctGraph: "line",
    graphReasonKeywords: ["רציף", "רציפה", "ערכי ביניים", "ריכוז", "איזוטוני"],
    controlDesc: "השוואה למסה ההתחלתית (0% שינוי) / תמיסת מים מזוקקים (0M) כקנה מידה",
    controlKeywords: ["0m", "מים מזוקקים", "התחלתית", "ללא סוכרוז", "השוואה"],
    bioKeywords: ["אוסמוזה", "מפל ריכוזים", "קרום בררני", "היפוטוני", "היפרטוני", "איזוטוני", "טורגור", "פלזמוליזה"],
    titleKeywords: ["סוכרוז", "מסה", "תפוח", "שינוי", "ריכוז"],
    modelTitle: "השפעת ריכוז תמיסת הסוכרוז (M) על אחוז השינוי במסת מקלוני תפוח אדמה (%)",
    modelGraphReason: "ריכוז הסוכרוז הוא משתנה רציף, וניתן לאתר באמצעותו את נקודת האיזוטוניות (חציית ציר X ב-0%) כערך ביניים.",
    modelExplanation:
      "בתמיסה היפוטונית (0M–0.2M) ריכוז המומסים בחוץ נמוך מבפנים, מים נכנסים באוסמוזה והמסה עולה. ב-0.3M לערך התמיסה איזוטונית (שינוי ~0%). בתמיסה היפרטונית (0.4M–0.6M) מים יוצאים מהתאים והמסה יורדת.",
    rows: [
      { x: "0.0", y: 14 },
      { x: "0.1", y: 9 },
      { x: "0.2", y: 4 },
      { x: "0.3", y: 0 },
      { x: "0.4", y: -5 },
      { x: "0.5", y: -10 },
      { x: "0.6", y: -14 },
    ],
  },
  {
    id: "yeast-sugar-type",
    title: "ניסוי 3: קצב תסיסה בשמרים עם סוגי סוכר שונים",
    subtitle: "שאלון מעבדה 043386 • נשימה ותסיסה",
    researchQuestion: "כיצד משפיע סוג הסוכר (גלוקוז, סוכרוז, עמילן, בקרה) על נפח CO₂ שנפלט בתסיסת שמרים?",
    xLabel: "סוג הסוכר",
    xUnit: "ללא יחידות (משתנה בדיד)",
    yLabel: "נפח CO₂ שנפלט",
    yUnit: "מ״ל",
    correctGraph: "bar",
    graphReasonKeywords: ["בדיד", "בדידים", "קטגוריאלי", "איכותי", "אין ערכי ביניים", "סוגי"],
    controlDesc: "מבחנת מים מזוקקים + שמרים ללא סוכר (ביקורת שלילית)",
    controlKeywords: ["ללא סוכר", "מים", "שלילית", "בלי סוכר"],
    bioKeywords: ["תסיסה", "אנזים", "גלוקוז", "סוכרוז", "עמילן", "פוליסכריד", "מסיס", "co2", "פחמן דו"],
    titleKeywords: ["סוכר", "שמרים", "co2", "נפח", "פחמן"],
    modelTitle: "נפח ה-CO₂ (מ״ל) שנפלט מתסיסת שמרים בסוגי סוכר שונים",
    modelGraphReason: "המשתנה הבלתי תלוי (סוג הסוכר) הוא משתנה בדיד/קטגוריאלי — אין ערכי ביניים בין גלוקוז, סוכרוז ועמילן, ולכן נדרש גרף עמודות.",
    modelExplanation:
      "גלוקוז (חד-סוכר) זמין מיד לגליקוליזה ולתסיסה כוהלית ולכן נותן נפח CO₂ מרבי. סוכרוז (דו-סוכר) דורש פירוק ראשוני לאינברטאז ולכן הקצב מעט נמוך יותר. עמילן (רב-סוכר לא מסיס) אינו עובר בקרום ואינו מתפרק היטב בשמרים, ולכן הפליטה מזערית בדומה לביקורת.",
    rows: [
      { x: "גלוקוז", y: 24 },
      { x: "סוכרוז", y: 18 },
      { x: "עמילן", y: 2 },
      { x: "ללא סוכר (בקרה)", y: 1 },
    ],
  },
];

interface RubricCheck {
  label: string;
  score: number;
  max: number;
  note: string;
}

export default function Lab043386Trainer() {
  const [datasetIdx, setDatasetIdx] = useState(0);
  const ds = LAB_DATASETS[datasetIdx];

  const [graphType, setGraphType] = useState<"line" | "bar" | "">("");
  const [graphReason, setGraphReason] = useState("");
  const [xAxisChoice, setXAxisChoice] = useState("");
  const [yAxisChoice, setYAxisChoice] = useState("");
  const [xUnitInput, setXUnitInput] = useState("");
  const [yUnitInput, setYUnitInput] = useState("");
  const [scaleNote, setScaleNote] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [controlInput, setControlInput] = useState("");
  const [bioExplanation, setBioExplanation] = useState("");
  const [graded, setGraded] = useState(false);
  const [showModel, setShowModel] = useState(false);
  const [showCurveGraph, setShowCurveGraph] = useState(false);

  const axisOptions = useMemo(() => {
    const arr = [ds.xLabel, ds.yLabel];
    return datasetIdx % 2 === 0 ? arr : [ds.yLabel, ds.xLabel];
  }, [ds, datasetIdx]);

  const resetForm = (nextIdx = datasetIdx) => {
    setDatasetIdx(nextIdx);
    setGraphType("");
    setGraphReason("");
    setXAxisChoice("");
    setYAxisChoice("");
    setXUnitInput("");
    setYUnitInput("");
    setScaleNote("");
    setTitleInput("");
    setControlInput("");
    setBioExplanation("");
    setGraded(false);
    setShowModel(false);
    setShowCurveGraph(false);
  };

  const evaluation = useMemo<{ total: number; checks: RubricCheck[] }>(() => {
    const checks: RubricCheck[] = [];

    // 1. Graph type + justification (15 pts)
    const typeOk = graphType === ds.correctGraph;
    const reasonHit = ds.graphReasonKeywords.some((k) => graphReason.toLowerCase().includes(k.toLowerCase()));
    checks.push({
      label: "בחירת סוג גרף ונימוק",
      score: (typeOk ? 10 : 0) + (reasonHit ? 5 : 0),
      max: 15,
      note:
        typeOk && reasonHit
          ? "בחירה נכונה עם נימוק של משתנה רציף/בדיד."
          : typeOk
            ? "סוג הגרף נכון! כדאי להסביר במפורש האם המשתנה רציף (ערכי ביניים) או בדיד."
            : `סוג הגרף הנכון כאן הוא ${ds.correctGraph === "line" ? "גרף רציף (קו)" : "גרף עמודות"}.`,
    });

    // 2. Axes X & Y assignment (20 pts)
    const xOk = xAxisChoice === ds.xLabel;
    const yOk = yAxisChoice === ds.yLabel;
    checks.push({
      label: "שיבוץ צירים (X בלתי תלוי, Y תלוי)",
      score: (xOk ? 10 : 0) + (yOk ? 10 : 0),
      max: 20,
      note:
        xOk && yOk
          ? "מדויק: המשתנה הבלתי תלוי על ציר X והתלוי על ציר Y."
          : "זכור כלל זהב: ציר X = המשתנה הבלתי תלוי (שמשנים), ציר Y = המשתנה התלוי (שמודדים).",
    });

    // 3. Units (15 pts)
    const xUnitOk =
      ds.correctGraph === "bar"
        ? xUnitInput.trim().length > 0
        : xUnitInput.toLowerCase().includes(ds.xUnit.toLowerCase()) ||
          xUnitInput.includes("מעל") ||
          xUnitInput.includes("מולר") ||
          xUnitInput.includes("c") ||
          xUnitInput.includes("m");
    const yUnitOk =
      yUnitInput.trim().length >= 2 &&
      (yUnitInput.includes(ds.yUnit.split("/")[0]) || yUnitInput.includes("%") || yUnitInput.includes("מ\"ל") || yUnitInput.includes("מ״ל"));
    checks.push({
      label: "יחידות מידה על הצירים",
      score: (xUnitOk ? 7 : 0) + (yUnitOk ? 8 : 0),
      max: 15,
      note:
        xUnitOk && yUnitOk
          ? "יחידות המידה צוינו במלואן."
          : `בדוק יחידות: ציר X = ${ds.xUnit}, ציר Y = ${ds.yUnit}.`,
    });

    // 4. Scale / uniform spacing (10 pts)
    const scaleOk = /אחיד|קבוע|רווח|שווה|0|אפס/i.test(scaleNote);
    checks.push({
      label: "קנה מידה (רווחים אחידים)",
      score: scaleOk ? 10 : 0,
      max: 10,
      note: scaleOk
        ? "מעולה — ציינת קנה מידה אחיד ורווחים שווים."
        : "במחוון 043386 חובה לציין רווחים אחידים/קנה מידה קבוע לכל אורך הציר.",
    });

    // 5. Formal graph title (15 pts)
    const titleHits = ds.titleKeywords.filter((k) => titleInput.toLowerCase().includes(k.toLowerCase())).length;
    const titleScore = titleHits >= 3 ? 15 : titleHits >= 2 ? 10 : titleHits >= 1 ? 5 : 0;
    checks.push({
      label: "כותרת גרף תקנית",
      score: titleScore,
      max: 15,
      note:
        titleScore === 15
          ? "כותרת תקנית שמזכירה את שני המשתנים ואת מערכת הניסוי!"
          : "כותרת מלאה כוללת: השפעת [משתנה בלתי תלוי] על [משתנה תלוי] ב-[אורגניזם/מערכת].",
    });

    // 6. Control identification (10 pts)
    const ctrlOk = ds.controlKeywords.some((k) => controlInput.toLowerCase().includes(k.toLowerCase()));
    checks.push({
      label: "זיהוי קבוצת ביקורת",
      score: ctrlOk ? 10 : 0,
      max: 10,
      note: ctrlOk
        ? "זיהוי מדויק של הביקורת הניסויית."
        : `דוגמה לביקורת מתאימה: ${ds.controlDesc}.`,
    });

    // 7. Biological explanation (15 pts)
    const bioHits = ds.bioKeywords.filter((k) => bioExplanation.toLowerCase().includes(k.toLowerCase())).length;
    const bioScore = bioHits >= 3 ? 15 : bioHits === 2 ? 10 : bioHits === 1 ? 5 : 0;
    checks.push({
      label: "הסבר ביולוגי (גורם ← מנגנון ← תוצאה)",
      score: bioScore,
      max: 15,
      note:
        bioScore === 15
          ? "הסבר עשיר במושגי בגרות מובהקים!"
          : `שלב מושגי מפתח כגון: ${ds.bioKeywords.slice(0, 4).join(", ")}.`,
    });

    const total = checks.reduce((s, c) => s + c.score, 0);
    return { total, checks };
  }, [ds, graphType, graphReason, xAxisChoice, yAxisChoice, xUnitInput, yUnitInput, scaleNote, titleInput, controlInput, bioExplanation]);

  return (
    <section className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0f172a]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
            <FlaskConical className="h-5 w-5 text-emerald-600" />
            <span>מאמן מעבדה אינטראקטיבי ל-5 יח״ל (שאלון 043386)</span>
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            בנייה ותכנון גרף מנתוני ניסוי גולמיים + ציון מיידי ומקומי לפי מחוון משרד החינוך (ללא תלות ב-AI חיצוני).
          </p>
        </div>
        <button
          type="button"
          onClick={() => resetForm(datasetIdx)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" /> איפוס
        </button>
      </div>

      {/* Dataset Picker */}
      <div className="flex flex-wrap gap-2">
        {LAB_DATASETS.map((item, i) => (
          <button
            key={item.id}
            type="button"
            onClick={() => resetForm(i)}
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              i === datasetIdx
                ? "bg-emerald-600 text-white shadow-xs"
                : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            ניסוי {i + 1}: {item.title.replace(/^ניסוי \d+:\s*/, "")}
          </button>
        ))}
      </div>

      {/* Raw Data Table */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="text-xs font-black text-emerald-700 dark:text-emerald-300">{ds.subtitle}</div>
        <h3 className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">{ds.researchQuestion}</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[360px] border-collapse text-center text-xs">
            <thead>
              <tr className="bg-slate-200/70 text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                <th className="rounded-tr-lg border border-slate-300/70 px-3 py-2 font-black dark:border-slate-700">
                  {ds.xLabel} ({ds.xUnit})
                </th>
                <th className="rounded-tl-lg border border-slate-300/70 px-3 py-2 font-black dark:border-slate-700">
                  {ds.yLabel} ({ds.yUnit})
                </th>
              </tr>
            </thead>
            <tbody>
              {ds.rows.map((r) => (
                <tr key={r.x} className="bg-white dark:bg-slate-950/60">
                  <td className="border border-slate-200 px-3 py-1.5 font-bold tabular-nums dark:border-slate-800" dir="ltr">
                    {r.x}
                  </td>
                  <td className="border border-slate-200 px-3 py-1.5 font-bold tabular-nums dark:border-slate-800" dir="ltr">
                    {r.y}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Rubric Worksheet */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">1. בחירת סוג הגרף ונימוק</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setGraphType("line")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                graphType === "line"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
              }`}
            >
              <LineChart className="h-4 w-4" /> גרף רציף (קו)
            </button>
            <button
              type="button"
              onClick={() => setGraphType("bar")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                graphType === "bar"
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
              }`}
            >
              <BarChart3 className="h-4 w-4" /> גרף עמודות
            </button>
          </div>
          <input
            type="text"
            value={graphReason}
            onChange={(e) => setGraphReason(e.target.value)}
            placeholder="נמק מדוע (לדוג׳: המשתנה הבלתי תלוי רציף / בדיד)..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">2. שיבוץ צירים ויחידות מידה</div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={xAxisChoice}
              onChange={(e) => setXAxisChoice(e.target.value)}
              aria-label="ציר X"
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">בחר ציר X (בלתי תלוי)</option>
              {axisOptions.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <select
              value={yAxisChoice}
              onChange={(e) => setYAxisChoice(e.target.value)}
              aria-label="ציר Y"
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">בחר ציר Y (תלוי)</option>
              {axisOptions.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <input
              type="text"
              value={xUnitInput}
              onChange={(e) => setXUnitInput(e.target.value)}
              placeholder={`יחידות X (לדוג׳: ${ds.xUnit})`}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              value={yUnitInput}
              onChange={(e) => setYUnitInput(e.target.value)}
              placeholder={`יחידות Y (לדוג׳: ${ds.yUnit})`}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <input
            type="text"
            value={scaleNote}
            onChange={(e) => setScaleNote(e.target.value)}
            placeholder="קנה מידה (לדוג׳: רווחים אחידים של 10°C ומתחיל ב-0)..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <label className="block space-y-1.5 rounded-2xl border border-slate-200 p-4 text-xs font-extrabold dark:border-slate-800">
          <span>3. כותרת תקנית לגרף</span>
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="השפעת... על... ב..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950"
          />
        </label>

        <label className="block space-y-1.5 rounded-2xl border border-slate-200 p-4 text-xs font-extrabold dark:border-slate-800">
          <span>4. זיהוי קבוצת הביקורת</span>
          <input
            type="text"
            value={controlInput}
            onChange={(e) => setControlInput(e.target.value)}
            placeholder="מהי הביקורת בניסוי זה?"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal dark:border-slate-700 dark:bg-slate-950"
          />
        </label>
      </div>

      <div className="space-y-2 rounded-2xl border border-slate-200 p-4 text-xs font-extrabold dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>5. הסבר ביולוגי לתוצאות (גורם ← מנגנון ← תוצאה)</span>
          <FormulaToolbar
            onInsert={(sym) =>
              setBioExplanation((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${sym}`)
            }
          />
        </div>
        <textarea
          rows={3}
          value={bioExplanation}
          onChange={(e) => setBioExplanation(e.target.value)}
          placeholder="הסבר את המגמות בטבלה בעזרת מושגים ביולוגיים מדויקים..."
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs font-normal dark:border-slate-700 dark:bg-slate-950"
        />
        {(() => {
          const wc = bioExplanation.trim() ? bioExplanation.trim().split(/\s+/).length : 0;
          const tone =
            wc >= 25 && wc <= 70
              ? "text-emerald-700 dark:text-emerald-300"
              : wc > 70
                ? "text-amber-700 dark:text-amber-300"
                : "text-slate-500 dark:text-slate-400";
          return (
            <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold ${tone}`}>
              <span className="tabular-nums">{wc} מילים</span>
              <span>טווח אורך מומלץ: 25–70 מילים (גורם ← מנגנון ← תוצאה)</span>
            </div>
          );
        })()}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setGraded(true);
            setShowCurveGraph(true);
          }}
          className="btn-brand inline-flex items-center gap-1.5 rounded-2xl px-5 py-2.5 text-sm font-black shadow-xs cursor-pointer"
        >
          <Award className="h-4 w-4" />
          <span>בדוק לפי מחוון 043386 עכשיו (מיידי ומקומי)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setShowModel((v) => {
              const next = !v;
              if (next) setShowCurveGraph(true);
              return next;
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
        >
          <Eye className="h-4 w-4" />
          <span>{showModel ? "הסתר תשובת מופת" : "הצג תשובת מופת"}</span>
        </button>
        <button
          type="button"
          onClick={() => setShowCurveGraph((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-extrabold transition cursor-pointer ${
            showCurveGraph
              ? "border-violet-500 bg-violet-600 text-white"
              : "border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-200"
          }`}
        >
          <LineChart className="h-4 w-4" />
          <span>{showCurveGraph ? "הסתר גרף עקומה מהטבלה" : "הצג גרף עקומה מהטבלה"}</span>
        </button>
      </div>

      {showCurveGraph && (() => {
        const W = 500;
        const H = 220;
        const pL = 56;
        const pR = 24;
        const pT = 26;
        const pB = 42;
        const iW = W - pL - pR;
        const iH = H - pT - pB;
        const xs = ds.rows.map((r) => Number(r.x));
        const ys = ds.rows.map((r) => Number(r.y));
        const numericX = xs.every((n) => Number.isFinite(n));
        const minX = numericX ? Math.min(...xs) : 0;
        const maxX = numericX ? Math.max(...xs) : Math.max(1, ds.rows.length - 1);
        const maxY = Math.max(1, ...ys) * 1.15;
        const mapX = (val: number, idx: number) =>
          ds.correctGraph === "bar" || !numericX
            ? pL + ((idx + 0.5) / Math.max(1, ds.rows.length)) * iW
            : pL + ((val - minX) / (maxX - minX || 1)) * iW;
        const mapY = (val: number) => pT + (1 - val / maxY) * iH;

        return (
          <div className="rounded-2xl border border-violet-200 bg-white p-4 shadow-2xs dark:border-violet-900/50 dark:bg-slate-950/80">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-black text-violet-800 dark:text-violet-300">
              <span>גרף SVG אוטומטי מהנתונים ({ds.correctGraph === "bar" ? "עמודות" : "רציף"})</span>
              <span className="font-bold text-slate-500 dark:text-slate-400">{ds.modelTitle}</span>
            </div>
            <div dir="ltr" className="overflow-x-auto">
              <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full min-w-[340px]" role="img" aria-label={ds.modelTitle}>
                {[0, 0.5, 1].map((t) => {
                  const y = pT + t * iH;
                  return (
                    <g key={t}>
                      <line x1={pL} y1={y} x2={W - pR} y2={y} className="stroke-slate-200 dark:stroke-slate-800" />
                      <text x={pL - 6} y={y + 3} textAnchor="end" fontSize="10" className="fill-slate-500">
                        {Math.round(maxY * (1 - t))}
                      </text>
                    </g>
                  );
                })}
                <line x1={pL} y1={pT} x2={pL} y2={H - pB} className="stroke-slate-500" strokeWidth="1.5" />
                <line x1={pL} y1={H - pB} x2={W - pR} y2={H - pB} className="stroke-slate-500" strokeWidth="1.5" />
                {ds.correctGraph === "bar" ? (
                  ds.rows.map((r, idx) => {
                    const cx = mapX(Number(r.x), idx);
                    const bw = Math.min(38, iW / Math.max(1, ds.rows.length) - 10);
                    const y = mapY(Number(r.y));
                    return (
                      <g key={idx}>
                        <rect x={cx - bw / 2} y={y} width={bw} height={Math.max(2, H - pB - y)} rx={4} fill="#7c3aed" opacity="0.85" />
                        <text x={cx} y={H - pB + 14} textAnchor="middle" fontSize="9.5" className="fill-slate-600 dark:fill-slate-300">
                          {r.x}
                        </text>
                      </g>
                    );
                  })
                ) : (
                  <>
                    <polyline
                      fill="none"
                      stroke="#7c3aed"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={ds.rows.map((r, idx) => `${mapX(Number(r.x), idx)},${mapY(Number(r.y))}`).join(" ")}
                    />
                    {ds.rows.map((r, idx) => {
                      const cx = mapX(Number(r.x), idx);
                      const cy = mapY(Number(r.y));
                      return (
                        <g key={idx}>
                          <circle cx={cx} cy={cy} r="4.5" fill="#7c3aed" stroke="#fff" strokeWidth="1.5" />
                          <text x={cx} y={H - pB + 14} textAnchor="middle" fontSize="9.5" className="fill-slate-600 dark:fill-slate-300">
                            {r.x}
                          </text>
                        </g>
                      );
                    })}
                  </>
                )}
                <text x={pL + iW / 2} y={H - 8} textAnchor="middle" direction="rtl" fontSize="10.5" fontWeight="700" className="fill-slate-700 dark:fill-slate-200">
                  {ds.xLabel} ({ds.xUnit})
                </text>
                <text x={pL} y={14} textAnchor="start" direction="rtl" fontSize="10" fontWeight="700" className="fill-slate-700 dark:fill-slate-200">
                  {ds.yLabel} ({ds.yUnit})
                </text>
              </svg>
            </div>
          </div>
        );
      })()}

      {graded && (
        <div className="space-y-3 rounded-2xl border border-emerald-300/80 bg-emerald-50/50 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-black text-emerald-900 dark:text-emerald-200">
              תוצאת מחוון מעבדה 043386
            </h4>
            <span className="rounded-full bg-emerald-600 px-4 py-1 text-sm font-black text-white tabular-nums">
              {evaluation.total} / 100
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {evaluation.checks.map((c) => {
              const ok = c.score === c.max;
              return (
                <div
                  key={c.label}
                  className="flex items-start gap-2 rounded-xl border border-white/80 bg-white/90 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/70"
                >
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 font-extrabold text-slate-900 dark:text-white">
                      <span>{c.label}</span>
                      <span className="tabular-nums">{c.score}/{c.max}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">{c.note}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Classic Lab Error Detector */}
          {(() => {
            const classicErrors: string[] = [];
            if (ds.correctGraph === "line" && graphType === "bar") {
              classicErrors.push("שגיאה קלאסית: נבחר גרף עמודות למשתנה בלתי תלוי רציף! במקרה זה חובה לשרטט גרף רציף (קו).");
            }
            if (!xUnitInput.trim() || !yUnitInput.trim()) {
              classicErrors.push(`חסרות יחידות מידה על אחד הצירים (${ds.xUnit} / ${ds.yUnit}) — מוריד ניקוד בטוח במעבדה 043386.`);
            }
            if (titleInput.trim().length > 0 && titleInput.trim().split(/\s+/).length < 4) {
              classicErrors.push("כותרת חלקית מדי — הקפד לכלול: השפעת [משתנה בלתי תלוי] על [משתנה תלוי] ב-[אורגניזם/מערכת].");
            }
            if (classicErrors.length === 0) return null;
            return (
              <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/35 dark:text-amber-100">
                <div className="mb-1 font-black">⚠️ התראות שגיאות מעבדה קלאסיות:</div>
                <ul className="list-disc space-y-1 pr-4">
                  {classicErrors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            );
          })()}
        </div>
      )}

      {showModel && (
        <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 text-xs dark:border-indigo-900 dark:bg-indigo-950/25">
          <div className="font-black text-indigo-900 dark:text-indigo-200">תשובת מופת לפי מחוון 043386</div>
          <p><strong>כותרת:</strong> {ds.modelTitle}</p>
          <p><strong>נימוק לסוג הגרף:</strong> {ds.modelGraphReason}</p>
          <p><strong>ביקורת:</strong> {ds.controlDesc}</p>
          <p><strong>הסבר ביולוגי:</strong> {ds.modelExplanation}</p>
        </div>
      )}
    </section>
  );
}
