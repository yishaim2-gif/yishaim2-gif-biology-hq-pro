import type { StoredExam } from "./db";
import type { ExamTextIndex } from "./exam-texts";
import rawExamTextsJson from "../../content/exams/exam-texts.json";

const BUNDLED_EXAM_TEXTS = rawExamTextsJson as unknown as Record<string, ExamTextIndex>;

export interface OfficialExamResource {
  label: string;
  url: string;
}

export interface BundledExamMeta {
  id: string;
  title: string;
  year: string;
  hebrewYear: string;
  moed: string;
  moedLabel: string;
  filenameKey?: string;
  officialUrl: string;
  teachersCenterUrl?: string;
  extraLinks?: OfficialExamResource[];
  partsBreakdown: string;
  isTextOnlyPractice?: boolean;
}

export const BAGRUT_043381_STRUCTURE = "מבנה רשמי 043381: פרק א׳ 20 ברירה (32 נק׳) • פרק ב׳ פתוחות 5 מ-7 (35 נק׳) • פרק ג׳ אנסין 3 חובה (18 נק׳) • פרק ד׳ העמקה (15 נק׳)";

const SUMMER_2025_INDEX: ExamTextIndex = {
  examFilename: "bagrut_2025_moed6.txt",
  extractedAt: "2025-07-01T00:00:00.000Z",
  fullText: `בגרות ביולוגיה 043381 — קיץ תשפ״ה (2025)
${BAGRUT_043381_STRUCTURE}

פרק ראשון — 20 שאלות רב-ברירה (32 נקודות)
1. תאי צמח ותאי בעלי חיים הועברו מתמיסה איזוטונית לתמיסה היפוטונית. מה צפוי לקרות?
א. בשני סוגי התאים יתרחש פיצוץ התא (המוליזה).
ב. תאי בעלי החיים עלולים להתפוצץ, ואילו תאי הצמח יפתחו לחץ טורגור ולא יתפוצצו בגלל הדופן.
ג. תאי הצמח יעברו פלזמוליזה ותאי בעלי החיים יתכווצו.
ד. לא יחול שינוי בנפח התאים כי קרום התא אטום למים.

2. בניסוי על אנזים עמילאז הוסיפו מעכב תחרותי למבחנות. כיצד ניתן להתגבר על השפעת המעכב?
א. להוריד את הטמפרטורה ל-0°C.
ב. להעלות את ריכוז הסובסטרט (עמילן) במבחנה.
ג. להעלות את ריכוז המעכב.
ד. לשנות את ה-pH לחומצי קיצוני.

3. איזה משפט נכון לגבי נשימה תאית בשמרים בתנאים אל-אווירניים (ללא חמצן)?
א. מתרחשת במיטוכונדריה ומפיקה כ-30 מולקולות ATP לגלוקוז.
ב. מתבצעת תסיסה כוהלית בציטופלזמה ונפלט CO₂ ואתנול, עם רווח של 2 ATP לגלוקוז.
ג. לא נצרך גלוקוז כלל.
ד. נוצרת חומצת חלב בלבד ללא פליטת גז.

4. מדוע ביום חם ויבש קצב הפוטוסינתזה בצמח עלול לרדת למרות שעוצמת האור גבוהה?
א. הפיוניות נסגרות למניעת איבוד מים בדיות, ולכן ריכוז ה-CO₂ בעלה יורד והופך לגורם מגביל.
ב. האור הגבוה מפרק את כל הדופן של תאי השורש.
ג. הכלורופלסטים מפסיקים לקלוט מים באוסמוזה מהאוויר.
ד. הנשימה התאית נעצרת לחלוטין ביום חם.

פרק שני — שאלות פתוחות (35 נקודות)
21. א. הסבר את הקשר בין המבנה המרחבי של אנזים לבין הייחודיות שלו לסובסטרט.
ב. תאר והסבר מה יקרה לקצב התגובה האנזימטית אם נחמם את המערכת מ-37°C ל-75°C (השתמש במושג דנטורציה).

22. א. השווה בין העברה סבילה (דיפוזיה/אוסמוזה) לבין העברה פעילה דרך קרום התא לפי שני קריטריונים: כיוון ביחס למפל הריכוזים וצריכת אנרגיית ATP.
ב. הסבר מדוע רעלן הפוגע ביצירת ATP במיטוכונדריה יעצור העברה פעילה אך לא יעצור דיפוזיה פשוטה.

23. בתאי לבלב מסוימים מיוצר אינסולין, ובתאי עור של אותו אדם אינו מיוצר אינסולין למרות שה-DNA זהה. הסבר תופעה זו באמצעות המושג בקרה על ביטוי גנים.

פרק שלישי — ניתוח מחקר מדעי (אנסין, 18 נקודות)
27. חוקרים בדקו השפעת ריכוז מלח (NaCl) בתמיסה על קצב חדירת מים לרקמת תפוח אדמה. הוגדרו קבוצות טיפול ב-0%, 0.5%, 1%, 2% ו-4% NaCl.
א. זהה את המשתנה הבלתי תלוי, המשתנה התלוי ושני גורמים קבועים חיוניים.
ב. הסבר מדוע יש למדוד את המסה ההתחלתית של כל קובייה לפני ההשריה ולחשב שינוי יחסי באחוזים.
ג. נבא והסבר מה יקרה למסת הקוביות בתמיסת 4% NaCl לעומת 0% NaCl.`,
  pages: [],
  questions: {
    "1": "1. תאי צמח ותאי בעלי חיים הועברו מתמיסה איזוטונית לתמיסה היפוטונית. מה צפוי לקרות?\nא. בשני סוגי התאים יתרחש פיצוץ התא (המוליזה).\nב. תאי בעלי החיים עלולים להתפוצץ, ואילו תאי הצמח יפתחו לחץ טורגור ולא יתפוצצו בגלל הדופן.\nג. תאי הצמח יעברו פלזמוליזה ותאי בעלי החיים יתכווצו.\nד. לא יחול שינוי בנפח התאים כי קרום התא אטום למים.",
    "2": "2. בניסוי על אנזים עמילאז הוסיפו מעכב תחרותי למבחנות. כיצד ניתן להתגבר על השפעת המעכב?\nא. להוריד את הטמפרטורה ל-0°C.\nב. להעלות את ריכוז הסובסטרט (עמילן) במבחנה.\nג. להעלות את ריכוז המעכב.\nד. לשנות את ה-pH לחומצי קיצוני.",
    "3": "3. איזה משפט נכון לגבי נשימה תאית בשמרים בתנאים אל-אווירניים (ללא חמצן)?\nא. מתרחשת במיטוכונדריה ומפיקה כ-30 מולקולות ATP לגלוקוז.\nב. מתבצעת תסיסה כוהלית בציטופלזמה ונפלט CO₂ ואתנול, עם רווח של 2 ATP לגלוקוז.\nג. לא נצרך גלוקוז כלל.\nד. נוצרת חומצת חלב בלבד ללא פליטת גז.",
    "4": "4. מדוע ביום חם ויבש קצב הפוטוסינתזה בצמח עלול לרדת למרות שעוצמת האור גבוהה?\nא. הפיוניות נסגרות למניעת איבוד מים בדיות, ולכן ריכוז ה-CO₂ בעלה יורד והופך לגורם מגביל.\nב. האור הגבוה מפרק את כל הדופן של תאי השורש.\nג. הכלורופלסטים מפסיקים לקלוט מים באוסמוזה מהאוויר.\nד. הנשימה התאית נעצרת לחלוטין ביום חם.",
    "21": "21. א. הסבר את הקשר בין המבנה המרחבי של אנזים לבין הייחודיות שלו לסובסטרט.\nב. תאר והסבר מה יקרה לקצב התגובה האנזימטית אם נחמם את המערכת מ-37°C ל-75°C (השתמש במושג דנטורציה).",
    "22": "22. א. השווה בין העברה סבילה לבין העברה פעילה דרך קרום התא לפי שני קריטריונים: כיוון ביחס למפל הריכוזים וצריכת ATP.\nב. הסבר מדוע רעלן הפוגע ביצירת ATP יעצור העברה פעילה אך לא דיפוזיה פשוטה.",
    "23": "23. בתאי לבלב מיוצר אינסולין, ובתאי עור של אותו אדם לא, למרות שה-DNA זהה. הסבר באמצעות בקרה על ביטוי גנים.",
    "27": "27. חוקרים בדקו השפעת ריכוז NaCl (0%, 0.5%, 1%, 2%, 4%) על שינוי מסה ברקמת תפוח אדמה.\nא. זהה בלתי תלוי, תלוי ושני קבועים.\nב. הסבר מדוע מחשבים שינוי יחסי באחוזים.\nג. נבא והסבר את השינוי במסה ב-4% לעומת 0% NaCl.",
    part3_passage: "בניסוי חקר נבדקה השפעת ריכוז מלח (NaCl) בתמיסה חיצונית על תנועת מים באוסמוזה בקוביות תפוח אדמה בגודל אחיד למשך 30 דקות.",
    part3_range: "27-27",
  },
};

