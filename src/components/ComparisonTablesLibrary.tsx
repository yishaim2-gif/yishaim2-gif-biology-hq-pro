"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Table2 } from "lucide-react";

interface ComparisonTableDef {
  id: string;
  title: string;
  colA: string;
  colB: string;
  rows: Array<[criterion: string, a: string, b: string]>;
}

const EIGHT_BAGRUT_TABLES: ComparisonTableDef[] = [
  {
    id: "mitosis_meiosis",
    title: "1. מיטוזה מול מיוזה",
    colA: "מיטוזה",
    colB: "מיוזה",
    rows: [
      ["מטרת התהליך", "גדילה, התפתחות והתחדשות תאי גוף", "יצירת תאי מין (גמטות) לרבייה זוויגית"],
      ["מספר חלוקות", "חלוקה אחת", "שתי חלוקות עוקבות (I ו-II)"],
      ["תוצר (תאי בת)", "2 תאים זהים גנטית לתא האם (2n)", "4 תאים הפלואידים שונים גנטית (1n)"],
      ["שחלוף והיצמדות הומולוגים", "לא מתרחשים", "מתרחשים במיוזה I (מקור לשונות)"],
      ["שמירת מספר הכרומוזומים", "שומר על 2n בכל דור תאים", "חוצה ל-n כדי שההפריה תחזיר ל-2n"],
    ],
  },
  {
    id: "aerobic_ferm",
    title: "2. נשימה אירובית מול תסיסה",
    colA: "נשימה אירובית",
    colB: "תסיסה (אנאירובית)",
    rows: [
      ["נוכחות חמצן", "חובה (חמצן קולט אלקטרונים סופי)", "ללא חמצן"],
      ["מיקום בתא", "גליקוליזה בציטופלזמה + השאר במיטוכונדריה", "ציטופלזמה בלבד"],
      ["פירוק הגלוקוז", "מלא (עד CO₂ ו-H₂O)", "חלקי (עד חומצת חלב או אתנול + CO₂)"],
      ["תפוקת ATP לגלוקוז", "כ-30–32 מולקולות ATP", "2 מולקולות ATP בלבד"],
      ["דוגמאות", "רוב התאים האאוקריוטיים (כולל צמחים)", "שמרים (כוהלית), שריר במאמץ (לקטית)"],
    ],
  },
  {
    id: "resp_photo",
    title: "3. נשימה תאית מול פוטוסינתזה",
    colA: "נשימה תאית",
    colB: "פוטוסינתזה",
    rows: [
      ["אברון עיקרי באאוקריוטים", "מיטוכונדריון (ושלב ראשון בציטופלזמה)", "כלורופלסט"],
      ["מגיבים", "גלוקוז + חמצן (O₂)", "CO₂ + מים (H₂O) + אנרגיית אור"],
      ["תוצרים", "CO₂ + מים + אנרגיה כימית (ATP)", "גלוקוז (חומר אורגני) + חמצן (O₂)"],
      ["כיוון אנרגטי", "פירוק חומר אורגני והפקת ATP", "המרת אנרגיית אור לאנרגיה כימית בגלוקוז"],
      ["באילו יצורים וזמן", "כל היצורים החיים — ביום ובלילה", "יצורים אוטוטרופיים — בנוכחות אור"],
    ],
  },
  {
    id: "passive_active",
    title: "4. העברה סבילה מול העברה פעילה",
    colA: "העברה סבילה (דיפוזיה/אוסמוזה)",
    colB: "העברה פעילה (משאבות)",
    rows: [
      ["כיוון ביחס למפל הריכוזים", "מריכוז גבוה לנמוך (עם המפל)", "מריכוז נמוך לגבוה (נגד המפל)"],
      ["השקעת אנרגיה (ATP)", "ללא השקעת ATP", "דורשת השקעת ATP"],
      ["רכיבים בקרום", "שכבת פוספוליפידים, תעלות או נשאים", "משאבות חלבוניות ייחודיות"],
      ["מצב סיום", "שיווי משקל דינמי (הריכוזים משתווים)", "שמירה על מפל ריכוזים (הומאוסטזיס)"],
      ["רגישות להפרעה בנשימה התאית", "אינה תלויה ב-ATP", "נעצרת במחסור ב-ATP"],
    ],
  },
  {
    id: "prok_euk",
    title: "5. תא פרוקריוטי מול תא אאוקריוטי",
    colA: "פרוקריוטי (לדוג׳ חיידקים)",
    colB: "אאוקריוטי (בע״ח/צמחים/פטריות)",
    rows: [
      ["גרעין תא", "אין גרעין תחום בקרום", "יש גרעין תחום בקרום גרעין כפול"],
      ["אברונים קרומיים", "אין (אין מיטוכונדריה, גולג׳י, ER)", "יש מערכת מידור מפותחת"],
      ["מבנה ה-DNA", "מעגלי חופשי בציטופלזמה (ללא אינטרונים)", "קווי, ארוז בכרומוזומים בגרעין (עם אינטרונים)"],
      ["ריבוזומים", "יש (קטנים יותר — 70S)", "יש (גדולים יותר — 80S)"],
      ["שחבור (Splicing)", "אין — תעתוק ותרגום מתרחשים יחד", "מתקיים בגרעין לפני יציאת mRNA"],
    ],
  },
  {
    id: "plant_animal",
    title: "6. תא צמח מול תא בעל חיים",
    colA: "תא צמח",
    colB: "תא בעל חיים",
    rows: [
      ["דופן תא (תאית)", "קיים — מגן ומונע התפוצצות במים", "אין דופן תא"],
      ["חלולית מרכזית גדולה", "קיימת — אוגרת מים ומומסים (טורגור)", "אין חלולית מרכזית גדולה"],
      ["כלורופלסטים", "קיימים בתאים הירוקים (פוטוסינתזה)", "אין"],
      ["בסביבה היפוטונית", "מתנפח ונעשה טורגידי (לא מתפוצץ)", "עלול להתפוצץ (המוליזה בתאי דם)"],
      ["מאגר סוכרים עיקרי", "עמילן (לא מסיס)", "גליקוגן (לא מסיס)"],
    ],
  },
  {
    id: "dna_rna",
    title: "7. DNA מול RNA",
    colA: "DNA",
    colB: "RNA (mRNA / tRNA / rRNA)",
    rows: [
      ["מספר גדילים", "דו-גדילי (סליל כפול)", "חד-גדילי"],
      ["סוג הסוכר", "דאוקסיריבוז", "ריבוז"],
      ["בסיס חנקני ייחודי", "תימין (T)", "אורציל (U)"],
      ["מיקום עיקרי באאוקריוט", "גרעין (וכן מיטוכונדריה/כלורופלסט)", "נוצר בגרעין ופועל גם בציטופלזמה"],
      ["תפקיד מרכזי", "אגירה והעברה של המידע התורשתי", "תיווך וביצוע ייצור חלבונים"],
    ],
  },
  {
    id: "comp_noncomp",
    title: "8. עיכוב תחרותי מול לא-תחרותי",
    colA: "מעכב תחרותי",
    colB: "מעכב לא-תחרותי",
    rows: [
      ["אתר הקישור באנזים", "האתר הפעיל", "אתר אחר (אלוסטרי) שאינו הפעיל"],
      ["דמיון מבני לסובסטרט", "דומה במבנה לסובסטרט", "אינו דומה לסובסטרט"],
      ["השפעת העלאת ריכוז סובסטרט", "מתגברת על העיכוב (מגיע ל-Vmax)", "אינה מתגברת על העיכוב"],
      ["שינוי ב-Vmax", "ללא שינוי ב-Vmax המקורי", "ירידה ב-Vmax"],
      ["השפעה על האתר הפעיל", "חוסם זמנית ללא שינוי קבוע בצורה", "משנה את המבנה המרחבי של האתר הפעיל"],
    ],
  },
];

