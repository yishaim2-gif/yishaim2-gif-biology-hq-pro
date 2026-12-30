/**
 * Subtle, respectful biology & Yeshiva Easter eggs (v3.9.0).
 * Never interrupts active Bagrut simulators or blocks studying.
 */

export interface SecretSearchCard {
  id: string;
  keywords: string[];
  title: string;
  subtitle: string;
}

export const SECRET_SEARCH_CARDS: SecretSearchCard[] = [
  {
    id: "egg-atp",
    keywords: ["atp", "אטפ", "אנרגיה"],
    title: "⚡ סוד ביוכימי: ATP",
    subtitle: "מטבע האנרגיה של התא. לא נאגר, לא עובר בדם, ולא מכבד אשראי.",
  },
  {
    id: "egg-mito",
    keywords: ["מיטוכונדריון", "מיטוכונדריה"],
    title: "🔋 תחנת הכוח המפורסמת",
    subtitle: "תחנת הכוח של התא (והתשובה היחידה שכולם זוכרים גם מתוך שינה).",
  },
  {
    id: "egg-virus",
    keywords: ["וירוס", "נגיף"],
    title: "🤔 השאלה הנצחית",
    subtitle: "חי או דומם? תלוי את מי שואלים בבגרות (ובכל מקרה — לא תא!).",
  },
  {
    id: "egg-nehora",
    keywords: ["ישיבת נהורא", "נהורא"],
    title: "🏛️ מגמת ביולוגיה ישיבת נהורא",
    subtitle: "הכי טובים באוסמוזה ובחברותא!",
  },
  {
    id: "egg-stress",
    keywords: ["מבחן", "לחץ", "בגרות"],
    title: "🌬️ תזכורת הרגעה",
    subtitle: "נשימה עמוקה = הכנסת O₂ והוצאת CO₂. הגוף שלך כבר יודע ביולוגיה!",
  },
  {
    id: "egg-plants",
    keywords: ["צמחים", "צמח", "פוטוסינתזה"],
    title: "🌿 חידה ירוקה",
    subtitle: "למה צמחים לא צריכים מורה פרטי? כי הם מייצרים לעצמם את האור.",
  },
  {
    id: "egg-teacher",
    keywords: ["מורה", "רמז"],
    title: "🤫 רמז סודי לבגרות",
    subtitle: "ברוב השאלות בבגרות, התשובה מתחילה ב״ככל ש...״ ונגמרת ב״הומאוסטזיס״.",
  },
  {
    id: "egg-sleep",
    keywords: ["שינה", "עייף", "לישון"],
    title: "😴 אתחול מערכת",
    subtitle: "אפילו מערכת העצבים צריכה אתחול. 7 שעות שינה = ביצועים אופטימליים באנזימים.",
  },
  {
    id: "egg-bio",
    keywords: ["ביו", "ביולוגיה"],
    title: "🧬 המדע המיוחד",
    subtitle: "המדע היחיד שבו כפל וחילוק (מיטוזה) הם בעצם אותו הדבר.",
  },
  {
    id: "egg-lalu",
    keywords: ["לאלו", "דוד לאלו"],
    title: "🏅 תגלית מדעית: דוד לאלו",
    subtitle: "נמצא בריכוז מומסים אופטימלי להצלחה בבגרות 043381.",
  },
  {
    id: "egg-gefilte",
    keywords: ["גפילטע", "אוכל", "גפילטע פיש"],
    title: "🐟 תגלית בישיבת נהורא",
    subtitle: "גפילטע פיש הוא ה-ATP הרשמי של שבת בצהריים.",
  },
];

export function matchSecretSearchCards(query: string): SecretSearchCard[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return SECRET_SEARCH_CARDS.filter((card) =>
    card.keywords.some((kw) => q === kw || (q.length >= 3 && kw.includes(q)) || (kw.length >= 3 && q.includes(kw)))
  ).slice(0, 2);
}

export function isDavidLalu(playerName: string): boolean {
  const clean = playerName.trim();
  return clean === "דוד לאלו" || clean.includes("לאלו");
}

const DAVID_LALU_WELCOME_LINES = [
  "David, honestly — isn't gefilte fish amazing?",
  "Welcome back, David! Gefilte fish = solid protein, though Unit 2 is better for the Bagrut.",
  "David, ace this quiz and you've earned a warm slice of challah with schug!",
  "David, remember: feeling hungry at dinner is just homeostasis sending a friendly signal.",
  "Lab results are in, David — your enzyme mastery is higher than the carrot level in gefilte fish!",
];

export function getWelcomeEasterEgg(playerName: string, now: Date = new Date()): string | null {
  if (isDavidLalu(playerName)) {
    // Rotate warmly while keeping the requested Gefilte line prominent on first visit
    try {
      const k = "biohq_lalu_egg_idx";
      const idx = Number(sessionStorage.getItem(k) || "0") || 0;
      sessionStorage.setItem(k, String((idx + 1) % DAVID_LALU_WELCOME_LINES.length));
      return DAVID_LALU_WELCOME_LINES[idx % DAVID_LALU_WELCOME_LINES.length];
    } catch {
      return DAVID_LALU_WELCOME_LINES[0];
    }
  }

  const day = now.getDay(); // 5 = Friday
  const hour = now.getHours();
  if (day === 5 && hour >= 12 && hour < 19) {
    return "שבת שלום מראש! גם התא נח בשבת (שלב G₀) 🕯️";
  }
  if (hour >= 23 || hour < 5) {
    return "לומדים מאוחר? גם התא צריך מנוחה כדי לשמור על הומאוסטזיס 🌙";
  }
  return null;
}

export function getQuizPerfectMessage(playerName: string): string {
  if (isDavidLalu(playerName)) {
    return "Respect! Even the ribosomes stood up to applaud David — warm challah with schug earned! 🏆";
  }
  const pool = [
    "יישר כוח! האנזימים שלך עבדו בטמפרטורה האופטימלית 🏆",
    "שום דנטורציה לא תעצור אותך! 100% מושלם 🧬",
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getThirdWrongMessage(playerName: string): string {
  if (isDavidLalu(playerName)) {
    return "David, that's just a wording trap — you're still well outside the denaturation range! Even Darwin didn't nail it on try #1.";
  }
  return "אל דאגה, גם דרווין הכופר לא פגע בול בניסיון הראשון. בוא נסתכל על המוקש ביחד.";
}

export function getBreakDoneMessage(playerName: string): string {
  if (isDavidLalu(playerName)) {
    return "Approved break from the David Lalu Desk — 3 minutes up, +2 ATP for the soul!";
  }
  return "3 דקות עברו! קיבלת +2 ATP לנשמה ✨";
}