const SUMMER_2026_INDEX: ExamTextIndex = {
  examFilename: "bagrut_2026_moed6.txt",
  extractedAt: "2026-06-20T00:00:00.000Z",
  fullText: `בגרות ביולוגיה 043381 — קיץ תשפ״ו (2026)
${BAGRUT_043381_STRUCTURE}

פרק ראשון — 20 שאלות רב-ברירה (32 נקודות)
1. בקטע DNA דו-גדילי נמצא כי 22% מהבסיסים הם תימין (T). מה אחוז הציטוזין (C) בקטע זה?
א. 22%
ב. 28%
ג. 44%
ד. 56%

2. מהו תפקידו המרכזי של ה-ATP בתאים חיים?
א. לאגור מידע תורשתי בגרעין.
ב. לשמש מתווך אנרגיה זמין המקשר בין תהליכים משחררי אנרגיה לתהליכים צורכי אנרגיה בתא.
ג. לעבור בדם בין איברים כחומר תשמורת ארוך טווח.
ד. להחליף את האנזימים בזרז תגובות כימיות.

3. איזה תהליך מתרחש במיטוזה אך אינו משמש להקטנת מספר הכרומוזומים לגמטות?
א. יצירת שני תאי בת זהים גנטית לתא האם (2n → 2n) לצורך גדילה ותיקון רקמות.
ב. שחלוף בין כרומטידות של כרומוזומים הומולוגיים.
ג. הפרדה לשני סטים הפלואידיים (n).
ד. יצירת תאי זרע וביצית.

4. מדוע בניסוי עם תאי דם אדומים או אמבה חובה לכלול מבחנת ביקורת ללא הטיפול הנבדק?
א. כדי להגדיל את טמפרטורת הניסוי.
ב. כדי לבסס קשר סיבתי ולהוכיח שהתוצאה נובעת מהמשתנה הבלתי תלוי ולא מגורם אחר.
ג. כדי להימנע מחזרה על מדידות.
ד. כדי לחסוך בשימוש בריאגנטים.

פרק שני — שאלות פתוחות (35 נקודות)
21. א. תאר את סדר השלבים המרכזיים מ-DNA לחלבון בתא אאוקריוטי (כולל מיקום כל שלב בתא).
ב. הסבר מדוע החלפת בסיס אחד ב-DNA לא תמיד משנה את תפקוד החלבון הנוצר (התייחס לניוון הקוד הגנטי).

22. א. השווה בין מיטוזה למיוזה לפי: מספר החלוקות, מספר תאי הבת, מספר הכרומוזומים והשונות הגנטית.
ב. הסבר כיצד אי-היפרדות כרומוזומים במיוזה עלולה לגרום לתסמונת כרומוזומלית (כגון דאון).

23. בגרף השוואתי של קצב פוטוסינתזה כפונקציה של עוצמת אור ב-0.04% CO₂ לעומת 0.1% CO₂ נצפתה התלכדות עד אור 10 והיפרדות מעל אור 20.
א. הסבר מהו הגורם המגביל בכל אחד מהתחומים (אור 10 ואור 35 בעקומת 0.04%).

פרק שלישי — ניתוח מחקר מדעי (אנסין, 18 נקודות)
27. מחקר בדק יעילות טיפול בתאי גזע בעכברים מודל לפרקינסון לעומת קבוצת ביקורת שלא קיבלה תאים.
א. הסבר מדוע שימוש בתאי גזע עובריים מעלה דילמות אתיות ויתרון מדעי (פוטנציאל התמיינות).
ב. נתח את תוצאות המחקר אם נמדד שיפור מובהק עד כמות תאים בינונית ולאחר מכן ירידה קלה בכמות תאים גבוהה מדי.`,
  pages: [],
  questions: {
    "1": "1. בקטע DNA דו-גדילי נמצא כי 22% מהבסיסים הם תימין (T). מה אחוז הציטוזין (C) בקטע זה?\nא. 22%\nב. 28%\nג. 44%\nד. 56%",
    "2": "2. מהו תפקידו המרכזי של ה-ATP בתאים חיים?\nא. לאגור מידע תורשתי בגרעין.\nב. לשמש מתווך אנרגיה זמין המקשר בין תהליכים משחררי אנרגיה לתהליכים צורכי אנרגיה בתא.\nג. לעבור בדם בין איברים כחומר תשמורת ארוך טווח.\nד. להחליף את האנזימים בזרז תגובות כימיות.",
    "3": "3. איזה תהליך מתרחש במיטוזה?\nא. יצירת שני תאי בת זהים גנטית לתא האם (2n → 2n) לצורך גדילה ותיקון רקמות.\nב. שחלוף בין כרומטידות של כרומוזומים הומולוגיים.\nג. הפרדה לשני סטים הפלואידיים (n).\nד. יצירת תאי זרע וביצית.",
    "4": "4. מדוע בניסוי מדעי חובה לכלול מבחנת ביקורת?\nא. כדי להגדיל את טמפרטורת הניסוי.\nב. כדי לבסס קשר סיבתי ולהוכיח שהתוצאה נובעת מהמשתנה הבלתי תלוי.\nג. כדי להימנע מחזרה על מדידות.\nד. כדי לחסוך בריאגנטים.",
    "21": "21. א. תאר את סדר השלבים מ-DNA לחלבון בתא אאוקריוטי (כולל מיקום בתא).\nב. הסבר מדוע החלפת בסיס אחד ב-DNA לא תמיד משנה את החלבון (ניוון הקוד הגנטי).",
    "22": "22. א. השווה בין מיטוזה למיוזה לפי 4 קריטריונים.\nב. הסבר כיצד אי-היפרדות במיוזה עלולה לגרום לתסמונת דאון.",
    "23": "23. בגרף פוטוסינתזה מול עוצמת אור בשני ריכוזי CO₂ — הסבר מהו הגורם המגביל באור 10 ובאור 35 בעקומת 0.04%.",
    "27": "27. א. הסבר את היתרון המדעי והדילמה האתית בשימוש בתאי גזע עובריים.\nב. הצע הסבר אפשרי לעקומת פעמון בתגובה למינון התאים המושתלים.",
    part3_passage: "במחקר נבדקה השפעת השתלת כמויות עולות של תאי גזע מתמיינים על התפקוד התנועתי בעכברי מודל לפרקינסון.",
    part3_range: "27-27",
  },
};

