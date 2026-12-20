import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { readDbAsync, resolveStoredPath } from "@/lib/db";
import { mergeWithBundledExams } from "@/lib/bundled-exams";

export const runtime = "nodejs";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const db = await readDbAsync();
  const exam = mergeWithBundledExams(db.exams).find((e) => e.id === id);
  if (!exam) return NextResponse.json({ error: "לא נמצא." }, { status: 404 });
  const rubric = req.nextUrl.searchParams.get("kind") === "rubric";
  const format = req.nextUrl.searchParams.get("format");

  if (!rubric && format === "text" && exam.extractedIndex?.fullText) {
    return NextResponse.json({
      id: exam.id,
      title: exam.title,
      year: exam.year,
      moed: exam.moed,
      fullText: exam.extractedIndex.fullText,
      questions: exam.extractedIndex.questions,
    });
  }

  const stored = rubric ? exam.rubricFilename : exam.storedFilename;
  if (!stored || stored.startsWith("bundled:")) {
    const cloudUrl = rubric ? exam.rubricUrl : exam.publicUrl || exam.officialUrl;
    if (cloudUrl) return NextResponse.redirect(cloudUrl);
    if (!rubric && exam.extractedIndex?.fullText) {
      return new NextResponse(exam.extractedIndex.fullText, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }
    return NextResponse.json({ error: "אין קובץ זמין." }, { status: 404 });
  }
  const p = resolveStoredPath("exams", stored);
  if (!fs.existsSync(p)) {
    const cloudUrl = rubric ? exam.rubricUrl : exam.publicUrl || exam.officialUrl;
    if (cloudUrl) return NextResponse.redirect(cloudUrl);
    return NextResponse.json({ error: "הקובץ חסר בדיסק." }, { status: 404 });
  }
  return new NextResponse(fs.readFileSync(p), {
    headers: {
      "Content-Type": (rubric ? exam.rubricMime : exam.mimeType) || "application/pdf",
      "Content-Disposition": `${req.nextUrl.searchParams.get("download") === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(exam.title)}.pdf`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
