"use client";

import React, { useMemo, useState } from "react";

export const BIOLOGY_GLOSSARY: Record<string, string> = {
  "דנטורציה": "שינוי בלתי-הפיך במבנה המרחבי של חלבון/אנזים עקב טמפרטורה גבוהה או pH קיצוני, הגורם להרס האתר הפעיל ואובדן הפעילות.",
  "פלזמוליזה": "התכווצות תוכן התא הצמחי והיפרדות קרום התא מדופן התא עקב יציאת מים באוסמוזה בסביבה היפרטונית.",
  "טורגור": "לחץ פנימי של המים בתא צמחי (בחלולית) כנגד דופן התא בסביבה היפוטונית, המקנה לצמח זקיפות ויציבות.",
  "המוליזה": "פיצוץ של תאי דם אדומים (או תאי בעלי חיים חסרי דופן) עקב כניסת יתר של מים באוסמוזה בסביבה היפוטונית.",
  "גורם מגביל": "הגורם שנמצא בחסר יחסי ולכן עלייה בעוצמתו/ריכוזו תגביר את קצב התהליך, בעוד הוספת גורמים אחרים לא תשפיע.",
  "אנרגיית שפעול": "האנרגיה ההתחלתית הדרושה להתנעת תגובה כימית; אנזימים מקטינים אותה ומאיצים את קצב התגובה.",
  "הומאוסטזיס": "שמירה על סביבה פנימית יציבה בגוף האורגניזם (טמפרטורה, pH, רמת גלוקוז, מאזן מים) בטווח צר למרות שינויים בסביבה.",
  "אוסמוזה": "מעבר מים (ממס) דרך קרום בררני מריכוז מומסים נמוך (פוטנציאל מים גבוה) לריכוז מומסים גבוה (פוטנציאל מים נמוך), ללא השקעת ATP.",
  "דיפוזיה": "מעבר פסיבי של חומר במורד מפל הריכוזים (מריכוז גבוה לנמוך) עד להשגת שיווי משקל, ללא השקעת ATP.",
  "העברה פעילה": "מעבר חומרים דרך קרום התא בניגוד למפל הריכוזים בעזרת משאבות חלבוניות ותוך השקעת אנרגיית ATP.",
  "אתר פעיל": "שקע ייחודי במבנה המרחבי של האנזים שאליו נקשר הסובסטרט בהתאמה מבנית-כימית.",
  "תצמיד אנזים-סובסטרט": "קומפלקס ביניים קצר-חיים הנוצר בעת קשירת המצע (סובסטרט) לאתר הפעיל של האנזים.",
  "פויקילותרמי": "יצור שטמפרטורת גופו משתנה בהתאם לטמפרטורת הסביבה (חסרי חוליות, דגים, דו-חיים, זוחלים).",
  "מיטוכונדריה": "אברון מוקף שני קרומים שבו מתרחשת הנשימה התאית האווירנית להפקת מולקולות ATP רבות.",
  "כלורופלסט": "אברון בתאי צמחים ואצות המכיל כלורופיל ובו מתרחש תהליך הפוטוסינתזה.",
  "ריבוזום": "אברון זעיר חסר קרום שבו מתרחש תרגום ה-mRNA ובניית השרשרת הפוליפפטידית (חלבון).",
  "פוספוליפיד": "מולקולת שומן בעלת ראש הידרופילי וזנבות הידרופוביים המהווה את שלד הדו-שכבה השומנית של קרום התא.",
  "אקוופורין": "חלבון תעלה ייחודי בקרום התא המאפשר מעבר מהיר של מולקולות מים באוסמוזה.",
  "תעתוק": "יצירת מולקולת mRNA משלימה על גבי תבנית של קטע DNA בגרעין התא בעזרת RNA פולימראז.",
  "תרגום": "פענוח הקודונים של ה-mRNA על ידי הריבוזום ויצירת חלבון מחומצות אמינו המובלות על ידי tRNA.",
  "גליקוליזה": "השלב הראשון של הנשימה התאית המתרחש בציטופלזמה (ללא צורך בחמצן) ומפרק גלוקוז לפירובט.",
  "פוטוסינתזה": "תהליך ביצרנים שבו אנרגיית אור משמשת לבניית גלוקוז מפחמן דו-חמצני (CO₂) ומים (H₂O) תוך שחרור חמצן.",
  "מעכב תחרותי": "מולקולה הדומה במבנה לסובסטרט ומתחרה עמו על הקישור לאתר הפעיל; העלאת ריכוז הסובסטרט מתגברת עליו.",
  "היפוטוני": "תמיסה שריכוז המומסים בה נמוך יותר מזה שבתוך התא (מים נכנסים לתא באוסמוזה).",
  "היפרטוני": "תמיסה שריכוז המומסים בה גבוה יותר מזה שבתוך התא (מים יוצאים מהתא באוסמוזה).",
  "איזוטוני": "תמיסה שריכוז המומסים בה שווה לריכוז שבתוך התא — אין שינוי נטו בנפח התא.",
  "מוטציה": "שינוי ברצף הבסיסים של ה-DNA העלול להשפיע על רצף חומצות האמינו והמבנה המרחבי של החלבון.",
  "מיטוזה": "חלוקת תא היוצרת שני תאי בת זהים גנטית לתא האם (2n → 2n) לצורך גדילה ותיקון רקמות.",
  "מיוזה": "חלוקת הפחתה היוצרת תאי מין (גמטות) האפלואידיים (2n → n) תוך יצירת שונות גנטית.",
};