export const BUNDLED_EXAM_CATALOG: BundledExamMeta[] = [
  {
    id: "bagrut-2026-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2026 (תשפ״ו)",
    year: "2026",
    hebrewYear: "תשפ״ו",
    moed: "6",
    moedLabel: "קיץ",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2026/6/HEB/43381.pdf",
    teachersCenterUrl: "https://meyda.education.gov.il/files/Mazkirut_Pedagogit%5Cbiology%5Cmafmar%5Clion25.3.26.pdf",
    extraLinks: [
      { label: "עדכון מפמ״ר 2026", url: "https://meyda.education.gov.il/files/Mazkirut_Pedagogit%5Cbiology%5Cmafmar%5Cmafmar_hebrew_8.26.pdf" },
    ],
    partsBreakdown: BAGRUT_043381_STRUCTURE,
    isTextOnlyPractice: true,
  },
  {
    id: "bagrut-2025-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2025 (תשפ״ה)",
    year: "2025",
    hebrewYear: "תשפ״ה",
    moed: "6",
    moedLabel: "קיץ",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2025/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/media/files/0c4pelsz/%D7%97%D7%95%D7%91%D7%A8%D7%AA-%D7%A0%D7%99%D7%AA%D7%95%D7%97-%D7%91%D7%97%D7%99%D7%A0%D7%AA-%D7%91%D7%92%D7%A8%D7%95%D7%AA-2025.pdf",
    extraLinks: [
      { label: "מיקוד רשמי תשפ״ה 2025", url: "https://meyda.education.gov.il/files/portal_talmidim/mikud/2025/biologia-2025.pdf" },
    ],
    partsBreakdown: BAGRUT_043381_STRUCTURE,
    isTextOnlyPractice: true,
  },
  {
    id: "bagrut-2024-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2024 (תשפ״ד)",
    year: "2024",
    hebrewYear: "תשפ״ד",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2024_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2024/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2023-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2023 (תשפ״ג)",
    year: "2023",
    hebrewYear: "תשפ״ג",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2023_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2023/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2022-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2022 (תשפ״ב)",
    year: "2022",
    hebrewYear: "תשפ״ב",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2022_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2022/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2021-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2021 (תשפ״א)",
    year: "2021",
    hebrewYear: "תשפ״א",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2021_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2021/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2021-moed5",
    title: "בגרות ביולוגיה 043381 – 2021 (מועד מיוחד, תשפ״א)",
    year: "2021",
    hebrewYear: "תשפ״א",
    moed: "5",
    moedLabel: "מיוחד",
    filenameKey: "bagrut_2021_moed5.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2021/5/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2020-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2020 (תש״ף)",
    year: "2020",
    hebrewYear: "תש״ף",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2020_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2020/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2020-moed5",
    title: "בגרות ביולוגיה 043381 – 2020 (מועד מיוחד, תש״ף)",
    year: "2020",
    hebrewYear: "תש״ף",
    moed: "5",
    moedLabel: "מיוחד",
    filenameKey: "bagrut_2020_moed5.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2020/5/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2019-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2019 (תשע״ט)",
    year: "2019",
    hebrewYear: "תשע״ט",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2019_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2019/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
  {
    id: "bagrut-2018-moed6",
    title: "בגרות ביולוגיה 043381 – קיץ 2018 (תשע״ח)",
    year: "2018",
    hebrewYear: "תשע״ח",
    moed: "6",
    moedLabel: "קיץ",
    filenameKey: "bagrut_2018_moed6.pdf",
    officialUrl: "https://meyda.education.gov.il/sheeloney_bagrut/2018/6/HEB/43381.pdf",
    teachersCenterUrl: "https://bioteach-tc.education.gov.il/",
    partsBreakdown: BAGRUT_043381_STRUCTURE,
  },
];

export function getBundledExamTextIndex(filenameOrId: string): ExamTextIndex | null {
  if (filenameOrId === "bagrut-2025-moed6" || filenameOrId.includes("2025")) return SUMMER_2025_INDEX;
  if (filenameOrId === "bagrut-2026-moed6" || filenameOrId.includes("2026")) return SUMMER_2026_INDEX;
  return BUNDLED_EXAM_TEXTS[filenameOrId] || null;
}

export function getBundledStoredExams(): StoredExam[] {
  return BUNDLED_EXAM_CATALOG.map((meta) => {
    const idx =
      meta.id === "bagrut-2025-moed6"
        ? SUMMER_2025_INDEX
        : meta.id === "bagrut-2026-moed6"
          ? SUMMER_2026_INDEX
          : meta.filenameKey
            ? BUNDLED_EXAM_TEXTS[meta.filenameKey]
            : undefined;
    const textSize = idx?.fullText ? Buffer.byteLength(idx.fullText, "utf-8") : 0;
    return {
      id: meta.id,
      title: meta.title,
      year: meta.year,
      moed: meta.moed,
      category: "bagrut",
      storedFilename: meta.filenameKey ? `bundled:${meta.filenameKey}` : `bundled:${meta.id}`,
      publicUrl: meta.officialUrl,
      mimeType: "application/pdf",
      extractedIndex: idx,
      sizeBytes: textSize,
      officialUrl: meta.officialUrl,
      uploaderName: "מאגר רשמי 043381",
      createdAt: `${meta.year}-06-15T08:00:00.000Z`,
    };
  });
}

export function getBundledExamMetaById(id: string): BundledExamMeta | undefined {
  return BUNDLED_EXAM_CATALOG.find((m) => m.id === id);
}

/**
 * Merges DB exams with the bundled 2018-2026 catalog so Vercel & EXE ALWAYS show all 11 exams
 * instantly without depending on local PDF files on disk.
 */
export function mergeWithBundledExams(dbExams: StoredExam[]): StoredExam[] {
  const byKey = new Map<string, StoredExam>();
  const bundled = getBundledStoredExams();

  for (const b of bundled) {
    byKey.set(b.id, b);
  }
  for (const d of dbExams) {
    const cleanFile = d.storedFilename.replace(/^(content:|bundled:)/, "");
    const matchingBundled = bundled.find(
      (b) => b.id === d.id || (cleanFile && b.storedFilename === `bundled:${cleanFile}`)
    );
    if (matchingBundled) {
      byKey.set(matchingBundled.id, {
        ...matchingBundled,
        ...d,
        id: matchingBundled.id,
        extractedIndex: d.extractedIndex || matchingBundled.extractedIndex,
        officialUrl: d.officialUrl || matchingBundled.officialUrl,
        publicUrl: d.publicUrl || matchingBundled.publicUrl,
      });
    } else {
      byKey.set(d.id, d);
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) => (b.year || "").localeCompare(a.year || "") || (b.moed || "").localeCompare(a.moed || "") || b.createdAt.localeCompare(a.createdAt)
  );
}
