import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { resolveStoredPath, updateDbAsync } from "@/lib/db";

export const runtime = "nodejs";

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const removed = await updateDbAsync((db) => {
      const idx = db.exams.findIndex((e) => e.id === id);
      return idx === -1 ? null : db.exams.splice(idx, 1)[0];
    });
    if (!removed) return NextResponse.json({ error: "הבגרות לא נמצאה." }, { status: 404 });
    for (const f of [removed.storedFilename, removed.rubricFilename]) {
      if (!f) continue;
      const p = resolveStoredPath("exams", f);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "שגיאה במחיקה." }, { status: 500 });
  }
}
