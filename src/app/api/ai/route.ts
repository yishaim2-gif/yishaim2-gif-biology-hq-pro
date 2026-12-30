import { NextRequest, NextResponse } from "next/server";
import { withAiBridge } from "@/lib/ai-bridge";
import crypto from "crypto";
import fs from "fs";
import { QuestionDTO, readDbAsync, resolveStoredPath, updateDbAsync } from "@/lib/db";
import { extractPdfTextFromBuffer, findQuestionText, parseQuestionRef, resolveExamTextIndex } from "@/lib/exam-texts";
import {
  getOrderedCourses,
  getOrderedUnits,
  getSubchapterById,
  getUnitById,
  getValidUnitIds,
  resolveStageMatch,
} from "@/lib/curriculum";
import { getCellCourseContext } from "@/lib/cell-course-data";
import { UNSEEN_PARKINSON_12_2 } from "@/lib/open-bank";
import { buildKnowledgeSystemPrompt } from "@/lib/bagrut-knowledge";
import {
  ACADEMIC_GUARDRAIL,
  callGemini,
  extractJsonFromAiText,
  FALLBACK_TO_PUTER_CODE,
  GeminiContentPart,
  GeminiMessage,
  InlineAttachment,
  validateGeneratedQuestions,
} from "@/lib/gemini";
import {
  computeQuestionCacheKey,
  getSharedAiCache,
  recordProviderStat,
  setSharedAiCache,
} from "@/lib/ai-router-meta";
import { checkDailyAiQuota, estimateTokens, recordAiTokenUsage } from "@/lib/ai-quota";
import { isDavidLalu } from "@/lib/easter-eggs";
import { aiEnvelopeSchema, formatZodError, neutralizePromptInjection } from "@/lib/validation";

export const runtime = "nodejs";

interface TutorHistoryItem {
  role: "user" | "assistant";
  text: string;
}

function parseDataUrl(dataUrl?: string | null): InlineAttachment | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return {
    mimeType: match[1],
    data: match[2],
  };
}

function resolvePlayerStageFallback(
  db: Awaited<ReturnType<typeof readDbAsync>>,
  body: Record<string, unknown>
): {
  targetPlayer: string;
  savedStage?: { stageText: string; unitId?: number; subchapterId?: string; courseId?: string };
  unitId: number;
  subchapterId?: string;
} {
  const rawPlayer =
    (typeof body.playerName === "string" && body.playerName.trim()) ||
    (typeof body.player === "string" && body.player.trim()) ||
    "";
  const targetPlayer = rawPlayer || db.settings.default_player || "דוד מזרחי";
  const savedStage = db.playerStages?.[targetPlayer];

  const explicitSub = typeof body.subchapterId === "string" ? body.subchapterId.trim() : "";
  const explicitUnitRaw = Number(body.unitId);
  const hasExplicitUnit =
    Number.isInteger(explicitUnitRaw) && explicitUnitRaw > 0 && Boolean(getUnitById(explicitUnitRaw));

  let subchapterId: string | undefined = explicitSub || undefined;
  let unitId = hasExplicitUnit ? explicitUnitRaw : 0;

  if (subchapterId && !unitId) {
    const subMatch = getSubchapterById(subchapterId);
    if (subMatch) unitId = subMatch.unit.id;
  }
  if (!unitId && savedStage?.unitId && getUnitById(savedStage.unitId)) {
    unitId = savedStage.unitId;
  }
  if (!subchapterId && savedStage?.subchapterId) {
    if (!hasExplicitUnit || savedStage.unitId === unitId) {
      subchapterId = savedStage.subchapterId;
    }
  }
  if (!unitId) unitId = 4;

  return { targetPlayer, savedStage, unitId, subchapterId };
}

function buildCellKnowledgeBlock(unitId?: number, subchapterId?: string, extraHintText = ""): string {
  const resolvedSub = subchapterId?.trim() || undefined;
  const subUnit = resolvedSub ? Number(resolvedSub.split(".")[0]) : NaN;
  const effectiveUnit =
    typeof unitId === "number" && unitId >= 1 && unitId <= 12
      ? unitId
      : Number.isInteger(subUnit) && subUnit >= 1 && subUnit <= 12
        ? subUnit
        : undefined;

  if (!effectiveUnit) return "";
  let ctx = getCellCourseContext(effectiveUnit, resolvedSub);

  if (
    resolvedSub === "12.2" ||
    (effectiveUnit === 12 && /12\.2|פרקינסון|דופמין|תאי גזע|אנסין|substantia/i.test(extraHintText))
  ) {
    ctx += `\n\n[נתוני אנסין 12.2 — פרקינסון ותאי גזע (043002 קיץ תשס״ט)]\n• רקע ושיטה: ${UNSEEN_PARKINSON_12_2.background} ${UNSEEN_PARKINSON_12_2.method}\n• ניסוי 1: ${UNSEEN_PARKINSON_12_2.experiment1.keyTakeaway}\n• ניסוי 2: ${UNSEEN_PARKINSON_12_2.experiment2.hypothesisA} | ${UNSEEN_PARKINSON_12_2.experiment2.hypothesisB} | ${UNSEEN_PARKINSON_12_2.experiment2.keyTakeaway}`;
  }

  return `\n\n${ctx.slice(0, 4600)}`;
}

async function summaryContext(): Promise<string> {
  const digests = (await readDbAsync())
    .summaries.filter((s) => s.digest)
    .map((s) => `### ${s.title}\n${s.digest}`)
    .join("\n\n")
    .slice(0, 9000);
  return digests
    ? `\n\nסיכומי הלימוד של התלמידים בקבוצה (העדף את המינוח והדגשים שלהם כשהדבר נכון מדעית):\n${digests}`
    : "";
}

export async function POST(req: NextRequest) {
  const bridgeBody = await req.clone().json().catch(() => null);
  return withAiBridge(bridgeBody, () => handlePost(req));
}