export default function ComparisonTablesLibrary() {
  const [selectedId, setSelectedId] = useState<string>(EIGHT_BAGRUT_TABLES[0].id);
  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  const tbl = EIGHT_BAGRUT_TABLES.find((t) => t.id === selectedId) || EIGHT_BAGRUT_TABLES[0];
  const totalCells = tbl.rows.length * 2;
  const revealedCount = tbl.rows.reduce(
    (acc, _, rIdx) => acc + (revealed[`${tbl.id}:${rIdx}:a`] ? 1 : 0) + (revealed[`${tbl.id}:${rIdx}:b`] ? 1 : 0),
    0
  );

  const toggleCell = (rIdx: number, col: "a" | "b") => {
    const k = `${tbl.id}:${rIdx}:${col}`;
    setRevealed((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const setAllForTable = (val: boolean) => {
    setRevealed((prev) => {
      const next = { ...prev };
      tbl.rows.forEach((_, rIdx) => {
        next[`${tbl.id}:${rIdx}:a`] = val;
        next[`${tbl.id}:${rIdx}:b`] = val;
      });
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-white/10 dark:bg-[#111b2e]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
              <Table2 className="h-5 w-5 text-brand" />
              <span>ספריית 8 טבלאות השוואה בגרותיות</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              עמודת קריטריון השוואה מסודרת + מצב &ldquo;בחן את עצמך&rdquo; להסתרת תאים וחשיפה בלחיצה.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !quizMode;
                setQuizMode(next);
                if (next) setAllForTable(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
                quizMode
                  ? "border-amber-400 bg-amber-500/15 text-amber-900 dark:text-amber-200"
                  : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {quizMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span>{quizMode ? "מצב בחן את עצמך: פעיל" : "בחן את עצמך"}</span>
            </button>
            {quizMode && (
              <>
                <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                  {revealedCount}/{totalCells}
                </span>
                <button
                  type="button"
                  onClick={() => setAllForTable(true)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold hover:bg-slate-50 dark:border-slate-700 cursor-pointer"
                >
                  חשוף הכול
                </button>
                <button
                  type="button"
                  onClick={() => setAllForTable(false)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold hover:bg-slate-50 dark:border-slate-700 cursor-pointer"
                >
                  הסתר הכול
                </button>
              </>
            )}
          </div>
        </div>

        {/* 8 Table Selector Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {EIGHT_BAGRUT_TABLES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                t.id === tbl.id
                  ? "btn-brand"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              {t.title}
            </button>
          ))}
        </div>

        {/* Comparison Table */}
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="w-full min-w-[520px] border-collapse text-right text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white">
                <th className="w-[24%] border-b border-l border-slate-200 px-3.5 py-3 font-black dark:border-slate-700">
                  קריטריון השוואה
                </th>
                <th className="w-[38%] border-b border-l border-slate-200 px-3.5 py-3 font-black text-emerald-800 dark:border-slate-700 dark:text-emerald-300">
                  {tbl.colA}
                </th>
                <th className="w-[38%] border-b border-slate-200 px-3.5 py-3 font-black text-indigo-800 dark:border-slate-700 dark:text-indigo-300">
                  {tbl.colB}
                </th>
              </tr>
            </thead>
            <tbody>
              {tbl.rows.map(([criterion, valA, valB], rIdx) => {
                const showA = !quizMode || Boolean(revealed[`${tbl.id}:${rIdx}:a`]);
                const showB = !quizMode || Boolean(revealed[`${tbl.id}:${rIdx}:b`]);
                return (
                  <tr
                    key={criterion}
                    className="border-b border-slate-100 last:border-0 odd:bg-white even:bg-slate-50/40 dark:border-slate-800 dark:odd:bg-[#111b2e] dark:even:bg-slate-900/40"
                  >
                    <td className="border-l border-slate-200 px-3.5 py-3 font-extrabold text-slate-800 dark:border-slate-700 dark:text-slate-100">
                      {criterion}
                    </td>
                    <td className="border-l border-slate-200 p-2 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => quizMode && toggleCell(rIdx, "a")}
                        className={`w-full rounded-xl px-2.5 py-2 text-right transition ${
                          showA
                            ? "text-slate-700 dark:text-slate-200"
                            : "bg-slate-200/80 text-center font-bold text-slate-500 hover:bg-amber-100 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-amber-950/50 cursor-pointer"
                        }`}
                      >
                        {showA ? valA : "לחץ לחשיפה"}
                      </button>
                    </td>
                    <td className="p-2">
                      <button
                        type="button"
                        onClick={() => quizMode && toggleCell(rIdx, "b")}
                        className={`w-full rounded-xl px-2.5 py-2 text-right transition ${
                          showB
                            ? "text-slate-700 dark:text-slate-200"
                            : "bg-slate-200/80 text-center font-bold text-slate-500 hover:bg-amber-100 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-amber-950/50 cursor-pointer"
                        }`}
                      >
                        {showB ? valB : "לחץ לחשיפה"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
