import { NextRequest, NextResponse } from "next/server";
import { withAiBridge } from "@/lib/ai-bridge";
import fs from "fs";
import { readDbAsync, resolveStoredPath, StoredExam, updateDbAsync } from "@/lib/db";
import { mergeWithBundledExams } from "@/lib/bundled-exams";
import { CAMPUS_IL_UNITS } from "@/lib/curriculum";
import {
  findQuestionText,
  isValidAiExamOutput,
  resolveExamTextIndex,
  resolveRubricText,
} from "@/lib/exam-texts";
import { ACADEMIC_GUARDRAIL, callGemini, GeminiContentPart, GeminiMessage } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 180;

function imagePartIfNeeded(exam: StoredExam, rubric = false): GeminiContentPart | null {
  const mime = rubric ? exam.rubricMime : exam.mimeType;
  if (mime && !mime.startsWith("image/")) return null;
  const stored = rubric ? exam.rubricFilename : exam.storedFilename;
  if (!stored || stored.startsWith("bundled:")) return null;
  const p = resolveStoredPath("exams", stored);
  if (!fs.existsSync(p)) return null;
  return {
    inlineData: {
      mimeType: mime || "image/png",
      data: fs.readFileSync(p).toString("base64"),
    },
  };
}

export async function POST(req: NextRequest) {
  const bridgeBody = await req.clone().json().catch(() => null);
  return withAiBridge(bridgeBody, () => handlePost(req));
}

