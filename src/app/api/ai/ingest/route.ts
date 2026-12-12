import { NextRequest, NextResponse } from "next/server";
import { withAiBridge } from "@/lib/ai-bridge";
import crypto from "crypto";
import fs from "fs";
import { Flashcard, QuestionDTO, readDbAsync, resolveStoredPath, updateDbAsync } from "@/lib/db";
import { extractPdfTextFromBuffer } from "@/lib/exam-texts";
import { getUnitById } from "@/lib/curriculum";
import {
  ACADEMIC_GUARDRAIL,
  callGemini,
  extractJsonFromAiText,
  GeminiContentPart,
  validateGeneratedQuestions,
} from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 180;

const SUPPORTED_UNITS = [1, 2, 3, 4];

/**
 * Reads an uploaded summary, splits it by unit (1-4), stores a digest, and adds
 * summary-based quiz questions + flashcards to the permanent database.
 */
export async function POST(req: NextRequest) {
  const bridgeBody = await req.clone().json().catch(() => null);
  return withAiBridge(bridgeBody, () => handlePost(req));
}

async function handlePost(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json();
    const summary = (await readDbAsync()).summaries.find((s) => s.id === body.summaryId);
    if (!summary) return NextResponse.json({ error: "הסיכום לא נמצא." }, { status: 404 });
    const filePath = resolveStoredPath("summaries", summary.storedFilename);
    let buf: Buffer;
    if (fs.existsSync(filePath)) {
      buf = fs.readFileSync(filePath);
    } else if (summary.publicUrl) {
      const resp = await fetch(summary.publicUrl);
      if (!resp.ok) return NextResponse.json({ error: "לא ניתן למשוך את הסיכום מהענן." }, { status: 404 });
      buf = Buffer.from(await resp.arrayBuffer());
    } else {
      return NextResponse.json({ error: "הקובץ חסר בדיסק." }, { status: 404 });
    }
    const targetUnits = getUnitById(summary.unitId) ? [summary.unitId] : SUPPORTED_UNITS;
    const isText = summary.mimeType.startsWith("text/") || /\.(txt|md)$/i.test(summary.storedFilename);
    const parts: GeminiContentPart[] = [];
    if (isText) {
      parts.push({ text: `תוכן הסיכום:\n${buf.toString("utf-8").slice(0, 60000)}` });
    } else if ((summary.mimeType || "").includes("pdf") || summary.storedFilename.endsWith(".pdf")) {
      const idx = await extractPdfTextFromBuffer(new Uint8Array(buf), summary.originalFilename);
      parts.push({ text: `תוכן הסיכום (חולץ מ-PDF):\n${idx.fullText.slice(0, 60000)}` });
    } else {
      parts.push({ inlineData: { mimeType: summary.mimeType || "image/png", data: buf.toString("base64") } });
    }

    const unitList = targetUnits.map((u) => `${u} – ${getUnitById(u)?.title}`).join("; ");
    parts.push({
      text: `זהו סיכום לימודים של תלמידים בקורס קמפוס IL. נתח אותו. יחידות רלוונטיות: ${unitList}.
לכל יחידה שיש לה תוכן בסיכום (דלג על יחידה שאין עליה כלום), צור שאלות רב-ברירה בבגרות 5 יח"ל המבוססות **אך ורק** על מה שכתוב בסיכום ובמינוח שלו (4 שאלות, חלקן ברמת מוקש בגרות), וכרטיסיות מושגים (5 כרטיסיות).
בנוסף כתוב "digest": תקציר ממוקד (עד 700 מילים) של הסיכום מחולק לפי יחידות, שישמש כהקשר למורה ה-AI.
החזר JSON בלבד:
{"digest":"...","units":[{"unitId":1,"questions":[{"question":"","options":["","","",""],"correctIndex":0,"explanation":""}],"flashcards":[{"term":"","definition":"","tip":""}]}]}`,
    });

    const ai = await callGemini({
      systemInstruction: `${ACADEMIC_GUARDRAIL}\nאל תמציא עובדות שאינן בסיכום. ודא ש-correctIndex תואם בדיוק לתשובה הנכונה, ושאין שתי תשובות נכונות.`,
      contents: [{ role: "user", parts }],
      jsonMode: true,
      thinkingBudget: 0,
      maxOutputTokens: 16000,
      timeoutMs: 170000,
    });

    const parsed = extractJsonFromAiText<{
      digest?: string;
      units?: Array<{ unitId: number; questions?: unknown; flashcards?: Array<Record<string, unknown>> }>;
    }>(ai.text);

    let addedQuestions = 0;
    let addedCards = 0;
    const now = new Date().toISOString();

    await updateDbAsync((db) => {
      const seenQ = new Set(db.questions.map((q) => q.question.trim()));
      const seenC = new Set(db.flashcards.map((c) => `${c.unitId}|${c.term.trim()}`));
      for (const u of parsed.units || []) {
        const unitId = Number(u.unitId);
        if (!targetUnits.includes(unitId)) continue;
        for (const q of validateGeneratedQuestions(u.questions)) {
          if (seenQ.has(q.question)) continue;
          seenQ.add(q.question);
          const dto: QuestionDTO = {
            id: `sum-q-${crypto.randomBytes(5).toString("hex")}`,
            unitId,
            question: q.question,
            options: [...q.options],
            correctIndex: q.correctIndex,
            explanation: q.explanation,
            difficulty: "standard",
            source: "summary",
            flagged: false,
            createdAt: now,
          };
          db.questions.push(dto);
          addedQuestions++;
        }
        for (const c of u.flashcards || []) {
          const term = String(c.term || "").trim();
          const definition = String(c.definition || "").trim();
          if (!term || !definition || seenC.has(`${unitId}|${term}`)) continue;
          seenC.add(`${unitId}|${term}`);
          const card: Flashcard = {
            id: `sum-fc-${crypto.randomBytes(5).toString("hex")}`,
            unitId,
            term,
            definition,
            tip: c.tip ? String(c.tip) : undefined,
            source: "summary",
          };
          db.flashcards.push(card);
          addedCards++;
        }
      }
      const s = db.summaries.find((x) => x.id === summary.id);
      if (s) {
        s.digest = String(parsed.digest || "").slice(0, 8000);
        s.ingestedAt = now;
      }
    });

    return NextResponse.json({ addedQuestions, addedCards, modelUsed: ai.modelUsed });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "שגיאת AI." }, { status: 500 });
  }
}
