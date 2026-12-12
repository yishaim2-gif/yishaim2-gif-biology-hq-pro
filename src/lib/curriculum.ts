export type QuestionSkill = "knowledge" | "graph" | "experiment" | "homeostasis";

export const SKILL_LABELS: Record<QuestionSkill, string> = {
  knowledge: "ידע והבנה",
  graph: "קריאת גרפים",
  experiment: "ניסוי ובקרה",
  homeostasis: "הומאוסטזיס ומוקשים",
};

export interface CurriculumSubchapter {
  id: string;
  title: string;
}

export type TopicStage = "cell" | "human" | "deepening" | "ecology";

export type CourseId = "cell" | "human" | "ecology" | "deepening";

export type DeepeningTrackId = "gene_regulation" | "microbes" | "comparative_physiology";

export interface CurriculumCourse {
  id: CourseId;
  title: string;
  shortTitle: string;
  description: string;
  campusIlName: string;
  campusIlUrl: string;
  bagrutWeightHint: string;
  colorToken: "teal" | "rose" | "emerald" | "indigo";
  unitIds: number[];
}

export interface CurriculumConfig {
  courseOrder: CourseId[];
  selectedDeepening: DeepeningTrackId;
  activeCourseId: CourseId;
  targetBagrutYear: string;
  targetBagrutDateIso: string;
  busyExamShield?: boolean;
}

export interface CurriculumUnit {
  id: number;
  courseId: CourseId;
  deepeningTrackId?: DeepeningTrackId;
  title: string;
  shortTitle: string;
  stage?: TopicStage;
  focusTopics: string[];
  subchapters: CurriculumSubchapter[];
  isActiveFocus?: boolean;
}

export interface ScheduleMilestone {
  id: string;
  courseId?: CourseId;
  hebrewMonth: string;
  gregorianHint: string;
  goal: string;
  unitIds: number[];
  completedBy: string[];
}

export type WeeklyRoutineTemplateId = "group" | "breaks" | "extended" | "custom";

export interface WeeklyStudySlot {
  id: string;
  dayOfWeek: number; // 0=Sun .. 4=Thu .. 5=Fri
  dayLabel: string;
  durationMinutes: number;
  durationLabel: string;
  focusTitle: string;
  blocks: Array<{
    minutes: number;
    title: string;
    actionLabel: string;
    target: "practice" | "summaries" | "tutor" | "next_subchapter";
  }>;
}

export interface WeeklyRoutineConfig {
  templateId: WeeklyRoutineTemplateId;
  slots: WeeklyStudySlot[];
}

export const WEEKLY_ROUTINE_TEMPLATES: Record<"group" | "breaks", WeeklyRoutineConfig> = {
  group: {
    templateId: "group",
    slots: [
      {
        id: "tue-main",
        dayOfWeek: 2,
        dayLabel: "יום שלישי",
        durationMinutes: 120,
        durationLabel: "סשן מרכזי (שעתיים • 120 דק׳)",
        focusTitle: "למידה עמוקה בקמפוס IL + סגירת תת-פרקים + תרגול בגרות",
        blocks: [
          {
            minutes: 55,
            title: "צפייה בשיעור בקמפוס IL וסיכום נקודות מפתח (1–2 תתי-פרקים)",
            actionLabel: "המשך תת-פרק",
            target: "next_subchapter",
          },
          {
            minutes: 40,
            title: "פתרון 15 שאלות בגרות ותחנת הניסויים / אנסין על החומר",
            actionLabel: "למבחן התרגול",
            target: "practice",
          },
          {
            minutes: 25,
            title: "רישום ביומן 'מה למדתי היום?' + בוחן ממוקד לסגירת הבנה",
            actionLabel: "שוחח עם המורה",
            target: "tutor",
          },
        ],
      },
      {
        id: "wed-review",
        dayOfWeek: 3,
        dayLabel: "יום רביעי",
        durationMinutes: 60,
        durationLabel: "חזרה וניסוי (שעה • 60 דק׳)",
        focusTitle: "כרטיסיות, בנק טעויות ומילים מוקש + דקה עם הסיכומים",
        blocks: [
          {
            minutes: 25,
            title: "סגירת שאלות שגויות מבנק הטעויות ו-10 כרטיסיות מושגים",
            actionLabel: "בנק טעויות",
            target: "practice",
          },
          {
            minutes: 35,
            title: "השלמת סיכום כיתתי / שאלה פתוחה אחת בבדיקת רנטגן",
            actionLabel: "ספריית סיכומים",
            target: "summaries",
          },
        ],
      },
      {
        id: "thu-bagrut",
        dayOfWeek: 4,
        dayLabel: "יום חמישי",
        durationMinutes: 90,
        durationLabel: "בגרויות וחיזוק שבועי (שעה וחצי • 90 דק׳)",
        focusTitle: "פתרון שאלות אמיתיות מבגרויות 043381 + יומן לימוד ובוחן סיכום",
        blocks: [
          {
            minutes: 50,
            title: "פיצוח 2 שאלות פתוחות או אנסין משאלוני 2018–2024 עם המורה הדיגיטלי",
            actionLabel: "עמדת בגרויות",
            target: "practice",
          },
          {
            minutes: 40,
            title: "מעבדה וירטואלית / מרתון הישרדות שבועי עם החברים",
            actionLabel: "חידון מהיר",
            target: "practice",
          },
        ],
      },
    ],
  },
  breaks: {
    templateId: "breaks",
    slots: [
      {
        id: "tue-break",
        dayOfWeek: 2,
        dayLabel: "יום שלישי",
        durationMinutes: 35,
        durationLabel: "מצב קצר (35 דק׳)",
        focusTitle: "שמירה על רצף בשבועות עומס: תת-פרק אחד + כרטיסיות",
        blocks: [
          { minutes: 20, title: "סגירת תת-פרק אחד בקמפוס IL", actionLabel: "התחל תת-פרק", target: "next_subchapter" },
          { minutes: 15, title: "8 שאלות ממוקדות ממה שלמדתי היום", actionLabel: "תרגול מהיר", target: "practice" },
        ],
      },
      {
        id: "wed-break",
        dayOfWeek: 3,
        dayLabel: "יום רביעי",
        durationMinutes: 25,
        durationLabel: "תחזוקה (25 דק׳)",
        focusTitle: "כרטיסיות וניקוי טעויות",
        blocks: [
          { minutes: 25, title: "ניקוי 5 טעויות מבנק הטעויות ו-8 כרטיסיות", actionLabel: "בנק טעויות", target: "practice" },
        ],
      },
      {
        id: "thu-break",
        dayOfWeek: 4,
        dayLabel: "יום חמישי",
        durationMinutes: 35,
        durationLabel: "חיזוק (35 דק׳)",
        focusTitle: "שאלה פתוחה אחת לבגרות",
        blocks: [
          { minutes: 35, title: "שאלה פתוחה במבנה גורם ← מנגנון ← תוצאה + יומן למידה", actionLabel: "בודק רנטגן", target: "practice" },
        ],
      },
    ],
  },
};