const TERM_LIST = Object.keys(BIOLOGY_GLOSSARY).sort((a, b) => b.length - a.length);

function formatFormulaText(str: string): React.ReactNode {
  // Replace ASCII chemical formulas with true Unicode subscripts & isolate LTR tokens safely
  const withSubscripts = str
    .replace(/\bH2O\b/g, "H₂O")
    .replace(/\bCO2\b/g, "CO₂")
    .replace(/\bO2\b/g, "O₂")
    .replace(/\bN2\b/g, "N₂")
    .replace(/\bC6H12O6\b/g, "C₆H₁₂O₆")
    .replace(/\bNa\+\b/g, "Na⁺")
    .replace(/\bK\+\b/g, "K⁺")
    .replace(/\bCl-\b/g, "Cl⁻")
    .replace(/\bCa2\+\b/g, "Ca²⁺");

  // Isolate strictly the chemical equation formula (without trailing Hebrew words like חום / אנרגיית אור) in LTR
  const EQ_RX =
    /((?:6\s*CO₂\s*\+\s*6\s*H₂O\s*[←→]\s*C₆H₁₂O₆\s*\+\s*6\s*O₂|C₆H₁₂O₆\s*\+\s*6\s*O₂\s*[←→]\s*6\s*CO₂\s*\+\s*6\s*H₂O(?:\s*\+\s*\d*\s*ATP)?))/g;

  const LTR_RX =
    /((?:H₂O|CO₂|O₂|N₂|C₆H₁₂O₆|Na⁺|K⁺|Ca²⁺|Cl⁻|NAD\+|NADH|FADH₂|ATP|ADP|Pi|DNA|RNA|mRNA|tRNA|cDNA|iPSCs|pH|\d+(?:[.,]\d+)?°C))/g;

  const eqChunks = withSubscripts.split(EQ_RX);
  return eqChunks.map((eqChunk, eqIdx) => {
    if (eqIdx % 2 === 1) {
      const normalized = eqChunk.replace(/←/g, "→").replace(/\s+/g, " ").trim();
      return (
        <span
          key={`eq-${eqIdx}`}
          dir="ltr"
          className="my-0.5 inline-block whitespace-nowrap rounded-lg bg-slate-100/90 px-2 py-0.5 font-mono text-[0.9em] font-semibold tracking-tight text-slate-900 dark:bg-slate-800/80 dark:text-slate-100"
        >
          {normalized}
        </span>
      );
    }
    const chunks = eqChunk.split(LTR_RX);
    return (
      <React.Fragment key={`txt-${eqIdx}`}>
        {chunks.map((chunk, idx) =>
          idx % 2 === 1 ? (
            <span key={idx} dir="ltr" className="mx-0.5 inline-block font-semibold tracking-tight">
              {chunk}
            </span>
          ) : (
            <React.Fragment key={idx}>{chunk}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  });
}

interface BioTextProps {
  text: string;
  enableGlossary?: boolean;
  className?: string;
}

export default function BioText({ text, enableGlossary = true, className = "" }: BioTextProps) {
  const [activeTerm, setActiveTerm] = useState<{ term: string; def: string } | null>(null);

  const nodes = useMemo(() => {
    if (!enableGlossary || !text) return formatFormulaText(text);
    const rx = new RegExp(`(${TERM_LIST.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
    const parts = text.split(rx);
    return parts.map((part, i) => {
      const def = BIOLOGY_GLOSSARY[part];
      if (!def) {
        return <React.Fragment key={i}>{formatFormulaText(part)}</React.Fragment>;
      }
      return (
        <span
          key={i}
          title={def}
          onClick={(e) => {
            e.stopPropagation();
            setActiveTerm((prev) => (prev?.term === part ? null : { term: part, def }));
          }}
          className="cursor-help border-b border-dotted border-teal-600/70 font-medium decoration-1 underline-offset-4 hover:bg-teal-500/10 dark:border-teal-400/70"
        >
          {part}
        </span>
      );
    });
  }, [text, enableGlossary]);

  return (
    <span className={className}>
      {nodes}
      {activeTerm && (
        <span className="mt-1.5 block rounded-xl border border-teal-200 bg-teal-50/90 px-3 py-1.5 text-xs font-medium text-teal-950 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-100">
          <strong className="font-extrabold">{activeTerm.term}:</strong> {activeTerm.def}
        </span>
      )}
    </span>
  );
}