async function handlePost(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json();
    const parsedEnv = aiEnvelopeSchema.safeParse(body);
    if (!parsedEnv.success) {
      return NextResponse.json({ error: formatZodError(parsedEnv.error) }, { status: 400 });
    }
    const action = parsedEnv.data.action;
    const apiKeyOverride = typeof body?.apiKeyOverride === "string" ? body.apiKeyOverride : undefined;
    const quotaPlayer =
      parsedEnv.data.playerName || parsedEnv.data.player || "אורח";

    // Sanitize free-text user inputs against prompt injection & XSS
    if (typeof body.message === "string") body.message = neutralizePromptInjection(body.message, 7500);
    if (typeof body.browserContext === "string") body.browserContext = neutralizePromptInjection(body.browserContext, 12000);
    if (typeof body.prompt === "string") body.prompt = neutralizePromptInjection(body.prompt, 5500);
    if (typeof body.studentAnswer === "string") body.studentAnswer = neutralizePromptInjection(body.studentAnswer, 6000);
    if (typeof body.focusTopic === "string") body.focusTopic = neutralizePromptInjection(body.focusTopic, 300);

    // Enforce daily server-side AI token quota (only when using server/API quota — local rubric checker always works!)
    const quota = await checkDailyAiQuota(quotaPlayer);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `הגעת לתקרת ה-AI היומית שלך (${quota.limit.toLocaleString("he-IL")} טוקנים ליום). הבודק המקומי, התרגולים, הכרטיסיות והסיכומים ממשיכים לעבוד כרגיל — התקרה תתאפס מחר!`,
          quotaExceeded: true,
          used: quota.used,
          limit: quota.limit,
        },
        { status: 429 }
      );
    }

    // Track conservative input token usage (runs non-blockingly)
    const approxInputText = [body.message, body.prompt, body.studentAnswer, body.focusTopic]
      .filter((x): x is string => typeof x === "string")
      .join(" ");
    const estTokens = Math.max(120, estimateTokens(approxInputText) + 220);
    void recordAiTokenUsage(quotaPlayer, estTokens).catch(() => undefined);

    if (!action) {
      return NextResponse.json({ error: "חסרה פעולה (action)." }, { status: 400 });
    }

    // =========================================================================
    // 1. AUTO-GROWING AI QUESTION GENERATOR (From Unit OR From Uploaded Summary)
    // =========================================================================
    if (action === "generate_questions") {
      const db = await readDbAsync();
      const { unitId, subchapterId } = resolvePlayerStageFallback(db, body);
      const unit = getUnitById(unitId);
      if (!unit) {
        return NextResponse.json({ error: "יחידת לימוד לא תקינה." }, { status: 400 });
      }

      const difficulty: "standard" | "bagrut" = body.difficulty === "bagrut" ? "bagrut" : "standard";
      const focusTopic = typeof body.focusTopic === "string" ? body.focusTopic.trim() : "";
      const summaryId = typeof body.summaryId === "string" ? body.summaryId.trim() : "";
      const cellKnowledgeBlock = buildCellKnowledgeBlock(unitId, subchapterId, focusTopic);

      const parts: GeminiContentPart[] = [];
      let sourceType = "ai";

      if (summaryId) {
        sourceType = "summary";
        const summary = db.summaries.find((s) => s.id === summaryId);

        if (!summary) {
          return NextResponse.json({ error: "קובץ הסיכום לא נמצא במאגר." }, { status: 404 });
        }

        const filePath = resolveStoredPath("summaries", summary.storedFilename);
        let fileBuffer: Buffer;
        if (fs.existsSync(filePath)) {
          fileBuffer = fs.readFileSync(filePath);
        } else if (summary.publicUrl) {
          const resp = await fetch(summary.publicUrl);
          if (!resp.ok) return NextResponse.json({ error: "לא ניתן למשוך את קובץ הסיכום מהענן." }, { status: 404 });
          fileBuffer = Buffer.from(await resp.arrayBuffer());
        } else {
          return NextResponse.json({ error: "קובץ הסיכום חסר בדיסק המקומי." }, { status: 404 });
        }
        const isText =
          summary.mimeType.startsWith("text/") ||
          summary.storedFilename.endsWith(".txt") ||
          summary.storedFilename.endsWith(".md");

        if (isText) {
          const textContent = fileBuffer.toString("utf-8").slice(0, 28000);
          parts.push({
            text: `להלן תוכן הסיכום "${summary.title}" עבור יחידה ${unit.id} (${unit.title}):\n\n${textContent}\n\nצור 5 שאלות רב-ברירה (אמריקאיות) ברמת בגרות 5 יח"ל (שאלון 043381) המבוססות ישירות על הסיכום הזה.`,
          });
        } else if ((summary.mimeType || "").includes("pdf") || summary.storedFilename.endsWith(".pdf")) {
          const idx = await extractPdfTextFromBuffer(new Uint8Array(fileBuffer), summary.originalFilename);
          parts.push({
            text: `להלן תוכן הסיכום (חולץ מ-PDF) "${summary.title}" עבור יחידה ${unit.id} (${unit.title}):\n\n${idx.fullText.slice(0, 32000)}\n\nצור 5 שאלות רב-ברירה (אמריקאיות) ברמת בגרות 5 יח"ל (שאלון 043381) המבוססות ישירות על הסיכום הזה.`,
          });
        } else {
          parts.push({
            inlineData: {
              mimeType: summary.mimeType || "image/png",
              data: fileBuffer.toString("base64"),
            },
          });
          parts.push({
            text: `צור 5 שאלות רב-ברירה (אמריקאיות) ברמת בגרות 5 יח"ל (שאלון 043381) עבור יחידה ${unit.id} (${unit.title}) המבוססות ישירות על התמונה המצורפת "${summary.title}".`,
          });
        }
      } else {
        const diffInstruction =
          difficulty === "bagrut"
            ? 'רמת קושי: "מוקש בגרות – גרפים וניסויים" (שאלות חשיבה גבוהה הכוללות תיאור ניסוי, בקרה, משתנה בלתי תלוי/תלוי, גורם מגביל, ניתוח עקומה או מסיחים חכמים הבוחנים הבנה מעמיקה).'
            : 'רמת קושי: "רגיל – קמפוס IL" (שאלות ממוקדות הבוחנות הבנה מדויקת של מושגי היחידה לפי תכנית קמפוס IL).';

        const subInfo = subchapterId ? getSubchapterById(subchapterId)?.subchapter : undefined;
        parts.push({
          text: `צור בדיוק 5 שאלות רב-ברירה חדשות, מקוריות ומדויקות מדעית בעברית לבגרות בביולוגיה 5 יח"ל (שאלון 043381).
יחידת לימוד: יחידה ${unit.id} – ${unit.title}.
${subInfo ? `תת-פרק ממוקד: ${subInfo.id} – ${subInfo.title}.` : ""}
נושאי ליבה ביחידה: ${unit.focusTopics.join(", ")}.
${focusTopic ? `מיקוד ספציפי מבוקש: ${focusTopic}` : ""}
${diffInstruction}${cellKnowledgeBlock}

החזר אך ורק מערך JSON תקין במבנה הבא (ללא טקסט נוסף):
[
  {
    "question": "נוסח השאלה המלא בעברית",
    "options": ["אפשרות 1", "אפשרות 2", "אפשרות 3", "אפשרות 4"],
    "correctIndex": 0,
    "explanation": "הסבר תמציתי ומדויק בנוסח מחוון בגרות, כולל למה התשובה נכונה ומה המוקש."
  }
]`,
        });
      }

      if (summaryId) {
        parts.push({
          text: `${cellKnowledgeBlock}\n\nהחזר אך ורק מערך JSON תקין של 5 שאלות במבנה הבא:
[
  {
    "question": "נוסח השאלה המלא בעברית",
    "options": ["אפשרות 1", "אפשרות 2", "אפשרות 3", "אפשרות 4"],
    "correctIndex": 0,
    "explanation": "הסבר תמציתי ומדויק בנוסח מחוון בגרות."
  }
]`,
        });
      }

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: `${ACADEMIC_GUARDRAIL}\nהקפד על דיוק ביולוגי מוחלט לפי תכנית קמפוס IL ושאלון 043381. אל תיצור שתי תשובות נכונות באותה שאלה. ודא ש-correctIndex הוא מספר שלם בין 0 ל-3 התואם במדויק לתשובה הנכונה.`,
        contents: [{ role: "user", parts }],
        jsonMode: true,
        temperature: 0.45,
      });

      const parsed = extractJsonFromAiText<unknown>(aiRes.text);
      const validated = validateGeneratedQuestions(parsed);

      if (validated.length === 0) {
        return NextResponse.json(
          { error: "המודל החזיר פלט שלא עמד במבנה השאלות התקין. נסה שוב." },
          { status: 502 }
        );
      }

      const now = new Date().toISOString();
      const savedQuestions: QuestionDTO[] = validated.map((q) => ({
        id: `${sourceType}-${unitId}-${crypto.randomBytes(5).toString("hex")}`,
        unitId,
        subchapterId,
        question: q.question,
        options: [...q.options],
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        difficulty,
        source: sourceType,
        flagged: false,
        createdAt: now,
      }));

      await updateDbAsync((db) => {
        db.questions.push(...savedQuestions);
      });

      return NextResponse.json({
        questions: savedQuestions,
        count: savedQuestions.length,
        modelUsed: aiRes.modelUsed,
        endpointUsed: aiRes.endpointUsed,
      });
    }

    // =========================================================================
    // 2. OMNISCIENT MULTIMODAL AI TUTOR (Biology + Bagrut Strategy + Tech Help)
    // =========================================================================
    if (action === "tutor_chat") {
      const tutorMode: "biology" | "strategy" | "tech" =
        body.tutorMode === "strategy" || body.tutorMode === "tech" ? body.tutorMode : "biology";
      const mode: "full" | "socratic" = body.mode === "socratic" ? "socratic" : "full";
      const answerStyle: "concise" | "expanded" | "hint" =
        body.answerStyle === "expanded" || body.answerStyle === "hint" ? body.answerStyle : "concise";
      const skipCache = Boolean(body.skipCache);
      const quickAction = typeof body.quickAction === "string" ? body.quickAction : "";
      const userMessage = typeof body.message === "string" ? body.message.trim() : "";
      const browserContext = typeof body.browserContext === "string" ? body.browserContext.trim() : "";
      const imageAttachment = parseDataUrl(body.imageDataUrl);
      const history: TutorHistoryItem[] = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const examId = typeof body.examId === "string" ? body.examId.trim() : "";
      const explicitQRef = typeof body.questionRef === "string" ? body.questionRef.trim() : "";
      const activePlayer = typeof body.playerName === "string" ? body.playerName.trim() : "";

      const dbNow = await readDbAsync();
      let examContextBlock = "";
      if (examId) {
        const chosenExam = dbNow.exams.find((e) => e.id === examId);
        if (chosenExam) {
          const idx = await resolveExamTextIndex(chosenExam);
          if (idx) {
            const detected = explicitQRef || (parseQuestionRef(userMessage)?.baseNum ? userMessage : "");
            const qText = detected ? findQuestionText(idx, detected) : null;
            examContextBlock = qText
              ? `\n\n[הקשר אוטומטי מתוך "${chosenExam.title}"]\nהשאלה המבוקשת מהשאלון:\n${qText}`
              : `\n\n[הקשר אוטומטי מתוך "${chosenExam.title}"]\n${idx.fullText.slice(0, 14000)}`;
          }
        }
      }

      if (!userMessage && !imageAttachment && !browserContext) {
        return NextResponse.json({ error: "יש להזין שאלה או לצרף תמונה / צילום מסך." }, { status: 400 });
      }

      // Shared SHA-256 cache check so 3 friends studying the exact same Campus IL question share 1 AI call!
      const cacheKey =
        tutorMode === "biology" && !skipCache && history.length === 0
          ? computeQuestionCacheKey({
              question: userMessage,
              browserContext,
              mode,
              answerStyle,
              quickAction,
              hasImage: Boolean(imageAttachment),
            })
          : null;
      if (cacheKey) {
        const cachedHit = await getSharedAiCache(cacheKey);
        if (cachedHit) {
          void recordProviderStat("cache", cachedHit.modelUsed);
          return NextResponse.json({
            reply: cachedHit.reply,
            modelUsed: `${cachedHit.modelUsed} • מטמון קבוצתי ⚡`,
            endpointUsed: "cache",
            cacheHit: true,
          });
        }
      }

      const orderedCourses = getOrderedCourses(dbNow.curriculumConfig);
      const orderedUnits = getOrderedUnits(dbNow.curriculumConfig);
      const totalSubs = orderedUnits.reduce((acc, u) => acc + u.subchapters.length, 0);
      const targetPlayer = activePlayer || dbNow.settings.default_player || "דוד מזרחי";
      const doneSubs = dbNow.subchapterProgress.filter((s) => s.playerName === targetPlayer && s.completed).length;
      const savedStageEntry = dbNow.playerStages?.[targetPlayer];
      const clientStageText = typeof body.playerStageText === "string" ? body.playerStageText.trim() : "";
      const effectiveStageText = savedStageEntry?.stageText || clientStageText;
      const matchedStageSub = savedStageEntry?.subchapterId
        ? orderedUnits
            .flatMap((u) => u.subchapters.map((s) => ({ unitTitle: u.title, ...s })))
            .find((s) => s.id === savedStageEntry.subchapterId)
        : undefined;
      const recentLogs = (dbNow.studyLogs || [])
        .filter((l) => l.playerName === targetPlayer)
        .slice(0, 3)
        .map((l) => `${l.dateIso}: ${l.minutesStudied} דק׳ — ${l.summaryText || `יחידות ${l.unitIds.join(",")}`}`)
        .join(" | ");
      const routineSummary = (dbNow.weeklyRoutine?.slots || [])
        .map((s) => `${s.dayLabel} (${s.durationMinutes} דק׳)`)
        .join(", ");

      const liveContextBlock = `\n\n[מצב חי במערכת עבור ${targetPlayer}]
${effectiveStageText ? `• השלב האישי השמור שבו התלמיד עומד כרגע: ${effectiveStageText}${matchedStageSub ? ` (${matchedStageSub.title} — ${matchedStageSub.unitTitle})` : ""}` : ""}
• סדר קורסים נוכחי: ${orderedCourses.map((c) => c.shortTitle).join(" ← ")}
• קורס פעיל כרגע: ${orderedCourses.find((c) => c.id === (savedStageEntry?.courseId || dbNow.curriculumConfig?.activeCourseId))?.title || "התא"}
• נושא העמקה נבחר (פרק ד׳): ${
  dbNow.curriculumConfig?.selectedDeepening === "microbes"
    ? "חיידקים ונגיפים"
    : dbNow.curriculumConfig?.selectedDeepening === "comparative_physiology"
      ? "פיזיולוגיה השוואתית"
      : "בקרה על ביטוי גנים והנדסה גנטית"
}
• מועד יעד לבגרות: ${dbNow.curriculumConfig?.targetBagrutYear || "תשפ״ח"} (${dbNow.curriculumConfig?.targetBagrutDateIso || "2028-06-15"})
• התקדמות תתי-פרקים: ${doneSubs} מתוך ${totalSubs}
• שגרת לימוד שבועית: ${routineSummary || "שלישי 120 דק׳, רביעי 60 דק׳, חמישי 90 דק׳"}
• מנוע AI מוגדר: ${dbNow.siteConfig.defaultAiEngine} (גרסה ${dbNow.siteConfig.version})
${recentLogs ? `• תיעוד לימוד אחרון: ${recentLogs}` : ""}`;

      const englishModeHint = isDavidLalu(activePlayer)
        ? `\n\n[LANGUAGE PREFERENCE]\nThe active student is David Lalu. Always reply in clear, natural **English** (with LTR formatting). Keep Israeli Bagrut 043381 terminology accurate (you may include key Hebrew terms in parentheses only when helpful for the exam).`
        : "";

      const modeInstruction =
        tutorMode !== "biology"
          ? englishModeHint
          : mode === "socratic" || answerStyle === "hint"
            ? `${englishModeHint}\n\n${
                isDavidLalu(activePlayer)
                  ? "Mode: Short Socratic hint only. Do NOT reveal the final answer! Give 1–2 brief guiding sentences."
                  : "מצב פעולה: רמז קצר בלבד (סוקרטי).\nחל איסור מוחלט לגלות את התשובה הסופית!\nתן 1–2 משפטים מנחים קצרים בלבד."
              }`
            : answerStyle === "concise" && !quickAction
              ? `${englishModeHint}\n\n${
                  isDavidLalu(activePlayer)
                    ? "Mode: Short & natural (default). Answer directly in 1–3 crisp, natural sentences. Do NOT use rigid bullet templates or headings like 'Principle / Direction / Trap' unless the student explicitly asks for a list or deeper breakdown."
                    : "מצב פעולה: קצר, טבעי ולעניין (ברירת מחדל).\nענה ישירות ב-1 עד 3 משפטים קצרים וברורים (פסקה אחת קצרה או ניסוח טבעי). אל תשתמש בתבנית של 3 נקודות קבועות (לא כותרות 'עיקרון / כיוון לבגרות / מוקש' אלא אם המשתמש ביקש במפורש הרחבה, רשימה או טבלה)."
                }`
              : `${englishModeHint}\n\n${
                  isDavidLalu(activePlayer)
                    ? "Mode: Full detailed Bagrut explanation. State the correct answer clearly first, explain the biological cause -> mechanism -> result accurately, and briefly address distractors for multiple-choice questions."
                    : "מצב פעולה: פתרון מלא ומורחב לבגרות.\n1. הצג תחילה את התשובה הנכונה בצורה ברורה.\n2. הסבר בקצרה ובדיוק מדוע היא נכונה תוך שימוש במונחי מחוון בגרות.\n3. אם זו שאלת רב-ברירה, הסבר במשפט אחד מדוע כל אחד מהמסיחים האחרים שגוי."
                }`;

      let quickInstruction = "";
      if (quickAction === "graph") {
        quickInstruction = `\nמשימה מיוחדת (פצח גרף): נתח את הגרף/הניסוי לפי 4 כותרות קבועות:\n- **משתנה בלתי תלוי (ציר X):**\n- **משתנה תלוי (ציר Y):**\n- **תיאור התוצאות (מגמה, שיפועים, נקודת התיישרות/מקסימום):**\n- **מסקנה ביולוגית והסבר (גורם מגביל / תהליך תאי):**`;
      } else if (quickAction === "simplify") {
        quickInstruction = `\nמשימה מיוחדת (פשט ניסוח שאלה): תרגם את ניסוח השאלה הבגרותית לעברית יומיומית, פשוטה ומפורקת לשלבים, מבלי לגלות את התשובה הסופית.`;
      } else if (quickAction === "compare") {
        quickInstruction = `\nמשימה מיוחדת (טבלת השוואה): צור טבלת השוואה מסודרת בפורמט Markdown בין המושגים/תהליכים הרלוונטיים לפי קריטריונים מדויקים לבגרות.`;
      }

      const browserSystemHint =
        browserContext || imageAttachment
          ? `\n\n[חיבור חי לדפדפן של התלמיד]\nיש לך גישה ישירה לתוכן העמוד הפתוח כרגע בדפדפן של התלמיד (טקסט חי מה-DOM/iframe ותמליל סרטון ו/או צילום מסך מצורף). לעולם אל תאמר "אין לי גישה למסך שלך"! התייחס ישירות לשאלות, למפות המושגים, לאפשרויות הבחירה, לטבלאות ולגרפים שמופיעים בדפדפן.`
          : "";

      const contents: GeminiMessage[] = history
        .filter((h) => h.text && h.text.trim())
        .map((h) => ({
          role: h.role === "assistant" ? "model" : "user",
          parts: [{ text: h.text }],
        }));

      const currentParts: GeminiContentPart[] = [];
      if (imageAttachment) {
        currentParts.push({ inlineData: imageAttachment });
      }
      const basePromptText =
        userMessage ||
        (quickAction === "graph"
          ? "פצח את הגרף או האיור שבעמוד לפי שלבי הבגרות."
          : quickAction === "simplify"
            ? "פשט את ניסוח השאלה שבעמוד בלי לגלות לי את התשובה."
            : quickAction === "compare"
              ? "צור טבלת השוואה מדויקת לנושא המופיע בעמוד."
              : "עזור לי בשאלה המופיעה כרגע בדפדפן / בצילום המסך.");

      currentParts.push({
        text: browserContext
          ? `${basePromptText}\n\n---\n[תוכן חי שנקרא אוטומטית מתוך הדפדפן הפתוח (קמפוס IL)]:\n${browserContext}`
          : basePromptText,
      });

      contents.push({ role: "user", parts: currentParts });

      const baseSys = buildKnowledgeSystemPrompt(tutorMode, dbNow.siteConfig?.customTechFaq);
      const summaryCtx = tutorMode === "tech" ? "" : await summaryContext();

      // Inject official Campus IL Cell course knowledge when the student's question, browser page, or saved stage belongs to Course 1 (units 1–12)
      let cellKnowledgeBlock = "";
      if (tutorMode !== "tech") {
        const combinedHint = `${userMessage} ${browserContext.slice(0, 600)}`.trim();
        const msgStageMatch = combinedHint ? resolveStageMatch(combinedHint, orderedUnits) : null;
        const explicitUnitRaw = Number(body.unitId);
        const explicitSub = typeof body.subchapterId === "string" ? body.subchapterId.trim() : "";
        const effUnitId =
          (Number.isInteger(explicitUnitRaw) && explicitUnitRaw >= 1 && explicitUnitRaw <= 12 ? explicitUnitRaw : undefined) ??
          (msgStageMatch && msgStageMatch.unit.id >= 1 && msgStageMatch.unit.id <= 12 ? msgStageMatch.unit.id : undefined) ??
          (savedStageEntry?.unitId && savedStageEntry.unitId >= 1 && savedStageEntry.unitId <= 12
            ? savedStageEntry.unitId
            : undefined);
        const effSubId =
          explicitSub ||
          (msgStageMatch && msgStageMatch.unit.id >= 1 && msgStageMatch.unit.id <= 12
            ? msgStageMatch.subchapter.id
            : undefined) ||
          (savedStageEntry?.unitId && savedStageEntry.unitId >= 1 && savedStageEntry.unitId <= 12
            ? savedStageEntry.subchapterId
            : undefined);

        if (effUnitId) {
          cellKnowledgeBlock = buildCellKnowledgeBlock(effUnitId, effSubId, combinedHint);
        }
      }

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: `${baseSys}${browserSystemHint}${modeInstruction}${quickInstruction}${liveContextBlock}${cellKnowledgeBlock}${summaryCtx}${examContextBlock}`,
        contents,
        jsonMode: false,
        temperature: answerStyle === "concise" ? 0.25 : 0.35,
        maxOutputTokens: answerStyle === "concise" && !quickAction ? 520 : 1400,
      });

      if (cacheKey && aiRes.text) {
        void setSharedAiCache(cacheKey, aiRes.text, aiRes.modelUsed, aiRes.endpointUsed);
      }

      return NextResponse.json({
        reply: aiRes.text,
        modelUsed: aiRes.modelUsed,
        endpointUsed: aiRes.endpointUsed,
      });
    }

    // =========================================================================
    // 3. SCREENSHOT-TO-DATABASE PIPELINE (Extract MCQ from Tutor Turn)
    // =========================================================================
    if (action === "extract_question") {
      const unitId = Number(body.unitId) || 4;
      const unit = getUnitById(unitId);
      if (!unit) {
        return NextResponse.json({ error: "יחידה לא תקינה." }, { status: 400 });
      }

      const userPrompt = typeof body.userPrompt === "string" ? body.userPrompt : "";
      const aiReply = typeof body.aiReply === "string" ? body.aiReply : "";
      const imageAttachment = parseDataUrl(body.imageDataUrl);

      const parts: GeminiContentPart[] = [];
      if (imageAttachment) {
        parts.push({ inlineData: imageAttachment });
      }
      parts.push({
        text: `חלץ או נסח שאלת רב-ברירה (אמריקאית) תקנית אחת עם 4 אפשרויות בדיוק, המתאימה למאגר השאלות של יחידה ${unit.id} (${unit.title}) בבגרות בביולוגיה 5 יח"ל, על בסיס התוכן הבא (והתמונה המצורפת אם קיימת):

שאלת התלמיד:
${userPrompt || "(מצורפת תמונה)"}

הסבר המורה:
${aiReply}

החזר אך ורק אובייקט JSON תקין במבנה:
{
  "question": "נוסח השאלה המדויק בעברית",
  "options": ["אפשרות א", "אפשרות ב", "אפשרות ג", "אפשרות ד"],
  "correctIndex": 0,
  "explanation": "הסבר קצר ומדויק לבגרות מדוע התשובה נכונה."
}`,
      });

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: `${ACADEMIC_GUARDRAIL}\nהפק אובייקט JSON אחד מדויק בלבד עם 4 אפשרויות ברורות.`,
        contents: [{ role: "user", parts }],
        jsonMode: true,
        temperature: 0.25,
      });

      const parsed = extractJsonFromAiText<unknown>(aiRes.text);
      const validated = validateGeneratedQuestions(Array.isArray(parsed) ? parsed : [parsed]);

      if (validated.length === 0) {
        return NextResponse.json(
          { error: "לא ניתן היה לחלץ שאלת רב-ברירה תקינה מהשיחה." },
          { status: 422 }
        );
      }

      const q = validated[0];
      const savedQ: QuestionDTO = {
        id: `tutor-${unitId}-${crypto.randomBytes(5).toString("hex")}`,
        unitId,
        question: q.question,
        options: [...q.options],
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        difficulty: "bagrut",
        source: "tutor",
        flagged: false,
        createdAt: new Date().toISOString(),
      };

      await updateDbAsync((db) => {
        db.questions.push(savedQ);
      });

      return NextResponse.json({
        question: savedQ,
        modelUsed: aiRes.modelUsed,
      });
    }

    // =========================================================================
    // 4. OPEN-ENDED BAGRUT QUESTION GENERATOR (Parts B & C)
    // =========================================================================
    if (action === "generate_open_question") {
      const db = await readDbAsync();
      const { unitId, subchapterId } = resolvePlayerStageFallback(db, body);
      const unit = getUnitById(unitId);
      if (!unit) {
        return NextResponse.json({ error: "יחידה לא תקינה." }, { status: 400 });
      }
      const subInfo = subchapterId ? getSubchapterById(subchapterId)?.subchapter : undefined;
      const cellKnowledgeBlock = buildCellKnowledgeBlock(unitId, subchapterId);

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `צור שאלה פתוחה אחת בסגנון פרקים ב' ו-ג' של בגרות בביולוגיה 5 יח"ל (שאלון 043381) עבור יחידה ${unit.id}: ${unit.title}${subInfo ? ` (תת-פרק ממוקד: ${subInfo.id} – ${subInfo.title})` : ""} (נושאים: ${unit.focusTopics.join(", ")}).
השאלה צריכה לכלול תיאור קצר של תופעה ביולוגית או ניסוי מעבדה (2–4 משפטים) ולאחריו סעיף פתוח הדורש הסבר סיבתי מדויק ושימוש במושגים ביולוגיים.${cellKnowledgeBlock}

החזר אך ורק JSON תקין במבנה:
{
  "title": "כותרת קצרה לשאלה",
  "question": "נוסח השאלה הפתוחה המלא בעברית",
  "expectedConcepts": ["מושג מפתח 1", "מושג מפתח 2", "מושג מפתח 3"]
}`,
              },
            ],
          },
        ],
        jsonMode: true,
        temperature: 0.5,
      });

      const parsed = extractJsonFromAiText<{
        title?: string;
        question?: string;
        expectedConcepts?: string[];
      }>(aiRes.text);

      if (!parsed?.question) {
        return NextResponse.json({ error: "לא התקבלה שאלה תקינה מה-AI." }, { status: 502 });
      }

      return NextResponse.json({
        title: parsed.title || `שאלה פתוחה – יחידה ${unit.id}`,
        question: parsed.question.trim(),
        expectedConcepts: Array.isArray(parsed.expectedConcepts) ? parsed.expectedConcepts : [],
        modelUsed: aiRes.modelUsed,
      });
    }

    // =========================================================================
    // 5. OPEN-ENDED BAGRUT "X-RAY" GRADER (Cause -> Mechanism -> Result)
    // =========================================================================
    if (action === "grade_open_answer") {
      const db = await readDbAsync();
      const { unitId, subchapterId } = resolvePlayerStageFallback(db, body);
      const unit = getUnitById(unitId);
      const question = typeof body.question === "string" ? body.question.trim() : "";
      const studentAnswer = typeof body.studentAnswer === "string" ? body.studentAnswer.trim() : "";
      const expectedConcepts: string[] = Array.isArray(body.expectedConcepts)
        ? body.expectedConcepts.map((c: unknown) => String(c || "").trim()).filter(Boolean)
        : [];
      const researchContext =
        typeof body.researchContext === "string" ? body.researchContext.trim().slice(0, 3500) : "";

      if (!question || !studentAnswer) {
        return NextResponse.json(
          { error: "יש להזין הן את נוסח השאלה והן את תשובת התלמיד." },
          { status: 400 }
        );
      }

      const cellKnowledgeBlock = buildCellKnowledgeBlock(
        unitId,
        subchapterId,
        `${question} ${researchContext}`
      );
      const expectedConceptsBlock =
        expectedConcepts.length > 0
          ? `\n\n[מושגי חובה במחוון לשאלה זו — בדוק במפורש אילו מהם הופיעו בתשובת התלמיד ואילו חסרים]:\n${expectedConcepts.map((c) => `- ${c}`).join("\n")}`
          : "";
      const researchBlock = researchContext
        ? `\n\n[נתוני המחקר / האנסין שעליהם מבוססת השאלה — אמת את דיוק הנתונים המספריים והמסקנות בתשובת התלמיד]:\n${researchContext}`
        : "";

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: `${ACADEMIC_GUARDRAIL}
אתה בודק תשובה פתוחה בבחינת הבגרות בביולוגיה (שאלון 043381) לפי מחוון קפדני של משרד החינוך, חומר קמפוס IL ושיטת "רנטגן":
1. גורם / שינוי התחלתי (Cause)
2. מנגנון ביולוגי מוסבר (Mechanism)
3. תוצאה מדודה / השפעה סופית (Result)
אם סופקו מושגי חובה למחוון או נתוני מחקר/אנסין, חובה לבדוק את הופעתם המדויקת בתשובת התלמיד, לכלול מושגים שנענו נכון ב-hitKeywords ומושגים/נתונים שחסרו ב-missingLinks, ולא להעניק 100 אם חסרה חוליה סיבתית או מושג מפתח.`,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `יחידת לימוד: ${unit ? `${unit.id}. ${unit.title}` : "ביולוגיה של התא"}${subchapterId ? ` (תת-פרק ${subchapterId})` : ""}${cellKnowledgeBlock}${researchBlock}${expectedConceptsBlock}

נוסח השאלה:
${question}

תשובת התלמיד:
${studentAnswer}

החזר אך ורק JSON תקין במבנה המדויק הבא:
{
  "score": 85,
  "verdict": "סיכום קצר במשפט אחד של רמת התשובה",
  "xray": {
    "cause": { "found": true, "quote": "ציטוט קצר מתשובת התלמיד או 'לא צוין'", "feedback": "מה הופיע או מה חסר בחוליית הגורם" },
    "mechanism": { "found": false, "quote": "לא צוין", "feedback": "הסבר איזה מנגנון ביולוגי חסר (למשל אנזים, דנטורציה, שינוי במבנה המרחבי)" },
    "result": { "found": true, "quote": "ציטוט קצר", "feedback": "משוב על התוצאה המדודה" }
  },
  "hitKeywords": ["מונח ביולוגי שהתלמיד השתמש בו נכון 1", "מונח 2"],
  "missingLinks": ["חוליה לוגית או מונח מפתח שחסר בתשובה 1"],
  "modelAnswer": "תשובת מופת תמציתית ל-100 נקודות בניסוח מדויק של מחוון בגרות (גורם -> מנגנון -> תוצאה).",
  "feedback": "משוב ממוקד ובונה ב-2 משפטים לשיפור הניסוח לבגרות."
}`,
              },
            ],
          },
        ],
        jsonMode: true,
        temperature: 0.25,
      });

      const parsed = extractJsonFromAiText<{
        score?: number;
        verdict?: string;
        xray?: {
          cause?: { found?: boolean; quote?: string; feedback?: string };
          mechanism?: { found?: boolean; quote?: string; feedback?: string };
          result?: { found?: boolean; quote?: string; feedback?: string };
        };
        hitKeywords?: string[];
        missingLinks?: string[];
        modelAnswer?: string;
        feedback?: string;
      }>(aiRes.text);

      const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0)));

      return NextResponse.json({
        score,
        verdict: parsed.verdict || "הערכה הושלמה",
        xray: parsed.xray
          ? {
              cause: {
                found: Boolean(parsed.xray.cause?.found),
                quote: parsed.xray.cause?.quote || "",
                feedback: parsed.xray.cause?.feedback || "",
              },
              mechanism: {
                found: Boolean(parsed.xray.mechanism?.found),
                quote: parsed.xray.mechanism?.quote || "",
                feedback: parsed.xray.mechanism?.feedback || "",
              },
              result: {
                found: Boolean(parsed.xray.result?.found),
                quote: parsed.xray.result?.quote || "",
                feedback: parsed.xray.result?.feedback || "",
              },
            }
          : undefined,
        hitKeywords: Array.isArray(parsed.hitKeywords) ? parsed.hitKeywords : [],
        missingLinks: Array.isArray(parsed.missingLinks) ? parsed.missingLinks : [],
        modelAnswer: parsed.modelAnswer || "",
        feedback: parsed.feedback || "",
        modelUsed: aiRes.modelUsed,
      });
    }

    // =========================================================================
    // 6. EXPERIMENT GENERATOR & GRADER (Bagrut Part C Trainer)
    // =========================================================================
    if (action === "generate_experiment") {
      const unitId = Number(body.unitId) || 4;
      const unit = getUnitById(unitId);
      const topic = typeof body.topic === "string" ? body.topic.trim() : "";

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `צור תרחיש ניסוי מדעי קצר ומדויק בסגנון פרק ג׳ של בגרות בביולוגיה 5 יח"ל (שאלון 043381) עבור יחידה ${unit ? `${unit.id} (${unit.title})` : "4 – מטבוליזם ואנזימים"}.
${topic ? `מיקוד: ${topic}` : ""}
כלול תיאור ניסוי של 2–4 משפטים עם מספרים ויחידות וטבלת תוצאות קצרה (3–5 שורות).
החזר אך ורק JSON תקין במבנה:
{
  "title": "כותרת הניסוי",
  "scenario": "תיאור הניסוי בעברית",
  "table": {
    "headers": ["עמודה 1", "עמודה 2"],
    "rows": [["ערך", "ערך"]]
  },
  "modelAnswers": {
    "researchQuestion": "...",
    "hypothesis": "...",
    "independent": "...",
    "dependent": "...",
    "controlled": "...",
    "control": "...",
    "results": "...",
    "conclusion": "..."
  }
}`,
              },
            ],
          },
        ],
        jsonMode: true,
        temperature: 0.45,
      });

      const parsed = extractJsonFromAiText<{
        title?: string;
        scenario?: string;
        table?: { headers?: string[]; rows?: string[][] };
        modelAnswers?: Record<string, string>;
      }>(aiRes.text);

      if (!parsed?.scenario) {
        return NextResponse.json({ error: "לא התקבל ניסוי תקין מה-AI." }, { status: 502 });
      }

      return NextResponse.json({
        id: `ai-exp-${Date.now()}`,
        unitId,
        title: parsed.title || `ניסוי בגרות – יחידה ${unitId}`,
        scenario: parsed.scenario,
        table:
          parsed.table && Array.isArray(parsed.table.headers) && Array.isArray(parsed.table.rows)
            ? { headers: parsed.table.headers.map(String), rows: parsed.table.rows.map((r) => r.map(String)) }
            : undefined,
        modelAnswers: parsed.modelAnswers || {},
        modelUsed: aiRes.modelUsed,
      });
    }

    if (action === "grade_experiment") {
      const scenario = typeof body.scenario === "string" ? body.scenario.trim() : "";
      const answers = body.answers && typeof body.answers === "object" ? (body.answers as Record<string, string>) : {};
      if (!scenario) return NextResponse.json({ error: "חסר תיאור ניסוי." }, { status: 400 });

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: `${ACADEMIC_GUARDRAIL}\nאתה בודק ניתוח ניסוי של תלמיד בבגרות בביולוגיה (פרק ג׳). היה מדויק, קפדני אך בונה.`,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `תיאור הניסוי:\n${scenario}\n\nתשובות התלמיד:\n${JSON.stringify(answers, null, 2)}

בדוק כל אחד מ-8 הסעיפים (researchQuestion, hypothesis, independent, dependent, controlled, control, results, conclusion).
החזר אך ורק JSON תקין במבנה:
{
  "score": 82,
  "overall": "משוב מסכם קצר ב-2 משפטים",
  "perField": [
    { "field": "researchQuestion", "ok": true, "feedback": "משוב קצר", "modelAnswer": "תשובת מופת" }
  ]
}`,
              },
            ],
          },
        ],
        jsonMode: true,
        temperature: 0.25,
      });

      const parsed = extractJsonFromAiText<{
        score?: number;
        overall?: string;
        perField?: Array<{ field: string; ok: boolean; feedback: string; modelAnswer: string }>;
      }>(aiRes.text);

      return NextResponse.json({
        score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0))),
        overall: parsed.overall || "הבדיקה הושלמה.",
        perField: Array.isArray(parsed.perField) ? parsed.perField : [],
        modelUsed: aiRes.modelUsed,
      });
    }

    // =========================================================================
    // 7. HEBREW CALENDAR AI SCHEDULE GENERATOR
    // =========================================================================
    if (action === "generate_schedule") {
      const dbNow = await readDbAsync();
      const validSet = new Set(getValidUnitIds());
      const orderedCourses = getOrderedCourses(dbNow.curriculumConfig);
      const orderedUnits = getOrderedUnits(dbNow.curriculumConfig);
      const constraints = typeof body.constraints === "string" ? body.constraints.trim() : "";
      const focusUnits = Array.isArray(body.unitIds)
        ? body.unitIds.map(Number).filter((n: number) => validSet.has(n))
        : orderedUnits.map((u) => u.id).filter((id) => id > 4);
      const todayIso = new Date().toISOString().slice(0, 10);
      const todayHebrew = new Intl.DateTimeFormat("he-IL-u-ca-hebrew", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date());

      const courseSequenceDesc = orderedCourses
        .map((c) => `${c.title} (יחידות ${c.unitIds.join(", ")})`)
        .join(" ← ");

      const aiRes = await callGemini({
        apiKeyOverride,
        systemInstruction: ACADEMIC_GUARDRAIL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `בנה לוח זמנים לימודי מציאותי ומדורג בעברית לתלמידי ישיבת נהורא המתכוננים לבגרות בביולוגיה 5 יח"ל (שאלון עיוני 043381 + מעבדה 043386, קמפוס IL).
תאריך עברי היום: ${todayHebrew} (${todayIso}). שים לב: שנת תשפ״ז היא שנה מעוברת (כוללת אדר א׳ ואדר ב׳!).
סדר הקורסים המוגדר בקבוצה: ${courseSequenceDesc}
יחידות לכיסוי: ${focusUnits.join(", ")} (התחל מהשלב הנוכחי של התלמיד).
שגרת הלמידה השבועית הקבועה: שלישי 120 דק׳, רביעי 60 דק׳, חמישי 90 דק׳ (סה״כ 4.5 שעות בשבוע).
אילוצים / בקשות מיוחדות מהמשתמש: ${constraints || "שלב בין למידת שלישי/רביעי/חמישי, תיקון טעויות ומרתון בגרויות לפני המועד."}

החזר אך ורק JSON תקין במבנה הבא (5–8 אבני דרך עוקבות):
{
  "title": "כותרת לוח הזמנים",
  "notes": "טיפ קצר ב-2 משפטים לניהול העומס ושילוב בין פרקי הלימוד",
  "items": [
    {
      "hebrewLabel": "טבת–שבט תשפ״ז",
      "dateIso": "2027-01-15",
      "goal": "התא חלק ב׳ (יחידות 5–12)",
      "details": "נשימה תאית, פוטוסינתזה, DNA ותורשה בלו״ז שלישי/רביעי/חמישי",
      "unitIds": [5, 6, 7, 8, 9, 10, 11, 12]
    }
  ]
}`,
              },
            ],
          },
        ],
        jsonMode: true,
        temperature: 0.4,
      });

      const parsed = extractJsonFromAiText<{
        title?: string;
        notes?: string;
        items?: Array<{
          hebrewLabel?: string;
          dateIso?: string;
          goal?: string;
          details?: string;
          unitIds?: number[];
        }>;
      }>(aiRes.text);

      const items = Array.isArray(parsed?.items)
        ? parsed.items
            .filter((x) => x && x.goal)
            .map((x, i) => ({
              hebrewLabel: String(x.hebrewLabel || `שלב ${i + 1}`),
              dateIso: String(x.dateIso || todayIso),
              goal: String(x.goal || ""),
              details: String(x.details || ""),
              unitIds: Array.isArray(x.unitIds)
                ? x.unitIds.map(Number).filter((n) => validSet.has(n))
                : [],
            }))
        : [];

      return NextResponse.json({
        title: parsed?.title || "לוח זמנים מותאם אישית – ביולוגיה 5 יח״ל",
        notes: parsed?.notes || "",
        items,
        modelUsed: aiRes.modelUsed,
      });
    }

    // =========================================================================
    // 8. "WHAT I STUDIED TODAY -> INSTANT CUSTOM QUIZ"
    // =========================================================================
    if (action === "quiz_today_log") {
      const db = await readDbAsync();
      const validSet = new Set(getValidUnitIds());
      const stageFallback = resolvePlayerStageFallback(db, body);
      const unitIds: number[] = Array.isArray(body.unitIds)
        ? body.unitIds.map(Number).filter((n: number) => validSet.has(n))
        : [];
      const subchapterIds: string[] = Array.isArray(body.subchapterIds)
        ? body.subchapterIds.map((s: unknown) => String(s || "").trim()).filter(Boolean)
        : [];
      const summaryText = typeof body.summaryText === "string" ? body.summaryText.trim() : "";
      const desiredCount = Math.min(8, Math.max(5, Number(body.questionCount) || 6));

      // Fall back to student's saved personal stage if neither unitIds nor subchapterIds were explicitly sent
      if (unitIds.length === 0 && subchapterIds.length === 0) {
        if (stageFallback.savedStage?.unitId && validSet.has(stageFallback.savedStage.unitId)) {
          unitIds.push(stageFallback.savedStage.unitId);
        }
        if (stageFallback.savedStage?.subchapterId) {
          subchapterIds.push(stageFallback.savedStage.subchapterId);
        }
      }

      // Derive unitIds from subchapterIds if only subchapters were provided
      const derivedUnitSet = new Set<number>(unitIds);
      for (const sc of subchapterIds) {
        const uNum = Number(sc.split(".")[0]);
        if (validSet.has(uNum)) derivedUnitSet.add(uNum);
      }
      if (derivedUnitSet.size === 0) derivedUnitSet.add(stageFallback.unitId || 4);
      const effectiveUnits = Array.from(derivedUnitSet);

      // Build Campus IL Cell course context for any Cell units (1–12) in this study session
      const cellUnitsInLog = effectiveUnits.filter((uid) => uid >= 1 && uid <= 12).slice(0, 2);
      const cellKnowledgeBlock = cellUnitsInLog
        .map((uid) => {
          const matchingSub = subchapterIds.find((sc) => Number(sc.split(".")[0]) === uid);
          return buildCellKnowledgeBlock(uid, matchingSub, summaryText);
        })
        .join("")
        .slice(0, 4200);

      // Pull matching curated DB questions first (exact subchapter match -> unit match)
      const activePool = db.questions.filter((q) => !q.flagged);
      const subMatch = activePool.filter((q) => q.subchapterId && subchapterIds.includes(q.subchapterId));
      const unitMatch = activePool.filter(
        (q) => derivedUnitSet.has(q.unitId) && !subMatch.some((sm) => sm.id === q.id)
      );
      const curatedCandidates = [...subMatch, ...unitMatch];

      const topicNames = effectiveUnits
        .map((uid) => {
          const u = getUnitById(uid);
          return u ? `${u.id} – ${u.title}` : String(uid);
        })
        .join("; ");

      let aiQuestions: QuestionDTO[] = [];
      let openQuestion: { prompt: string; rubricHints: string[]; unitId: number } = {
        prompt: `הסבר במבנה בגרות (גורם ← מנגנון ← תוצאה) עיקרון ביולוגי אחד מרכזי שלמדת היום מתוך: ${summaryText || topicNames}.`,
        rubricHints: ["גורם פותח מדויק", "מנגנון תאי/מולקולרי/פיזיולוגי", "תוצאה נצפית ברורה והקשר לבגרות"],
        unitId: effectiveUnits[0],
      };

      const needAiCount = summaryText.length >= 15 ? 3 : Math.max(2, desiredCount - curatedCandidates.length);
      try {
        const aiRes = await callGemini({
          apiKeyOverride,
          systemInstruction: `${ACADEMIC_GUARDRAIL}\nהתמקד אך ורק בנושאים שהתלמיד דיווח שלמד היום לפי תכנית קמפוס IL ושאלון 043381.`,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `התלמיד סיים כרגע סשן לימוד ודיווח:
יחידות: ${topicNames}
תתי-פרקים: ${subchapterIds.join(", ") || "כללי ליחידות שנבחרו"}
סיכום חופשי של התלמיד ("מה למדתי היום?"): ${summaryText || "למידה שוטפת בקמפוס IL"}${cellKnowledgeBlock}

צור בדיוק ${needAiCount} שאלות רב-ברירה (אמריקאיות, 4 אפשרויות, תשובה אחת נכונה ב-100%) ממוקדות במה שהתלמיד למד היום, PLUS שאלה פתוחה אחת בסגנון פרק ב׳ לבגרות עם 3 נקודות מחוון קצרות.
החזר JSON בלבד:
{
  "questions": [
    { "question": "...", "options": ["א", "ב", "ג", "ד"], "correctIndex": 0, "explanation": "..." }
  ],
  "openQuestion": {
    "prompt": "נוסח השאלה הפתוחה המלא לבגרות",
    "rubricHints": ["נקודת מחוון 1", "נקודת מחוון 2", "נקודת מחוון 3"]
  }
}`,
                },
              ],
            },
          ],
          jsonMode: true,
          temperature: 0.35,
        });

        const parsed = extractJsonFromAiText<{
          questions?: unknown;
          openQuestion?: { prompt?: string; rubricHints?: string[] };
        }>(aiRes.text);
        const validated = validateGeneratedQuestions(parsed?.questions ?? parsed);
        const now = new Date().toISOString();
        aiQuestions = validated.map((vq, idx) => ({
          id: `today-${effectiveUnits[idx % effectiveUnits.length]}-${crypto.randomBytes(4).toString("hex")}`,
          unitId: effectiveUnits[idx % effectiveUnits.length],
          subchapterId: subchapterIds[idx % Math.max(1, subchapterIds.length)] || undefined,
          question: vq.question,
          options: [...vq.options],
          correctIndex: vq.correctIndex,
          explanation: vq.explanation,
          difficulty: "bagrut",
          source: "ai",
          flagged: false,
          createdAt: now,
        }));

        if (parsed?.openQuestion?.prompt) {
          openQuestion = {
            prompt: String(parsed.openQuestion.prompt).slice(0, 600),
            rubricHints: Array.isArray(parsed.openQuestion.rubricHints)
              ? parsed.openQuestion.rubricHints.map((h) => String(h)).slice(0, 4)
              : openQuestion.rubricHints,
            unitId: effectiveUnits[0],
          };
        }

        if (aiQuestions.length > 0) {
          await updateDbAsync((d) => {
            d.questions.push(...aiQuestions);
          });
        }
      } catch {
        // Fallback smoothly to curated DB bank questions
      }

      // Merge AI questions + shuffled curated DB questions to reach 5-8 questions cleanly
      const shuffledCurated = [...curatedCandidates].sort(() => Math.random() - 0.5);
      const selected: QuestionDTO[] = [...aiQuestions];
      for (const c of shuffledCurated) {
        if (selected.length >= desiredCount) break;
        if (!selected.some((s) => s.id === c.id)) {
          selected.push(c);
        }
      }

      return NextResponse.json({
        questions: selected.slice(0, desiredCount),
        openQuestion,
        effectiveUnits,
        aiGeneratedCount: aiQuestions.length,
      });
    }

    return NextResponse.json({ error: `פעולה לא מוכרת: ${action}` }, { status: 400 });
  } catch (err) {
    const e = err as Error & { code?: string; fallbackToPuter?: boolean };
    if (e?.code === FALLBACK_TO_PUTER_CODE || e?.fallbackToPuter) {
      return NextResponse.json(
        { error: e.message || "כל ספקי השרת עמוסים — מעביר ל-Puter.js.", fallbackToPuter: true },
        { status: 503 }
      );
    }
    const message = err instanceof Error ? err.message : "שגיאה בלתי צפויה בעיבוד בקשת ה-AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
