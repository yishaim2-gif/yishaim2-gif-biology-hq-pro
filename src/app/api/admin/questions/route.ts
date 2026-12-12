import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { requireAdmin } from "@/lib/admin";
import { QuestionDTO, readDbAsync, updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";

function unauthorized() {
  return NextResponse.json({ error: "נדרשת הזדהות מפתח." }, { status: 401 });
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  const db = await readDbAsync();
  return NextResponse.json({ questions: db.questions });
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  try {
    const body = await req.json();
    const unitId = Number(body?.unitId);
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    const options = Array.isArray(body?.options) ? body.options.map((o: unknown) => String(o ?? "").trim()) : [];
    const correctIndex = Number(body?.correctIndex);
    const explanation = typeof body?.explanation === "string" ? body.explanation.trim() : "";
    const difficulty = body?.difficulty === "bagrut" ? "bagrut" : "standard";

    if (
      !Number.isInteger(unitId) ||
      unitId < 1 ||
      unitId > 15 ||
      question.length < 5 ||
      options.length !== 4 ||
      options.some((o: string) => !o) ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      return NextResponse.json({ error: "נתוני שאלה לא תקינים (נדרשות 4 אפשרויות ותשובה נכונה 0–3)." }, { status: 400 });
    }

    const item: QuestionDTO = {
      id: `admin-${unitId}-${crypto.randomBytes(5).toString("hex")}`,
      unitId,
      question,
      options,
      correctIndex,
      explanation: explanation || "נוסף בעריכת מפתח.",
      difficulty,
      source: "manual",
      flagged: false,
      createdAt: new Date().toISOString(),
    };

    await updateDbAsync((db) => {
      db.questions.unshift(item);
    });

    return NextResponse.json({ ok: true, question: item });
  } catch {
    return NextResponse.json({ error: "שגיאה ביצירת שאלה." }, { status: 400 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  try {
    const body = await req.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) return NextResponse.json({ error: "חסר מזהה שאלה." }, { status: 400 });

    const unitId = Number(body?.unitId);
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    const options = Array.isArray(body?.options) ? body.options.map((o: unknown) => String(o ?? "").trim()) : [];
    const correctIndex = Number(body?.correctIndex);
    const explanation = typeof body?.explanation === "string" ? body.explanation.trim() : "";
    const difficulty = body?.difficulty === "bagrut" ? "bagrut" : "standard";
    const flagged = Boolean(body?.flagged);

    if (
      !Number.isInteger(unitId) ||
      unitId < 1 ||
      unitId > 15 ||
      question.length < 5 ||
      options.length !== 4 ||
      options.some((o: string) => !o) ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      return NextResponse.json({ error: "נתוני שאלה לא תקינים." }, { status: 400 });
    }

    let updated: QuestionDTO | null = null;
    await updateDbAsync((db) => {
      const target = db.questions.find((q) => q.id === id);
      if (target) {
        target.unitId = unitId;
        target.question = question;
        target.options = options;
        target.correctIndex = correctIndex;
        target.explanation = explanation;
        target.difficulty = difficulty;
        target.flagged = flagged;
        updated = { ...target };
      }
    });

    if (!updated) return NextResponse.json({ error: "שאלה לא נמצאה." }, { status: 404 });
    return NextResponse.json({ ok: true, question: updated });
  } catch {
    return NextResponse.json({ error: "שגיאה בעדכון שאלה." }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin(req))) return unauthorized();
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "חסר מזהה שאלה." }, { status: 400 });

  let removed = false;
  await updateDbAsync((db) => {
    const before = db.questions.length;
    db.questions = db.questions.filter((q) => q.id !== id);
    db.wrongBank = db.wrongBank.filter((w) => w.questionId !== id);
    removed = db.questions.length < before;
  });

  if (!removed) return NextResponse.json({ error: "שאלה לא נמצאה." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
