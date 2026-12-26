import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { readDbAsync, resolveStoredPath, updateDbAsync } from "@/lib/db";
import { getBundledExamTextIndex, getBundledExamMetaById } from "@/lib/bundled-exams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const db = await readDbAsync();
    const stored = db.exams.find((e) => e.id === id);
    const meta = getBundledExamMetaById(id);
    const bundledIdx = getBundledExamTextIndex(id);
    const idx = stored?.extractedIndex || bundledIdx;

    if (!stored && !meta && !idx) {
      return NextResponse.json({ error: "הבגרות לא נמצאה." }, { status: 404 });
    }

    const questionsMap = idx?.questions || {};
    const numbered = Object.keys(questionsMap)
      .filter((k) => /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b))
      .map((num) => ({ number: num, text: questionsMap[num] }));

    return NextResponse.json({
      id,
      title: stored?.title || meta?.title || id,
      year: stored?.year || meta?.year || "",
      hebrewYear: meta?.hebrewYear || "",
      officialUrl: stored?.officialUrl || meta?.officialUrl || "",
      teachersCenterUrl: meta?.teachersCenterUrl || "",
      isBundled: Boolean(meta),
      part3Passage: typeof questionsMap.part3_passage === "string" ? questionsMap.part3_passage : "",
      questions: numbered,
      questionCount: numbered.length,
      fullText: idx?.fullText || "",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "שגיאה בטעינת הבגרות." }, { status: 500 });
  }
}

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
