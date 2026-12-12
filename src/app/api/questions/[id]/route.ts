import { NextRequest, NextResponse } from "next/server";
import { updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const found = await updateDbAsync((db) => {
      const prevLen = db.questions.length;
      db.questions = db.questions.filter((q) => q.id !== id);
      db.wrongBank = db.wrongBank.filter((wb) => wb.questionId !== id);
      return db.questions.length < prevLen;
    });

    if (!found) {
      return NextResponse.json({ error: "השאלה לא נמצאה." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה במחיקת השאלה.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const flagged = body.flagged !== false;

    const found = await updateDbAsync((db) => {
      const target = db.questions.find((q) => q.id === id);
      if (!target) return false;
      target.flagged = flagged;
      if (flagged) {
        db.wrongBank = db.wrongBank.filter((wb) => wb.questionId !== id);
      }
      return true;
    });

    if (!found) {
      return NextResponse.json({ error: "השאלה לא נמצאה." }, { status: 404 });
    }
    return NextResponse.json({ updated: true, id, flagged });
  } catch (err) {
    const message = err instanceof Error ? err.message : "שגיאה בעדכון השאלה.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
