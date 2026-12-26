/**
 * Smart Instant Local Rubric X-Ray Grader (no Puter, no API key, zero latency).
 * Evaluates open Bagrut 043381 answers using Cause -> Mechanism -> Result structure,
 * expected rubric concepts, and command-verb phrasing.
 * Users can still optionally trigger AI deep review when an AI engine is available.
 */

export interface LocalXRayStep {
  found: boolean;
  quote: string;
  feedback: string;
}

export interface LocalXRayResult {
  score: number;
  verdict: string;
  xray: {
    cause: LocalXRayStep;
    mechanism: LocalXRayStep;
    result: LocalXRayStep;
  };
  hitKeywords: string[];
  missingLinks: string[];
  modelAnswer: string;
  feedback: string;
  modelUsed: string;
  isLocalRubric: true;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

function findBestSentence(sentences: string[], rx: RegExp, used: Set<string>): string {
  const unique = sentences.find((s) => !used.has(s) && rx.test(s));
  if (unique) {
    used.add(unique);
    return unique;
  }
  return "";
}

function matchesConcept(answerLower: string, concept: string): boolean {
  const clean = concept.toLowerCase().trim();
  if (!clean) return false;
  if (answerLower.includes(clean)) return true;

  const tokens = clean
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  if (tokens.length === 0) return false;
  const hits = tokens.filter(
    (tok) => answerLower.includes(tok) || (tok.length >= 5 && answerLower.includes(tok.slice(0, 4)))
  );
  return hits.length >= Math.max(1, Math.ceil(tokens.length * 0.45));
}

export function evaluateAnswerLocally(params: {
  question: string;
  studentAnswer: string;
  expectedConcepts?: string[];
  researchContext?: string;
}): LocalXRayResult {
  const answer = params.studentAnswer.trim();
  const answerLower = answer.toLowerCase();
  const sentences = splitSentences(answer);
  const concepts = (params.expectedConcepts || []).filter((c) => c.trim().length > 0);

  const causeRx = /כאשר|בעקבות|בגלל|עקב|עלייה ב|ירידה ב|שינוי ב|מוטציה|נוכחות|מחסור|חימום|קירור|העלאת|הורדת|הוספת|סגירת|פתיחת|חשיפה|הזרקה|השתלה|ריכוז/;
  const mechRx = /גורם ל|מוביל ל|מביא ל|כתוצאה מ|מעכב|מזרז|דנטורציה|דיפוזיה|אוסמוזה|העברה פעילה|משאב|שכפול|תעתוק|תרגום|ביטוי גנים|אנזים|אתר פעיל|סובסטרט|קרום בררני|פוספוליפיד|מיטוכונדרי|כלורופלסט|ריבוזום|ATP|RNA|DNA|דופמין|הורמון|קולטן|פיוניות|מיוזה|מיטוזה|שחלוף|קודומיננט|תאחיזה|הומאוסטזיס|משוב/;
  const resultRx = /לכן|ולכן|בהתאם|כתוצאה מכך|קצב|יורד|עולה|נעצר|נפגע|משתפר|מתקבל|נוצר|נפלט|נקלט|כמות|ריכוז|שינוי|תפקוד|ריפוי|סיכוי|שכיחות|הפרש/;

  const causeFound = causeRx.test(answer) || answer.length >= 40;
  const mechFound = mechRx.test(answer);
  const resultFound = resultRx.test(answer);

  const usedQuotes = new Set<string>();
  const causeQuote =
    findBestSentence(sentences, causeRx, usedQuotes) ||
    (causeFound && sentences[0] && !usedQuotes.has(sentences[0])
      ? (usedQuotes.add(sentences[0]), sentences[0])
      : "");
  const mechQuote = findBestSentence(sentences, mechRx, usedQuotes);
  const resultQuote = findBestSentence(sentences, resultRx, usedQuotes);

  const hitKeywords: string[] = [];
  const missingLinks: string[] = [];

  for (const c of concepts) {
    if (matchesConcept(answerLower, c)) hitKeywords.push(c);
    else missingLinks.push(c);
  }

  // Weighted rubric score:
  // - 55 pts from expected rubric concepts (if present) or depth heuristic
  // - 35 pts from Cause -> Mechanism -> Result logical chain
  // - 10 pts from clarity / length / Bagrut phrasing
  const conceptRatio = concepts.length > 0 ? hitKeywords.length / concepts.length : Math.min(1, answer.length / 180);
  const conceptPts = Math.round(conceptRatio * 55);

  const causalPts = (causeFound ? 10 : 0) + (mechFound ? 15 : 0) + (resultFound ? 10 : 0);

  const wordCount = answer.split(/\s+/).filter(Boolean).length;
  const phrasingPts = wordCount >= 28 ? 10 : wordCount >= 16 ? 7 : wordCount >= 8 ? 4 : 1;

  const rawScore = Math.max(0, Math.min(100, conceptPts + causalPts + phrasingPts));

  const missingSteps: string[] = [];
  if (!causeFound) missingSteps.push("גורם פותח ברור (מה השתנה / מה הגירוי)");
  if (!mechFound) missingSteps.push("מנגנון ביולוגי (תהליך תאי, מולקולרי או ניסויי)");
  if (!resultFound) missingSteps.push("תוצאה ומסקנה מקשרת (לכן... / קצב התהליך עולה/יורד...)");

  const verdict =
    rawScore >= 85
      ? "תשובה מצוינת ומבוססת מחוון!"
      : rawScore >= 65
        ? "בסיס טוב — הוספת 1–2 מושגי מחוון תקפיץ לציון מלא."
        : rawScore >= 40
          ? "כיוון התחלתי נכון — חסרים שלבים במנגנון או מושגי חובה."
          : "תשובה קצרה או חלקית מדי — מומלץ לבנות לפי גורם ← מנגנון ← תוצאה.";

  const feedbackParts: string[] = [
    `בדיקת מחוון מיידית (ללא תלות בחיבור AI): זוהו ${hitKeywords.length} מתוך ${concepts.length || "—"} מושגי מפתח.`,
  ];
  if (missingSteps.length > 0) {
    feedbackParts.push(`כדי להגיע ל-100, כדאי לחזק את: ${missingSteps.join("; ")}.`);
  }
  if (missingLinks.length > 0) {
    feedbackParts.push(`מושגי מחוון שכדאי לשלב במפורש בתשובה: ${missingLinks.slice(0, 5).join(", ")}.`);
  }
  if (/הסבר|נמק/.test(params.question) && !/כי |מפני ש|משום ש|לכן |מוביל ל|גורם ל/.test(answer)) {
    feedbackParts.push('שים לב לפועל הבגרות "הסבר / נמק" — חובה לכלול מילות קישור של סיבה ותוצאה (כי / לכן / מוביל ל...).');
  }
  if (/השווה/.test(params.question) && !/לעומת|בעוד ש|אילו|בשניהם|שונה|דומה/.test(answer)) {
    feedbackParts.push('בשאלת "השווה" חובה לציין קריטריון השוואה משותף ולהשתמש במילות קישור כמו "לעומת" / "בעוד ש..." / "בשניהם".');
  }

  const modelOutline =
    concepts.length > 0
      ? `שלד תשובת מופת (לפי מחוון 043381):\n1. גורם: פתיחה בהתייחסות ישירה לנתוני השאלה.\n2. מנגנון ביולוגי: שילוב מפורש של — ${concepts.join(", ")}.\n3. תוצאה ומסקנה: קישור ישיר לשאלה ("לכן...").${params.researchContext ? "\n4. עיגון במחקר: הפניה למספרים/עקומות מגרף הניסוי." : ""}`
      : `שלד תשובת מופת: פתח בגורם שהשתנה, הסבר את המנגנון הביולוגי המלא (אברון/אנזים/קרום/גן), וסיים בתוצאה מנומקת.`;

  return {
    score: rawScore,
    verdict,
    xray: {
      cause: {
        found: causeFound,
        quote: causeQuote,
        feedback: causeFound
          ? "זוהה גורם פותח / תנאי מוצא ברור בתשובה."
          : 'חסר גורם פותח — ציין במפורש "כאשר / בעקבות / עקב..." מה השתנה.',
      },
      mechanism: {
        found: mechFound,
        quote: mechQuote,
        feedback: mechFound
          ? "זוהה הסבר מנגנוני-ביולוגי בתשובה."
          : "חסר המנגנון הביולוגי (מה קורה בתוך התא / באנזים / בקרום / ברמת ה-DNA).",
      },
      result: {
        found: resultFound,
        quote: resultQuote,
        feedback: resultFound
          ? "זוהתה תוצאה או מסקנה ברורה."
          : 'חסרה שורת סיכום ותוצאה — הוסף "לכן קצב התהליך / הכמות...".',
      },
    },
    hitKeywords,
    missingLinks,
    modelAnswer: modelOutline,
    feedback: feedbackParts.join(" "),
    modelUsed: "בודק מחוון מקומי מיידי (X-Ray)",
    isLocalRubric: true,
  };
}
