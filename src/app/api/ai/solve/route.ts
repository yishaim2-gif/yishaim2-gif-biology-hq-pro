import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { withAiBridge } from "@/lib/ai-bridge";
import { readDbAsync, resolveStoredPath, updateDbAsync } from "@/lib/db";
import { CAMPUS_IL_UNITS, getSubchapterById, getUnitById } from "@/lib/curriculum";
import { getCellCourseContext } from "@/lib/cell-course-data";
import { extractPdfTextFromBuffer, resolveExamTextIndex } from "@/lib/exam-texts";
import {
  ACADEMIC_GUARDRAIL,
  callGemini,
  extractJsonFromAiText,
  GeminiContentPart,
} from "@/lib/gemini";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const bridgeBody = await req.clone().json().catch(() => null);
  return withAiBridge(bridgeBody, () => handlePost(req));
}

interface ExtractedQuestion {
  number: string;
  text: string;
  type: "mc" | "open";
  options?: string[];
}

function parseDataUrl(dataUrl?: string | null): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  return m ? { mimeType: m[1], data: m[2] } : null;
}

async function handlePost(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json();
    const action = typeof body?.action === "string" ? body.action : "";
    const db = await readDbAsync();

    // 1. EXTRACT QUESTIONS FROM EXAM (Stored examId text index OR uploaded PDF/image)
    if (action === "extract_exam_questions") {
      const examId = typeof body?.examId === "string" ? body.examId : "";
      const uploaded = parseDataUrl(body?.fileDataUrl);
      const refresh = Boolean(body?.refresh);
      const parts: GeminiContentPart[] = [];

      if (examId) {
        const exam = db.exams.find((e) => e.id === examId);
        if (!exam) return NextResponse.json({ error: "הבחינה לא נמצאה." }, { status: 404 });

        const idx = await resolveExamTextIndex(exam);
        if (idx && Object.keys(idx.questions).filter((k) => /^\d+$/.test(k)).length > 0 && !refresh) {
          // Instant deterministic zero-API extraction from pre-indexed PDF questions!
          const parsedQs: ExtractedQuestion[] = Object.entries(idx.questions)
            .filter(([k]) => /^\d+$/.test(k))
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(([num, rawBody]) => {
              const lines = rawBody.split("\n");
              const opts = lines.filter((l) => /^[אבגד]\.\s+/.test(l));
              const isMc = Number(num) <= 20 && opts.length >= 2;
              return {
                number: num,
                text: rawBody.replace(new RegExp(`^${num}\\.\\s*`), "").trim(),
                type: isMc ? "mc" : "open",
                options: isMc ? opts : undefined,
              };
            });
          return NextResponse.json({
            questions: parsedQs,
            perQuestion: exam.perQuestion || {},
            cached: true,
          });
        }

        if (exam.questionsExtract && exam.questionsExtract.length > 0 && !refresh) {
          return NextResponse.json({
            questions: exam.questionsExtract,
            perQuestion: exam.perQuestion || {},
            cached: true,
          });
        }

        if (idx) {
          parts.push({ text: `טקסט הבחינה "${exam.title}":\n\n${idx.fullText.slice(0, 42000)}` });
        } else {
          const filePath = resolveStoredPath("exams", exam.storedFilename);
          if (!fs.existsSync(filePath)) return NextResponse.json({ error: "קובץ הבחינה חסר." }, { status: 404 });
          parts.push({ inlineData: { mimeType: exam.mimeType || "image/png", data: fs.readFileSync(filePath).toString("base64") } });
        }
      } else if (uploaded) {
        if (uploaded.mimeType.includes("pdf")) {
          const bytes = new Uint8Array(Buffer.from(uploaded.data, "base64"));
          const idx = await extractPdfTextFromBuffer(bytes, "uploaded.pdf");
          parts.push({ text: `טקסט המבחן שהועלה:\n\n${idx.fullText.slice(0, 42000)}` });
        } else {
          parts.push({ inlineData: uploaded });
        }
      } else {
        return NextResponse.json({ error: "יש לבחור בחינה או להעלות קובץ PDF/תמונה." }, { status: 400 });
      }

      parts.push({
        text: `חלץ את השאלות מתוך המבחן/דף העבודה שלפניך (עד 25 שאלות עיקריות).
החזר אך ורק מערך JSON תקין במבנה:
[
  {
    "number": "1",
    "text": "נוסח השאלה המלא או תמצית ברורה",
    "type": "mc",
    "options": ["אפשרות א", "אפשרות ב", "אפשרות ג", "אפשרות ד"]
  }
]
לשאלות פתוחות הגדר "type": "open" והשמט את options.`,
      });

      const ai = await callGemini({
        systemInstruction: `${ACADEMIC_GUARDRAIL}\nחלץ שאלות במדויק מהטקסט/התמונה המצורפים בעברית.`,
        contents: [{ role: "user", parts }],
        jsonMode: true,
        temperature: 0.2,
        maxOutputTokens: 8192,
      });

      const raw = extractJsonFromAiText<unknown>(ai.text);
      const arr = Array.isArray(raw) ? raw : [];
      const questions: ExtractedQuestion[] = arr
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
        .map((x, idx): ExtractedQuestion => ({
          number: String(x.number || idx + 1).trim(),
          text: String(x.text || "").trim(),
          type: x.type === "open" ? "open" : "mc",
          options: Array.isArray(x.options) ? x.options.map((o) => String(o).trim()).filter(Boolean) : undefined,
        }))
        .filter((q) => q.text.length >= 4);

      if (questions.length === 0) {
        return NextResponse.json({ error: "לא הצלחנו לחלץ שאלות מהקובץ." }, { status: 422 });
      }

      if (examId) {
        await updateDbAsync((d) => {
          const target = d.exams.find((e) => e.id === examId);
          if (target) target.questionsExtract = questions;
        });
      }

      return NextResponse.json({ questions, modelUsed: ai.modelUsed });
    }

    // 2. SOLVE SINGLE QUESTION STEP-BY-STEP (GuyAI-style)
    if (action === "solve_single_question") {
      const examId = typeof body?.examId === "string" ? body.examId : "";
      const qNumber = String(body?.number || "1");
      const qText = typeof body?.text === "string" ? body.text.trim() : "";
      const qType = body?.type === "open" ? "open" : "mc";
      const options: string[] = Array.isArray(body?.options) ? body.options.map(String) : [];
      const refresh = Boolean(body?.refresh);

      if (!qText) return NextResponse.json({ error: "חסר נוסח שאלה." }, { status: 400 });

      if (examId && !refresh) {
        const existing = db.exams.find((e) => e.id === examId)?.perQuestion?.[qNumber];
        if (existing) return NextResponse.json({ solution: existing, cached: true });
      }

      const optText = options.length > 0 ? `\nאפשרויות:\n${options.map((o, i) => `${i + 1}. ${o}`).join("\n")}` : "";
      const prompt =
        qType === "mc"
          ? `פתור את שאלת הבגרות הבאה שלב אחר שלב בסגנון מחוון רשמי:\nשאלה ${qNumber}: ${qText}${optText}\n\n1. ציין בבירור מהי התשובה הנכונה.\n2. הסבר מדוע היא נכונה במונחי בגרות.\n3. פסול במשפט קצר כל אחד מהמסיחים האחרים.\n4. הוסף טיפ קצר לזכירה.`
          : `פתור את השאלה הפתוחה הבאה ברמת בגרות 5 יח"ל (שאלון 043381):\nשאלה ${qNumber}: ${qText}\n\n1. כתוב תשובת מופת מלאה ל-100 נקודות (גורם → מנגנון → תוצאה).\n2. פרט אילו מושגי חובה המחוון מחפש.\n3. ציין טעות נפוצה שכדאי להימנע ממנה.`;

      const ai = await callGemini({
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        jsonMode: false,
        temperature: 0.3,
      });

      if (examId) {
        await updateDbAsync((d) => {
          const target = d.exams.find((e) => e.id === examId);
          if (target) {
            target.perQuestion = { ...(target.perQuestion || {}), [qNumber]: ai.text };
          }
        });
      }

      return NextResponse.json({ solution: ai.text, modelUsed: ai.modelUsed });
    }

    // 3. GENERATE STUDY SUMMARY (GuyAI-style summary generator anchored to Campus IL Cell course)
    if (action === "generate_summary") {
      const rawPlayer =
        (typeof body?.playerName === "string" && body.playerName.trim()) ||
        (typeof body?.player === "string" && body.player.trim()) ||
        "";
      const targetPlayer = rawPlayer || db.settings.default_player || "דוד מזרחי";
      const savedStage = db.playerStages?.[targetPlayer];

      const explicitSub = typeof body?.subchapterId === "string" ? body.subchapterId.trim() : "";
      const rawUnitIds: number[] = Array.isArray(body?.unitIds)
        ? body.unitIds.map(Number).filter((n: number) => Boolean(getUnitById(n)))
        : [];

      const subObj = explicitSub ? getSubchapterById(explicitSub) : undefined;
      const chosenUnits: number[] =
        rawUnitIds.length > 0
          ? rawUnitIds
          : subObj
            ? [subObj.unit.id]
            : savedStage?.unitId && getUnitById(savedStage.unitId)
              ? [savedStage.unitId]
              : [4];

      const effectiveSubId =
        explicitSub ||
        (chosenUnits.length === 1 && savedStage?.unitId === chosenUnits[0] ? savedStage.subchapterId || "" : "");
      const effectiveSubObj = effectiveSubId ? getSubchapterById(effectiveSubId) : undefined;

      const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
      const style = typeof body?.style === "string" ? body.style : "full";

      const unitDesc = chosenUnits
        .map((id) => {
          const u = getUnitById(id) || CAMPUS_IL_UNITS[0];
          return `יחידה ${u.id} – ${u.title} (נושאי ליבה: ${u.focusTopics.join(", ")})`;
        })
        .join("\n");

      // Inject structured Campus IL Cell course knowledge for any selected Cell units (1–12)
      const cellUnitsSelected = chosenUnits.filter((id) => id >= 1 && id <= 12);
      const cellKnowledgeContext = cellUnitsSelected
        .slice(0, 3)
        .map((id) => {
          const matchedSubForUnit =
            effectiveSubObj && effectiveSubObj.unit.id === id ? effectiveSubObj.subchapter.id : undefined;
          return getCellCourseContext(id, matchedSubForUnit);
        })
        .join("\n\n")
        .slice(0, 6500);

      const digests = db.summaries
        .filter((s) => s.digest)
        .map((s) => `### ${s.title}\n${s.digest}`)
        .join("\n\n")
        .slice(0, 5000);

      const styleMap: Record<string, string> = {
        full: "סיכום לימודי מקיף, מאורגן בכותרות ונקודות, עם הדגשת מושגי חובה, מנגנונים, מוקשי בגרות וניסויי מפתח.",
        cheatsheet: "דף מושגים ונוסחאות מרוכז בעמוד אחד – תמציתי, חד, מוכן לחזרה של 5 דקות לפני מבחן.",
        compare: "טבלאות השוואה מסודרות (Markdown) בין המושגים והתהליכים המרכזיים לפי קריטריונים של בגרות.",
        qa: "רשימת 10–12 שאלות ותשובות קצרות לחזרה פעילה (Active Recall) בסגנון פרק א׳ ו-ב׳.",
      };

      const prompt = `צור חומר לימוד מעולה בעברית לבגרות בביולוגיה 5 יח"ל (שאלון 043381, קמפוס IL):
יחידות נבחרות:
${unitDesc}
${effectiveSubObj ? `תת-פרק ממוקד: ${effectiveSubObj.subchapter.id} – ${effectiveSubObj.subchapter.title}` : ""}
${topic ? `מיקוד ספציפי: ${topic}` : ""}
פורמט מבוקש: ${styleMap[style] || styleMap.full}
${cellKnowledgeContext ? `\nבסיס הידע הרשמי של קמפוס IL (התבסס עליו בדייקנות ושלב מוקשים, טבלאות וניסויים רלוונטיים):\n${cellKnowledgeContext}` : ""}
${digests ? `\nהקשר מסיכומי הקבוצה (שלב מינוח תואם כשנכון מדעית):\n${digests}` : ""}

החזר Markdown נקי וברור בעברית. אל תשתמש בתחביר LaTeX או בסימני $ — כתוב נוסחאות ויחידות ב-Unicode נקי בלבד (ATP, CO₂, O₂, H₂O, NAD⁺, 37°C, →). אל תחשוף מזהי קוד פנימיים באנגלית.`;

      const ai = await callGemini({
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        jsonMode: false,
        temperature: 0.4,
      });

      return NextResponse.json({
        markdown: ai.text,
        modelUsed: ai.modelUsed,
      });
    }

    return NextResponse.json({ error: `פעולה לא מוכרת: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "שגיאה בעיבוד הבקשה." },
      { status: 500 }
    );
  }
}
