import { getValidUnitIds, normalizePlayer } from "@/lib/curriculum";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getPlayersList, QuestionDTO, readDbAsync, updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function GET(req: NextRequest) {
  try {
    const db = await readDbAsync();
    const params = req.nextUrl.searchParams;
    const mode = params.get("mode") || "all";
    const player = normalizePlayer(params.get("player"), getPlayersList(db));
    const summaryOnly = params.get("summaryOnly") === "1";
    const subchapterId = params.get("subchapterId")?.trim() || "";
    const skill = params.get("skill")?.trim() || "";
    const idsParam = params.get("ids")?.trim() || "";
    const validSet = new Set(getValidUnitIds());

    let activeQuestions = db.questions.filter((q) => !q.flagged && (!summaryOnly || q.source === "summary"));

    if (idsParam) {
      const idOrder = idsParam.split(",").map((s) => s.trim()).filter(Boolean);
      const map = new Map(activeQuestions.map((q) => [q.id, q]));
      const ordered = idOrder.map((id) => map.get(id)).filter((q): q is QuestionDTO => Boolean(q));
      return NextResponse.json({ questions: ordered });
    }

    if (subchapterId) {
      activeQuestions = activeQuestions.filter((q) => q.subchapterId === subchapterId);
    }
    if (skill && ["knowledge", "graph", "experiment", "homeostasis"].includes(skill)) {
      activeQuestions = activeQuestions.filter((q) => q.skill === skill);
    }

    if (mode === "sprint") {
      const limit = Math.min(10, Math.max(3, Number(params.get("limit")) || 5));
      const qMap = new Map(activeQuestions.map((q) => [q.id, q]));

      // 1) Up to 2 high-priority questions from the student's personal wrong bank
      const wrongPicks: QuestionDTO[] = db.wrongBank
        .filter((wb) => wb.playerName === player && qMap.has(wb.questionId))
        .sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.lastMissedAt.localeCompare(a.lastMissedAt))
        .slice(0, 2)
        .map((wb) => ({ ...qMap.get(wb.questionId)!, consecutiveCorrect: wb.consecutiveCorrect }));

      const pickedIds = new Set(wrongPicks.map((q) => q.id));

      // 2) Units the student has already started (unit progress, completed subchapters, or study logs)
      const startedUnits = new Set<number>();
      for (const up of db.unitProgress) {
        if (up.playerName === player && (up.answeredCount > 0 || up.completed)) startedUnits.add(up.unitId);
      }
      for (const sp of db.subchapterProgress) {
        if (sp.playerName === player && sp.completed) {
          const uid = Number(String(sp.subchapterId).split(".")[0]);
          if (Number.isInteger(uid) && validSet.has(uid)) startedUnits.add(uid);
        }
      }
      for (const log of db.studyLogs || []) {
        if (log.playerName === player) {
          for (const uid of log.unitIds || []) startedUnits.add(uid);
        }
      }

      const startedPool = shuffleArray(
        activeQuestions.filter((q) => !pickedIds.has(q.id) && startedUnits.has(q.unitId))
      );
      const result: QuestionDTO[] = [...wrongPicks];
      for (const q of startedPool) {
        if (result.length >= limit) break;
        result.push(q);
        pickedIds.add(q.id);
      }

      // 3) Top up from general pool (preferring units 1-4 if student is brand new)
      if (result.length < limit) {
        const rest = shuffleArray(activeQuestions.filter((q) => !pickedIds.has(q.id)));
        for (const q of rest) {
          if (result.length >= limit) break;
          result.push(q);
        }
      }

      return NextResponse.json({ questions: shuffleArray(result) });
    }

    if (mode === "single") {
      const unitId = Number(params.get("unitId")) || 4;
      const limit = Math.min(30, Math.max(1, Number(params.get("limit")) || 10));
      const pool = subchapterId ? activeQuestions : activeQuestions.filter((q) => q.unitId === unitId);
      const matches = shuffleArray(pool).slice(0, limit);
      return NextResponse.json({ questions: matches });
    }

    if (mode === "mixed") {
      const unitIdsParam = params.get("unitIds") || params.get("units") || "1,2,3,4";
      const unitIds = unitIdsParam
        .split(",")
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isInteger(n) && validSet.has(n));
      const perUnit = Math.min(20, Math.max(1, Number(params.get("perUnit")) || 5));

      const collected: QuestionDTO[] = [];
      for (const uid of unitIds) {
        const unitRows = shuffleArray(activeQuestions.filter((q) => q.unitId === uid)).slice(0, perUnit);
        collected.push(...unitRows);
      }

      return NextResponse.json({ questions: shuffleArray(collected) });
    }

    if (mode === "wrong_bank") {
      const qMap = new Map(activeQuestions.map((q) => [q.id, q]));
      const wrongEntries = db.wrongBank
        .filter((wb) => wb.playerName === player && qMap.has(wb.questionId))
        .sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.lastMissedAt.localeCompare(a.lastMissedAt));

      const rows: QuestionDTO[] = wrongEntries.map((wb) => ({
        ...qMap.get(wb.questionId)!,
        consecutiveCorrect: wb.consecutiveCorrect,
      }));
      return NextResponse.json({ questions: rows });
    }

    if (mode === "survival") {
      return NextResponse.json({ questions: shuffleArray(activeQuestions) });
    }

    if (mode === "exam") {
      const unitIdsParam = params.get("unitIds");
      const limit = Math.min(30, Math.max(5, Number(params.get("limit")) || 15));
      if (unitIdsParam) {
        const unitSet = new Set(
          unitIdsParam
            .split(",")
            .map((n) => Number(n.trim()))
            .filter((n) => Number.isInteger(n) && validSet.has(n))
        );
        if (unitSet.size > 0) {
          const filtered = activeQuestions.filter((q) => unitSet.has(q.unitId));
          return NextResponse.json({ questions: shuffleArray(filtered).slice(0, limit) });
        }
      }
      return NextResponse.json({ questions: shuffleArray(activeQuestions).slice(0, limit) });
    }

    const unitIdFilter = params.get("unitId");
    if (unitIdFilter) {
      const uid = Number(unitIdFilter);
      const rows = activeQuestions
        .filter((q) => q.unitId === uid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return NextResponse.json({ questions: rows });
    }

    const allSorted = [...activeQuestions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return NextResponse.json({ questions: allSorted });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בטעינת השאלות.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validSet = new Set(getValidUnitIds());

    // Support bulk JSON import (for WhatsApp friend-group sync without duplicates)
    if (Array.isArray(body?.importQuestions)) {
      const incoming = body.importQuestions as Array<Record<string, unknown>>;
      const result = await updateDbAsync((db) => {
        const existingNormalized = new Set(
          db.questions.map((r) => r.question.trim().replace(/\s+/g, " ").toLowerCase())
        );

        let added = 0;
        let skipped = 0;
        const now = new Date().toISOString();

        for (const item of incoming) {
          const unitId = Number(item.unitId ?? item.unit_id);
          const question = typeof item.question === "string" ? item.question.trim() : "";
          const explanation = typeof item.explanation === "string" ? item.explanation.trim() : "";
          const options = Array.isArray(item.options)
            ? item.options.map((o) => String(o).trim()).filter(Boolean)
            : [];
          const correctIndex = Number(item.correctIndex ?? item.correct_index);
          const difficulty = item.difficulty === "bagrut" ? "bagrut" : "standard";

          if (
            !Number.isInteger(unitId) ||
            !validSet.has(unitId) ||
            question.length < 8 ||
            options.length !== 4 ||
            !Number.isInteger(correctIndex) ||
            correctIndex < 0 ||
            correctIndex > 3
          ) {
            skipped++;
            continue;
          }

          const norm = question.replace(/\s+/g, " ").toLowerCase();
          if (existingNormalized.has(norm)) {
            skipped++;
            continue;
          }
          existingNormalized.add(norm);

          db.questions.push({
            id: `imp-${unitId}-${crypto.randomBytes(5).toString("hex")}`,
            unitId,
            question,
            options,
            correctIndex,
            explanation: explanation || "שאלה שיובאה מקבוצת הלמידה.",
            difficulty,
            source: "import",
            flagged: false,
            createdAt: now,
          });
          added++;
        }

        return { added, skipped };
      });

      return NextResponse.json(result);
    }

    // Manual single question entry
    const unitId = Number(body.unitId);
    const question = typeof body.question === "string" ? body.question.trim() : "";
    const explanation = typeof body.explanation === "string" ? body.explanation.trim() : "";
    const options = Array.isArray(body.options)
      ? body.options.map((o: unknown) => String(o ?? "").trim())
      : [];
    const correctIndex = Number(body.correctIndex);
    const difficulty = body.difficulty === "bagrut" ? "bagrut" : "standard";

    if (!Number.isInteger(unitId) || !validSet.has(unitId)) {
      return NextResponse.json({ error: "יש לבחור יחידת לימוד תקפה מתכנית הלימודים." }, { status: 400 });
    }
    if (question.length < 8) {
      return NextResponse.json({ error: "נוסח השאלה קצר מדי." }, { status: 400 });
    }
    if (options.length !== 4 || options.some((o: string) => o.length === 0)) {
      return NextResponse.json({ error: "יש להזין 4 אפשרויות תשובה מלאות." }, { status: 400 });
    }
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      return NextResponse.json({ error: "יש לסמן את התשובה הנכונה (0–3)." }, { status: 400 });
    }

    const newQ: QuestionDTO = {
      id: `manual-${unitId}-${crypto.randomBytes(5).toString("hex")}`,
      unitId,
      question,
      options,
      correctIndex,
      explanation: explanation || "הוסף ידנית על ידי חברי הקבוצה.",
      difficulty,
      source: "manual",
      flagged: false,
      createdAt: new Date().toISOString(),
    };

    await updateDbAsync((db) => {
      db.questions.push(newQ);
    });

    return NextResponse.json({ question: newQ }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בשמירת השאלה.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
