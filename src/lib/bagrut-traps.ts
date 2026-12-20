import { CELL_COURSE_UNIT_LIST } from "./cell-course-data";

export interface SimUnitBreakdown {
  unitId: number;
  correct: number;
  total: number;
  pct: number;
}

export interface SimWeakSubchapter {
  subchapterId: string;
  unitId: number;
  missed: number;
  total: number;
}

export interface SimHistoryEntry {
  id: string;
  mode: "mini" | "full" | "unit";
  label: string;
  score: number;
  mcqCorrect: number;
  mcqTotal: number;
  openSelfPct?: number;
  durationSec: number;
  unitBreakdown: SimUnitBreakdown[];
  weakSubchapters: SimWeakSubchapter[];
  savedMistakes: number;
  createdAt: string;
}

export interface BagrutTrapCard {
  id: string;
  unitId: number;
  unitTitle: string;
  raw: string;
  commonMistake: string;
  accurateRubric: string;
}

/**
 * Splits a raw trap statement from `cell-course-data.ts` into a clear
 * "common mistake" vs "accurate Bagrut rubric phrasing" pair without dropping info.
 */
function parseTrapPair(raw: string): { commonMistake: string; accurateRubric: string } {
  const cleaned = raw
    .replace(/^מוקש\s+(?:קלאסי|אנסין)?(?:\s*\([^)]+\))?:\s*/, "")
    .replace(/^מוקש\s+קלאסי\s+ב[^:]+:\s*/, "")
    .trim();

  // Pattern 1: "X — ולא Y" or "X, ולא Y" or "X (ולא Y)"
  const notParenMatch = cleaned.match(/^(.+?)\s*\(\s*ולא\s+([^)]+)\)\s*[.,—-]*\s*(.*)$/);
  if (notParenMatch) {
    const accurate = `${notParenMatch[1].trim()}${notParenMatch[3] ? ` — ${notParenMatch[3].trim()}` : ""}`;
    return {
      commonMistake: `לחשוב ש-${notParenMatch[2].replace(/[!.]+$/, "").trim()}`,
      accurateRubric: accurate,
    };
  }

  // Pattern 2: "X אינה/אינו/אינן/לא ...! / אלא ..."
  const dashSplit = cleaned.split(/\s+—\s+(?=ולא\s|לעולם)/);
  if (dashSplit.length === 2) {
    return {
      commonMistake: dashSplit[1].replace(/^ולא\s+/, "טעות: ").trim(),
      accurateRubric: dashSplit[0].trim(),
    };
  }

  const bangSplit = cleaned.split("!");
  if (bangSplit.length >= 2 && /לא|אינ|אל\s/.test(bangSplit[0])) {
    const first = bangSplit[0].trim();
    const rest = bangSplit.slice(1).join("!").trim();
    if (rest.length >= 12) {
      return {
        commonMistake: first,
        accurateRubric: rest,
      };
    }
  }

  // Fallback: extract "אלא ..." contrast if present
  const elaMatch = cleaned.match(/^(.+?)\s+אלא\s+(.+)$/);
  if (elaMatch) {
    return {
      commonMistake: elaMatch[1].replace(/[!,—]+$/, "").trim(),
      accurateRubric: elaMatch[2].trim(),
    };
  }

  return {
    commonMistake: `בלבול נפוץ במושגי יחידה זו (הישמעו רק לניסוח המדויק): ${cleaned.slice(0, 58)}${cleaned.length > 58 ? "..." : ""}`,
    accurateRubric: cleaned,
  };
}

export const ALL_BAGRUT_TRAPS: BagrutTrapCard[] = CELL_COURSE_UNIT_LIST.flatMap((unit) =>
  unit.bagrutTraps.map((raw, idx) => {
    const { commonMistake, accurateRubric } = parseTrapPair(raw);
    return {
      id: `trap-u${unit.unitId}-${idx + 1}`,
      unitId: unit.unitId,
      unitTitle: unit.title,
      raw,
      commonMistake,
      accurateRubric,
    };
  })
);

export interface BagrutCommandVerb {
  verb: string;
  meaning: string;
  mustInclude: string;
  avoid: string;
  exampleStart: string;
}

/** Official Bagrut 043381 command verbs quick dictionary for X-Ray Grader. */
export const BAGRUT_COMMAND_VERBS: BagrutCommandVerb[] = [
  {
    verb: "תאר",
    meaning: "הצגת המגמה, הנתונים או התופעה כפי שהם נראים — בלי להסביר למה.",
    mustInclude: "טווח ערכים מדויק, כיוון שינוי (עולה/יורד/קבוע), נקודות מפנה, ויחידות מידה.",
    avoid: "אל תוסיף הסברים ביולוגיים או מנגנונים כשנשאלת רק 'תאר' (אם לא ביקשו גם 'הסבר').",
    exampleStart: "בטווח שבין 20°C ל-37°C קצב התגובה עולה מ-... ל-..., ומעל 40°C הוא יורד עד 0.",
  },
  {
    verb: "הסבר",
    meaning: "מתן שרשרת סיבתית מלאה העונה על 'מדוע?' ו'איך?'.",
    mustInclude: "גורם ← מנגנון תאי/מולקולרי ← תוצאה נצפית, עם מושגים מדעיים מדויקים.",
    avoid: "אל תקפוץ מהגורם ישר לתוצאה בלי חוליית המנגנון (שם יורדות רוב הנקודות!).",
    exampleStart: "כאשר ... [גורם], כתוצאה מכך ... [מנגנון ביולוגי], ולכן ... [תוצאה מדודה].",
  },
  {
    verb: "נמק",
    meaning: "ביסוס טענה, השערה או בחירה באמצעות ראיות מן הניסוי וידע ביולוגי.",
    mustInclude: "השוואה לנתוני הטבלה/גרף (כולל ביקורת!) + העיקרון הביולוגי התומך במסקנה.",
    avoid: "אל תחזור על המסקנה במילים אחרות — חובה לצטט נתון או תנאי ביקורת.",
    exampleStart: "ניתן לקבוע ש-... כיוון שבקבוצת הניסוי התקבל ... לעומת ... בביקורת, וידוע ש-...",
  },
  {
    verb: "השווה",
    meaning: "ציון נקודות דמיון ו/או שוני על בסיס קריטריון משותף ומוגדר.",
    mustInclude: "קריטריון השוואה ברור וציון הערך עבור שני הגורמים זה מול זה (עדיף בטבלה או משפטים מקבילים).",
    avoid: "אל תכתוב רשימה נפרדת על גורם א׳ ורשימה נפרדת על גורם ב׳ בלי להקביל ביניהם.",
    exampleStart: "לעומת X שמתאפיין ב-..., Y מתאפיין ב-...; עם זאת, בשניהם ...",
  },
  {
    verb: "ציין",
    meaning: "תשובה קצרה, מדויקת וישירה — שם של מושג, גורם, תוצר או שלב.",
    mustInclude: "דיוק מינוח (למשל: 'ריכוז CO₂' ולא 'אוויר', 'מיטוכונדריון' ולא 'התא').",
    avoid: "אל תאריך בהסברים מיותרים שעלולים להכיל טעות מדעית שתוריד ניקוד.",
    exampleStart: "הגורם המגביל הוא עוצמת האור / האברון הוא המיטוכונדריון.",
  },
];