export const WEEKLY_STUDY_SLOTS: WeeklyStudySlot[] = WEEKLY_ROUTINE_TEMPLATES.group.slots;

export const DEFAULT_CURRICULUM_CONFIG: CurriculumConfig = {
  courseOrder: ["cell", "human", "ecology", "deepening"],
  selectedDeepening: "gene_regulation",
  activeCourseId: "cell",
  targetBagrutYear: "תשפ״ח (יוני 2028)",
  targetBagrutDateIso: "2028-06-15",
  busyExamShield: false,
};

export const DEEPENING_TRACK_LABELS: Record<DeepeningTrackId, string> = {
  gene_regulation: "בקרה על ביטוי גנים והנדסה גנטית",
  microbes: "חיידקים ונגיפים בגוף האדם",
  comparative_physiology: "פיזיולוגיה השוואתית",
};

export const CORE_AND_DEEPENING_COURSES: CurriculumCourse[] = [
  {
    id: "cell",
    title: "התא — מבנה ופעילות",
    shortTitle: "התא (1–12)",
    description: "מבנה התא, ביוכימיה, קרום ואוסמוזה, אנזימים, נשימה תאית, פוטוסינתזה, DNA ותורשה.",
    campusIlName: "קמפוס IL: התא – מבנה ופעילות",
    campusIlUrl: "https://campus.gov.il/course/moed-bio-cell/",
    bagrutWeightHint: "~30% משאלון 043381 + יסודות חובה לכל נושא",
    colorToken: "teal",
    unitIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
  {
    id: "human",
    title: "גוף האדם בדגש הומאוסטזיס",
    shortTitle: "גוף האדם (101–108)",
    description: "מערכות ההובלה, הנשימה, העיכול, ההפרשה, החיסון, העצבים וההורמונים — כשמירה על יציבות פנימית.",
    campusIlName: "קמפוס IL: גוף האדם בדגש הומאוסטזיס",
    campusIlUrl: "https://campus.gov.il/course/moed-bio-human/",
    bagrutWeightHint: "~35% מפרקי הליבה (פרק א׳ + פרק ב׳)",
    colorToken: "rose",
    unitIds: [101, 102, 103, 104, 105, 106, 107, 108],
  },
  {
    id: "ecology",
    title: "אקולוגיה והאדם בסביבה",
    shortTitle: "אקולוגיה (201–206)",
    description: "גורמים א-ביוטיים וביוטיים, התאמות, יחסי גומלין, מארגי מזון, מחזורי חומרים ושמירת טבע.",
    campusIlName: "קמפוס IL: אקולוגיה",
    campusIlUrl: "https://campus.gov.il/course/moed-bio-ecology/",
    bagrutWeightHint: "~20% מפרקי הליבה + אנסינים תכופים",
    colorToken: "emerald",
    unitIds: [201, 202, 203, 204, 205, 206],
  },
  {
    id: "deepening",
    title: "נושא העמקה לבגרות (פרק ד׳)",
    shortTitle: "נושא העמקה",
    description: "התמחות אחת מתוך שלוש: בקרה על ביטוי גנים (301–303), חיידקים ונגיפים (311–313), או פיזיולוגיה השוואתית (321–323).",
    campusIlName: "קמפוס IL: פרק ד׳ — העמקה",
    campusIlUrl: "https://campus.gov.il/?s=%D7%91%D7%99%D7%95%D7%9C%D7%95%D7%92%D7%99%D7%94",
    bagrutWeightHint: "15 נקודות ייעודיות בפרק ד׳ של 043381",
    colorToken: "indigo",
    unitIds: [301, 302, 303], // dynamically mapped via selectedDeepening
  },
];

export const CAMPUS_IL_UNITS: CurriculumUnit[] = [
  // =========================================================================
  // COURSE 1: התא — מבנה ופעילות (Units 1–12 UNTOUCHED!)
  // =========================================================================
  {
    id: 1,
    courseId: "cell",
    stage: "cell",
    title: "מבוא ומבנה התא",
    shortTitle: "מבנה התא",
    focusTopics: ["אברוני התא", "פרוקריוטים ואאוקריוטים", "יחס שטח פנים לנפח", "מיקרוסקופיה", "התאמת מבנה לתפקוד"],
    subchapters: [
      { id: "1.1", title: "תיאוריית התא ומאפייני חיים" },
      { id: "1.2", title: "מיקרוסקופיה ויחידות מידה" },
      { id: "1.3", title: "תאים פרוקריוטיים לעומת אאוקריוטיים" },
      { id: "1.4", title: "אברוני התא ותפקידיהם (צמחי ואנימלי)" },
      { id: "1.5", title: "יחס שטח פנים לנפח והתאמת מבנה לתפקוד" },
    ],
  },
  {
    id: 2,
    courseId: "cell",
    stage: "cell",
    title: "חומרים המרכיבים את התא",
    shortTitle: "חומרים בתא",
    focusTopics: ["פחמימות", "שומנים", "חלבונים ודנטורציה", "חומצות גרעין", "אינדיקטורים במעבדה"],
    subchapters: [
      { id: "2.1", title: "מים, מלחים ותמיסות בתא" },
      { id: "2.2", title: "פחמימות: חד-סוכרים, דו-סוכרים ורב-סוכרים" },
      { id: "2.3", title: "שומנים (ליפידים) ופוספוליפידים" },
      { id: "2.4", title: "חלבונים: חומצות אמינו ומבנה מרחבי" },
      { id: "2.5", title: "דנטורציה ופגיעה במבנה החלבון" },
      { id: "2.6", title: "חומצות גרעין (DNA, RNA, ATP)" },
      { id: "2.7", title: "זיהוי חומרים ואינדיקטורים במעבדה (יוד, בנדיקט, ביורט)" },
    ],
  },
  {
    id: 3,
    courseId: "cell",
    stage: "cell",
    title: "קרום התא ומעבר חומרים",
    shortTitle: "קרום התא",
    focusTopics: ["מודל הפסיפס הנוזלי", "דיפוזיה ואוסמוזה", "פלזמוליזה והמוליזה", "העברה פעילה ו-ATP", "קולטנים"],
    subchapters: [
      { id: "3.1", title: "מבנה הקרום ומודל הפסיפס הנוזלי" },
      { id: "3.2", title: "בררניות הקרום ודיפוזיה פסיבית" },
      { id: "3.3", title: "אוסמוזה ותמיסות (היפוטונית, איזוטונית, היפרטונית)" },
      { id: "3.4", title: "פלזמוליזה, טורגור והמוליזה" },
      { id: "3.5", title: "העברה פעילה, משאבות ותלות ב-ATP" },
      { id: "3.6", title: "קולטנים, אנדוציטוזה ואקסוציטוזה" },
    ],
  },
  {
    id: 4,
    courseId: "cell",
    stage: "cell",
    title: "מטבוליזם ואנזימים",
    shortTitle: "אנזימים",
    focusTopics: ["תצמיד אנזים-סובסטרט", "גורם מגביל", "עקומות רוויה", "טמפרטורה ו-pH", "מעכבים"],
    isActiveFocus: true,
    subchapters: [
      { id: "4.1", title: "אנזימים כזרזים ביולוגיים ואנרגיית שפעול" },
      { id: "4.2", title: "אתר פעיל, ייחודיות ותצמיד אנזים-סובסטרט" },
      { id: "4.3", title: "השפעת טמפרטורה, pH ודנטורציה (כולל פויקילותרמיים)" },
      { id: "4.4", title: "ריכוז סובסטרט, ריכוז אנזים וגורם מגביל" },
      { id: "4.5", title: "מעכבים תחרותיים ולא-תחרותיים ומסלולים מטבוליים" },
    ],
  },
  {
    id: 5,
    courseId: "cell",
    stage: "cell",
    title: "נשימה תאית",
    shortTitle: "נשימה תאית",
    focusTopics: ["גליקוליזה", "נשימה אווירנית במיטוכונדריה", "תסיסה", "הפקת ATP", "חמצון גלוקוז"],
    subchapters: [
      { id: "5.1", title: "גליקוליזה בציטופלזמה" },
      { id: "5.2", title: "נשימה אווירנית במיטוכונדריה והפקת ATP" },
      { id: "5.3", title: "תסיסה אלכוהולית ותסיסת חומצת חלב" },
      { id: "5.4", title: "גורמים המשפיעים על קצב הנשימה התאית" },
    ],
  },
  {
    id: 6,
    courseId: "cell",
    stage: "cell",
    title: "פוטוסינתזה",
    shortTitle: "פוטוסינתזה",
    focusTopics: ["כלורופלסט וכלורופיל", "שלב האור", "קיבוע CO₂", "גורמים מגבילים באור", "יצרנים"],
    subchapters: [
      { id: "6.1", title: "כלורופלסט, כלורופיל ובליעת אור" },
      { id: "6.2", title: "שלב האור ושלב קיבוע הפחמן (מעגל קלווין)" },
      { id: "6.3", title: "גורמים מגבילים בפוטוסינתזה (אור, CO₂, טמפרטורה)" },
      { id: "6.4", title: "הקשר בין פוטוסינתזה לנשימה תאית" },
    ],
  },
  {
    id: 7,
    courseId: "cell",
    stage: "cell",
    title: "מבנה ה-DNA ושכפול",
    shortTitle: "מבנה DNA",
    focusTopics: ["נוקלאוטידים", "זיווג בסיסים", "הסליל הכפול", "שכפול שמרני למחצה", "DNA פולימראז"],
    subchapters: [
      { id: "7.1", title: "מבנה הנוקלאוטיד וזיווג בסיסים (A-T, C-G)" },
      { id: "7.2", title: "הסליל הכפול וארגון ה-DNA בכרומוזומים" },
      { id: "7.3", title: "שכפול DNA שמרני למחצה ואנזימי השכפול" },
    ],
  },
  {
    id: 8,
    courseId: "cell",
    stage: "cell",
    title: "מ-DNA לחלבון",
    shortTitle: "ביטוי גנים",
    focusTopics: ["תעתוק mRNA", "קוד גנטי", "תרגום בריבוזום", "tRNA", "מוטציות"],
    subchapters: [
      { id: "8.1", title: "תעתוק (DNA → mRNA) ועיבוד mRNA" },
      { id: "8.2", title: "הקוד הגנטי ותרגום בריבוזום בעזרת tRNA" },
      { id: "8.3", title: "מוטציות נקודתיות והשפעתן על החלבון" },
      { id: "8.4", title: "בקרת ביטוי גנים והתמיינות תאים" },
    ],
  },
  {
    id: 9,
    courseId: "cell",
    stage: "cell",
    title: "מחזור התא",
    shortTitle: "מחזור התא",
    focusTopics: ["אינטרפאזה", "מיטוזה", "מיוזה", "בקרת מחזור התא", "תאים סרטניים"],
    subchapters: [
      { id: "9.1", title: "אינטרפאזה (G1, S, G2) ומיטוזה" },
      { id: "9.2", title: "מיוזה, יצירת גמטות ושונות גנטית" },
      { id: "9.3", title: "בקרת מחזור התא וחלוקה בלתי מבוקרת (סרטן)" },
    ],
  },
  {
    id: 10,
    courseId: "cell",
    stage: "cell",
    title: "תורשה מנדלית",
    shortTitle: "תורשה מנדלית",
    focusTopics: ["אללים וגנוטיפ", "דומיננטיות ורצסיביות", "הכלאות וטבלת פאנט", "קודומיננטיות", "תאחיזה למין"],
    subchapters: [
      { id: "10.1", title: "גנוטיפ, פנוטיפ, הומוזיגוט והטרוזיגוט" },
      { id: "10.2", title: "חוקי מנדל והכלאות מונוהיברידיות" },
      { id: "10.3", title: "קודומיננטיות (סוגי דם ABO) ודומיננטיות חלקית" },
      { id: "10.4", title: "תורשה בתאחיזה למין (כרומוזום X)" },
    ],
  },
  {
    id: 11,
    courseId: "cell",
    stage: "cell",
    title: "תורשה, רפואה וחברה",
    shortTitle: "תורשה ורפואה",
    focusTopics: ["שושלות יוחסין", "ייעוץ גנטי", "הנדסה גנטית", "מחלות תורשתיות", "ביוטכנולוגיה"],
    subchapters: [
      { id: "11.1", title: "פענוח שושלות יוחסין ומחלות תורשתיות" },
      { id: "11.2", title: "הנדסה גנטית, PCR ו-CRISPR" },
      { id: "11.3", title: "דילמות ביואתיות וייעוץ גנטי" },
    ],
  },
  {
    id: 12,
    courseId: "cell",
    stage: "cell",
    title: "סיכום נושא התא",
    shortTitle: "סיכום התא",
    focusTopics: ["אינטגרציה בין תהליכים", "הומיאוסטזיס תאי", "ניתוח ניסויים משולבים", "הכנה לבגרות 043381"],
    subchapters: [
      { id: "12.1", title: "קישור בין מבנה התא, אנזימים, נשימה ו-DNA" },
      { id: "12.2", title: "הומאוסטזיס ברמת התא והאורגניזם" },
      { id: "12.3", title: "ניתוח ניסויים משולבים ושאלון 043381" },
    ],
  },

  // =========================================================================
  // COURSE 2: גוף האדם בדגש הומאוסטזיס (Units 101–108)
  // =========================================================================
  {
    id: 101,
    courseId: "human",
    stage: "human",
    title: "הומאוסטזיס, מערכות הגוף ומשוב שלילי",
    shortTitle: "מבוא והומאוסטזיס",
    focusTopics: ["סביבה פנימית מול חיצונית", "מנגנון משוב שלילי", "רמות ארגון בגוף", "תרמורגולציה"],
    subchapters: [
      { id: "101.1", title: "עקרון ההומאוסטזיס והגבול הדינמי של ערכי מדדים" },
      { id: "101.2", title: "מעגל ויסות: חיישן, מרכז בקרה, מפעיל ומשוב שלילי" },
      { id: "101.3", title: "תיאום בין מערכות הגוף ושמירה על טמפרטורת גוף" },
    ],
  },
  {
    id: 102,
    courseId: "human",
    stage: "human",
    title: "מערכת ההובלה — לב, כלי דם ורקמת הדם",
    shortTitle: "הובלה ולב",
    focusTopics: ["מחזור גדול וקטן", "עליות וחדרים", "עורקים, נימים וורידים", "תאי דם אדומים והמוגלובין"],
    subchapters: [
      { id: "102.1", title: "מבנה הלב, שסתומים, מחזור הדם הגדול והקטן" },
      { id: "102.2", title: "התאמת מבנה לתפקוד: עורקים, נימים (חילוף חומרים) וורידים" },
      { id: "102.3", title: "הרכב הדם (פלסמה, אריתרוציטים, לויקוציטים, טסיות) וקצב לב" },
    ],
  },
  {
    id: 103,
    courseId: "human",
    stage: "human",
    title: "מערכת הנשימה וחילוף גזים",
    shortTitle: "נשימה",
    focusTopics: ["דרכי נשימה ונאדיות", "שאיפה ונשיפה (סרעפת)", "דיפוזיית O₂ ו-CO₂", "ויסות קצב נשימה"],
    subchapters: [
      { id: "103.1", title: "מנגנון השאיפה והנשיפה (לחצי אוויר, סרעפת ושרירי צלעות)" },
      { id: "103.2", title: "נאדיות הריאה ויעילות הדיפוזיה של חמצן ו-CO₂" },
      { id: "103.3", title: "ויסות קצב הנשימה ע״י מרכז הנשימה במוח ורמת CO₂ בדם" },
    ],
  },
  {
    id: 104,
    courseId: "human",
    stage: "human",
    title: "מערכת העיכול — פירוק וספיגה",
    shortTitle: "עיכול",
    focusTopics: ["עיכול מכני וכימי", "אנזימי עיכול (עמילאז, פפסין)", "מרה והתחלבות שומנים", "סיסי המעי הדק"],
    subchapters: [
      { id: "104.1", title: "הפה והקיבה: עיכול מכני, HCl והאנזים פפסין (pH=2)" },
      { id: "104.2", title: "תריסריון, לבלב ומרה: עיכול פחמימות, חלבונים ושומנים" },
      { id: "104.3", title: "ספיגה במעי הדק (סיסים ומיקרו-סיסים) וספיגת מים במעי הגס" },
    ],
  },
  {
    id: 105,
    courseId: "human",
    stage: "human",
    title: "מערכת ההפרשה — כליה, נפרון ומאזן מים",
    shortTitle: "כליה ו-ADH",
    focusTopics: ["סינון בפקעית", "ספיגה חוזרת בנפרון", "בדיקת שתן", "הורמון ADH"],
    subchapters: [
      { id: "105.1", title: "מבנה הכליה והנפרון: סינון תחת לחץ, ספיגה חוזרת והפרשה" },
      { id: "105.2", title: "ויסות מאזן המים בגוף בעזרת ההורמון ADH" },
      { id: "105.3", title: "משמעות ממצאים בשתן (גלוקוז או חלבון בשתן כמדד פתולוגי)" },
    ],
  },
  {
    id: 106,
    courseId: "human",
    stage: "human",
    title: "ויסות הורמונלי (אינסולין, גלוקגון, אדרנלין)",
    shortTitle: "הורמונים",
    focusTopics: ["בלוטות אנדוקריניות וקולטנים", "ויסות גלוקוז בדם", "סוכרת סוג 1 ו-2", "תגובת הילחם או ברח"],
    subchapters: [
      { id: "106.1", title: "פעולת הורמונים, ספציפיות קולטנים ותקשורת אנדוקרינית" },
      { id: "106.2", title: "הומאוסטזיס של גלוקוז: אינסולין, גלוקגון, כבד ושריר" },
      { id: "106.3", title: "תגובת אדרנלין במצב דחק (סטרס) וסוגי סוכרת" },
    ],
  },
  {
    id: 107,
    courseId: "human",
    stage: "human",
    title: "מערכת ההגנה והחיסון",
    shortTitle: "חיסון",
    focusTopics: ["קו הגנה לא ייחודי", "לימפוציטים B ו-T", "נוגדנים וזיכרון חיסוני", "חיסון פעיל וסביל"],
    subchapters: [
      { id: "107.1", title: "קו ההגנה הראשון והשני (לא ייחודי): עור, דלקת ופגוציטים" },
      { id: "107.2", title: "תגובה חיסונית ייחודית: אנטיגנים, נוגדנים ותאי זיכרון" },
      { id: "107.3", title: "חיסון פעיל מול סביל, אלרגיות ודחיית שתלים" },
    ],
  },
  {
    id: 108,
    courseId: "human",
    stage: "human",
    title: "מערכת העצבים ותיאום מערכות",
    shortTitle: "עצבים ואינטגרציה",
    focusTopics: ["נוירון ומוליך עצבי", "סינפסה", "רפלקס", "אינטגרציה במאמץ גופני"],
    subchapters: [
      { id: "108.1", title: "מבנה תא העצב (נוירון), דחף עצבי והעברה בסינפסה" },
      { id: "108.2", title: "תיאום עצבי מול תיאום הורמונלי וקשת הרפלקס" },
      { id: "108.3", title: "אינטגרציה במאמץ גופני: לב, נשימה, עור, שרירים ואספקת גלוקוז" },
    ],
  },

  // =========================================================================
  // COURSE 3: אקולוגיה והאדם בסביבה (Units 201–206)
  // =========================================================================
  {
    id: 201,
    courseId: "ecology",
    stage: "ecology",
    title: "גורמים א-ביוטיים וביוטיים בבית הגידול",
    shortTitle: "א-ביוטי וביוטי",
    focusTopics: ["טמפרטורה, אור, מים, מליחות", "טווח סבילות", "גורמים מגבילים בסביבה", "ספירה ומדידה"],
    subchapters: [
      { id: "201.1", title: "גורמים א-ביוטיים (מים, טמפ׳, קרינה, קרקע, מליחות) והשפעתם" },
      { id: "201.2", title: "גורמים ביוטיים, חברה ואוכלוסייה וטווח סבילות" },
    ],
  },
  {
    id: 202,
    courseId: "ecology",
    stage: "ecology",
    title: "התאמות לבית הגידול ואקלום",
    shortTitle: "התאמות ואקלום",
    focusTopics: ["התאמה תורשתית", "אקלום הפיך", "פויקילותרמים מול הומיאותרמים", "התאמות לבית גידול יבש"],
    subchapters: [
      { id: "202.1", title: "התאמה מורפולוגית, פיזיולוגית והתנהגותית לעומת אקלום" },
      { id: "202.2", title: "ויסות חום והתאמות לצמצום איבוד מים במדבר (גיאופיטים ויונקים)" },
    ],
  },
  {
    id: 203,
    courseId: "ecology",
    stage: "ecology",
    title: "מעבר אנרגייה, פירמידות ומארגי מזון",
    shortTitle: "מארג מזון ואנרגייה",
    focusTopics: ["יצרנים, צרכנים, מפרקים", "מעבר ~10% אנרגייה", "ביומסה", "שרשרת ומארג מזון"],
    subchapters: [
      { id: "203.1", title: "רמות הזנה, שרשרת מזון ומארג מזון (השפעות הדדיות)" },
      { id: "203.2", title: "פירמידה אקולוגית: אובדן אנרגייה כחום וביומסה" },
    ],
  },
  {
    id: 204,
    courseId: "ecology",
    stage: "ecology",
    title: "יחסי גומלין ודינמיקה של אוכלוסיות",
    shortTitle: "יחסי גומלין",
    focusTopics: ["טריפה", "תחרות (אי-דחיקה תחרותית)", "סימביוזה (הדדיות, טפילות, קומנסליזם)", "גודל אוכלוסייה"],
    subchapters: [
      { id: "204.1", title: "תחרות תוך-מינית ובין-מינית, טריפה ויחסי טורף-נטרף" },
      { id: "204.2", title: "סימביוזה: הדדיות (ליכן/ריזוביום), קומנסליזם וטפילות" },
    ],
  },
  {
    id: 205,
    courseId: "ecology",
    stage: "ecology",
    title: "מחזורי חומרים בטבע (פחמן וחנקן)",
    shortTitle: "מחזורי חומרים",
    focusTopics: ["חיידקים מפרקים", "מחזור הפחמן", "חיידקים קושרי חנקן", "שימור חומר מול זרימת אנרגייה"],
    subchapters: [
      { id: "205.1", title: "מחזור הפחמן: קישור בין פוטוסינתזה, נשימה ובעירה" },
      { id: "205.2", title: "מחזור החנקן ותפקיד המפרקים וחיידקי ריזוביום" },
    ],
  },
  {
    id: 206,
    courseId: "ecology",
    stage: "ecology",
    title: "מעורבות האדם בסביבה וקיימות",
    shortTitle: "האדם והסביבה",
    focusTopics: ["אפקט החממה", "החמצת אוקיינוסים", "הדברה ביולוגית מול כימית", "מינים פולשים ושימור מגוון ביולוגי"],
    subchapters: [
      { id: "206.1", title: "אפקט החממה המוגבר, זיהום והצטברות ביולוגית במארג המזון" },
      { id: "206.2", title: "הדברה ביולוגית מול כימית, מינים פולשים ושמירת המגוון הביולוגי" },
    ],
  },

  // =========================================================================
  // COURSE 4A: העמקה — בקרה על ביטוי גנים והנדסה גנטית (Units 301–303)
  // =========================================================================
  {
    id: 301,
    courseId: "deepening",
    deepeningTrackId: "gene_regulation",
    stage: "deepening",
    title: "בקרת ביטוי גנים בפרוקריוטים (אופרון הלקטוז)",
    shortTitle: "אופרון הלקטוז",
    focusTopics: ["מבנה האופרון", "דכאן ומשרן", "גלוקוז ולקטוז", "חסכוניות באנרגייה"],
    subchapters: [
      { id: "301.1", title: "מודל אופרון הלקטוז ב-E. coli (מקדם, מפעיל, גנים מבניים, דכאן)" },
      { id: "301.2", title: "מצבים אפשריים: בנוכחות לקטוז וגלוקוז ומוטציות רגולטוריות" },
    ],
  },
  {
    id: 302,
    courseId: "deepening",
    deepeningTrackId: "gene_regulation",
    stage: "deepening",
    title: "בקרת ביטוי גנים באאוקריוטים והתמיינות",
    shortTitle: "בקרה אאוקריוטית",
    focusTopics: ["אריזת כרומטין", "שחבור חלופי (אינטרונים ואקסונים)", "השתקת גנים ב-RNA", "גורמי שעתוק"],
    subchapters: [
      { id: "302.1", title: "רמות בקרה באאוקריוטים: גורמי שעתוק, אינטרונים ושחבור חלופי" },
      { id: "302.2", title: "השתקת גנים ברמת ה-mRNA (RNA מונע תרגום) ואפיגנטיקה בסיסית" },
    ],
  },
  {
    id: 303,
    courseId: "deepening",
    deepeningTrackId: "gene_regulation",
    stage: "deepening",
    title: "הנדסה גנטית, תאי גזע ויישומים רפואיים",
    shortTitle: "הנדסה גנטית מתקדמת",
    focusTopics: ["אנזימי הגבלה ופלסמידים", "DNA רקומביננטי", "PCR ו-CRISPR", "תאי גזע עובריים ומושרים"],
    subchapters: [
      { id: "303.1", title: "שיבוט גן באמצעות פלסמיד, אנזימי הגבלה וגן בורר (עמידות לאנטיביוטיקה)" },
      { id: "303.2", title: "תאי גזע, PCR ויישומי CRISPR ברפואה ובחקלאות" },
    ],
  },

  // =========================================================================
  // COURSE 4B: העמקה — חיידקים ונגיפים בגוף האדם (Units 311–313)
  // =========================================================================
  {
    id: 311,
    courseId: "deepening",
    deepeningTrackId: "microbes",
    stage: "deepening",
    title: "ביולוגיה של חיידקים ועקומת גידול",
    shortTitle: "גידול חיידקים",
    focusTopics: ["שחלוף, טרנספורמציה וקונג׳וגציה", "עקומת גידול (שהייה, לוגריתמית, עמידה, תמותה)", "מיקרוביום"],
    subchapters: [
      { id: "311.1", title: "מבנה החיידק, עקומת הגידול האופיינית במצע סגור והגורם המגביל" },
      { id: "311.2", title: "מיקרוביום האדם (חיידקים מועילים במעי) ומנגנוני שונות בחיידקים" },
    ],
  },
  {
    id: 312,
    courseId: "deepening",
    deepeningTrackId: "microbes",
    stage: "deepening",
    title: "אנטיביוטיקה והתפתחות עמידות (ברירה טבעית)",
    shortTitle: "אנטיביוטיקה ועמידות",
    focusTopics: ["מנגנוני פעולה של אנטיביוטיקה", "פניצילין ודופן החיידק", "עמידות אבולוציונית", "שימוש מושכל"],
    subchapters: [
      { id: "312.1", title: "מנגנוני פגיעה סלקטיביים בחיידקים (דופן, ריבוזום 70S) וללא פגיעה באאוקריוט" },
      { id: "312.2", title: "מוטציות קיימות וברירה טבעית להתפתחות זנים עמידים לאנטיביוטיקה" },
    ],
  },
  {
    id: 313,
    courseId: "deepening",
    deepeningTrackId: "microbes",
    stage: "deepening",
    title: "נגיפים (וירוסים), HIV, חיסונים ובקטריופאג׳ים",
    shortTitle: "נגיפים וחיסונים",
    focusTopics: ["מבנה הנגיף", "מסלול ליטי וליזוגני", "רטרו-וירוסים (רוורס טרנסקריפטאז)", "ספציפיות למאכסן"],
    subchapters: [
      { id: "313.1", title: "הנגיף כטפיל תוך-תאי מוחלט: מחזור ליטי וליזוגני בבקטריופאג׳ים" },
      { id: "313.2", title: "נגיפים אנימליים, HIV (רטרו-וירוס), אנטיביוטיקה מול חיסונים" },
    ],
  },

  // =========================================================================
  // COURSE 4C: העמקה — פיזיולוגיה השוואתית (Units 321–323)
  // =========================================================================
  {
    id: 321,
    courseId: "deepening",
    deepeningTrackId: "comparative_physiology",
    stage: "deepening",
    title: "מעבר מהים ליבשה: יחס שטח פנים ומערכות הובלה",
    shortTitle: "הובלה השוואתית",
    focusTopics: ["חד-תאיים מול רב-תאיים", "לב דו-מדורי, תלת-מדורי וארבע-מדורי", "מחזור דם יחיד וכפול"],
    subchapters: [
      { id: "321.1", title: "מדיפוזיה בחד-תאיים לפיתוח מערכת הובלה סגורה/פתוחה ברב-תאיים" },
      { id: "321.2", title: "השוואת הלב ומחזור הדם מדגים (2 מדורים) דרך דו-חיים/זוחלים לעופות ויונקים (4 מדורים)" },
    ],
  },
  {
    id: 322,
    courseId: "deepening",
    deepeningTrackId: "comparative_physiology",
    stage: "deepening",
    title: "נשימה והפרשה בבעלי חיים (מים ליבשה)",
    shortTitle: "נשימה והפרשה",
    focusTopics: ["זימים במים (זרימה נגדית)", "טרכיאות בחרקים", "ריאות והגדלת שטח פנים", "אמוניה, שתנן וחומצת שתן"],
    subchapters: [
      { id: "322.1", title: "אבולוציה של איברי נשימה: עור לח, זימים, טרכיאות וריאות של בעלי חיים" },
      { id: "322.2", title: "הפרשת פסולת חנקנית והקשר לזמינות מים: אמוניה, שתנן וחומצת שתן" },
    ],
  },
  {
    id: 323,
    courseId: "deepening",
    deepeningTrackId: "comparative_physiology",
    stage: "deepening",
    title: "וויסות חום ורבייה השוואתית ביבשה",
    shortTitle: "תרמורגולציה ורבייה",
    focusTopics: ["אנדותרמים מול אקטותרמים", "הפריה חיצונית מול פנימית", "ביצה קליפתית לעומת רחם ושליה"],
    subchapters: [
      { id: "323.1", title: "יתרונות וחסרונות של אקטותרמים מול אנדותרמים והתנהגות תרמורגולטורית" },
      { id: "323.2", title: "מעבר מהפריה חיצונית במים להפריה פנימית, ביצה קליפתית והשליה ביונקים" },
    ],
  },
];

export const LEGACY_UNIT_MAP: Record<number, number> = {
  13: 101,
  14: 201,
  15: 301,
};

export const LEGACY_SUBCHAPTER_MAP: Record<string, string> = {
  "13.1": "102.1",
  "13.2": "103.2",
  "13.3": "104.3",
  "13.4": "105.2",
  "13.5": "107.2",
  "14.1": "201.1",
  "14.2": "203.2",
  "14.3": "204.2",
  "14.4": "206.1",
  "15.1": "301.1",
  "15.2": "312.1",
  "15.3": "321.1",
};

export function getDeepeningUnitIds(track: DeepeningTrackId): number[] {
  if (track === "microbes") return [311, 312, 313];
  if (track === "comparative_physiology") return [321, 322, 323];
  return [301, 302, 303];
}

export function getOrderedCourses(config?: Partial<CurriculumConfig> | null): CurriculumCourse[] {
  const order: CourseId[] =
    Array.isArray(config?.courseOrder) && config.courseOrder.length > 0
      ? config.courseOrder.filter((c): c is CourseId =>
          ["cell", "human", "ecology", "deepening"].includes(String(c))
        )
      : [...DEFAULT_CURRICULUM_CONFIG.courseOrder];

  // Ensure all 4 courses are present once
  for (const id of DEFAULT_CURRICULUM_CONFIG.courseOrder) {
    if (!order.includes(id)) order.push(id);
  }

  const selectedDeepening: DeepeningTrackId = config?.selectedDeepening || DEFAULT_CURRICULUM_CONFIG.selectedDeepening;

  return order.map((id) => {
    const base = CORE_AND_DEEPENING_COURSES.find((c) => c.id === id) || CORE_AND_DEEPENING_COURSES[0];
    if (base.id === "deepening") {
      return {
        ...base,
        unitIds: getDeepeningUnitIds(selectedDeepening),
        description: `הנושא הנבחר: ${DEEPENING_TRACK_LABELS[selectedDeepening]} (${getDeepeningUnitIds(selectedDeepening).join("–")})`,
      };
    }
    return base;
  });
}

export function getOrderedUnits(config?: Partial<CurriculumConfig> | null): CurriculumUnit[] {
  const courses = getOrderedCourses(config);
  const selectedDeepening: DeepeningTrackId = config?.selectedDeepening || DEFAULT_CURRICULUM_CONFIG.selectedDeepening;
  const units: CurriculumUnit[] = [];
  for (const c of courses) {
    for (const u of CAMPUS_IL_UNITS) {
      if (u.courseId !== c.id) continue;
      if (u.courseId === "deepening" && u.deepeningTrackId && u.deepeningTrackId !== selectedDeepening) {
        continue;
      }
      units.push(u);
    }
  }
  return units;
}

export function getValidUnitIds(config?: Partial<CurriculumConfig> | null): number[] {
  if (config) {
    return getOrderedUnits(config).map((u) => u.id);
  }
  // All defined units in syllabus
  return CAMPUS_IL_UNITS.map((u) => u.id);
}

export function getCourseForUnit(unitId: number): CurriculumCourse | undefined {
  const mappedId = LEGACY_UNIT_MAP[unitId] ?? unitId;
  const u = CAMPUS_IL_UNITS.find((unit) => unit.id === mappedId);
  if (!u) return undefined;
  return CORE_AND_DEEPENING_COURSES.find((c) => c.id === u.courseId);
}

export function getUnitById(id: number): CurriculumUnit | undefined {
  const mappedId = LEGACY_UNIT_MAP[id] ?? id;
  return CAMPUS_IL_UNITS.find((u) => u.id === mappedId);
}

export function getSubchapterById(
  subId: string
): { unit: CurriculumUnit; subchapter: CurriculumSubchapter } | undefined {
  const mappedSub = LEGACY_SUBCHAPTER_MAP[subId] ?? subId;
  for (const u of CAMPUS_IL_UNITS) {
    const sc = u.subchapters.find((s) => s.id === mappedSub);
    if (sc) return { unit: u, subchapter: sc };
  }
  return undefined;
}

export interface StageMatchResult {
  unit: Pick<CurriculumUnit, "id" | "courseId" | "title" | "shortTitle" | "subchapters">;
  subchapter: CurriculumSubchapter;
  matchedBy: "subchapter" | "unit";
}

/**
 * Resolves a student's free-text stage input (e.g. "3.4", "תת-פרק 3.4", "102.1", "פרק 3")
 * against the curriculum units. Returns null if the student entered a custom non-curriculum stage.
 */
export function resolveStageMatch(
  rawText: string,
  units: Array<Pick<CurriculumUnit, "id" | "courseId" | "title" | "shortTitle" | "subchapters">> = CAMPUS_IL_UNITS
): StageMatchResult | null {
  const cleaned = String(rawText || "").trim();
  if (!cleaned) return null;

  // Normalize common decimal separators (e.g. "3,4" -> "3.4")
  const normalized = cleaned.replace(/(\d)\s*[,:/]\s*(\d)/g, "$1.$2");

  // 1. Exact subchapter ID match (e.g. "3.4" or "101.2")
  const mappedExact = LEGACY_SUBCHAPTER_MAP[normalized] ?? normalized;
  for (const u of units) {
    const sc = u.subchapters.find((s) => s.id === mappedExact);
    if (sc) return { unit: u, subchapter: sc, matchedBy: "subchapter" };
  }

  // 2. Embedded subchapter token inside text (e.g. "תת פרק 3.4 - פלזמוליזה")
  const subToken = normalized.match(/\b(\d{1,3}\.\d{1,2})\b/);
  if (subToken) {
    const mappedToken = LEGACY_SUBCHAPTER_MAP[subToken[1]] ?? subToken[1];
    for (const u of units) {
      const sc = u.subchapters.find((s) => s.id === mappedToken);
      if (sc) return { unit: u, subchapter: sc, matchedBy: "subchapter" };
    }
  }

  // 3. Unit number match (e.g. "3", "פרק 3", "יחידה 3")
  const unitOnly = normalized.match(/^(?:פרק|יחידה|שלב|unit)?\s*(\d{1,3})$/i);
  if (unitOnly) {
    const rawNum = Number(unitOnly[1]);
    const mappedUnitId = LEGACY_UNIT_MAP[rawNum] ?? rawNum;
    const foundUnit = units.find((u) => u.id === mappedUnitId);
    if (foundUnit && foundUnit.subchapters.length > 0) {
      return { unit: foundUnit, subchapter: foundUnit.subchapters[0], matchedBy: "unit" };
    }
  }

  return null;
}

export function buildDynamicScheduleFromOrder(
  config?: Partial<CurriculumConfig> | null,
  existingSchedule?: ScheduleMilestone[]
): ScheduleMilestone[] {
  const ordered = getOrderedCourses(config);
  const prevById = new Map<string, string[]>();
  if (Array.isArray(existingSchedule)) {
    for (const m of existingSchedule) {
      prevById.set(m.id, Array.isArray(m.completedBy) ? m.completedBy : []);
    }
  }

  const milestones: ScheduleMilestone[] = [];
  const timeWindows: Array<{ hebrewMonth: string; hint: string }> = [
    { hebrewMonth: "חשוון–טבת תשפ״ז", hint: "ישיבת נהורא • שלב פתיחה (שנה מעוברת)" },
    { hebrewMonth: "שבט–תמוז תשפ״ז (אדר א׳ + ב׳)", hint: "ישיבת נהורא • קורס ליבה שני" },
    { hebrewMonth: "אב תשפ״ז – טבת תשפ״ח", hint: "ישיבת נהורא • קורס ליבה שלישי" },
    { hebrewMonth: "שבט–ניסן תשפ״ח", hint: "ישיבת נהורא • פרק העמקה והשלמות" },
  ];

  let windowIdx = 0;
  for (const c of ordered) {
    if (c.id === "cell") {
      milestones.push({
        id: "nehora-v3-cell-a",
        courseId: "cell",
        hebrewMonth: "חשוון–כסלו תשפ״ז",
        gregorianHint: "ישיבת נהורא • שלב 1 (בסיס התא)",
        goal: "התא חלק א׳ (יחידות 1–4): מבנה התא, חומרים בתא, קרום התא ואנזימים.",
        unitIds: [1, 2, 3, 4],
        completedBy: prevById.get("nehora-v3-cell-a") ?? ["דוד מזרחי", "דוד לאלו", "ישי מנצר", "יהודה קפלן"],
      });
      milestones.push({
        id: "nehora-v3-cell-b",
        courseId: "cell",
        hebrewMonth: "טבת–שבט תשפ״ז",
        gregorianHint: "ישיבת נהורא • שלב 2 (השלמת התא)",
        goal: "התא חלק ב׳ (יחידות 5–12): נשימה תאית, פוטוסינתזה, DNA, תורשה ומתכונת סיכום 'התא'.",
        unitIds: [5, 6, 7, 8, 9, 10, 11, 12],
        completedBy: prevById.get("nehora-v3-cell-b") ?? [],
      });
    } else if (c.id === "human") {
      const tw = timeWindows[Math.min(windowIdx, timeWindows.length - 1)];
      milestones.push({
        id: "nehora-v3-human",
        courseId: "human",
        hebrewMonth: tw.hebrewMonth,
        gregorianHint: `${tw.hint} (101–108)`,
        goal: "גוף האדם בדגש הומאוסטזיס (8 יחידות): לב, נשימה, עיכול, כליה, הורמונים, חיסון ועצבים.",
        unitIds: [101, 102, 103, 104, 105, 106, 107, 108],
        completedBy:
          prevById.get("nehora-v3-human") ??
          prevById.get("nehora-v3-human-bagrut") ??
          [],
      });
    } else if (c.id === "ecology") {
      const tw = timeWindows[Math.min(windowIdx, timeWindows.length - 1)];
      milestones.push({
        id: "nehora-v3-ecology",
        courseId: "ecology",
        hebrewMonth: tw.hebrewMonth,
        gregorianHint: `${tw.hint} (201–206)`,
        goal: "קורס אקולוגיה המלא (6 יחידות): א-ביוטי/ביוטי, התאמות, יחסי גומלין, מארג מזון, מחזורים וקיימות.",
        unitIds: [201, 202, 203, 204, 205, 206],
        completedBy: prevById.get("nehora-v3-ecology") ?? [],
      });
    } else if (c.id === "deepening") {
      const tw = timeWindows[Math.min(windowIdx, timeWindows.length - 1)];
      const trackLabel = DEEPENING_TRACK_LABELS[config?.selectedDeepening || "gene_regulation"];
      const trackUnits = getDeepeningUnitIds(config?.selectedDeepening || "gene_regulation");
      milestones.push({
        id: "nehora-v3-deepening",
        courseId: "deepening",
        hebrewMonth: tw.hebrewMonth,
        gregorianHint: `${tw.hint} (${trackUnits.join("–")})`,
        goal: `נושא העמקה (${trackLabel}): שליטה ב-15 נקודות פרק ד׳ בבחינה העיונית.`,
        unitIds: trackUnits,
        completedBy: prevById.get("nehora-v3-deepening") ?? [],
      });
    }
    windowIdx += 1;
  }

  // Bagrut marathon + Lab 043386 always sit at the end
  milestones.push({
    id: "nehora-v3-bagrut-marathon",
    hebrewMonth: "אייר–סיוון תשפ״ח (כיתה י״א)",
    gregorianHint: "ישיבת נהורא • מרתון בגרות 043381",
    goal: "מרתון שאלוני 043381 (2018–2024), תרגול פרק ג׳ (אנסינים) ומבחני GuyAI עד הבגרות העיונית.",
    unitIds: getOrderedUnits(config).map((u) => u.id),
    completedBy: prevById.get("nehora-v3-bagrut-marathon") ?? [],
  });

  milestones.push({
    id: "nehora-v3-lab-grade12",
    hebrewMonth: "תשפ״ט (כיתה י״ב)",
    gregorianHint: "ישיבת נהורא • בגרות מעבדה 043386 + ביוחקר",
    goal: "בחינת מעבדה מעשית (15% — אוסמוזה, אנזימים, פוטוסינתזה ואקסל) והשלמת הביוחקר (30%).",
    unitIds: [2, 3, 4, 6],
    completedBy: prevById.get("nehora-v3-lab-grade12") ?? [],
  });

  return milestones;
}

export const DEFAULT_SCHEDULE_5787: ScheduleMilestone[] = buildDynamicScheduleFromOrder(
  DEFAULT_CURRICULUM_CONFIG
);

export const PLAYERS = ["דוד מזרחי", "דוד לאלו", "ישי מנצר", "יהודה קפלן"];
export const DEFAULT_PLAYER = PLAYERS[0];

export function normalizePlayer(name: unknown, allowedPlayers?: string[]): string {
  const list = allowedPlayers && allowedPlayers.length > 0 ? allowedPlayers : PLAYERS;
  const n = typeof name === "string" ? name.trim() : "";
  return list.includes(n) ? n : list[0];
}
