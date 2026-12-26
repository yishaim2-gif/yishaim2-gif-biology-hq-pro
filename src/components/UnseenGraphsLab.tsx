"use client";

import React, { useState } from "react";
import { CheckCircle2, Eye, EyeOff, FlaskConical, ScanLine } from "lucide-react";

interface LabSeries {
  name: string;
  color: string;
  points: Array<{ x: number; y: number }>;
  dashed?: boolean;
}

interface LabExperiment {
  id: string;
  unitId: number;
  title: string;
  shortTitle: string;
  background: string;
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  optimum?: { x: number; y: number; label: string };
  controlNote: string;
  controlLine?: { y: number; label: string };
  series: LabSeries[];
  steps: [
    { title: string; prompt: string; rubric: string },
    { title: string; prompt: string; rubric: string },
    { title: string; prompt: string; rubric: string },
  ];
}

const SIX_EXPERIMENTS: LabExperiment[] = [
  {
    id: "amylase",
    unitId: 4,
    title: "פעילות אנזים עמילאז כתלות ב-pH וטמפרטורה",
    shortTitle: "עמילאז (pH/טמפ׳)",
    background:
      "נמדד קצב פירוק עמילן על ידי עמילאז הרוק במבחנות בערכי pH שונים (ב-37°C) ובטמפרטורה גבוהה (65°C) לעומת ביקורת ללא אנזים.",
    xLabel: "pH התמיסה",
    yLabel: "קצב פירוק עמילן (יח׳ יחסיות)",
    xMin: 2,
    xMax: 11,
    yMin: 0,
    yMax: 100,
    optimum: { x: 7, y: 95, label: "אופטימום pH ≈ 7" },
    controlNote: "מבחנת ביקורת ללא אנזים (קו שטוח ב-0) — מוכיחה שהעמילן אינו מתפרק מעצמו.",
    controlLine: { y: 2, label: "ביקורת (ללא אנזים)" },
    series: [
      {
        name: "37°C (טמפ׳ מיטבית)",
        color: "#0b7a5e",
        points: [
          { x: 2, y: 4 },
          { x: 4, y: 20 },
          { x: 5.5, y: 62 },
          { x: 7, y: 95 },
          { x: 8.5, y: 60 },
          { x: 10, y: 18 },
          { x: 11, y: 5 },
        ],
      },
      {
        name: "65°C (דנטורציה)",
        color: "#e11d48",
        dashed: true,
        points: [
          { x: 2, y: 2 },
          { x: 4, y: 4 },
          { x: 5.5, y: 8 },
          { x: 7, y: 12 },
          { x: 8.5, y: 6 },
          { x: 10, y: 3 },
          { x: 11, y: 2 },
        ],
      },
    ],
    steps: [
      {
        title: "שלב 1 — משתנים וביקורת",
        prompt: "זהה את המשתנה הבלתי תלוי, המשתנה התלוי וקבוצת הביקורת בניסוי.",
        rubric: "בלתי תלוי: ערך ה-pH (והטמפרטורה). תלוי: קצב פירוק עמילן (דרך מדידת תוצר או היעלמות עמילן ביוד). ביקורת: מבחנה ללא אנזים להוכחת תלות התגובה בעמילאז.",
      },
      {
        title: "שלב 2 — תיאור מגמה מהגרף",
        prompt: "תאר את עקומת הפעילות ב-37°C בין pH 2 ל-pH 11, כולל נקודת שיא והשוואה ל-65°C.",
        rubric: "ב-37°C הקצב עולה מ-4 ב-pH 2 לשיא של 95 ב-pH 7, ואז יורד ל-5 ב-pH 11. ב-65°C הקצב נשאר נמוך מאוד (מקסימום 12) בכל טווח ה-pH.",
      },
      {
        title: "שלב 3 — הסבר מדעי ונימוק",
        prompt: "הסבר מדוע הקצב נמוך ב-pH 2 וגם ב-65°C.",
        rubric: "pH קיצוני או טמפרטורה גבוהה שוברים קשרים חלשים (מימן/יוניים) בחלבון האנזים → דנטורציה → שינוי במבנה המרחבי של האתר הפעיל → פגיעה בהתאמה לסובסטרט (עמילן) וירידה בקצב התגובה.",
      },
    ],
  },
  {
    id: "osmosis_potato",
    unitId: 3,
    title: "אוסמוזה ושינוי מסה בגלילי תפוח אדמה",
    shortTitle: "אוסמוזה בתפו״א",
    background:
      "גלילי תפוח אדמה זהים נשקלו והוכנסו לתמיסות סוכרוז בריכוזים שונים (0 עד 1.0 מולאר). לאחר שעה נמדד אחוז השינוי במסה.",
    xLabel: "ריכוז תמיסת סוכרוז (M)",
    yLabel: "שינוי במסה (%)",
    xMin: 0,
    xMax: 1.0,
    yMin: -25,
    yMax: 25,
    optimum: { x: 0.4, y: 0, label: "איזוטוני ≈ 0.4M (שינוי 0%)" },
    controlNote: "מים מזוקקים (0M) מהווים קבוצת ייחוס היפוטונית קיצונית; נקודת חיתוך 0% היא הריכוז האיזוטוני.",
    controlLine: { y: 0, label: "ללא שינוי מסה (איזוטוני)" },
    series: [
      {
        name: "שינוי מסה (%)",
        color: "#0284c7",
        points: [
          { x: 0, y: 21 },
          { x: 0.2, y: 11 },
          { x: 0.4, y: 0 },
          { x: 0.6, y: -9 },
          { x: 0.8, y: -16 },
          { x: 1.0, y: -20 },
        ],
      },
    ],
    steps: [
      {
        title: "שלב 1 — משתנים וביקורת",
        prompt: "מהו המשתנה הבלתי תלוי, מהו התלוי ואיך מוצאים את ריכוז המומסים בתאי תפוח האדמה?",
        rubric: "בלתי תלוי: ריכוז הסוכרוז בתמיסה. תלוי: אחוז השינוי במסת הגלילים. הריכוז הפנימי בתא שווה לריכוז שבו השינוי במסה הוא 0% (איזוטוני ≈ 0.4M).",
      },
      {
        title: "שלב 2 — תיאור מגמה מהגרף",
        prompt: "תאר את הקשר בין ריכוז הסוכרוז לאחוז השינוי במסה.",
        rubric: "ככל שריכוז הסוכרוז עולה מ-0M ל-1.0M, השינוי במסה יורד מ-21%+ (עלייה) דרך 0% ב-0.4M ועד 20%- (ירידה במסה).",
      },
      {
        title: "שלב 3 — הסבר מדעי ונימוק",
        prompt: "הסבר מדוע ב-0.8M הגליל מאבד מסה, ומדוע ב-0M התאים לא מתפוצצים.",
        rubric: "ב-0.8M התמיסה היפרטונית → מים יוצאים באוסמוזה מריכוז מומסים נמוך לגבוה → ירידה במסה ופלזמוליזה. ב-0M מים נכנסים אך דופן התא הקשיחה (תאית) מונעת התפוצצות (לחץ טורגור).",
      },
    ],
  },
  {
    id: "yeast_ferm",
    unitId: 5,
    title: "נשימה אירובית מול תסיסה בשמרים",
    shortTitle: "שמרים (נשימה/תסיסה)",
    background:
      "השמרים הושמו בתמיסת גלוקוז 5% עם חמצן (אירובי) ובסביבה ללא חמצן (אנאירובי). נמדד נפח פחמן דו-חמצני (CO₂) מצטבר וגדילת אוכלוסייה.",
    xLabel: "זמן (דקות)",
    yLabel: "נפח CO₂ מצטבר (מ״ל)",
    xMin: 0,
    xMax: 60,
    yMin: 0,
    yMax: 100,
    optimum: { x: 60, y: 92, label: "תפוקה אירובית מקסימלית" },
    controlNote: "תרחיף שמרים מורתחים (קו שטוח ב-0) — מוכיח שפליטת CO₂ היא תהליך ביולוגי חי.",
    controlLine: { y: 3, label: "ביקורת (שמרים מורתחים)" },
    series: [
      {
        name: "עם חמצן (נשימה אירובית)",
        color: "#0b7a5e",
        points: [
          { x: 0, y: 0 },
          { x: 15, y: 20 },
          { x: 30, y: 46 },
          { x: 45, y: 72 },
          { x: 60, y: 92 },
        ],
      },
      {
        name: "ללא חמצן (תסיסה כוהלית)",
        color: "#d97706",
        dashed: true,
        points: [
          { x: 0, y: 0 },
          { x: 15, y: 9 },
          { x: 30, y: 18 },
          { x: 45, y: 27 },
          { x: 60, y: 36 },
        ],
      },
    ],
    steps: [
      {
        title: "שלב 1 — משתנים וביקורת",
        prompt: "מהו המשתנה הבלתי תלוי, התלוי ואיזו ביקורת נדרשת כדי לשלול פליטת גז כימית?",
        rubric: "בלתי תלוי: נוכחות/היעדר חמצן (ומשך הזמן). תלוי: נפח CO₂ שנפלט. ביקורת: שמרים מורתחים או מים+גלוקוז ללא שמרים.",
      },
      {
        title: "שלב 2 — תיאור מגמה מהגרף",
        prompt: "השווה בין קצב פליטת ה-CO₂ בשני התנאים לאורך 60 דקות.",
        rubric: "בשני התנאים נפח ה-CO₂ עולה עם הזמן, אך בנוכחות חמצן הקצב גבוה בהרבה ומגיע ל-92 מ״ל לעומת 36 מ״ל בלבד ללא חמצן.",
      },
      {
        title: "שלב 3 — הסבר מדעי ונימוק",
        prompt: "הסבר מדוע קצב ההתרבות של השמרים גבוה בהרבה בנוכחות חמצן.",
        rubric: "נשימה אירובית מפרקת את הגלוקוז פירוק מלא במיטוכונדריה ומפיקה כ-30–32 ATP למולקולת גלוקוז (לעומת 2 ATP בלבד בתסיסה כוהלית). יותר ATP זמין → קצב חלוקות תאים גבוה יותר.",
      },
    ],
  },
  {
    id: "photosyn_limit",
    unitId: 6,
    title: "גורם מגביל בפוטוסינתזה: עוצמת אור וריכוז CO₂",
    shortTitle: "גורם מגביל בפוטוסינתזה",
    background:
      "נמדד קצב הפוטוסינתזה בצמח אלודיאה (בועות O₂ לדקה) בעוצמות אור עולות, בשני ריכוזי CO₂ קבועים: נמוך (0.04%) וגבוה (0.1%).",
    xLabel: "עוצמת אור (יח׳ אור)",
    yLabel: "קצב פוטוסינתזה (בועות O₂/דק׳)",
    xMin: 0,
    xMax: 50,
    yMin: 0,
    yMax: 100,
    optimum: { x: 25, y: 86, label: "נקודת רוויה (CO₂ גבוה)" },
    controlNote: "בעוצמת אור 0 (חושך) קצב שחרור החמצן הוא 0 — מוכיח תלות באור.",
    controlLine: { y: 2, label: "חושך (אור = 0)" },
    series: [
      {
        name: "CO₂ גבוה (0.1%)",
        color: "#0b7a5e",
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 38 },
          { x: 20, y: 72 },
          { x: 25, y: 86 },
          { x: 35, y: 88 },
          { x: 50, y: 88 },
        ],
      },
      {
        name: "CO₂ רגיל (0.04%)",
        color: "#6366f1",
        dashed: true,
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 36 },
          { x: 20, y: 50 },
          { x: 25, y: 50 },
          { x: 35, y: 50 },
          { x: 50, y: 50 },
        ],
      },
    ],
    steps: [
      {
        title: "שלב 1 — משתנים וביקורת",
        prompt: "זהה את שני המשתנים הבלתי תלויים, המשתנה התלוי וגורם קבוע אחד חיוני.",
        rubric: "בלתי תלויים: עוצמת האור וריכוז ה-CO₂. תלוי: קצב פוטוסינתזה (פליטת O₂). גורם קבוע חיוני: טמפרטורה קבועה (כי אנזימי מעגל קלווין רגישים לטמפ׳).",
      },
      {
        title: "שלב 2 — תיאור מגמה מהגרף",
        prompt: "מה קורה מעל עוצמת אור 20 בריכוז CO₂ רגיל לעומת גבוה?",
        rubric: "עד עוצמת אור 10 שתי העקומות דומות ועולות בחדות. מעל אור 20, בעקומת 0.04% הקצב מתיישר על 50 (רוויה), בעוד שבעקומת 0.1% הוא ממשיך לעלות עד 88.",
      },
      {
        title: "שלב 3 — הסבר מדעי ונימוק",
        prompt: "קבע מהו הגורם המגביל בעוצמת אור 10 ומהו בעוצמת אור 35 בעקומת 0.04%.",
        rubric: "באור 10 הגורם המגביל הוא עוצמת האור (העלאת CO₂ לא מעלה קצב). באור 35 בעקומת 0.04% הגורם המגביל הוא ריכוז ה-CO₂ (העלאת CO₂ ל-0.1% מעלה את הקצב מ-50 ל-88).",
      },
    ],
  },
  {
    id: "enzyme_inhib",
    unitId: 4,
    title: "עיכוב תחרותי מול עיכוב לא-תחרותי באנזימים",
    shortTitle: "עיכוב תחרותי/לא-תחרותי",
    background:
      "נמדד קצב תגובה אנזימטית כפונקציה של ריכוז הסובסטרט ב-3 טיפולים: ללא מעכב (ביקורת), בנוכחות מעכב א׳ ובנוכחות מעכב ב׳.",
    xLabel: "ריכוז סובסטרט (mM)",
    yLabel: "קצב תגובה (% מ-Vmax)",
    xMin: 0,
    xMax: 100,
    yMin: 0,
    yMax: 105,
    optimum: { x: 85, y: 98, label: "Vmax ללא מעכב" },
    controlNote: "העקומה ללא מעכב היא קבוצת הביקורת להשוואה האם ניתן להגיע שוב ל-Vmax.",
    controlLine: { y: 98, label: "Vmax (ביקורת)" },
    series: [
      {
        name: "ללא מעכב (ביקורת)",
        color: "#0b7a5e",
        points: [
          { x: 0, y: 0 },
          { x: 15, y: 55 },
          { x: 35, y: 82 },
          { x: 60, y: 94 },
          { x: 85, y: 98 },
          { x: 100, y: 99 },
        ],
      },
      {
        name: "מעכב א׳ (תחרותי)",
        color: "#0284c7",
        dashed: true,
        points: [
          { x: 0, y: 0 },
          { x: 15, y: 24 },
          { x: 35, y: 52 },
          { x: 60, y: 76 },
          { x: 85, y: 91 },
          { x: 100, y: 96 },
        ],
      },
      {
        name: "מעכב ב׳ (לא-תחרותי)",
        color: "#e11d48",
        dashed: true,
        points: [
          { x: 0, y: 0 },
          { x: 15, y: 28 },
          { x: 35, y: 42 },
          { x: 60, y: 48 },
          { x: 85, y: 49 },
          { x: 100, y: 50 },
        ],
      },
    ],
    steps: [
      {
        title: "שלב 1 — משתנים וביקורת",
        prompt: "זהה את המשתנה הבלתי תלוי, התלוי ותפקיד העקומה 'ללא מעכב'.",
        rubric: "בלתי תלוי: ריכוז סובסטרט וסוג המעכב. תלוי: קצב התגובה. 'ללא מעכב' היא הביקורת לקביעת Vmax המקורי.",
      },
      {
        title: "שלב 2 — תיאור מגמה מהגרף",
        prompt: "השווה בין מעכב א׳ למעכב ב׳ בריכוז סובסטרט גבוה (100 mM).",
        rubric: "בריכוז 100 mM מעכב א׳ מגיע כמעט ל-Vmax (96%), ואילו מעכב ב׳ מתיישר סביב 50% בלבד ואינו מגיע ל-Vmax.",
      },
      {
        title: "שלב 3 — הסבר מדעי ונימוק",
        prompt: "הסבר מדוע העלאת ריכוז הסובסטרט 'מתגברת' על מעכב א׳ אך לא על מעכב ב׳.",
        rubric: "מעכב א׳ (תחרותי) דומה לסובסטרט ומתחרה על האתר הפעיל → עודף סובסטרט דוחק אותו. מעכב ב׳ (לא-תחרותי) נקשר לאתר אחר (אלוסטרי) ומשנה את מבנה האתר הפעיל → גם עודף סובסטרט אינו מתקן זאת.",
      },
    ],
  },
  {
    id: "beet_membrane",
    unitId: 3,
    title: "חדירות קרום תאי סלק אדום כתלות בטמפרטורה",
    shortTitle: "חדירות קרום בסלק",
    background:
      "פרוסות סלק זהות הושרעו במבחנות מים בטמפרטורות שונות למשך 20 דקות. נמדדה עוצמת הצבע האדום (פיגמנט בטאנין מהחלולית) שדלף למים.",
    xLabel: "טמפרטורה (°C)",
    yLabel: "בליעת אור — דליפת צבע (יח׳ OD)",
    xMin: 10,
    xMax: 80,
    yMin: 0,
    yMax: 100,
    optimum: { x: 60, y: 78, label: "קפיצת חדירות עקב הרס הקרום" },
    controlNote: "בטמפרטורת חדר (20°C) דליפת הצבע אפסית — הקרום שלם ובררני.",
    controlLine: { y: 4, label: "ביקורת (20°C — קרום שלם)" },
    series: [
      {
        name: "דליפת פיגמנט (OD)",
        color: "#be123c",
        points: [
          { x: 10, y: 3 },
          { x: 25, y: 4 },
          { x: 40, y: 10 },
          { x: 50, y: 38 },
          { x: 60, y: 78 },
          { x: 70, y: 94 },
          { x: 80, y: 96 },
        ],
      },
    ],
    steps: [
      {
        title: "שלב 1 — משתנים וביקורת",
        prompt: "זהה את המשתנים הניסויים וציין 2 גורמים קבועים חיוניים (כמו שטיפת הפרוסות).",
        rubric: "בלתי תלוי: הטמפרטורה. תלוי: מידת דליפת הפיגמנט (מייצגת את חדירות הקרום). קבועים: שטח פנים/משקל פרוסות, נפח מים, שטיפה מוקדמת של צבע מתאים חתוכים.",
      },
      {
        title: "שלב 2 — תיאור מגמה מהגרף",
        prompt: "תאר את השינוי בדליפת הצבע בין 10°C ל-80°C.",
        rubric: "בין 10°C ל-25°C הדליפה נמוכה וכמעט קבועה (3–4). החל מ-40°C יש עלייה תלולה עד 94 ב-70°C, ואז התיישרות סביב 96 ב-80°C.",
      },
      {
        title: "שלב 3 — הסבר מדעי ונימוק",
        prompt: "הסבר את המנגנון הביולוגי לעלייה החדה בדליפת הפיגמנט מעל 45°C.",
        rubric: "טמפרטורה גבוהה פוגעת בשלמות הקרום (הגברת תנועתיות הפוספוליפידים + דנטורציה של חלבוני הקרום) → אובדן בררנות הקרום (והטונופלסט) → הפיגמנט יוצא בדיפוזיה חופשית למים.",
      },
    ],
  },
];