async function handlePost(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json();
    const action = String(body.action || "");
    const db = await readDbAsync();
    const exam = mergeWithBundledExams(db.exams).find((e) => e.id === body.examId);
    if (!exam) return NextResponse.json({ error: "הבגרות לא נמצאה." }, { status: 404 });

    // Clear cached analysis/solution on request
    if (action === "clear_cache") {
      await updateDbAsync((d) => {
        const target = d.exams.find((x) => x.id === exam.id);
        if (target) {
          delete target.analysis;
          delete target.solution;
          delete target.questionsExtract;
          delete target.perQuestion;
        }
      });
      return NextResponse.json({ ok: true });
    }

    // Extract clean UTF-8 Hebrew text for PDFs (zero MIME errors across Puter, Groq, Gemini!)
    const textIndex = await resolveExamTextIndex(exam);
    const imgFallback = textIndex ? null : imagePartIfNeeded(exam);

    if (!textIndex && !imgFallback) {
      return NextResponse.json({ error: "לא ניתן לחלץ את תוכן קובץ הבגרות." }, { status: 404 });
    }

    // ---- 1. EXAM ANALYSIS (topics / units / difficulty per question) ----
    if (action === "analyze") {
      const parts: GeminiContentPart[] = [];
      if (textIndex) {
        parts.push({
          text: `להלן הטקסט המלא שחולץ משאלון הבגרות "${exam.title}":\n\n${textIndex.fullText.slice(0, 48000)}`,
        });
      } else if (imgFallback) {
        parts.push(imgFallback);
      }

      parts.push({
        text: `נתח את שאלון הבגרות המצורף. החזר Markdown בעברית בלבד במבנה:
## פרטי השאלון (שנה, מועד אם מופיע, מספר שאלות, מבנה הניקוד)
## טבלה (Markdown): מס' שאלה | נושא מרכזי | יחידת קמפוס IL | סוג (גרף / ניסוי / טבלה / הסבר) | רמת קושי
חשוב: בעמודת היחידה השתמש **אך ורק** בממפה הבא (מספר ושם), ואם השאלה עוסקת בנושא שאינו מופיע בו כתוב "מחוץ לרשימה":
${CAMPUS_IL_UNITS.map((u) => `${u.id} = ${u.title}`).join("; ")}
## שאלות המתאימות לנושא התא (יחידות 1–12) ולגוף האדם (13) – רשימת מספרי שאלות
## נושאים לחזרה לפני שפותרים (עד 6 נקודות)
היה תמציתי ומדויק.`,
      });

      const ai = await callGemini({
        systemInstruction: `${ACADEMIC_GUARDRAIL}\nאתה מנתח שאלוני בגרות. הטקסט המלא של השאלון מסופק לך בהודעה — נתח אותו ישירות בלי לטעון שחסר קובץ.`,
        contents: [{ role: "user", parts }],
        thinkingBudget: 1024,
        maxOutputTokens: 8192,
        timeoutMs: 150000,
      });

      if (!isValidAiExamOutput(ai.text, 120)) {
        return NextResponse.json(
          { error: `תשובת ה-AI לניתוח לא הייתה תקינה ולא נשמרה למטמון. נסה מודל אחר בהגדרות. (${ai.text.slice(0, 120)})` },
          { status: 502 }
        );
      }

      await updateDbAsync((d) => {
        const e = d.exams.find((x) => x.id === exam.id);
        if (e) e.analysis = ai.text;
      });
      return NextResponse.json({ analysis: ai.text, modelUsed: ai.modelUsed });
    }

    // ---- 2. FULL OR SINGLE-QUESTION SOLUTION REVEAL ----
    if (action === "solution") {
      const specificQ = typeof body.question === "string" ? body.question.trim() : "";
      const rubricText = await resolveRubricText(exam);
      const rubricImg = rubricText ? null : imagePartIfNeeded(exam, true);

      if (specificQ && textIndex) {
        const qText = findQuestionText(textIndex, specificQ);
        if (!qText) {
          return NextResponse.json({ error: `לא מצאתי את שאלה "${specificQ}" בשאלון זה.` }, { status: 404 });
        }
        const parts: GeminiContentPart[] = [
          {
            text: `מתוך "${exam.title}", להלן הטקסט המלא של השאלה המבוקשת:\n\n${qText}${
              rubricText ? `\n\nמתוך המחוון הרשמי:\n${rubricText.slice(0, 18000)}` : ""
            }\n\nכתוב פתרון מלא ומדויק לפי מחוון בגרות 043381:
1. ציין בבירור את התשובה הנכונה (אם זו שאלה אמריקאית – הסבר גם מדוע כל מסיח שגוי).
2. לשאלה פתוחה – בנה תשובת מופת לפי גורם ← מנגנון ← תוצאה וציין מושגי חובה.`,
          },
        ];
        if (rubricImg) parts.push(rubricImg);
        const ai = await callGemini({
          systemInstruction: ACADEMIC_GUARDRAIL,
          contents: [{ role: "user", parts }],
          temperature: 0.25,
          maxOutputTokens: 4096,
        });
        if (!isValidAiExamOutput(ai.text, 60)) {
          return NextResponse.json({ error: "התקבלה תשובה לא תקינה מה-AI. נסה שוב." }, { status: 502 });
        }
        return NextResponse.json({ solution: ai.text, cached: false, modelUsed: ai.modelUsed });
      }

      if (exam.solution && isValidAiExamOutput(exam.solution, 120) && !body.refresh) {
        return NextResponse.json({ solution: exam.solution, cached: true });
      }

      const parts: GeminiContentPart[] = [];
      if (textIndex) {
        parts.push({
          text: `שאלון הבגרות "${exam.title}":\n\n${textIndex.fullText.slice(0, 48000)}`,
        });
      } else if (imgFallback) {
        parts.push(imgFallback);
      }
      if (rubricText) {
        parts.push({ text: `המחוון הרשמי:\n\n${rubricText.slice(0, 22000)}` });
      } else if (rubricImg) {
        parts.push(rubricImg);
      }
      parts.push({
        text: `פתור את שאלון הבגרות שלפניך${rubricText || rubricImg ? " בהסתמך על המחוון המצורף" : ""}.
לכל שאלה כתוב: תשובה מלאה בנוסח מחוון בגרות + הסבר תמציתי, ממוספר בדיוק לפי מספרי השאלות בשאלון. כתוב Markdown בעברית.`,
      });

      const ai = await callGemini({
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [{ role: "user", parts }],
        thinkingBudget: 2048,
        maxOutputTokens: 16000,
        timeoutMs: 170000,
      });

      if (!isValidAiExamOutput(ai.text, 120)) {
        return NextResponse.json(
          { error: `לא התקבל פתרון תקין (לא נשמר למטמון): ${ai.text.slice(0, 120)}` },
          { status: 502 }
        );
      }

      await updateDbAsync((d) => {
        const e = d.exams.find((x) => x.id === exam.id);
        if (e) e.solution = ai.text;
      });
      return NextResponse.json({ solution: ai.text, cached: false, modelUsed: ai.modelUsed });
    }

    // ---- 3. SOCRATIC HINT FOR SPECIFIC QUESTION (AUTO-AWARE OF QUESTION TEXT) ----
    if (action === "hint") {
      const question = String(body.question || "").trim();
      const message = String(body.message || "").trim();
      if (!question) return NextResponse.json({ error: "ציין את מספר השאלה/הסעיף." }, { status: 400 });

      const matchedQ = textIndex ? findQuestionText(textIndex, question) : null;
      const contextBlock = matchedQ
        ? `התלמיד עובד על ${question} מתוך "${exam.title}". להלן הנוסח המדויק מהשאלון:\n\n${matchedQ}`
        : textIndex
          ? `קטע רלוונטי מתוך "${exam.title}" (התלמיד שאל על "${question}"):\n\n${textIndex.fullText.slice(0, 18000)}`
          : `זהו שאלון "${exam.title}". התלמיד עובד על "${question}".`;

      const history: Array<{ role: string; text: string }> = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const firstParts: GeminiContentPart[] = imgFallback
        ? [imgFallback, { text: contextBlock }]
        : [{ text: contextBlock }];

      const contents: GeminiMessage[] = [
        { role: "user", parts: firstParts },
        { role: "model", parts: [{ text: "קראתי את נוסח השאלה במדויק. אכוון אותך בלי לגלות את התשובה. מה כבר חשבת לנסות?" }] },
        ...history.map((h) => ({
          role: (h.role === "assistant" ? "model" : "user") as "model" | "user",
          parts: [{ text: String(h.text || "") }],
        })),
        { role: "user", parts: [{ text: message || "תן לי רמז ראשון." }] },
      ];

      const ai = await callGemini({
        systemInstruction: `${ACADEMIC_GUARDRAIL}
אתה מורה סוקרטי. הנוסח המדויק של השאלה כבר סופק לך בשיחה — אל תבקש מהתלמיד להעתיק את השאלה ואל תטען שאינך רואה אותה!
כללים קשיחים:
- לעולם אל תגלה את התשובה הסופית או את האות הנכונה.
- תן רמז ממוקד אחד (עד 5 שורות): הצבע על פרט מפתח בשאלה/בגרף, הזכר את המושג הביולוגי, ושאל שאלה מכוונת קצרה.
- אם התלמיד כתב ניסיון תשובה – חזק מה נכון בו וכוון בעדינות למה שחסר.`,
        contents,
        temperature: 0.35,
        thinkingBudget: 1024,
        timeoutMs: 120000,
      });
      return NextResponse.json({ reply: ai.text, matchedQuestion: Boolean(matchedQ), modelUsed: ai.modelUsed });
    }

    // ---- 4. CHECK STUDENT'S ANSWER TO SPECIFIC EXAM QUESTION ----
    if (action === "check_answer") {
      const question = String(body.question || "").trim();
      const studentAnswer = String(body.studentAnswer || "").trim();
      if (!question || !studentAnswer) {
        return NextResponse.json({ error: "יש לציין מספר שאלה ולכתוב תשובה לבדיקה." }, { status: 400 });
      }
      const matchedQ = textIndex ? findQuestionText(textIndex, question) : null;
      const rubricText = await resolveRubricText(exam);

      const prompt = `בדוק את תשובת התלמיד לשאלה "${question}" מתוך "${exam.title}" לפי מחוון בגרות 5 יח"ל (043381):
${matchedQ ? `\nנוסח השאלה מהשאלון:\n${matchedQ}` : textIndex ? `\nטקסט השאלון:\n${textIndex.fullText.slice(0, 15000)}` : ""}
${rubricText ? `\nהנחיות מהמחוון:\n${rubricText.slice(0, 10000)}` : ""}

תשובת התלמיד:
${studentAnswer}

החזר משוב ברור ב-Markdown:
- **הערכת ניקוד משוערת (0–100%)**
- **מה נכון ומדויק בתשובה**
- **מה חסר / דורש חידוד לפי מחוון בגרות (רצף סיבתי ומושגי חובה)**
- **תשובת מופת מלאה להשוואה**`;

      const parts: GeminiContentPart[] = imgFallback ? [imgFallback, { text: prompt }] : [{ text: prompt }];
      const ai = await callGemini({
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [{ role: "user", parts }],
        temperature: 0.25,
      });
      return NextResponse.json({ feedback: ai.text, modelUsed: ai.modelUsed });
    }

    return NextResponse.json({ error: "פעולה לא מוכרת." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "שגיאת AI." }, { status: 500 });
  }
}
