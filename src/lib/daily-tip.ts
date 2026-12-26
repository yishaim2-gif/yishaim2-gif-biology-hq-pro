import { dayIndex } from "./hebrew-date";

export interface DailyBagrutTip {
  unitId: number;
  unitTitle: string;
  text: string;
}

/**
 * Lightweight standalone daily Bagrut traps (avoids pulling the 168 KB cell-course-data module
 * into the initial "/" First Load JS bundle).
 */
const LIGHT_DAILY_TRAPS: DailyBagrutTip[] = [
  { unitId: 1, unitTitle: "מבט על החיים", text: "חלל הקיבה, חלל המעי וחלל הריאות נחשבים סביבה חיצונית — רק מה שנספג אל הדם נכנס לסביבה הפנימית." },
  { unitId: 1, unitTitle: "מבט על החיים", text: "ריבוזום אינו אברון קרומי, ולכן הוא קיים בכל סוגי התאים — גם בפרוקריוטים וגם באאוקריוטים." },
  { unitId: 1, unitTitle: "מבט על החיים", text: "וירוס אינו מושפע מאנטיביוטיקה ואינו מבצע נשימה תאית בעצמו." },
  { unitId: 2, unitTitle: "חומרים המרכיבים את התא", text: "רב-סוכרים (עמילן, גליקוגן, תאית) אינם מסיסים במים ולכן אינם מעלים את הלחץ האוסמוטי בתא." },
  { unitId: 2, unitTitle: "חומרים המרכיבים את התא", text: "דנטורציה שוברת קשרים חלשים והורסת את המבנה המרחבי, אך אינה שוברת קשרים פפטידיים." },
  { unitId: 3, unitTitle: "קרום התא", text: "בשוויון ריכוזים התנועה האקראית של המולקולות נמשכת לשני הכיוונים בקצב שווה — רק השינוי נטו הוא אפס." },
  { unitId: 3, unitTitle: "קרום התא", text: "מים נעים באוסמוזה מריכוז מומסים נמוך לגבוה (כלומר מריכוז מים גבוה לנמוך)." },
  { unitId: 3, unitTitle: "קרום התא", text: "דופן התא חדירה לחלוטין למים ולמומסים — הבררניות שייכת לקרום התא בלבד." },
  { unitId: 4, unitTitle: "אנזימים", text: "בנקודת הרוויה כל האתרים הפעילים תפוסים — הסובסטרט כבר אינו הגורם המגביל, אלא ריכוז האנזים." },
  { unitId: 4, unitTitle: "אנזימים", text: "בקירור לא מתרחשת דנטורציה! הקצב יורד בגלל פחות התנגשויות, ולכן חימום חזרה מחזיר פעילות." },
  { unitId: 5, unitTitle: "נשימה תאית", text: "ATP אינו נאגר בכמויות גדולות ואינו עובר בדם — כל תא חייב לייצר ATP בעצמו." },
  { unitId: 5, unitTitle: "נשימה תאית", text: "נשימה תאית היא תהליך כימי בכל התאים החיים — כולל תאי צמח ביום ובלילה." },
  { unitId: 6, unitTitle: "פוטוסינתזה", text: "החמצן (O₂) הנפלט בפוטוסינתזה מקורו בפירוק מולקולות המים (H₂O) ולא מ-CO₂." },
  { unitId: 6, unitTitle: "פוטוסינתזה", text: "אור ירוק כמעט אינו נבלע ע״י הכלורופיל — לכן הפוטוסינתזה הגבוהה ביותר היא באור אדום וכחול." },
  { unitId: 7, unitTitle: "DNA ושכפול", text: "שכפול DNA הוא שמרני למחצה: בכל מולקולה חדשה יש גדיל אחד מקורי וגדיל אחד חדש." },
  { unitId: 8, unitTitle: "מ-DNA לחלבון", text: "שחבור (Splicing) מתקיים רק באאוקריוטים — בחיידקים אין אינטרונים." },
  { unitId: 8, unitTitle: "מ-DNA לחלבון", text: "מוטציה עוברת בתורשה לצאצאים אך ורק אם התרחשה בתאי מין (גמטות)." },
  { unitId: 9, unitTitle: "מחזור התא", text: "שכפול ה-DNA מתרחש בשלב S של האינטרפאזה — לפני המיטוזה או המיוזה, לא במהלכן." },
  { unitId: 10, unitTitle: "תורשה מנדלית", text: "תכונה רצסיבית בתאחיזה ל-X שכיחה יותר בזכרים כי יש להם עותק X אחד בלבד." },
  { unitId: 11, unitTitle: "תורשה, רפואה וחברה", text: "הכבשה דולי זהה גנטית לתורמת הגרעין (תא העטין), ולא לאם הפונדקאית." },
  { unitId: 12, unitTitle: "סיכום נושא התא", text: "בשאלת 'הסבר' חובה לבנות שרשרת רציפה של גורם ← מנגנון תאי/מולקולרי ← תוצאה נצפית." },
];

/** Deterministic "daily Bagrut trap", rotating by calendar date. Zero heavy module imports. */
export function getDailyBagrutTip(date: Date = new Date()): DailyBagrutTip {
  return LIGHT_DAILY_TRAPS[dayIndex(date) % LIGHT_DAILY_TRAPS.length];
}