export default function UnseenGraphsLab() {
  const [selectedId, setSelectedId] = useState<string>(SIX_EXPERIMENTS[0].id);
  const [xrayOn, setXrayOn] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"graph" | "table">("graph");
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [checkedRubric, setCheckedRubric] = useState<Record<string, boolean>>({});
  const [hoverPoint, setHoverPoint] = useState<{ label: string; x: number; y: number; sx: number; sy: number } | null>(null);

  const exp = SIX_EXPERIMENTS.find((e) => e.id === selectedId) || SIX_EXPERIMENTS[0];
  const stepKey = `${exp.id}:${stepIdx}`;
  const currentStep = exp.steps[stepIdx];

  // Collect unique sorted X values for Raw Data Table view
  const tableXs = Array.from(new Set(exp.series.flatMap((s) => s.points.map((p) => p.x)))).sort((a, b) => a - b);

  // Split rubric into concise self-check items
  const rubricItems = currentStep.rubric
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  // SVG Coordinate mapping with generous padding so RTL Hebrew labels never clip
  const W = 560;
  const H = 285;
  const padL = 74;
  const padR = 28;
  const padT = 36;
  const padB = 54;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;
  const mapX = (x: number) => padL + ((x - exp.xMin) / (exp.xMax - exp.xMin || 1)) * innerW;
  const mapY = (y: number) => padT + (1 - (y - exp.yMin) / (exp.yMax - exp.yMin || 1)) * innerH;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <FlaskConical className="h-5 w-5 text-brand" />
              <span>מעבדת 6 אנסינים וגרפים (פרק ג׳ בגרות 043381)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              בחר ניסוי ליבה, ענה בעצמך על שלב 1, ורק אז הפעל שכבת רנטגן גרף לבדיקת צירים וביקורת.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode("graph")}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                  viewMode === "graph" ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                גרף
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                  viewMode === "table" ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                טבלת נתונים
              </button>
            </div>
            <button
              type="button"
              onClick={() => setXrayOn((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                xrayOn
                  ? "border-amber-400 bg-amber-500/15 text-amber-900 dark:text-amber-200"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              <ScanLine className="h-4 w-4" />
              <span>{xrayOn ? "רנטגן גרף: פעיל" : "הפעל רנטגן גרף"}</span>
            </button>
          </div>
        </div>

        {/* 6 Experiment Selector Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {SIX_EXPERIMENTS.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => {
                setSelectedId(e.id);
                setStepIdx(0);
                setHoverPoint(null);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                e.id === exp.id
                  ? "btn-brand"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              יח׳ {e.unitId} • {e.shortTitle}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200">
          <div className="mb-1 text-sm font-black text-slate-900 dark:text-white">{exp.title}</div>
          <p>{exp.background}</p>
        </div>

        {/* Interactive SVG Graph OR Raw Data Table */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap gap-3">
              {exp.series.map((s) => (
                <span key={s.name} className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                  <span
                    className="inline-block h-2.5 w-4 rounded-full"
                    style={{ backgroundColor: s.color, opacity: s.dashed ? 0.75 : 1 }}
                  />
                  <span>{s.name}</span>
                </span>
              ))}
            </div>
            {viewMode === "graph" &&
              (hoverPoint ? (
                <span className="rounded-lg bg-brand-soft px-2.5 py-0.5 font-extrabold text-brand tabular-nums">
                  {hoverPoint.label}: X={hoverPoint.x}, Y={hoverPoint.y}
                </span>
              ) : (
                <span className="text-slate-400">העבירו עכבר או לחצו על נקודה לערך מדויק</span>
              ))}
          </div>

          {viewMode === "graph" ? (
            <div className="relative overflow-x-auto" dir="ltr">
              <svg viewBox={`0 0 ${W} ${H}`} className="h-68 w-full min-w-[380px]" role="img" aria-label={exp.title}>
                {/* Grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + t * innerH;
                  const val = Math.round(exp.yMax - t * (exp.yMax - exp.yMin));
                  return (
                    <g key={t}>
                      <line x1={padL} y1={y} x2={W - padR} y2={y} className="stroke-slate-300 dark:stroke-slate-700" strokeOpacity="0.6" />
                      <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="10" className="fill-slate-600 dark:fill-slate-300">
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Axes */}
                <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke={xrayOn ? "#0284c7" : undefined} className={xrayOn ? "" : "stroke-slate-500 dark:stroke-slate-400"} strokeWidth={xrayOn ? "2.4" : "1.6"} />
                <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={xrayOn ? "#d97706" : undefined} className={xrayOn ? "" : "stroke-slate-500 dark:stroke-slate-400"} strokeWidth={xrayOn ? "2.4" : "1.6"} />

                {/* X ticks */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const raw = exp.xMin + t * (exp.xMax - exp.xMin);
                  const val = exp.xMax - exp.xMin >= 4 ? Math.round(raw) : +raw.toFixed(1);
                  const x = padL + t * innerW;
                  return (
                    <text key={t} x={x} y={H - padB + 16} textAnchor="middle" fontSize="10" className="fill-slate-600 dark:fill-slate-300">
                      {val}
                    </text>
                  );
                })}

                {/* Axis Labels with explicit RTL direction and generous spacing */}
                <text
                  x={padL + innerW / 2}
                  y={H - 12}
                  textAnchor="middle"
                  direction="rtl"
                  fontSize="11.5"
                  fontWeight="700"
                  className={xrayOn ? "fill-amber-700 dark:fill-amber-300" : "fill-slate-800 dark:fill-slate-100"}
                >
                  {xrayOn ? `ציר X (בלתי תלוי): ${exp.xLabel}` : exp.xLabel}
                </text>
                <text
                  x={padL}
                  y={18}
                  textAnchor="start"
                  direction="rtl"
                  fontSize="11"
                  fontWeight="700"
                  className={xrayOn ? "fill-sky-700 dark:fill-sky-300" : "fill-slate-800 dark:fill-slate-100"}
                >
                  {xrayOn ? `ציר Y (תלוי): ${exp.yLabel}` : exp.yLabel}
                </text>

                {/* X-Ray Control Line (clean dark mode fill + pushed to left edge to avoid optimum collision) */}
                {xrayOn && exp.controlLine && (
                  <g>
                    <line
                      x1={padL}
                      y1={mapY(exp.controlLine.y)}
                      x2={W - padR}
                      y2={mapY(exp.controlLine.y)}
                      className="stroke-slate-500 dark:stroke-slate-300"
                      strokeWidth="1.8"
                      strokeDasharray="5 4"
                    />
                    <rect
                      x={padL + 6}
                      y={mapY(exp.controlLine.y) + 4}
                      width={Math.min(200, Math.max(92, exp.controlLine.label.length * 6.2))}
                      height={16}
                      rx={4}
                      className="fill-white/90 dark:fill-slate-900/90"
                    />
                    <text
                      x={padL + 12}
                      y={mapY(exp.controlLine.y) + 15}
                      textAnchor="start"
                      direction="rtl"
                      fontSize="9.5"
                      fontWeight="700"
                      className="fill-slate-700 dark:fill-slate-200"
                    >
                      {exp.controlLine.label}
                    </text>
                  </g>
                )}

                {/* Data Series */}
                {exp.series.map((s) => (
                  <g key={s.name}>
                    <polyline
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={s.dashed ? "6 4" : undefined}
                      points={s.points.map((pt) => `${mapX(pt.x)},${mapY(pt.y)}`).join(" ")}
                    />
                    {s.points.map((pt, i) => {
                      const sx = mapX(pt.x);
                      const sy = mapY(pt.y);
                      const isActive = hoverPoint && hoverPoint.label === s.name && hoverPoint.x === pt.x && hoverPoint.y === pt.y;
                      return (
                        <circle
                          key={i}
                          cx={sx}
                          cy={sy}
                          r={isActive ? "6.5" : "4.8"}
                          fill={s.color}
                          stroke="#fff"
                          strokeWidth="1.6"
                          className="cursor-pointer transition-all"
                          onMouseEnter={() => setHoverPoint({ label: s.name, x: pt.x, y: pt.y, sx, sy })}
                          onClick={() => setHoverPoint({ label: s.name, x: pt.x, y: pt.y, sx, sy })}
                          onMouseLeave={() => setHoverPoint(null)}
                        >
                          <title>{`${s.name}: (${pt.x}, ${pt.y})`}</title>
                        </circle>
                      );
                    })}
                  </g>
                ))}

                {/* X-Ray Optimum Marker (clamped cleanly away from edges and control label) */}
                {xrayOn && exp.optimum && (
                  <g>
                    <circle cx={mapX(exp.optimum.x)} cy={mapY(exp.optimum.y)} r="9.5" fill="none" stroke="#eab308" strokeWidth="2.2" />
                    <text
                      x={Math.min(W - padR - 44, Math.max(padL + 60, mapX(exp.optimum.x)))}
                      y={Math.max(padT + 12, mapY(exp.optimum.y) - 13)}
                      textAnchor="middle"
                      direction="rtl"
                      fontSize="9.8"
                      fontWeight="800"
                      className="fill-amber-700 dark:fill-amber-300"
                    >
                      {exp.optimum.label}
                    </text>
                  </g>
                )}

                {/* Dynamic Hover SVG Tooltip */}
                {hoverPoint && (
                  <g className="pointer-events-none">
                    <rect
                      x={Math.min(W - padR - 102, Math.max(padL + 4, hoverPoint.sx - 48))}
                      y={Math.max(padT + 2, hoverPoint.sy - 32)}
                      width={96}
                      height={22}
                      rx={6}
                      className="fill-slate-900 dark:fill-slate-100"
                      opacity="0.95"
                    />
                    <text
                      x={Math.min(W - padR - 54, Math.max(padL + 52, hoverPoint.sx))}
                      y={Math.max(padT + 16, hoverPoint.sy - 18)}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="800"
                      className="fill-white dark:fill-slate-900"
                    >
                      {`(${hoverPoint.x}, ${hoverPoint.y})`}
                    </text>
                  </g>
                )}
              </svg>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-100 dark:bg-slate-900">
                  <tr>
                    <th className="px-3 py-2 font-black text-slate-800 dark:text-slate-100">{exp.xLabel}</th>
                    {exp.series.map((s) => (
                      <th key={s.name} className="px-3 py-2 font-extrabold" style={{ color: s.color }}>
                        {s.name} — {exp.yLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tableXs.map((x) => (
                    <tr key={x} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                      <td className="px-3 py-2 font-bold tabular-nums">{x}</td>
                      {exp.series.map((s) => {
                        const found = s.points.find((p) => p.x === x);
                        return (
                          <td key={s.name} className="px-3 py-2 tabular-nums text-slate-700 dark:text-slate-200">
                            {found ? found.y : "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {xrayOn && (
            <div className="mt-2 grid gap-2 rounded-xl border border-amber-200/80 bg-amber-50/60 p-2.5 text-[11px] sm:grid-cols-2 lg:grid-cols-4 dark:border-amber-800/50 dark:bg-amber-950/20">
              <div><strong className="text-amber-700 dark:text-amber-300">ציר X (בלתי תלוי):</strong> {exp.xLabel}</div>
              <div><strong className="text-sky-700 dark:text-sky-300">ציר Y (תלוי):</strong> {exp.yLabel}</div>
              <div><strong className="text-emerald-700 dark:text-emerald-300">אופטימום/מפתח:</strong> {exp.optimum?.label || "ראה גרף"}</div>
              <div><strong className="text-slate-700 dark:text-slate-200">ביקורת:</strong> {exp.controlNote}</div>
            </div>
          )}
        </div>

        {/* 3 Practice Steps */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
          <div className="mb-3 flex flex-wrap gap-2">
            {exp.steps.map((st, idx) => (
              <button
                key={st.title}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                  stepIdx === idx
                    ? "btn-brand"
                    : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                }`}
              >
                {revealed[`${exp.id}:${idx}`] && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                <span>{st.title}</span>
              </button>
            ))}
          </div>

          <p className="text-sm font-bold text-slate-900 dark:text-white">{currentStep.prompt}</p>
          <textarea
            rows={3}
            value={drafts[stepKey] || ""}
            onChange={(e) => setDrafts((prev) => ({ ...prev, [stepKey]: e.target.value }))}
            placeholder="כתוב את התשובה שלך כאן לפני חשיפת המחוון..."
            className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed focus:border-brand focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setRevealed((prev) => ({ ...prev, [stepKey]: !prev[stepKey] }))}
              className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black cursor-pointer"
            >
              {revealed[stepKey] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{revealed[stepKey] ? "הסתר תשובת מחוון" : "חשוף תשובת מחוון"}</span>
            </button>
          </div>

          {revealed[stepKey] && (
            <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 text-xs leading-relaxed text-slate-800 dark:border-emerald-800/60 dark:bg-emerald-950/25 dark:text-slate-100">
              <div>
                <strong className="text-emerald-700 dark:text-emerald-300">תשובת מחוון מדויקת: </strong>
                {currentStep.rubric}
              </div>
              {rubricItems.length > 0 && (
                <div className="border-t border-emerald-200/80 pt-2 dark:border-emerald-800/60">
                  <div className="mb-1.5 text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300">
                    צ׳קליסט מחוון עצמי — סמן מה כללת בתשובה שלך:
                  </div>
                  <div className="space-y-1">
                    {rubricItems.map((item, rIdx) => {
                      const rk = `${stepKey}:r${rIdx}`;
                      return (
                        <label key={rk} className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(checkedRubric[rk])}
                            onChange={(e) => setCheckedRubric((prev) => ({ ...prev, [rk]: e.target.checked }))}
                            className="mt-0.5 accent-emerald-600"
                          />
                          <span className={checkedRubric[rk] ? "line-through opacity-75" : ""}>{item}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
